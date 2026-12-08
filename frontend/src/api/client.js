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

/* ---------- in-memory GET cache (stale-while-revalidate) ----------
 * Pages read peek(url, params) to show the last data instantly, then refresh in the background.
 * Any successful POST/PUT/DELETE clears the cache so nothing stale survives an edit. */
const STORE_KEY = 'kualish_cache_v1';
// Lists that are worth remembering between visits (shown instantly next time, then refreshed).
const PERSIST = /^\/(dashboard|company|auth\/me|customers|products|users|invoices)\?/;
const cache = new Map(
  (() => {
    try {
      return localStorage.getItem(TOKEN_KEY) ? JSON.parse(localStorage.getItem(STORE_KEY) || '[]') : [];
    } catch {
      return [];
    }
  })()
);
let saveTimer;
const persist = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const keep = [...cache].filter(([k]) => PERSIST.test(k)).slice(-40);
      localStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch {
      /* storage full or blocked: ignore, memory cache still works */
    }
  }, 300);
};
const cacheKey = (url, params) =>
  url + '?' + JSON.stringify(Object.keys(params || {}).sort().map((k) => [k, params[k] ?? '']));
export const peek = (url, params) => cache.get(cacheKey(url, params));
export const clearCache = () => {
  cache.clear();
  localStorage.removeItem(STORE_KEY);
};

/** GET that shares one request when several parts of the app ask for the same thing at once. */
const inflight = new Map();
export function getShared(url, params, config = {}) {
  const key = cacheKey(url, params);
  if (!inflight.has(key)) {
    inflight.set(key, api.get(url, { params, ...config }).finally(() => inflight.delete(key)));
  }
  return inflight.get(key);
}

/** Fire-and-forget: load data into the cache before the user opens the page. */
export function prefetch(url, params) {
  if (cache.has(cacheKey(url, params))) return;
  getShared(url, params).catch(() => {});
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => {
    const method = (res.config.method || 'get').toLowerCase();
    if (method === 'get' && res.config.responseType !== 'blob') {
      cache.set(cacheKey(res.config.url, res.config.params), res.data);
      persist();
    } else if (method !== 'get') {
      // something changed: forget cached lists, but keep who is logged in
      for (const k of [...cache.keys()]) if (!/^\/(auth\/me|company)\?/.test(k)) cache.delete(k);
      persist();
    }
    return res;
  },
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      clearCache();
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
