import { check, sleep } from 'k6';
import http from 'k6/http';
import {
  BASE_URL,
  ORIGIN,
  REQUEST_TIMEOUT,
  buildOptions,
  getTestUserCredentials,
  recordResponseMetrics,
} from './lib/config.js';

export const options = buildOptions({
  // Auth includes intentional bcrypt cost (~60-120ms/op under single-process contention)
  http_req_duration: ['p(95)<1000'],
});

export default function () {
  const jar = http.cookieJar();
  jar.clear(BASE_URL);

  const creds = getTestUserCredentials(__VU);

  // 1. Fetch CSRF token
  const csrfRes = http.get(`${BASE_URL}/api/auth/csrf`, {
    headers: { Origin: ORIGIN },
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'auth_csrf' },
  });
  recordResponseMetrics(csrfRes, [200]);
  const csrfToken = csrfRes.json('csrfToken');
  check(csrfRes, {
    'csrf status 200': (r) => r.status === 200,
    'csrf token present': () => typeof csrfToken === 'string' && csrfToken.length >= 32,
  });

  if (!csrfToken) {
    sleep(0.2);
    return;
  }

  // 2. Login
  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: creds.email, password: creds.password }),
    {
      headers: {
        'Content-Type': 'application/json',
        Origin: ORIGIN,
      },
      timeout: REQUEST_TIMEOUT,
      tags: { endpoint: 'auth_login' },
    }
  );
  recordResponseMetrics(loginRes, [200]);
  const loginCsrf = loginRes.json('csrfToken') || csrfToken;
  const loginOk = check(loginRes, {
    'login status 200': (r) => r.status === 200,
    'access cookie set': (r) => Boolean(r.cookies?.ed_access?.length),
  });

  if (!loginOk) {
    sleep(0.2);
    return;
  }

  // 3. Authenticated profile check
  const meRes = http.get(`${BASE_URL}/api/auth/me`, {
    headers: { Origin: ORIGIN },
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'auth_me' },
  });
  recordResponseMetrics(meRes, [200]);
  check(meRes, {
    'me status 200': (r) => r.status === 200,
    'me matches email': (r) => r.json('user.email') === creds.email,
  });

  // 4. Refresh token rotation
  const refreshRes = http.post(`${BASE_URL}/api/auth/refresh`, null, {
    headers: {
      Origin: ORIGIN,
      'X-CSRF-Token': loginCsrf,
    },
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'auth_refresh' },
  });
  recordResponseMetrics(refreshRes, [200]);
  const rotatedCsrf = refreshRes.json('csrfToken') || loginCsrf;
  check(refreshRes, {
    'refresh status 200': (r) => r.status === 200,
  });

  // 5. Logout & session revocation (prevents test session accumulation)
  const logoutRes = http.post(`${BASE_URL}/api/auth/logout`, null, {
    headers: {
      Origin: ORIGIN,
      'X-CSRF-Token': rotatedCsrf,
    },
    timeout: REQUEST_TIMEOUT,
    tags: { endpoint: 'auth_logout' },
  });
  recordResponseMetrics(logoutRes, [200]);
  check(logoutRes, {
    'logout status 200': (r) => r.status === 200,
  });

  sleep(Number(__ENV.SLEEP_SEC || 0.25));
}
