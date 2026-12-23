import axios from 'axios';

const API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:5000/api';
const CSRF_COOKIE_NAME = import.meta.env?.VITE_CSRF_COOKIE_NAME || 'ed_csrf';
const STATE_CHANGING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

let csrfTokenMemory = null;
let csrfPromise = null;
let refreshPromise = null;

export const setCsrfToken = (token) => {
  if (typeof token === 'string' && token) {
    csrfTokenMemory = token;
  }
};

export const clearCsrfToken = () => {
  csrfTokenMemory = null;
};

const readCookie = (name) => {
  if (typeof document === 'undefined') return null;
  const prefix = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
};

export const getStoredCsrfToken = () => {
  return readCookie(CSRF_COOKIE_NAME) || csrfTokenMemory;
};

const rawClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

export const ensureCsrfToken = async () => {
  const existing = getStoredCsrfToken();
  if (existing) return existing;

  if (!csrfPromise) {
    csrfPromise = rawClient
      .get('/auth/csrf')
      .then(({ data }) => {
        if (data?.csrfToken) {
          setCsrfToken(data.csrfToken);
        }
        return getStoredCsrfToken();
      })
      .finally(() => {
        csrfPromise = null;
      });
  }

  return csrfPromise;
};

const refreshSession = async () => {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const csrfToken = await ensureCsrfToken();
      const { data } = await rawClient.post(
        '/auth/refresh',
        {},
        {
          headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
        }
      );
      if (data?.csrfToken) {
        setCsrfToken(data.csrfToken);
      }
      return data;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use(
  async (config) => {
    const method = (config.method || 'get').toLowerCase();
    if (STATE_CHANGING_METHODS.has(method)) {
      const csrfToken = await ensureCsrfToken();
      if (csrfToken) {
        config.headers['X-CSRF-Token'] = csrfToken;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/csrf',
];

api.interceptors.response.use(
  (response) => {
    if (response.data?.csrfToken) {
      setCsrfToken(response.data.csrfToken);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || '';

    const shouldSkipRefresh = AUTH_SKIP_REFRESH_PATHS.some((path) => requestUrl.includes(path));

    if (status === 401 && originalRequest && !originalRequest._retry && !shouldSkipRefresh) {
      originalRequest._retry = true;
      try {
        await refreshSession();
        return api(originalRequest);
      } catch (refreshError) {
        window.dispatchEvent(new CustomEvent('estatedesk:auth-expired'));
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export const isCanceledError = (error) => {
  return (
    axios.isCancel(error) ||
    error?.code === 'ERR_CANCELED' ||
    error?.name === 'AbortError' ||
    error?.name === 'CanceledError'
  );
};

export const extractErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  return error?.response?.data?.message || error?.message || fallback;
};

export const extractFieldErrors = (error) => {
  return error?.response?.data?.errors || {};
};

export default api;
