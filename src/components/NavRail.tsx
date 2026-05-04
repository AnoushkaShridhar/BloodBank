import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Droplets,
  Users,
  HeartPulse,
  Building2,
  Hospital,
  Calendar,
  BarChart3,
  Bell,
  LogOut,
  Shield,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/inventory', icon: Droplets, label: 'Inventory' },
  { path: '/donors', icon: Users, label: 'Donors' },
  { path: '/requests', icon: HeartPulse, label: 'Requests' },
  { path: '/bloodbanks', icon: Building2, label: 'Blood Banks' },
  { path: '/hospitals', icon: Hospital, label: 'Hospitals' },
  { path: '/camps', icon: Calendar, label: 'Camps' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/notifications', icon: Bell, label: 'Alerts' },
];

const NavRail: React.FC = () => {
  const location = useLocation();
  const { logout, user } = useAuth();

  return (
    <motion.nav
      initial={{ x: -80, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="fixed left-0 top-0 h-screen w-20 bg-[rgba(10,10,12,0.9)] backdrop-blur-2xl border-r border-[rgba(255,255,255,0.06)] z-50 flex flex-col items-center py-6"
    >
      {/* Logo */}
      <Link to="/" className="mb-10">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-crimson to-crimson-deep flex items-center justify-center">
          <Droplets className="w-5 h-5 text-white" />
        </div>
      </Link>

      {/* Nav Items */}
      <div className="flex-1 flex flex-col items-center gap-2">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              className="relative w-12 h-12 flex items-center justify-center rounded-xl transition-all duration-200 group"
            >
              <Icon
                className={`w-5 h-5 transition-all duration-200 ${
                  isActive
                    ? 'text-white'
                    : 'text-[#A0A0A8] group-hover:text-white group-hover:scale-110'
                }`}
              />
              {isActive && (
                <motion.div
                  layoutId="nav-indicator"
                  className="absolute -bottom-0.5 w-1.5 h-1.5 rounded-full bg-crimson"
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                />
              )}
              {/* Tooltip */}
              <div className="absolute left-14 px-3 py-1.5 bg-[rgba(30,30,35,0.95)] border border-[rgba(255,255,255,0.1)] rounded-lg text-xs text-white opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50">
                {item.label}
              </div>
            </Link>
          );
        })}
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-col items-center gap-2">
        {user?.role === 'admin' && (
          <div className="w-8 h-8 rounded-lg bg-crimson/20 flex items-center justify-center">
            <Shield className="w-4 h-4 text-crimson" />
          </div>
        )}
        <button
          onClick={logout}
          className="w-12 h-12 flex items-center justify-center rounded-xl text-[#A0A0A8] hover:text-white hover:bg-white/5 transition-all"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>
    </motion.nav>
  );
};

export default NavRail;
