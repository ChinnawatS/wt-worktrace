import { request, qs } from './client';
import type { Project, ProjectMember, Task, TaskInput } from '../types';

export const tasksApi = {
  list: (params: Record<string, string | undefined> = {}) => request<Task[]>('/tasks' + qs(params)),
  create: (body: TaskInput) => request<Task>('/tasks', { method: 'POST', body: JSON.stringify(body) }),
  update: (taskId: string, body: TaskInput) => request<Task>(`/tasks/${encodeURIComponent(taskId)}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (taskId: string) => request<null>(`/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' }),
  addToCalendar: (taskId: string) => request<{ id: string; htmlLink: string }>(`/tasks/${encodeURIComponent(taskId)}/calendar`, { method: 'POST' }),
};

export const projectsApi = {
  list: () => request<Project[]>('/projects'),
  members: (projectId: string) => request<ProjectMember[]>(`/projects/${encodeURIComponent(projectId)}/members`),
};
