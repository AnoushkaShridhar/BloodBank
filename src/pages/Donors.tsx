import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  Trophy,
  Heart,
  MapPin,
  Droplets,
  ChevronRight,
  Award,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import { getDonors, getDonorLeaderboard } from '@/services/api';
import { useToast } from '@/components/Toast';

const bloodTypes = ['All', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const availabilityFilters = ['All', 'available', 'unavailable', 'available_after'];

const levelConfig: Record<string, { color: string; bg: string; label: string }> = {
  bronze: { color: 'text-amber-600', bg: 'bg-amber-600/10', label: 'Bronze' },
  silver: { color: 'text-slate-300', bg: 'bg-slate-400/10', label: 'Silver' },
  gold: { color: 'text-yellow-400', bg: 'bg-yellow-400/10', label: 'Gold' },
  platinum: { color: 'text-cyan-300', bg: 'bg-cyan-300/10', label: 'Platinum' },
};

const Donors: React.FC = () => {
  const { showToast } = useToast();
  const [donors, setDonors] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bloodType, setBloodType] = useState('All');
  const [availability, setAvailability] = useState('All');

  useEffect(() => {
    fetchData();
  }, [bloodType, availability]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (bloodType !== 'All') params.blood_type = bloodType;
      if (availability !== 'All') params.availability_status = availability;

      const [donorsRes, leadRes] = await Promise.all([
        getDonors(params),
        getDonorLeaderboard(),
      ]);
      setDonors(donorsRes.data);
      setLeaderboard(leadRes.data.slice(0, 10));
    } catch (err) {
      showToast('Failed to load donors', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Donors</h1>
          <p className="text-sm text-silver mt-1">Manage and view registered blood donors</p>
        </div>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassCard delay={0}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{donors.length}</p>
              <p className="text-xs text-silver">Total Donors</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-crimson/10 flex items-center justify-center">
              <Heart className="w-5 h-5 text-crimson" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {donors.reduce((acc, d) => acc + (d.total_donations || 0), 0)}
              </p>
              <p className="text-xs text-silver">Total Donations</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.2}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-400/10 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-yellow-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {donors.filter((d) => d.is_emergency_donor).length}
              </p>
              <p className="text-xs text-silver">Emergency Donors</p>
            </div>
          </div>
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Donor List - 2/3 */}
        <div className="lg:col-span-2 space-y-4">
          {/* Filters */}
          <GlassCard delay={0.3}>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-silver" />
                <span className="text-xs text-silver uppercase tracking-wider">Blood Type</span>
                <div className="flex gap-1">
                  {bloodTypes.map((bt) => (
                    <button
                      key={bt}
                      onClick={() => setBloodType(bt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        bloodType === bt
                          ? 'bg-crimson text-white'
                          : 'bg-white/5 text-silver hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {bt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-6 w-px bg-white/10" />
              <div className="flex items-center gap-2">
                <span className="text-xs text-silver uppercase tracking-wider">Status</span>
                <div className="flex gap-1">
                  {availabilityFilters.map((a) => (
                    <button
                      key={a}
                      onClick={() => setAvailability(a)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                        availability === a
                          ? 'bg-crimson text-white'
                          : 'bg-white/5 text-silver hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {a.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </GlassCard>

          {/* Donor Cards */}
          <div className="space-y-3">
            {loading ? (
              <div className="py-12 text-center">
                <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
              </div>
            ) : donors.length === 0 ? (
              <GlassCard>
                <p className="text-center text-silver py-8">No donors found</p>
              </GlassCard>
            ) : (
              donors.map((donor, i) => {
                const level = levelConfig[donor.donor_level] || levelConfig.bronze;
                return (
                  <motion.div
                    key={donor.donor_id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                  >
                    <GlassCard hover className="!p-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-white/10 to-white/5 flex items-center justify-center flex-shrink-0">
                          <span className="text-lg font-display font-bold text-white">
                            {donor.full_name?.charAt(0)?.toUpperCase() || '?'}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="text-sm font-medium text-white truncate">{donor.full_name}</p>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${level.bg} ${level.color}`}>
                              {level.label}
                            </span>
                            {donor.is_emergency_donor && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-crimson/10 text-crimson">
                                Emergency
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-silver">
                            <span className="flex items-center gap-1">
                              <Droplets className="w-3 h-3 text-crimson" />
                              {donor.blood_type}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {donor.city || donor.user_city || 'Unknown'}
                            </span>
                            <span className="flex items-center gap-1">
                              <Heart className="w-3 h-3" />
                              {donor.total_donations} donations
                            </span>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-sm font-mono-data text-white">{donor.total_donations}</p>
                          <p className="text-[10px] text-silver">{donor.reward_points || 0} pts</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-silver flex-shrink-0" />
                      </div>
                    </GlassCard>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>

        {/* Leaderboard - 1/3 */}
        <div>
          <GlassCard delay={0.4}>
            <h2 className="text-lg font-display font-semibold text-white mb-1 flex items-center gap-2">
              <Award className="w-5 h-5 text-yellow-400" />
              Donor Leaderboard
            </h2>
            <p className="text-xs text-silver mb-6">Top contributors this month</p>

            <div className="space-y-4">
              {leaderboard.map((donor, i) => {
                const level = levelConfig[donor.donor_level] || levelConfig.bronze;
                const isTop = i === 0;
                return (
                  <motion.div
                    key={donor.donor_id}
                    initial={{ x: 20, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ delay: 0.5 + i * 0.08 }}
                    className={`flex items-center gap-3 p-3 rounded-xl transition-all hover:bg-white/5 ${
                      isTop ? 'bg-yellow-400/5 border border-yellow-400/20' : ''
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                        i === 0
                          ? 'bg-yellow-400/20 text-yellow-400'
                          : i === 1
                          ? 'bg-slate-400/20 text-slate-300'
                          : i === 2
                          ? 'bg-amber-600/20 text-amber-600'
                          : 'bg-white/5 text-silver'
                      }`}
                    >
                      {i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{donor.full_name}</p>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] ${level.color}`}>{level.label}</span>
                        <span className="text-[10px] text-silver">{donor.blood_type}</span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-mono-data text-white">{donor.total_donations}</p>
                      <p className="text-[10px] text-emerald-400">{donor.lives_saved} saved</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};

export default Donors;
