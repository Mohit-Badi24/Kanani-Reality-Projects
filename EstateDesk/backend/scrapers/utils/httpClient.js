const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const DEFAULT_USER_AGENT =
  'EstateDesk-PoC-ResearchBot/1.0 (+http://localhost; non-commercial-poc)';

export const isPathAllowedByRobots = (urlString, disallowedPrefixes = ['/api/', '/private/', '/dashboard/']) => {
  try {
    const parsed = new URL(urlString);
    const pathname = parsed.pathname;
    return !disallowedPrefixes.some((prefix) => pathname.startsWith(prefix));
  } catch {
    return false;
  }
};

export class PoliteHttpClient {
  constructor({
    delayMs = 700,
    timeoutMs = 15000,
    disallowedPrefixes = ['/api/', '/private/', '/dashboard/'],
    userAgent = DEFAULT_USER_AGENT,
    fetchImpl = globalThis.fetch,
  } = {}) {
    this.delayMs = delayMs;
    this.timeoutMs = timeoutMs;
    this.disallowedPrefixes = disallowedPrefixes;
    this.userAgent = userAgent;
    this.fetchImpl = fetchImpl;
    this.visitedUrls = new Set();
    this.lastRequestAt = 0;
  }

  async getText(url, { allowRepeat = false } = {}) {
    if (!isPathAllowedByRobots(url, this.disallowedPrefixes)) {
      return {
        ok: false,
        status: 403,
        url,
        error: `Blocked by robots.txt path policy: ${url}`,
        blockedByPolicy: true,
        text: '',
      };
    }

    if (!allowRepeat && this.visitedUrls.has(url)) {
      return {
        ok: false,
        status: 0,
        url,
        error: `Skipped duplicate request for URL: ${url}`,
        skippedDuplicate: true,
        text: '',
      };
    }

    const elapsed = Date.now() - this.lastRequestAt;
    if (this.lastRequestAt > 0 && elapsed < this.delayMs) {
      await sleep(this.delayMs - elapsed);
    }

    this.visitedUrls.add(url);
    this.lastRequestAt = Date.now();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        method: 'GET',
        headers: {
          'User-Agent': this.userAgent,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: controller.signal,
      });

      const text = await response.text();
      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          url: response.url || url,
          error: `HTTP ${response.status}`,
          text,
        };
      }

      return {
        ok: true,
        status: response.status,
        url: response.url || url,
        text,
        error: null,
      };
    } catch (error) {
      const message =
        error?.name === 'AbortError'
          ? `Request timed out after ${this.timeoutMs}ms`
          : error?.message || 'Network request failed';
      return {
        ok: false,
        status: 0,
        url,
        error: message,
        text: '',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
