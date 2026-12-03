const BASE = '/api';

export function getToken(): string | null {
  try { return localStorage.getItem('wt_token'); } catch { return null; }
}
export function setToken(t: string | null) {
  try { t ? localStorage.setItem('wt_token', t) : localStorage.removeItem('wt_token'); } catch { /* ignore */ }
}

export async function request<T = unknown>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(BASE + path, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...opts,
  });
  if (res.status === 401) { setToken(null); location.reload(); return undefined as T; }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || res.statusText);
  }
  return (res.status === 204 ? null : await res.json()) as T;
}

export const qs = (params: Record<string, string | undefined> = {}): string => {
  const entries = Object.entries(params).filter(([, v]) => v) as [string, string][];
  const s = new URLSearchParams(entries).toString();
  return s ? '?' + s : '';
};
