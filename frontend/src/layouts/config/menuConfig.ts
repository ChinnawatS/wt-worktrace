export interface MenuItem {
  to: string;
  labelKey: string;
  icon: string;
}

// เมนู sidebar — เพิ่มหน้าใหม่ที่นี่ (1 รายการ = 1 feature page)
export const menu: MenuItem[] = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: '📊' },
  { to: '/tasks', labelKey: 'nav.tasks', icon: '📋' },
];
