import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Filter,
  Package,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import {
  getInventory,
  getInventorySummary,
  getCriticalStock,
  getExpiringSoon,
} from '@/services/api';
import { useToast } from '@/components/Toast';

const bloodTypes = ['All', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const statuses = ['All', 'available', 'reserved', 'used', 'expired'];

const Inventory: React.FC = () => {
  const { showToast } = useToast();
  const [inventory, setInventory] = useState<any[]>([]);
  const [, setSummary] = useState<any[]>([]);
  const [critical, setCritical] = useState<any[]>([]);
  const [expiring, setExpiring] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bloodType, setBloodType] = useState('All');
  const [status, setStatus] = useState('All');

  useEffect(() => {
    fetchData();
  }, [bloodType, status]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (bloodType !== 'All') params.blood_type = bloodType;
      if (status !== 'All') params.status = status;

      const [invRes, sumRes, critRes, expRes] = await Promise.all([
        getInventory(params),
        getInventorySummary(),
        getCriticalStock(),
        getExpiringSoon(),
      ]);
      setInventory(invRes.data);
      setSummary(sumRes.data);
      setCritical(critRes.data);
      setExpiring(expRes.data);
    } catch (err) {
      showToast('Failed to load inventory', 'error');
    } finally {
      setLoading(false);
    }
  };

  const statusColors: Record<string, string> = {
    available: 'text-emerald-400 bg-emerald-400/10',
    reserved: 'text-amber-400 bg-amber-400/10',
    used: 'text-blue-400 bg-blue-400/10',
    expired: 'text-crimson bg-crimson/10',
    discarded: 'text-slate-400 bg-slate-400/10',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Blood Inventory</h1>
          <p className="text-sm text-silver mt-1">Manage and monitor blood stock levels</p>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <GlassCard delay={0}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <Package className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{inventory.length}</p>
              <p className="text-xs text-silver">Filtered Units</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-crimson/10 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-crimson" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{critical.length}</p>
              <p className="text-xs text-silver">Critical Stock Items</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.2}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{expiring.length}</p>
              <p className="text-xs text-silver">Expiring in 7 Days</p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Filters */}
      <GlassCard delay={0.3}>
        <div className="flex flex-wrap items-center gap-4">
          <Filter className="w-4 h-4 text-silver" />
          <div className="flex items-center gap-2">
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
              {statuses.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                    status === s
                      ? 'bg-crimson text-white'
                      : 'bg-white/5 text-silver hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Inventory Table */}
      <GlassCard delay={0.4} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10">
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">ID</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Blood Bank</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Type</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Component</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Quantity</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Status</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Expiry</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">QR Code</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-silver">
                    <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
                  </td>
                </tr>
              ) : inventory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-silver">
                    No inventory items found
                  </td>
                </tr>
              ) : (
                inventory.map((item, i) => (
                  <motion.tr
                    key={item.inventory_id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="border-b border-white/5 hover:bg-white/5 transition-colors"
                  >
                    <td className="py-3 px-4 text-sm font-mono-data text-white/70">#{item.inventory_id}</td>
                    <td className="py-3 px-4 text-sm text-white">{item.blood_bank_name}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-1 bg-crimson/10 text-crimson rounded text-xs font-medium">
                        {item.blood_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-silver capitalize">{item.component}</td>
                    <td className="py-3 px-4 text-sm font-mono-data text-white">{item.quantity_ml} ml</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 rounded text-xs font-medium capitalize ${statusColors[item.status] || 'text-silver bg-white/5'}`}>
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-sm text-silver">
                      {new Date(item.expiry_date).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-data text-white/50">{item.qr_code}</td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Expiring Soon */}
      {expiring.length > 0 && (
        <GlassCard delay={0.5}>
          <h3 className="text-lg font-display font-semibold text-white mb-4 flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-400" />
            Expiring Soon
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {expiring.slice(0, 6).map((item) => (
              <div
                key={item.inventory_id}
                className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-white">{item.blood_type}</span>
                  <span className="text-xs text-amber-400">{item.days_left} days left</span>
                </div>
                <p className="text-xs text-silver">{item.blood_bank}</p>
                <p className="text-xs text-silver">{item.quantity_ml} ml - {item.component}</p>
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  );
};

export default Inventory;
