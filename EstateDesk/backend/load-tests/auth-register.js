import { check } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  ORIGIN,
  REQUEST_TIMEOUT,
  SUMMARY_TREND_STATS,
  TEST_USER_PASSWORD,
  recordResponseMetrics,
} from './lib/config.js';

const RUN_ID = __ENV.RUN_ID || String(Date.now());
const VUS = Number(__ENV.VUS || 10);
const ITERATIONS = Number(__ENV.ITERATIONS || 40);

export const options = {
  summaryTrendStats: SUMMARY_TREND_STATS,
  vus: VUS,
  iterations: ITERATIONS,
  thresholds: {
    unexpected_errors: ['rate==0'],
  },
};

export default function () {
  const jar = http.cookieJar();
  jar.clear(BASE_URL);

  const email = `loadtest.temp.reg.${RUN_ID}.${__VU}.${__ITER}@estatedesk.test`;
  const res = http.post(
    `${BASE_URL}/api/auth/register`,
    JSON.stringify({
      name: `LoadTest Reg ${__VU}-${__ITER}`,
      email,
      password: TEST_USER_PASSWORD,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Origin: ORIGIN,
      },
      timeout: REQUEST_TIMEOUT,
      tags: { endpoint: 'auth_register' },
    }
  );

  recordResponseMetrics(res, [201]);
  check(res, {
    'register status 201': (r) => r.status === 201,
    'register sets HttpOnly access cookie': (r) => Boolean(r.cookies?.ed_access?.length),
  });
}
