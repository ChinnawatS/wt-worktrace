export interface Task {
  task_id: string;
  is_active: boolean;
  can_edit: boolean;
  assignees: TaskAssignee[];
  created_by: number | null;
  updated_by: number | null;
  project_id: string;
  project_name: string;
  phase: string | null;
  task_code: string | null;
  start_date: string | null;
  end_date: string | null;
  category: string;
  title: string;
  description: string | null;
  status: string;
  percent_complete: number;
  mandays: number | null;
  note: string | null;
  sort_order?: number;
}

export interface TaskAssignee {
  user_id: number;
  name: string | null;
  email: string;
}

export interface ProjectMember {
  user_id: number;
  name: string | null;
  email: string;
  role: string;
}

export interface TaskForm {
  task_id?: string;
  project_id: string;
  phase: string;
  task_code: string;
  start_date: string;
  end_date: string;
  category: string;
  title: string;
  description: string;
  assignee_ids: number[];
  status: string;
  mandays: number | string;
  note: string;
}

export type TaskInput = Partial<Omit<Task,
  'task_id' | 'is_active' | 'created_by' | 'updated_by' | 'can_edit' | 'assignees' | 'project_name'
>> & {
  project_id: string;
  title: string;
  assignee_ids?: number[];
};

export interface Project {
  project_id: string;
  project_name: string;
}

export interface User {
  id: number;
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

export type UserRole = 'user' | 'admin';
export interface SessionUser extends User {
  role: UserRole;
}
