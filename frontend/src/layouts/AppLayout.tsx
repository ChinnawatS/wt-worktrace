import { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Icon from '../components/common/Icon';
import BackdropDialog from '../components/common/BackdropDialog';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import { useAuth } from '../store/authStore';

const mobileLayout = '(max-width: 760px)';

export default function AppLayout() {
  const { t } = useTranslation();
  const { user, viewingAs } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('wt_sidebar_collapsed') === 'true');
  const [narrow, setNarrow] = useState(() => window.matchMedia(mobileLayout).matches);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const viewport = window.matchMedia(mobileLayout);
    function updateViewport(event: MediaQueryListEvent) {
      setNarrow(event.matches);
      setDrawerOpen(false);
    }
    viewport.addEventListener('change', updateViewport);
    return () => viewport.removeEventListener('change', updateViewport);
  }, []);

  function closeDrawer() {
    drawer.current?.close();
    setDrawerOpen(false);
  }

  function toggleSidebar() {
    if (narrow) {
      if (drawer.current?.open) {
        closeDrawer();
      } else {
        drawer.current?.showModal();
        setDrawerOpen(true);
      }
      return;
    }

    localStorage.setItem('wt_sidebar_collapsed', String(!collapsed));
    setCollapsed(!collapsed);
  }

  return (
    <div className={!narrow && collapsed ? 'layout is-collapsed' : 'layout'}>
      {narrow ? (
        <BackdropDialog className="sidebar-drawer" id="workspace-drawer" ref={drawer}
                        aria-label={t('workspace_navigation')} onClose={() => setDrawerOpen(false)}>
          <Sidebar collapsed={false} onNavigate={closeDrawer} closeButton={
            <button type="button" className="drawer-close" aria-label={t('drawer_close')} onClick={closeDrawer}>
              <Icon name="close" />
            </button>
          } />
        </BackdropDialog>
      ) : <Sidebar collapsed={collapsed} />}
      <div className="content">
        <Header sidebarExpanded={narrow ? drawerOpen : !collapsed} drawerMode={narrow} onToggleSidebar={toggleSidebar} />
        {viewingAs && <div className="view-as-banner" role="status">
          {t('roles.viewing', { name: user?.name || user?.email })}
        </div>}
        <main className="page workspace-panel">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
