import { isDisallowedInternalHost } from '../utils/normalizeSourceUrl.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Redacts potential secrets, Bearer tokens, and query tokens from diagnostic errors.
 */
export const sanitizeDiagnosticMessage = (message, secrets = []) => {
  let safe = String(message || 'Partner API request failed')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/(?:api[_-]?key|token|secret)=[^&\s]+/gi, '[redacted-param]');
  for (const s of secrets) {
    if (typeof s === 'string' && s.length >= 4) {
      safe = safe.split(s).join('[redacted-secret]');
    }
  }
  return safe.slice(0, 300);
};

export class PartnerFeedError extends Error {
  constructor(message, { statusCode = 502, code = 'PARTNER_FEED_ERROR', retryable = false } = {}) {
    super(message);
    this.name = 'PartnerFeedError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

/**
 * Validate partner feed config cleanly at instantiation/call time without logging secrets.
 */
export const validatePartnerFeedConfig = ({
  enabled = false,
  baseUrl = '',
  apiKey = '',
  authHeader = 'X-API-Key',
  allowHttpForTests = false,
} = {}) => {
  const issues = [];
  let parsedUrl = null;

  if (!baseUrl) {
    issues.push('PARTNER_FEED_BASE_URL is not configured.');
  } else {
    try {
      parsedUrl = new URL(baseUrl);
      if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
        issues.push('PARTNER_FEED_BASE_URL must use HTTPS or HTTP.');
      } else if (!allowHttpForTests && parsedUrl.protocol !== 'https:') {
        issues.push('Live partner feed requires HTTPS.');
      }
      if (!allowHttpForTests && isDisallowedInternalHost(parsedUrl.hostname)) {
        issues.push('PARTNER_FEED_BASE_URL cannot point to localhost or internal network addresses.');
      }
    } catch {
      issues.push('PARTNER_FEED_BASE_URL is not a valid URL.');
    }
  }

  if (!apiKey) {
    issues.push('PARTNER_FEED_API_KEY is missing.');
  }

  if (!authHeader || !/^[A-Za-z0-9-]+$/.test(authHeader)) {
    issues.push('PARTNER_FEED_AUTH_HEADER contains invalid header characters.');
  }

  return {
    isConfigured: issues.length === 0,
    liveEnabled: Boolean(enabled) && issues.length === 0,
    issues,
    baseUrl: parsedUrl ? parsedUrl.toString().replace(/\/$/, '') : '',
  };
};

/**
 * Resilient HTTP JSON client for authorized partner APIs/feeds:
 * - Bounded retries with exponential backoff & Retry-After cap on 429/5xx
 * - Fail-fast on 401/403 authentication & permission failures
 * - AbortController timeout enforcement & strict JSON validation
 */
export const createAuthorizedFeedClient = ({
  enabled = false,
  baseUrl = '',
  apiKey = '',
  authHeader = 'X-API-Key',
  authScheme = '',
  rateLimitMs = 500,
  timeoutMs = 8000,
  maxRetries = 2,
  maxRetryDelayMs = 3000,
  allowHttpForTests = false,
  fetchFn = globalThis.fetch,
} = {}) => {
  const configValidation = validatePartnerFeedConfig({
    enabled,
    baseUrl,
    apiKey,
    authHeader,
    allowHttpForTests,
  });

  let lastRequestAt = 0;

  const requestJson = async (endpointPath, { query = {} } = {}) => {
    if (!configValidation.liveEnabled) {
      throw new PartnerFeedError(
        `Authorized Partner Feed live retrieval is disabled or unconfigured (${configValidation.issues.join(' ') || 'PARTNER_FEED_ENABLED=false'}).`,
        { statusCode: 403, code: 'PARTNER_FEED_DISABLED', retryable: false }
      );
    }

    if (typeof fetchFn !== 'function') {
      throw new PartnerFeedError('Fetch client unavailable in runtime.', {
        statusCode: 500,
        code: 'FETCH_UNAVAILABLE',
      });
    }

    const cleanPath = String(endpointPath || '').startsWith('/')
      ? endpointPath
      : `/${endpointPath || ''}`;
    const targetUrl = new URL(`${configValidation.baseUrl}${cleanPath}`);
    for (const [key, val] of Object.entries(query)) {
      if (val !== undefined && val !== null && val !== '') {
        targetUrl.searchParams.set(key, String(val));
      }
    }

    const now = Date.now();
    const waitMs = Math.max(0, lastRequestAt + Math.max(0, Number(rateLimitMs) || 0) - now);
    if (waitMs > 0) {
      await sleep(waitMs);
    }

    let attempt = 0;
    const boundedRetries = Math.min(5, Math.max(0, Number(maxRetries) || 0));

    while (attempt <= boundedRetries) {
      lastRequestAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.max(500, Number(timeoutMs) || 8000));

      try {
        const headerVal = authScheme ? `${authScheme} ${apiKey}` : apiKey;
        const response = await fetchFn(targetUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            [authHeader]: headerVal,
          },
          signal: controller.signal,
        });
        clearTimeout(timer);

        // Fail fast on authentication / authorization errors (never retry infinitely!)
        if (response.status === 401 || response.status === 403) {
          throw new PartnerFeedError(
            `Partner API authentication/permission failure (HTTP ${response.status}). Check credentials or license scope.`,
            {
              statusCode: response.status,
              code: response.status === 401 ? 'PARTNER_AUTH_EXPIRED' : 'PARTNER_FORBIDDEN',
              retryable: false,
            }
          );
        }

        if (response.status === 429) {
          const retryAfterRaw = response.headers?.get?.('retry-after');
          const retryAfterSec = Number(retryAfterRaw);
          const delayMs =
            Number.isFinite(retryAfterSec) && retryAfterSec >= 0
              ? Math.min(maxRetryDelayMs, retryAfterSec * 1000)
              : Math.min(maxRetryDelayMs, 250 * 2 ** attempt);

          if (attempt < boundedRetries) {
            attempt += 1;
            await sleep(delayMs);
            continue;
          }
          throw new PartnerFeedError('Partner API rate limit (429) retries exhausted.', {
            statusCode: 429,
            code: 'PARTNER_RATE_LIMITED',
            retryable: false,
          });
        }

        if (response.status >= 500) {
          if (attempt < boundedRetries) {
            attempt += 1;
            await sleep(Math.min(maxRetryDelayMs, 200 * 2 ** attempt));
            continue;
          }
          throw new PartnerFeedError(`Partner API upstream server failure (HTTP ${response.status}).`, {
            statusCode: 502,
            code: 'PARTNER_UPSTREAM_5XX',
            retryable: false,
          });
        }

        if (!response.ok) {
          throw new PartnerFeedError(`Unexpected Partner API response (HTTP ${response.status}).`, {
            statusCode: 502,
            code: 'PARTNER_HTTP_ERROR',
            retryable: false,
          });
        }

        let payload;
        try {
          payload = await response.json();
        } catch {
          throw new PartnerFeedError('Partner API returned invalid or malformed JSON.', {
            statusCode: 502,
            code: 'PARTNER_INVALID_JSON',
            retryable: false,
          });
        }

        return payload;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof PartnerFeedError) {
          throw err;
        }
        const isAbort = err?.name === 'AbortError';
        if (attempt < boundedRetries) {
          attempt += 1;
          await sleep(Math.min(maxRetryDelayMs, 200 * 2 ** attempt));
          continue;
        }
        throw new PartnerFeedError(
          sanitizeDiagnosticMessage(
            isAbort
              ? `Partner API request timed out after ${timeoutMs}ms.`
              : err?.message || 'Partner API network failure.',
            [apiKey]
          ),
          {
            statusCode: isAbort ? 504 : 502,
            code: isAbort ? 'PARTNER_TIMEOUT' : 'PARTNER_NETWORK_ERROR',
            retryable: false,
          }
        );
      }
    }

    throw new PartnerFeedError('Partner API request failed unexpectedly.', { statusCode: 502 });
  };

  return {
    configValidation,
    requestJson,
  };
};
