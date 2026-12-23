import dotenv from 'dotenv';

dotenv.config();

const parseDurationToMs = (value, fallback) => {
  const raw = (value || fallback || '').trim();
  const match = /^(\d+)(ms|s|m|h|d)?$/i.exec(raw);
  if (!match) {
    throw new Error(`Invalid duration format: "${raw}". Use values like 15m, 7d, 3600s.`);
  }
  const amount = Number(match[1]);
  const unit = (match[2] || 's').toLowerCase();
  const multipliers = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * multipliers[unit];
};

const accessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
const refreshSecret = process.env.JWT_REFRESH_SECRET;

if (!process.env.MONGODB_URI) {
  throw new Error('Missing required environment variable: MONGODB_URI');
}
if (!accessSecret) {
  throw new Error('Missing required environment variable: JWT_ACCESS_SECRET');
}
if (!refreshSecret) {
  throw new Error('Missing required environment variable: JWT_REFRESH_SECRET');
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const cookieSecure =
  process.env.COOKIE_SECURE !== undefined
    ? process.env.COOKIE_SECURE === 'true'
    : isProduction;

const cookieSameSite = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase();
if (!['lax', 'strict', 'none'].includes(cookieSameSite)) {
  throw new Error('COOKIE_SAME_SITE must be one of: lax, strict, none');
}
if (cookieSameSite === 'none' && !cookieSecure) {
  throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
}

const accessTokenExpiresIn = process.env.ACCESS_TOKEN_EXPIRES_IN || '15m';
const refreshTokenExpiresIn = process.env.REFRESH_TOKEN_EXPIRES_IN || '7d';

const parseTrustProxy = (value, isProduction) => {
  if (value === undefined || value === '') {
    return isProduction ? 1 : false;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  const num = Number(normalized);
  if (Number.isInteger(num) && num >= 0) return num;
  return value;
};

const parsePositiveInt = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  isProduction,
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, isProduction),
  mongoUri: process.env.MONGODB_URI,
  jwtAccessSecret: accessSecret,
  jwtRefreshSecret: refreshSecret,
  accessTokenExpiresIn,
  refreshTokenExpiresIn,
  accessTokenMaxAgeMs: parseDurationToMs(accessTokenExpiresIn, '15m'),
  refreshTokenMaxAgeMs: parseDurationToMs(refreshTokenExpiresIn, '7d'),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  cookieSecure,
  cookieSameSite,
  accessCookieName: 'ed_access',
  refreshCookieName: 'ed_refresh',
  csrfCookieName: process.env.CSRF_COOKIE_NAME || 'ed_csrf',
  rateLimitWindowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60 * 1000),
  rateLimitMax: parsePositiveInt(process.env.RATE_LIMIT_MAX, 120),
  authRateLimitWindowMs: parsePositiveInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  authRateLimitMax: parsePositiveInt(process.env.AUTH_RATE_LIMIT_MAX, 20),
  syncSchedulerEnabled: process.env.SYNC_SCHEDULER_ENABLED === 'true',
  syncSchedulerTickMs: parsePositiveInt(process.env.SYNC_SCHEDULER_TICK_MS, 60 * 1000),
  partnerFeed: {
    enabled: process.env.PARTNER_FEED_ENABLED === 'true',
    allowPersistentImport: process.env.PARTNER_FEED_ALLOW_PERSISTENT === 'true',
    sourceName: process.env.PARTNER_FEED_NAME || 'Authorized Partner Feed',
    baseUrl: (process.env.PARTNER_FEED_BASE_URL || '').trim(),
    apiKey: (process.env.PARTNER_FEED_API_KEY || '').trim(),
    authHeader: (process.env.PARTNER_FEED_AUTH_HEADER || 'X-API-Key').trim(),
    rateLimitMs: parsePositiveInt(process.env.PARTNER_FEED_RATE_LIMIT_MS, 500),
    timeoutMs: parsePositiveInt(process.env.PARTNER_FEED_TIMEOUT_MS, 8000),
    maxRetries: Math.min(5, Math.max(0, Number(process.env.PARTNER_FEED_MAX_RETRIES ?? 2) || 0)),
    storeDescription: process.env.PARTNER_FEED_STORE_DESCRIPTION !== 'false',
    publishDescription: process.env.PARTNER_FEED_PUBLISH_DESCRIPTION !== 'false',
    storeImageReferences: process.env.PARTNER_FEED_STORE_IMAGES !== 'false',
    publishImageReferences: process.env.PARTNER_FEED_PUBLISH_IMAGES !== 'false',
  },
};
