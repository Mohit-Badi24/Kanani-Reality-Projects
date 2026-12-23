import { check, sleep } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  REQUEST_TIMEOUT,
  buildOptions,
  recordResponseMetrics,
} from './lib/config.js';

export const options = buildOptions();

export default function () {
  const res = http.get(`${BASE_URL}/api/properties/stats`, {
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'property_stats' },
  });

  recordResponseMetrics(res, [200]);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'stats has totalProperties': (r) => typeof r.json('stats.totalProperties') === 'number',
  });

  sleep(Number(__ENV.SLEEP_SEC || 0.2));
}
