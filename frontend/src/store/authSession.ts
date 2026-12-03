export function getToken(): string | null {
  return localStorage.getItem('wt_token');
}

export function setToken(token: string): void {
  localStorage.setItem('wt_token', token);
}

export function getViewedUserId(): number | null {
  const value = Number(sessionStorage.getItem('wt_view_as_user'));
  return Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : null;
}

export function setViewedUserId(userId: number | null): void {
  if (userId === null) sessionStorage.removeItem('wt_view_as_user');
  else sessionStorage.setItem('wt_view_as_user', String(userId));
}

export function clearSession(): void {
  localStorage.removeItem('wt_token');
  localStorage.removeItem('wt_user');
  setViewedUserId(null);
}
