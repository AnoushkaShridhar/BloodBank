import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  BarChart3,
  TrendingDown,
  TrendingUp,
  Droplets,
  AlertTriangle,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import {
  getWastageAnalytics,
  getDemandAnalytics,
  getDonationTrends,
} from '@/services/api';
import { useToast } from '@/components/Toast';

const COLORS = ['#FF2A2A', '#FF6B6B', '#4ECDC4', '#45B7AA', '#96CEB4', '#FFD93D', '#F4D03F', '#A0A0A8'];

const Analytics: React.FC = () => {
  const { showToast } = useToast();
  const [wastage, setWastage] = useState<any[]>([]);
  const [demand, setDemand] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [wRes, dRes, tRes] = await Promise.all([
        getWastageAnalytics(),
        getDemandAnalytics(),
        getDonationTrends(),
      ]);
      setWastage(wRes.data);
      setDemand(dRes.data);
      setTrends(tRes.data);
    } catch (err) {
      showToast('Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  };

  const totalWasted = wastage.reduce((acc, w) => acc + (w.wasted_ml || 0), 0);
  const totalExpired = wastage.reduce((acc, w) => acc + (w.expired_units || 0), 0);

  const demandByType = demand.reduce((acc: any[], d) => {
    const existing = acc.find((item) => item.name === d.blood_type);
    if (existing) {
      existing.value += d.requests;
    } else {
      acc.push({ name: d.blood_type, value: d.requests });
    }
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Analytics</h1>
          <p className="text-sm text-silver mt-1">Blood bank performance insights</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassCard delay={0}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-crimson/10 flex items-center justify-center">
              <TrendingDown className="w-5 h-5 text-crimson" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{totalWasted.toLocaleString()} ml</p>
              <p className="text-xs text-silver">Total Wastage</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{totalExpired}</p>
              <p className="text-xs text-silver">Expired Units</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.2}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {trends.reduce((acc, t) => acc + (t.donations || 0), 0)}
              </p>
              <p className="text-xs text-silver">Donations (12 mo)</p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Demand by Blood Type */}
        <GlassCard delay={0.3}>
          <h3 className="text-lg font-display font-semibold text-white mb-1 flex items-center gap-2">
            <Droplets className="w-5 h-5 text-crimson" />
            Demand by Blood Type
          </h3>
          <p className="text-xs text-silver mb-6">Total requests per blood type</p>
          <div className="h-64">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin" />
              </div>
            ) : demandByType.length === 0 ? (
              <p className="text-center text-silver py-12">No demand data</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={demandByType}
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    dataKey="value"
                    nameKey="name"
                    stroke="none"
                  >
                    {demandByType.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(20, 20, 25, 0.95)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex flex-wrap gap-3 mt-4">
            {demandByType.map((entry, i) => (
              <div key={entry.name} className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                <span className="text-xs text-silver">{entry.name}: {entry.value}</span>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Donation Trends */}
        <GlassCard delay={0.4}>
          <h3 className="text-lg font-display font-semibold text-white mb-1 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            Donation Trends
          </h3>
          <p className="text-xs text-silver mb-6">Monthly donations over last 12 months</p>
          <div className="h-64">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin" />
              </div>
            ) : trends.length === 0 ? (
              <p className="text-center text-silver py-12">No trend data</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: '#A0A0A8', fontSize: 10 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  />
                  <YAxis
                    tick={{ fill: '#A0A0A8', fontSize: 10 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(20, 20, 25, 0.95)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="donations" fill="#FF2A2A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>

        {/* Wastage by Blood Bank */}
        <GlassCard delay={0.5} className="lg:col-span-2">
          <h3 className="text-lg font-display font-semibold text-white mb-1 flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-amber-400" />
            Wastage by Blood Bank
          </h3>
          <p className="text-xs text-silver mb-6">Expired units by facility and blood type</p>
          <div className="h-72">
            {loading ? (
              <div className="flex items-center justify-center h-full">
                <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin" />
              </div>
            ) : wastage.length === 0 ? (
              <p className="text-center text-silver py-12">No wastage data</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wastage} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis
                    type="number"
                    tick={{ fill: '#A0A0A8', fontSize: 10 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="blood_bank"
                    tick={{ fill: '#A0A0A8', fontSize: 10 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    width={120}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'rgba(20, 20, 25, 0.95)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '12px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="wasted_ml" fill="#FFD93D" radius={[0, 4, 4, 0]} name="Wasted (ml)" />
                  <Bar dataKey="expired_units" fill="#FF2A2A" radius={[0, 4, 4, 0]} name="Expired Units" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
};

export default Analytics;
