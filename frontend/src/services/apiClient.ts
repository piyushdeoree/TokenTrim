import axios from 'axios';
export const apiClient = axios.create({ baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000', timeout: 30000 });
apiClient.interceptors.request.use((c) => {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (t && !c.headers.Authorization) c.headers.Authorization = `Bearer ${t}`;
  return c;
});
apiClient.interceptors.response.use((r) => r, (e) => {
  const requestUrl = axios.isAxiosError(e) ? e.config?.url ?? '' : '';
  const isAuthRequest = requestUrl.startsWith('/auth/');
  if (axios.isAxiosError(e) && e.response?.status === 401 && !isAuthRequest
      && typeof window !== 'undefined' && window.location.pathname !== '/login') {
    localStorage.removeItem('token'); window.location.href = '/login';
  }
  return Promise.reject(e);
});
export const toMessage = (e: unknown, fallback = 'Unable to analyze prompt. Please try again.') => {
  if (axios.isAxiosError(e)) {
    const payload = e.response?.data as { detail?: unknown; error?: { message?: unknown } } | undefined;
    if (typeof payload?.error?.message === 'string') return payload.error.message;
    if (typeof payload?.detail === 'string') return payload.detail;
    if (e.message) return e.message;
  }
  return fallback;
};
