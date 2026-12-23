import { check, sleep } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  REQUEST_TIMEOUT,
  buildOptions,
  recordResponseMetrics,
} from './lib/config.js';

export const options = buildOptions();

const LIST_QUERIES = [
  'page=1&limit=6&sort=newest',
  'page=1&limit=12&sort=newest',
  'page=2&limit=12&sort=newest',
  'page=3&limit=12&sort=price_asc',
  'page=1&limit=12&sort=price_desc',
];

export default function () {
  const qs = LIST_QUERIES[(__VU + __ITER) % LIST_QUERIES.length];
  const res = http.get(`${BASE_URL}/api/properties?${qs}`, {
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'properties_list' },
  });

  recordResponseMetrics(res, [200]);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'returns properties array': (r) => Array.isArray(r.json('properties')),
  });

  sleep(Number(__ENV.SLEEP_SEC || 0.2));
}
