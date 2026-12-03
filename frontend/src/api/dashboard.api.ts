import { request } from './client';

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
  get: () => request<DashboardData>('/dashboard'),
};
