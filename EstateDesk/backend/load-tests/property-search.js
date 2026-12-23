import { check, sleep } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  REQUEST_TIMEOUT,
  buildOptions,
  recordResponseMetrics,
} from './lib/config.js';

export const options = buildOptions();

const SEARCH_QUERIES = [
  'search=Austin&sort=relevance&limit=12',
  'search=Penthouse&sort=relevance&limit=12',
  'search=Downtown%20Villa&limit=12',
  'search=Aust&limit=12',
  'search=Sant&limit=12',
  'propertyType=Villa&listingType=Buy&minPrice=500000&sort=price_asc&limit=12',
  'propertyType=Apartment&listingType=Rent&minBedrooms=2&sort=newest&limit=12',
  'availabilityStatus=Available&maxPrice=2000000&page=2&limit=12',
  'search=NonExistentTokenZeta&limit=12',
];

export default function () {
  const qs = SEARCH_QUERIES[(__VU * 3 + __ITER) % SEARCH_QUERIES.length];
  const res = http.get(`${BASE_URL}/api/properties?${qs}`, {
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'property_search' },
  });

  recordResponseMetrics(res, [200]);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has pagination metadata': (r) => typeof r.json('pagination.total') === 'number',
  });

  sleep(Number(__ENV.SLEEP_SEC || 0.2));
}
