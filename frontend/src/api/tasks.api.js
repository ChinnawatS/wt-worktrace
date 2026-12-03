import { request, qs } from './client.js';

export const tasksApi = {
  list: (params = {}) => request('/tasks' + qs(params)),
  create: (body) => request('/tasks', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) => request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
};
