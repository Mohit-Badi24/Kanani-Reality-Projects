import { check } from 'k6';
import http from 'k6/http';
import { Counter } from 'k6/metrics';
import {
  BASE_URL,
  ORIGIN,
  REQUEST_TIMEOUT,
  SUMMARY_TREND_STATS,
  TEST_ADMIN_EMAIL,
  TEST_ADMIN_PASSWORD,
  fetchSamplePropertyIds,
  recordResponseMetrics,
} from './lib/config.js';

const CACHE_PHASE = __ENV.CACHE_PHASE || 'warm'; // cold | warm | invalidation
const VUS = Number(__ENV.VUS || 10);
const ITERATIONS = Number(__ENV.ITERATIONS || 60);

export const cacheProbeCount = new Counter('cache_probe_requests');

export const options = {
  summaryTrendStats: SUMMARY_TREND_STATS,
  vus: CACHE_PHASE === 'invalidation' ? 1 : VUS,
  iterations: CACHE_PHASE === 'invalidation' ? 1 : ITERATIONS,
  thresholds: {
    unexpected_errors: ['rate==0'],
  },
};

export function setup() {
  return { propertyIds: fetchSamplePropertyIds() };
}

export default function (data) {
  const ids = data.propertyIds;

  if (CACHE_PHASE === 'cold') {
    // Bypass existing list cache entries by varying query params across iterations
    const uniquePrice = 100000 + __VU * 1000 + __ITER * 17;
    const listRes = http.get(
      `${BASE_URL}/api/properties?minPrice=${uniquePrice}&limit=12&sort=newest`,
      { timeout: REQUEST_TIMEOUT, tags: { cache_phase: 'cold_list' } }
    );
    recordResponseMetrics(listRes, [200]);
    cacheProbeCount.add(1);
    check(listRes, { 'cold list 200': (r) => r.status === 200 });

    const id = ids[(__VU * 13 + __ITER) % ids.length];
    const detailRes = http.get(`${BASE_URL}/api/properties/${id}`, {
      timeout: REQUEST_TIMEOUT,
      tags: { cache_phase: 'cold_detail' },
    });
    recordResponseMetrics(detailRes, [200]);
    cacheProbeCount.add(1);
    check(detailRes, { 'cold detail 200': (r) => r.status === 200 });
    return;
  }

  if (CACHE_PHASE === 'warm') {
    // Repeatedly hit stable hot keys expected to stay in MemoryCache
    const statsRes = http.get(`${BASE_URL}/api/properties/stats`, {
      timeout: REQUEST_TIMEOUT,
      tags: { cache_phase: 'warm_stats' },
    });
    recordResponseMetrics(statsRes, [200]);
    cacheProbeCount.add(1);
    check(statsRes, { 'warm stats 200': (r) => r.status === 200 });

    const listRes = http.get(`${BASE_URL}/api/properties?page=1&limit=12&sort=newest`, {
      timeout: REQUEST_TIMEOUT,
      tags: { cache_phase: 'warm_list' },
    });
    recordResponseMetrics(listRes, [200]);
    cacheProbeCount.add(1);
    check(listRes, { 'warm list 200': (r) => r.status === 200 });

    const detailRes = http.get(`${BASE_URL}/api/properties/${ids[0]}`, {
      timeout: REQUEST_TIMEOUT,
      tags: { cache_phase: 'warm_detail' },
    });
    recordResponseMetrics(detailRes, [200]);
    cacheProbeCount.add(1);
    check(detailRes, { 'warm detail 200': (r) => r.status === 200 });
    return;
  }

  // invalidation phase: warm -> admin POST mutation -> immediate post-invalidation miss -> warm again -> cleanup DELETE
  const jar = http.cookieJar();
  jar.clear(BASE_URL);

  http.get(`${BASE_URL}/api/properties/stats`, { timeout: REQUEST_TIMEOUT });
  const warmBefore = http.get(`${BASE_URL}/api/properties/stats`, {
    timeout: REQUEST_TIMEOUT,
    tags: { cache_phase: 'pre_invalidation_warm' },
  });
  recordResponseMetrics(warmBefore, [200]);

  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD }),
    {
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      timeout: REQUEST_TIMEOUT,
    }
  );
  recordResponseMetrics(loginRes, [200]);
  const csrf = loginRes.json('csrfToken');

  const createRes = http.post(
    `${BASE_URL}/api/properties`,
    JSON.stringify({
      title: `[LOADTEST-TEMP] Cache Probe ${Date.now()}`,
      description: 'Temporary synthetic property created to verify cache invalidation latency and consistency.',
      price: 750000,
      propertyType: 'House',
      listingType: 'Buy',
      location: 'Austin, TX',
      bedrooms: 3,
      bathrooms: 2,
      areaSqFt: 1950,
      imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      availabilityStatus: 'Available',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        Origin: ORIGIN,
        'X-CSRF-Token': csrf,
      },
      timeout: REQUEST_TIMEOUT,
    }
  );
  recordResponseMetrics(createRes, [201]);
  const createdId = createRes.json('property._id');
  const beforeTotal = warmBefore.json('stats.totalProperties');

  const postInvalidationMiss = http.get(`${BASE_URL}/api/properties/stats`, {
    timeout: REQUEST_TIMEOUT,
    tags: { cache_phase: 'post_invalidation_cold' },
  });
  recordResponseMetrics(postInvalidationMiss, [200]);
  const afterTotal = postInvalidationMiss.json('stats.totalProperties');

  const postInvalidationWarm = http.get(`${BASE_URL}/api/properties/stats`, {
    timeout: REQUEST_TIMEOUT,
    tags: { cache_phase: 'post_invalidation_warm' },
  });
  recordResponseMetrics(postInvalidationWarm, [200]);

  check(postInvalidationMiss, {
    'cache invalidated on create (totalProperties incremented)': () =>
      typeof beforeTotal === 'number' && afterTotal === beforeTotal + 1,
  });

  if (createdId) {
    const delRes = http.del(`${BASE_URL}/api/properties/${createdId}`, null, {
      headers: { Origin: ORIGIN, 'X-CSRF-Token': csrf },
      timeout: REQUEST_TIMEOUT,
    });
    recordResponseMetrics(delRes, [200]);
  }

  http.post(`${BASE_URL}/api/auth/logout`, null, {
    headers: { Origin: ORIGIN, 'X-CSRF-Token': csrf },
    timeout: REQUEST_TIMEOUT,
  });
}
