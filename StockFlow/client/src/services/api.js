import axios from 'axios';

// Read backend URL from environment variables
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/**
 * Reusable Axios Client configured for StockFlow
 */
export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Enables HttpOnly cookies (refresh tokens & session)
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Helper to extract cookie value by name
const getCookie = (name) => {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop().split(';').shift();
  return null;
};

// 1. Request Interceptor: Attach Access Token and Anti-CSRF Token
api.interceptors.request.use(
  (config) => {
    // Attach JWT Access Token from localStorage if present
    const token = localStorage.getItem('stockflow_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Attach active business tenant ID if stored
    const activeBusinessId = localStorage.getItem('stockflow_active_business_id');
    if (activeBusinessId) {
      config.headers['x-business-id'] = activeBusinessId;
    }

    // Double-submit Anti-CSRF token attachment for mutating requests
    const xsrfToken = getCookie('XSRF-TOKEN');
    if (xsrfToken) {
      config.headers['x-xsrf-token'] = xsrfToken;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// 2. Response Interceptor: Handle Token Refresh & Unified Error Extraction
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => {
    // Return standard response data envelope
    return response.data;
  },
  async (error) => {
    const originalRequest = error.config;

    // If 401 Unauthorized occurs and it's not already a refresh request
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url.includes('/auth/refresh')) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshResponse = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          {
            withCredentials: true,
            headers: {
              'x-xsrf-token': getCookie('XSRF-TOKEN') || '',
            },
          }
        );

        const newAccessToken = refreshResponse.data?.data?.accessToken;
        if (newAccessToken) {
          localStorage.setItem('stockflow_access_token', newAccessToken);
          api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`;
          processQueue(null, newAccessToken);
          return api(originalRequest);
        }
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        localStorage.removeItem('stockflow_access_token');
        localStorage.removeItem('stockflow_active_business_id');
        // Do not force redirect if already on login page
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login';
        }
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

/**
 * Extracts a human-readable error message from an API error response
 */
export const getApiErrorMessage = (error) => {
  if (error.response?.data?.message) {
    if (error.response.data.errors && error.response.data.errors.length > 0) {
      return `${error.response.data.message}: ${error.response.data.errors.map((e) => e.message || e.issue).join(', ')}`;
    }
    return error.response.data.message;
  }
  if (error.message) {
    return error.message;
  }
  return 'An unexpected network error occurred';
};
