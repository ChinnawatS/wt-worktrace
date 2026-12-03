import axios from 'axios';
import { clearSession, getToken, getViewedUserId } from '../store/authSession';
import type { Project, ProjectMember, SessionUser, Task, TaskInput, UserRole } from '../types';

const viewAsHeader = 'X-View-As-User';

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL?.trim() || '/api',
  allowAbsoluteUrls: false,
  headers: { Accept: 'application/json' },
});

axiosClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  const viewedUserId = getViewedUserId();
  if (viewedUserId && !config.headers.has(viewAsHeader)) config.headers.set(viewAsHeader, String(viewedUserId));
  return config;
});

axiosClient.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    const token = getToken();
    if (error.response?.status === 401 && token &&
        error.config?.headers.get('Authorization') === `Bearer ${token}`) {
      clearSession();
      window.location.replace(`${import.meta.env.BASE_URL}login`);
    }
    const message = error.response?.data?.error;
    if (typeof message === 'string' && message) error.message = message;
  }
  return Promise.reject(error);
});

export function apiUrl(path: string): string {
  return axiosClient.getUri({ url: path });
}

export interface AuthSession {
  user: SessionUser;
  actor: SessionUser;
}

export const authApi = {
  session: (viewedUserId: number | null) => axiosClient
    .get<AuthSession>('/auth/session', { headers: { [viewAsHeader]: viewedUserId === null ? false : String(viewedUserId) } })
    .then(({ data }) => data),
};

export const apiClient = {
  get<T>(path: string, params?: Record<string, string | undefined>): Promise<T> {
    return axiosClient.get<T>(path, { params }).then(({ data }) => data);
  },
  post<T>(path: string, body?: unknown): Promise<T> {
    return axiosClient.post<T>(path, body).then(({ data }) => data);
  },
  put<T>(path: string, body: unknown): Promise<T> {
    return axiosClient.put<T>(path, body).then(({ data }) => data);
  },
  delete(path: string): Promise<void> {
    return axiosClient.delete(path).then(() => undefined);
  },
};

export interface ProjectRow {
  project_id: string; project_name: string; total: number; complete: number; in_process: number;
  not_started: number; pending: number; canceled: number; mandays: number;
}
export interface DashboardData {
  totals: { total: number; complete: number; mandays: number };
  byStatus: { status: string; cnt: number }[];
  byProject: ProjectRow[];
}

export const dashboardApi = {
  get: () => apiClient.get<DashboardData>('/dashboard'),
};

export const tasksApi = {
  list: (params: Record<string, string | undefined> = {}) => apiClient.get<Task[]>('/tasks', params),
  create: (body: TaskInput) => apiClient.post<Task>('/tasks', body),
  update: (taskId: string, body: TaskInput) => apiClient.put<Task>(`/tasks/${encodeURIComponent(taskId)}`, body),
  remove: (taskId: string) => apiClient.delete(`/tasks/${encodeURIComponent(taskId)}`),
  addToCalendar: (taskId: string) => apiClient.post<{ id: string; htmlLink: string }>(`/tasks/${encodeURIComponent(taskId)}/calendar`),
};

export const projectsApi = {
  list: () => apiClient.get<Project[]>('/projects'),
  members: (projectId: string) => apiClient.get<ProjectMember[]>(`/projects/${encodeURIComponent(projectId)}/members`),
};

export interface TeamPerson {
  id: number;
  name: string | null;
  email: string;
}

export interface Team {
  team_id: string;
  name: string;
  description: string | null;
  leader_id: number;
  leader_name: string | null;
  can_view_roster: boolean;
  members: TeamPerson[];
}

export interface TeamUser extends TeamPerson {
  picture: string | null;
  has_team: boolean;
  leads_team: boolean;
  email_verified: boolean;
  created_at: string;
  member_team_name: string | null;
  led_team_name: string | null;
  role: UserRole;
}

export interface TeamManagementData {
  teams: Team[];
  users: TeamUser[];
}

export interface UserHierarchyInput {
  name: string;
  description: string;
  reports_to_id: number | null;
  member_ids: number[];
}

export const teamsApi = {
  mine: () => apiClient.get<Team[]>('/teams/mine'),
  memberTasks: (userId: number) => apiClient.get<Task[]>(`/teams/mine/members/${userId}/tasks`),
  manage: () => apiClient.get<TeamManagementData>('/teams/manage'),
  saveHierarchy: (userId: number, body: UserHierarchyInput) =>
    apiClient.put<void>(`/teams/manage/users/${userId}/hierarchy`, body),
  archive: (teamId: string) => apiClient.delete(`/teams/manage/${encodeURIComponent(teamId)}`),
};

export const usersApi = {
  list: () => apiClient.get<TeamUser[]>('/teams/manage/users'),
  updateRole: (id: number, role: UserRole) =>
    axiosClient.patch(`/teams/manage/users/${id}/role`, { role }).then(() => undefined),
};
