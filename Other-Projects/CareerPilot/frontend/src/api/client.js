import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("careerpilot_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const message =
      error.response?.data?.message ||
      error.message ||
      "An unexpected error occurred";
    const details = error.response?.data?.details || null;
    const normalizedError = new Error(message);
    normalizedError.status = status;
    normalizedError.details = details;
    return Promise.reject(normalizedError);
  }
);

export default api;
