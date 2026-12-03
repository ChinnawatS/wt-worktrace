export interface Task {
  id: number;
  project: string;
  phase: string | null;
  task_id: string | null;
  start_date: string | null;
  end_date: string | null;
  category: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  status: string;
  percent_complete: number;
  mandays: number | null;
  note: string | null;
  sort_order?: number;
}

export interface TaskForm {
  id?: number;
  project: string;
  phase: string;
  task_id: string;
  start_date: string;
  end_date: string;
  category: string;
  title: string;
  description: string;
  assigned_to: string;
  status: string;
  mandays: number | string;
  note: string;
}

export interface User {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}
