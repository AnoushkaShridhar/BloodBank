import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Calendar,
  MapPin,
  Users,
  CheckCircle,
  Clock,
  Building2,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import { getCamps, registerForCamp } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';

const statusConfig: Record<string, { color: string; bg: string; icon: React.ReactNode }> = {
  upcoming: { color: 'text-emerald-400', bg: 'bg-emerald-400/10', icon: <Clock className="w-3 h-3" /> },
  ongoing: { color: 'text-crimson', bg: 'bg-crimson/10', icon: <Users className="w-3 h-3" /> },
  completed: { color: 'text-blue-400', bg: 'bg-blue-400/10', icon: <CheckCircle className="w-3 h-3" /> },
  cancelled: { color: 'text-slate-400', bg: 'bg-slate-400/10', icon: <Clock className="w-3 h-3" /> },
};

const Camps: React.FC = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [camps, setCamps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCamps();
  }, []);

  const fetchCamps = async () => {
    try {
      const res = await getCamps();
      setCamps(res.data);
    } catch (err) {
      showToast('Failed to load camps', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (campId: number) => {
    if (!user?.userId) {
      showToast('Please log in to register', 'warning');
      return;
    }
    try {
      await registerForCamp(String(campId), user.userId);
      showToast('Successfully registered for camp', 'success');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to register', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Blood Camps</h1>
          <p className="text-sm text-silver mt-1">Upcoming and past donation camps</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassCard delay={0}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {camps.filter((c) => c.status === 'upcoming').length}
              </p>
              <p className="text-xs text-silver">Upcoming Camps</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-crimson/10 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-crimson" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {camps.filter((c) => c.status === 'completed').length}
              </p>
              <p className="text-xs text-silver">Completed</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.2}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {camps.reduce((acc, c) => acc + (c.collected_units || 0), 0)}
              </p>
              <p className="text-xs text-silver">Total Units Collected</p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Camps List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <div className="lg:col-span-2 py-12 text-center">
            <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
          </div>
        ) : camps.length === 0 ? (
          <GlassCard className="lg:col-span-2">
            <p className="text-center text-silver py-8">No camps found</p>
          </GlassCard>
        ) : (
          camps.map((camp, i) => {
            const sConfig = statusConfig[camp.status] || statusConfig.upcoming;
            const progress = camp.target_units > 0
              ? Math.round(((camp.collected_units || 0) / camp.target_units) * 100)
              : 0;
            return (
              <motion.div
                key={camp.camp_id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
              >
                <GlassCard hover>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${sConfig.bg} ${sConfig.color}`}>
                          {sConfig.icon}
                          {camp.status}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-white">{camp.location}</h3>
                      <div className="flex items-center gap-3 mt-1 text-xs text-silver">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {camp.city}
                        </span>
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {camp.blood_bank_name}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-silver mb-3">
                    <span>{new Date(camp.start_date).toLocaleDateString()}</span>
                    {camp.end_date !== camp.start_date && (
                      <span>to {new Date(camp.end_date).toLocaleDateString()}</span>
                    )}
                  </div>

                  {/* Progress */}
                  <div className="mb-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-silver">Progress</span>
                      <span className="text-white font-mono-data">{camp.collected_units || 0} / {camp.target_units} units</span>
                    </div>
                    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 1, delay: 0.3 + i * 0.1 }}
                        className="h-full bg-gradient-to-r from-crimson to-crimson-deep rounded-full"
                      />
                    </div>
                  </div>

                  {camp.status === 'upcoming' && (
                    <button
                      onClick={() => handleRegister(camp.camp_id)}
                      className="w-full py-2 bg-white/5 border border-white/10 rounded-lg text-xs font-medium text-white hover:bg-crimson/20 hover:border-crimson/30 transition-all"
                    >
                      Register for Camp
                    </button>
                  )}
                </GlassCard>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Camps;
