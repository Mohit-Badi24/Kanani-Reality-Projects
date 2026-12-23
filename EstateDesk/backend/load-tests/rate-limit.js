import { check } from 'k6';
import http from 'k6/http';
import { Counter, Rate } from 'k6/metrics';
import { BASE_URL, ORIGIN, REQUEST_TIMEOUT, SUMMARY_TREND_STATS, getTestUserCredentials } from './lib/config.js';

export const normalBlockedRate = new Rate('normal_browsing_blocked');
export const apiAllowedCount = new Counter('api_burst_200');
export const api429Count = new Counter('api_burst_429');
export const health200Count = new Counter('health_200_during_burst');
export const authAllowedCount = new Counter('auth_burst_200');
export const auth429Count = new Counter('auth_burst_429');
export const unexpectedStatusCount = new Counter('unexpected_status_count');

export const options = {
  summaryTrendStats: SUMMARY_TREND_STATS,
  scenarios: {
    normal_browsing: {
      executor: 'constant-arrival-rate',
      rate: 2,
      timeUnit: '1s',
      duration: '5s',
      preAllocatedVUs: 2,
      maxVUs: 4,
      exec: 'normalBrowsing',
      startTime: '0s',
    },
    auth_burst: {
      executor: 'shared-iterations',
      vus: 1,
      iterations: 26,
      maxDuration: '15s',
      exec: 'authBurst',
      startTime: '6s',
    },
    api_burst: {
      executor: 'shared-iterations',
      vus: 5,
      iterations: 120,
      maxDuration: '15s',
      exec: 'apiBurstAndHealth',
      startTime: '18s',
    },
  },
  thresholds: {
    normal_browsing_blocked: ['rate==0'],
    api_burst_429: ['count>0'],
    health_200_during_burst: ['count>0'],
    auth_burst_429: ['count>0'],
    unexpected_status_count: ['count==0'],
  },
};

export function normalBrowsing() {
  const res = http.get(`${BASE_URL}/api/properties?limit=6&sort=newest`, {
    timeout: REQUEST_TIMEOUT,
    tags: { scenario_phase: 'normal_browsing' },
  });
  normalBlockedRate.add(res.status === 429);
  if (res.status !== 200) {
    unexpectedStatusCount.add(1);
  }
  check(res, {
    'normal browsing not blocked (200)': (r) => r.status === 200,
  });
}

export function apiBurstAndHealth() {
  const apiRes = http.get(`${BASE_URL}/api/properties?limit=6&sort=newest`, {
    timeout: REQUEST_TIMEOUT,
    responseCallback: http.expectedStatuses(200, 429),
    tags: { scenario_phase: 'api_burst' },
  });
  if (apiRes.status === 200) apiAllowedCount.add(1);
  else if (apiRes.status === 429) api429Count.add(1);
  else unexpectedStatusCount.add(1);

  check(apiRes, {
    'api burst returns 200 or 429': (r) => r.status === 200 || r.status === 429,
  });

  if (__ITER % 10 === 0) {
    const healthRes = http.get(`${BASE_URL}/api/health`, {
      timeout: REQUEST_TIMEOUT,
      tags: { scenario_phase: 'health_during_burst' },
    });
    if (healthRes.status === 200) health200Count.add(1);
    else unexpectedStatusCount.add(1);
    check(healthRes, {
      'health stays 200 during rate limit burst': (r) => r.status === 200,
    });
  }
}

export function authBurst() {
  const jar = http.cookieJar();
  jar.clear(BASE_URL);
  const creds = getTestUserCredentials(__VU);

  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: creds.email, password: creds.password }),
    {
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      timeout: REQUEST_TIMEOUT,
      responseCallback: http.expectedStatuses(200, 429),
      tags: { scenario_phase: 'auth_burst' },
    }
  );

  if (res.status === 200) authAllowedCount.add(1);
  else if (res.status === 429) auth429Count.add(1);
  else unexpectedStatusCount.add(1);

  check(res, {
    'auth burst returns 200 or 429': (r) => r.status === 200 || r.status === 429,
  });
}
