import { Routes, Route, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './store/authStore';
import AppLayout from './layouts/AppLayout';
import LoginPage from './features/auth/pages/LoginPage';
import AuthCallbackPage from './features/auth/pages/AuthCallbackPage';
import DashboardPage from './features/dashboard/pages/DashboardPage';
import TasksPage from './features/tasks/pages/TasksPage';
import ProfilePage from './features/profile/ProfilePage';
import MyTeamsPage from './features/teams/MyTeamsPage';
import UserManagementPage from './features/teams/UserManagementPage';

export default function App() {
  const { t } = useTranslation();
  const { authed, canManage, checking, sessionFailed, user } = useAuth();

  if (checking || sessionFailed) {
    return (
      <div className="login"><div className="login-card">
        <p role={sessionFailed ? 'alert' : 'status'}>{t(sessionFailed ? 'roles.session_error' : 'teams.loading')}</p>
        {sessionFailed && <button onClick={() => window.location.reload()}>{t('roles.retry')}</button>}
      </div></div>
    );
  }

  if (!authed) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppLayout key={user?.id} />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/teams" element={<MyTeamsPage />} />
        {canManage && <Route path="/teams/manage" element={<Navigate to="/users/manage" replace />} />}
        {canManage && <Route path="/users/manage" element={<UserManagementPage />} />}
        <Route path="/settings/profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
