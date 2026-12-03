const BASE = '/api';

export function getToken() {
  try { return localStorage.getItem('wt_token'); } catch { return null; }
}
export function setToken(t) {
  try { t ? localStorage.setItem('wt_token', t) : localStorage.removeItem('wt_token'); } catch {}
}

export async function request(path, opts = {}) {
  const token = getToken();
  const res = await fetch(BASE + path, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...opts,
  });
  if (res.status === 401) { setToken(null); location.reload(); return; }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.status === 204 ? null : res.json();
}

export const qs = (params = {}) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return s ? '?' + s : '';
};
