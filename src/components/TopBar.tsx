import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, Bell, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const TopBar: React.FC = () => {
  const { user } = useAuth();
  const [searchFocused, setSearchFocused] = useState(false);

  const roleLabels: Record<string, string> = {
    admin: 'Administrator',
    blood_bank_staff: 'Blood Bank Staff',
    hospital_staff: 'Hospital Staff',
    donor: 'Donor',
    patient: 'Patient',
  };

  const roleColors: Record<string, string> = {
    admin: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    blood_bank_staff: 'bg-crimson/20 text-crimson border-crimson/30',
    hospital_staff: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    donor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    patient: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  };

  return (
    <motion.header
      initial={{ y: -60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut', delay: 0.2 }}
      className="sticky top-0 z-40 mx-6 mt-4 mb-6"
    >
      <div className="glass-card px-6 py-3 flex items-center justify-between">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${searchFocused ? 'text-crimson' : 'text-[#A0A0A8]'}`} />
          <input
            type="text"
            placeholder="Search donors, requests, blood banks..."
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            className={`w-full pl-10 pr-4 py-2.5 bg-white/5 border rounded-xl text-sm text-white placeholder-[#A0A0A8] outline-none transition-all duration-300 ${
              searchFocused
                ? 'border-crimson/50 shadow-glow'
                : 'border-white/10 hover:border-white/20'
            }`}
          />
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-4">
          {/* Notifications */}
          <Link
            to="/notifications"
            className="relative w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-[#A0A0A8] hover:text-white hover:bg-white/10 transition-all"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-crimson rounded-full text-[10px] text-white flex items-center justify-center font-medium">
              3
            </span>
          </Link>

          {/* Role Badge */}
          {user && (
            <div className="flex items-center gap-3">
              <span
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  roleColors[user.role] || 'bg-white/10 text-white border-white/10'
                }`}
              >
                {roleLabels[user.role] || user.role}
              </span>
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-white/20 to-white/5 border border-white/10 flex items-center justify-center">
                <User className="w-4 h-4 text-white" />
              </div>
              <span className="text-sm font-medium text-white/90">{user.full_name}</span>
            </div>
          )}
        </div>
      </div>
    </motion.header>
  );
};

export default TopBar;
