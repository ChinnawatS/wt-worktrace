export interface TaskAssignee {
  user_id: number;
  name: string | null;
  email: string;
}

export interface Task {
  task_id: string;
  is_active: boolean;
  created_by: number | null;
  updated_by: number | null;
  can_edit: boolean;
  assignees: TaskAssignee[];
  project_id: string;
  project_name: string;
  phase: string | null;
  task_code: string | null;
  start_date: string | null;
  end_date: string | null;
  category: string | null;
  title: string;
  description: string | null;
  status: string | null;
  percent_complete: number;
  mandays: number | null;
  note: string | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type TaskInput = Partial<Omit<Task,
  'task_id' | 'is_active' | 'created_by' | 'updated_by' | 'can_edit' |
  'assignees' | 'created_at' | 'updated_at' | 'project_name'
>> & {
  project_id: string;
  title: string;
  assignee_ids?: number[];
};

export interface AuthUser {
  id: number;
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

export type UserRole = 'user' | 'admin';
export interface SessionUser extends AuthUser {
  role: UserRole;
}
