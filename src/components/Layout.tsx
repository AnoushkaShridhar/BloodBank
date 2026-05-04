import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import NavRail from './NavRail';
import TopBar from './TopBar';
import { useAuth } from '@/context/AuthContext';

const Layout: React.FC = () => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-void">
      <NavRail />
      <div className="ml-20 min-h-screen flex flex-col">
        <TopBar />
        <main className="flex-1 px-6 pb-8">
          <div style={{ perspective: 1000 }}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
