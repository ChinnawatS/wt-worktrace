import { Outlet } from 'react-router-dom';
import Sidebar from './components/Sidebar.jsx';
import Header from './components/Header.jsx';

export default function AppLayout() {
  return (
    <div className="layout">
      <Sidebar />
      <div className="content">
        <Header />
        <main className="page"><Outlet /></main>
      </div>
    </div>
  );
}
