import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

function readCookie(name) {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let pendingCsrfRequest = null;

async function ensureCsrfToken() {
  const existing = readCookie('csrf_token');
  if (existing) {
    return existing;
  }
  if (!pendingCsrfRequest) {
    pendingCsrfRequest = axios
      .get(`${API_BASE_URL}/auth/csrf`, { withCredentials: true })
      .then((res) => res?.data?.data?.csrfToken || readCookie('csrf_token'))
      .catch(() => null)
      .finally(() => {
        pendingCsrfRequest = null;
      });
  }
  return pendingCsrfRequest;
}

apiClient.interceptors.request.use(async (config) => {
  const token = localStorage.getItem('bugtrack_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const method = (config.method || 'get').toLowerCase();
  const url = config.url || '';
  if (MUTATING_METHODS.has(method) && !url.includes('/auth/csrf')) {
    const csrfToken = readCookie('csrf_token') || (await ensureCsrfToken());
    if (csrfToken) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuthAttempt && localStorage.getItem('bugtrack_token')) {
      localStorage.removeItem('bugtrack_token');
      window.dispatchEvent(new Event('bugtrack:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}
