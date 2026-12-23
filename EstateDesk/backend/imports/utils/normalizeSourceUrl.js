import net from 'node:net';

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'source',
]);

const PRIVATE_IPV4_RANGES = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

export const isDisallowedInternalHost = (hostname) => {
  if (!hostname || typeof hostname !== 'string') return true;
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host === '::' ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80:')
  ) {
    return true;
  }

  if (net.isIPv4(host)) {
    return PRIVATE_IPV4_RANGES.some((pattern) => pattern.test(host));
  }

  // Handle decimal / hex integer IP obfuscation or internal single-label hosts without TLD
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }
  if (!host.includes('.') && !net.isIP(host)) {
    return true;
  }

  return false;
};

export const normalizeSourceUrl = (rawUrl, { blockInternalHosts = true } = {}) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, canonicalUrl: null, error: 'Source URL is required.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, canonicalUrl: null, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      canonicalUrl: null,
      error: 'URL protocol must be http or https.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      canonicalUrl: null,
      error: 'Embedded URL credentials are not permitted.',
    };
  }

  if (blockInternalHosts && isDisallowedInternalHost(parsed.hostname)) {
    return {
      valid: false,
      canonicalUrl: null,
      error: `Blocked private or internal host in URL: ${parsed.hostname}`,
    };
  }

  parsed.protocol = parsed.protocol.toLowerCase();
  parsed.hostname = parsed.hostname.toLowerCase();
  parsed.hash = '';

  // Remove tracking parameters and sort remaining query parameters deterministically
  const entries = [];
  for (const [k, v] of parsed.searchParams.entries()) {
    const keyLower = k.toLowerCase();
    if (!TRACKING_QUERY_PARAMS.has(keyLower)) {
      entries.push([k, v]);
    }
  }
  entries.sort(([aKey, aVal], [bKey, bVal]) =>
    aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
  );
  parsed.search = '';
  for (const [k, v] of entries) {
    parsed.searchParams.append(k, v);
  }

  // Collapse repeated slashes and trim trailing slash (except root '/')
  let pathname = parsed.pathname.replace(/\/{2,}/g, '/');
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  parsed.pathname = pathname;

  return {
    valid: true,
    canonicalUrl: parsed.toString(),
    error: null,
  };
};
