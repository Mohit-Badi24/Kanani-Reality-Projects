import http from 'k6/http';
import { Counter, Rate } from 'k6/metrics';

export const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:5055';
export const ORIGIN = __ENV.ORIGIN || 'http://localhost:5173';

export const TEST_USER_EMAIL_PREFIX = __ENV.TEST_USER_EMAIL_PREFIX || 'loadtest.user';
export const TEST_USER_EMAIL_DOMAIN = __ENV.TEST_USER_EMAIL_DOMAIN || 'estatedesk.test';
export const TEST_USER_COUNT = Number(__ENV.TEST_USER_COUNT || 10);
export const TEST_USER_PASSWORD = __ENV.TEST_USER_PASSWORD || 'LoadTestUser#2026!';
export const TEST_ADMIN_EMAIL = __ENV.TEST_ADMIN_EMAIL || 'loadtest.admin@estatedesk.test';
export const TEST_ADMIN_PASSWORD = __ENV.TEST_ADMIN_PASSWORD || 'LoadTestAdmin#2026!';
export const REQUEST_TIMEOUT = __ENV.REQUEST_TIMEOUT || '10s';

export const SUMMARY_TREND_STATS = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'];

export const unexpectedErrorRate = new Rate('unexpected_errors');
export const rateLimitedCount = new Counter('rate_limited_responses');
export const serverErrorCount = new Counter('server_error_responses');
export const timeoutErrorCount = new Counter('request_timeouts');

export function buildStages() {
  if (__ENV.STAGE_MODE === 'progressive') {
    return [
      { duration: '5s', target: 5 },
      { duration: '10s', target: 5 },
      { duration: '5s', target: 10 },
      { duration: '10s', target: 10 },
      { duration: '5s', target: 25 },
      { duration: '10s', target: 25 },
      { duration: '5s', target: 50 },
      { duration: '10s', target: 50 },
      { duration: '5s', target: 100 },
      { duration: '10s', target: 100 },
      { duration: '5s', target: 0 },
    ];
  }

  const vus = Number(__ENV.VUS || 10);
  const rampUp = __ENV.RAMP_UP || '3s';
  const hold = __ENV.HOLD || '10s';
  const rampDown = __ENV.RAMP_DOWN || '2s';

  return [
    { duration: rampUp, target: vus },
    { duration: hold, target: vus },
    { duration: rampDown, target: 0 },
  ];
}

export function buildOptions(extraThresholds = {}) {
  return {
    summaryTrendStats: SUMMARY_TREND_STATS,
    stages: buildStages(),
    thresholds: {
      http_req_duration: ['p(95)<500'],
      unexpected_errors: ['rate<0.01'],
      ...extraThresholds,
    },
  };
}

export function recordResponseMetrics(res, expectedStatuses = [200]) {
  const isExpected = expectedStatuses.includes(res.status);
  const isTimeout =
    res.status === 0 &&
    String(res.error || '')
      .toLowerCase()
      .includes('timeout');

  if (res.status === 429) {
    rateLimitedCount.add(1);
  }
  if (res.status >= 500 || res.status === 0) {
    serverErrorCount.add(1);
  }
  if (isTimeout) {
    timeoutErrorCount.add(1);
  }

  unexpectedErrorRate.add(!isExpected);
  return isExpected;
}

export function fetchSamplePropertyIds() {
  const res = http.get(`${BASE_URL}/api/properties?limit=50&page=1`, {
    timeout: REQUEST_TIMEOUT,
  });
  if (res.status !== 200) {
    throw new Error(`Failed to load sample property IDs: HTTP ${res.status}`);
  }
  const body = res.json();
  const ids = (body?.properties || []).map((item) => item._id).filter(Boolean);
  if (ids.length === 0) {
    throw new Error('No sample property IDs returned by /api/properties');
  }
  return ids;
}

export function getTestUserCredentials(vuNumber) {
  const index = ((Math.max(1, vuNumber) - 1) % TEST_USER_COUNT) + 1;
  return {
    email: `${TEST_USER_EMAIL_PREFIX}${index}@${TEST_USER_EMAIL_DOMAIN}`,
    password: TEST_USER_PASSWORD,
  };
}
