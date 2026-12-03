export interface Task {
  id: number;
  project: string;
  phase: string | null;
  task_id: string | null;
  start_date: string | null;
  end_date: string | null;
  category: string | null;
  title: string;
  description: string | null;
  assigned_to: string | null;
  status: string | null;
  percent_complete: number;
  mandays: number | null;
  note: string | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type TaskInput = Partial<Task> & { title: string };

export interface AuthUser {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}
