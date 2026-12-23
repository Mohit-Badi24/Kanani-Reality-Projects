import { check, sleep } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  REQUEST_TIMEOUT,
  buildOptions,
  fetchSamplePropertyIds,
  recordResponseMetrics,
} from './lib/config.js';

export const options = buildOptions();

export function setup() {
  return { propertyIds: fetchSamplePropertyIds() };
}

export default function (data) {
  const ids = data.propertyIds;
  const id = ids[(__VU * 7 + __ITER) % ids.length];
  const res = http.get(`${BASE_URL}/api/properties/${id}`, {
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'property_details' },
  });

  recordResponseMetrics(res, [200]);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'property id matches': (r) => r.json('property._id') === id,
  });

  sleep(Number(__ENV.SLEEP_SEC || 0.2));
}
