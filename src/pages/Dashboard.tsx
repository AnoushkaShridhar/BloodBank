import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import {
  Users,
  Droplets,
  HeartPulse,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  ChevronRight,
  Award,
  Activity,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import {
  getDashboardStats,
  getActiveRequests,
  getDonorLeaderboard,
} from '@/services/api';
import { useToast } from '@/components/Toast';

interface DashboardStats {
  totalDonors: number;
  totalInventory: number;
  activeRequests: number;
  criticalRequests: number;
  expiringSoon: number;
  totalDonations: number;
  bloodTypeStock: Array<{ blood_type: string; ml: string; units: number }>;
}

interface BloodRequest {
  request_id: number;
  urgency_level: string;
  blood_type: string;
  component: string;
  quantity_ml: number;
  patient_name: string;
  hospital_name: string;
  hospital_city: string;
}

interface LeaderboardEntry {
  donor_id: number;
  full_name: string;
  blood_type: string;
  total_donations: number;
  lives_saved: number;
  donor_level: string;
}

const bloodTypeColors: Record<string, string> = {
  'A+': '#FF2A2A',
  'A-': '#FF6B6B',
  'B+': '#4ECDC4',
  'B-': '#45B7AA',
  'AB+': '#96CEB4',
  'AB-': '#7CB9A8',
  'O+': '#FFD93D',
  'O-': '#F4D03F',
};

const levelColors: Record<string, string> = {
  bronze: 'text-amber-600',
  silver: 'text-slate-300',
  gold: 'text-yellow-400',
  platinum: 'text-cyan-300',
};

const CircularProgress: React.FC<{
  bloodType: string;
  percentage: number;
  units: number;
  ml: string;
  delay: number;
}> = ({ bloodType, percentage, units, ml, delay }) => {
  const [hovered, setHovered] = useState(false);
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;
  const color = bloodTypeColors[bloodType] || '#FF2A2A';

  return (
    <motion.div
      initial={{ scale: 0.5, y: 50, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      transition={{ duration: 0.8, ease: [0.68, -0.55, 0.265, 1.55], delay: delay * 0.05 }}
      className="flex flex-col items-center gap-2"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        className="relative w-full aspect-square max-w-[120px] transition-all duration-300"
        style={{
          transform: hovered ? 'scale(1.08)' : 'scale(1)',
          filter: hovered ? `drop-shadow(0 0 20px ${color}40)` : 'none',
        }}
      >
        <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="8"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-display font-bold text-white">{bloodType}</span>
          <span className="text-[10px] text-silver">{percentage}%</span>
        </div>

        {/* Hover Tooltip */}
        {hovered && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-0 flex flex-col items-center justify-center rounded-full backdrop-blur-md bg-black/70"
          >
            <span className="text-xs text-silver">Units</span>
            <span className="text-lg font-mono-data font-bold text-white">{units}</span>
            <span className="text-[10px] text-silver">{ml} ml</span>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
};

const LiquidVital: React.FC<{
  label: string;
  value: string | number;
  subtext: string;
  icon: React.ReactNode;
  percentage: number;
  delay: number;
  trend?: 'up' | 'down' | 'neutral';
}> = ({ label, value, subtext, icon, percentage, delay, trend }) => {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (barRef.current) {
      gsap.fromTo(
        barRef.current,
        { height: '0%' },
        { height: `${Math.min(percentage, 100)}%`, duration: 1.5, ease: 'power2.out', delay: delay * 0.1 + 0.3 }
      );
    }
  }, [percentage, delay]);

  return (
    <GlassCard delay={delay * 0.1} className="relative overflow-hidden">
      <div className="relative z-10">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-crimson">
            {icon}
          </div>
          <span className="text-xs font-medium text-silver uppercase tracking-wider">{label}</span>
        </div>

        <div className="font-mono-data text-4xl font-light text-white mb-2">{value}</div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-silver">{subtext}</span>
          {trend === 'up' && <TrendingUp className="w-3 h-3 text-emerald-400" />}
          {trend === 'down' && <TrendingDown className="w-3 h-3 text-crimson" />}
        </div>
      </div>

      {/* Liquid Bar */}
      <div
        ref={barRef}
        className="absolute bottom-0 left-0 w-full rounded-b-2xl overflow-hidden"
        style={{ height: 0 }}
      >
        <div className="w-full h-full bg-crimson/10">
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-crimson/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-crimson/0 to-crimson/20 animate-pulse-glow" />
        </div>
      </div>
    </GlassCard>
  );
};

const Dashboard: React.FC = () => {
  const { showToast } = useToast();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [requests, setRequests] = useState<BloodRequest[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, reqRes, leadRes] = await Promise.all([
          getDashboardStats(),
          getActiveRequests(),
          getDonorLeaderboard(),
        ]);
        setStats(statsRes.data);
        setRequests(reqRes.data.slice(0, 5));
        setLeaderboard(leadRes.data.slice(0, 5));
      } catch (err) {
        showToast('Failed to load dashboard data', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [showToast]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="w-8 h-8 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin" />
      </div>
    );
  }

  const totalUnits = stats?.bloodTypeStock.reduce((acc, b) => acc + (b.units || 0), 0) || 1;

  return (
    <div className="space-y-6">
      {/* Liquid Vitals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <LiquidVital
          label="Total Donors"
          value={stats?.totalDonors || 0}
          subtext="Registered donors"
          icon={<Users className="w-4 h-4" />}
          percentage={75}
          delay={0}
          trend="up"
        />
        <LiquidVital
          label="Blood Inventory"
          value={`${stats?.totalInventory || 0} ml`}
          subtext="Available stock"
          icon={<Droplets className="w-4 h-4" />}
          percentage={60}
          delay={1}
          trend="down"
        />
        <LiquidVital
          label="Active Requests"
          value={stats?.activeRequests || 0}
          subtext={`${stats?.criticalRequests || 0} critical`}
          icon={<HeartPulse className="w-4 h-4" />}
          percentage={85}
          delay={2}
          trend="up"
        />
        <LiquidVital
          label="Expiring Soon"
          value={stats?.expiringSoon || 0}
          subtext="Units expiring in 7 days"
          icon={<AlertTriangle className="w-4 h-4" />}
          percentage={30}
          delay={3}
          trend="neutral"
        />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2/3 - Inventory Grid */}
        <div className="lg:col-span-2">
          <GlassCard delay={0.4} className="h-full">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-display font-semibold text-white">
                  Inventory Distribution
                </h2>
                <p className="text-xs text-silver mt-1">Blood type stock levels across all banks</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-silver">
                <Activity className="w-4 h-4 text-crimson" />
                <span>{totalUnits} total units</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
              {stats?.bloodTypeStock.map((bt, i) => {
                const percentage = Math.round(((bt.units || 0) / totalUnits) * 100 * 3);
                return (
                  <CircularProgress
                    key={bt.blood_type}
                    bloodType={bt.blood_type}
                    percentage={Math.min(percentage, 100)}
                    units={bt.units || 0}
                    ml={bt.ml || '0'}
                    delay={i}
                  />
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-8 flex flex-wrap gap-4">
              {Object.entries(bloodTypeColors).map(([type, color]) => (
                <div key={type} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
                  <span className="text-xs text-silver">{type}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>

        {/* Right 1/3 - Requests + Leaderboard */}
        <div className="space-y-6">
          {/* Active Emergency Requests */}
          <GlassCard delay={0.5}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-semibold text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-crimson" />
                Active Requests
              </h2>
              <span className="text-xs text-crimson font-medium">{requests.length} pending</span>
            </div>

            <div className="space-y-3">
              {requests.map((req, i) => (
                <motion.div
                  key={req.request_id}
                  initial={{ rotateX: 90, opacity: 0 }}
                  animate={{ rotateX: 0, opacity: 1 }}
                  transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.6 + i * 0.1 }}
                  style={{ transformOrigin: 'center top' }}
                  className="glass-card p-4 border-l-4 border-l-crimson hover:-translate-y-1 hover:shadow-glow transition-all cursor-pointer"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium text-crimson bg-crimson/10 px-2 py-0.5 rounded">
                          {req.blood_type}
                        </span>
                        <span
                          className={`text-[10px] uppercase tracking-wider font-medium ${
                            req.urgency_level === 'critical'
                              ? 'text-red-400'
                              : req.urgency_level === 'urgent'
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {req.urgency_level}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-white">{req.patient_name}</p>
                      <p className="text-xs text-silver">{req.hospital_name}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-silver" />
                  </div>
                </motion.div>
              ))}
            </div>
          </GlassCard>

          {/* Donor Leaderboard */}
          <GlassCard delay={0.7}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-semibold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-yellow-400" />
                Top Donors
              </h2>
            </div>

            <div className="space-y-3">
              {leaderboard.map((donor, i) => (
                <motion.div
                  key={donor.donor_id}
                  initial={{ x: 30, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.8 + i * 0.08 }}
                  className={`flex items-center gap-3 p-3 rounded-xl transition-all hover:bg-white/5 ${
                    i === 0 ? 'glow-gold' : ''
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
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
                      <span className="text-[10px] text-silver">{donor.blood_type}</span>
                      <span className={`text-[10px] capitalize ${levelColors[donor.donor_level] || 'text-silver'}`}>
                        {donor.donor_level}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-mono-data text-white">{donor.total_donations}</p>
                    <p className="text-[10px] text-silver">{donor.lives_saved} lives</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
