import { check, sleep } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  ORIGIN,
  REQUEST_TIMEOUT,
  buildOptions,
  fetchSamplePropertyIds,
  getTestUserCredentials,
  recordResponseMetrics,
} from './lib/config.js';

export const options = buildOptions();

const SEARCH_VARIANTS = [
  'search=Austin&sort=relevance&limit=12',
  'search=Aust&limit=12',
  'propertyType=Villa&listingType=Buy&minPrice=500000&sort=price_asc&limit=12',
  'propertyType=Apartment&listingType=Rent&minBedrooms=2&limit=12',
];

export function setup() {
  return { propertyIds: fetchSamplePropertyIds() };
}

export default function (data) {
  const bucket = (__VU * 13 + __ITER) % 20;

  if (bucket < 7) {
    // 35%: Homepage stats + featured listing load
    const responses = http.batch([
      [
        'GET',
        `${BASE_URL}/api/properties/stats`,
        null,
        { timeout: REQUEST_TIMEOUT, tags: { endpoint: 'mixed_stats' } },
      ],
      [
        'GET',
        `${BASE_URL}/api/properties?limit=6&sort=newest`,
        null,
        { timeout: REQUEST_TIMEOUT, tags: { endpoint: 'mixed_home_list' } },
      ],
    ]);
    recordResponseMetrics(responses[0], [200]);
    recordResponseMetrics(responses[1], [200]);
    check(responses[0], { 'mixed stats 200': (r) => r.status === 200 });
    check(responses[1], { 'mixed list 200': (r) => r.status === 200 });
  } else if (bucket < 13) {
    // 30%: Search & filtering
    const qs = SEARCH_VARIANTS[(__VU + __ITER) % SEARCH_VARIANTS.length];
    const res = http.get(`${BASE_URL}/api/properties?${qs}`, {
      timeout: REQUEST_TIMEOUT,
      tags: { endpoint: 'mixed_search' },
    });
    recordResponseMetrics(res, [200]);
    check(res, { 'mixed search 200': (r) => r.status === 200 });
  } else if (bucket < 17) {
    // 20%: Property detail view
    const ids = data.propertyIds;
    const id = ids[(__VU + __ITER) % ids.length];
    const res = http.get(`${BASE_URL}/api/properties/${id}`, {
      timeout: REQUEST_TIMEOUT,
      tags: { endpoint: 'mixed_detail' },
    });
    recordResponseMetrics(res, [200]);
    check(res, { 'mixed detail 200': (r) => r.status === 200 });
  } else {
    // 15%: Authenticated user session cycle (login -> me -> logout)
    const jar = http.cookieJar();
    jar.clear(BASE_URL);
    const creds = getTestUserCredentials(__VU);

    const loginRes = http.post(
      `${BASE_URL}/api/auth/login`,
      JSON.stringify({ email: creds.email, password: creds.password }),
      {
        headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
        timeout: REQUEST_TIMEOUT,
        tags: { endpoint: 'mixed_login' },
      }
    );
    recordResponseMetrics(loginRes, [200]);
    if (loginRes.status === 200) {
      const csrfToken = loginRes.json('csrfToken');
      const meRes = http.get(`${BASE_URL}/api/auth/me`, {
        headers: { Origin: ORIGIN },
        timeout: REQUEST_TIMEOUT,
        tags: { endpoint: 'mixed_me' },
      });
      recordResponseMetrics(meRes, [200]);

      const logoutRes = http.post(`${BASE_URL}/api/auth/logout`, null, {
        headers: { Origin: ORIGIN, 'X-CSRF-Token': csrfToken },
        timeout: REQUEST_TIMEOUT,
        tags: { endpoint: 'mixed_logout' },
      });
      recordResponseMetrics(logoutRes, [200]);
    }
  }

  sleep(Number(__ENV.SLEEP_SEC || 0.25));
}
