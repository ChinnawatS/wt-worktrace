import { request, qs } from './client';
import type { Task } from '../types';

export const tasksApi = {
  list: (params: Record<string, string | undefined> = {}) => request<Task[]>('/tasks' + qs(params)),
  create: (body: Partial<Task>) => request<Task>('/tasks', { method: 'POST', body: JSON.stringify(body) }),
  update: (id: number, body: Partial<Task>) => request<Task>(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id: number) => request<null>(`/tasks/${id}`, { method: 'DELETE' }),
  addToCalendar: (id: number) => request<{ id: string; htmlLink: string }>(`/tasks/${id}/calendar`, { method: 'POST' }),
};
