import { request } from './client.js';

export const authApi = {
  loginGoogle: (credential) =>
    request('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
};
