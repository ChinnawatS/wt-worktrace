const BASE = '/api';

export function getToken() {
  try { return localStorage.getItem('wt_token'); } catch { return null; }
}
export function setToken(t) {
  try { t ? localStorage.setItem('wt_token', t) : localStorage.removeItem('wt_token'); } catch {}
}

async function j(url, opts = {}) {
  const token = getToken();
  const res = await fetch(url, {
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

export const api = {
  loginGoogle: (credential) =>
    j(`${BASE}/auth/google`, { method: 'POST', body: JSON.stringify({ credential }) }),
  listTasks: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return j(`${BASE}/tasks${qs ? '?' + qs : ''}`);
  },
  createTask: (body) => j(`${BASE}/tasks`, { method: 'POST', body: JSON.stringify(body) }),
  updateTask: (id, body) => j(`${BASE}/tasks/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTask: (id) => j(`${BASE}/tasks/${id}`, { method: 'DELETE' }),
  dashboard: () => j(`${BASE}/dashboard`),
};
