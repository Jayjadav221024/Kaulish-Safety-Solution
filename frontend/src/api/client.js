import axios from 'axios';

export const TOKEN_KEY = 'kualish_token';

/**
 * API base URL. Accepts "/api", "https://backend.onrender.com" or "https://backend.onrender.com/api/"
 * and always ends up as ".../api" (all backend routes live under /api).
 */
function resolveBaseURL() {
  const raw = (import.meta.env.VITE_API_URL || '/api').trim().replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const api = axios.create({
  baseURL: resolveBaseURL(),
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

/** Fetches the generated PDF as a Blob (auth header required, so no plain <a href>). */
export async function fetchPdf(id) {
  const res = await api.get(`/invoices/${id}/pdf`, { responseType: 'blob' });
  return res.data;
}

export async function downloadPdf(doc) {
  const blob = await fetchPdf(doc._id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const label = doc.type === 'quotation' ? 'Quotation' : 'Invoice';
  a.href = url;
  a.download = `${label}_${doc.number.replace(/[^\w-]+/g, '-')}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function openPdf(id) {
  const tab = window.open('', '_blank');
  const blob = await fetchPdf(id);
  const url = URL.createObjectURL(blob);
  if (tab) tab.location.href = url;
  else window.location.href = url;
}

export default api;
