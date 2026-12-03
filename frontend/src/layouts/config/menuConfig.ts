import type { IconName } from '../../components/common/Icon';

export interface MenuItem {
  to: string;
  labelKey: string;
  icon: IconName;
  admin?: boolean;
}

// เมนู sidebar — เพิ่มหน้าใหม่ที่นี่ (1 รายการ = 1 feature page)
export const menu: MenuItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: 'dashboard' },
  { to: '/tasks', labelKey: 'nav.tasks', icon: 'tasks' },
  { to: '/teams', labelKey: 'nav.my_teams', icon: 'team' },
  { to: '/settings/profile', labelKey: 'nav.profile', icon: 'profile' },
  { to: '/users/manage', labelKey: 'nav.user_management', icon: 'profile', admin: true },
];
