import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  HeartPulse,
  Plus,
  Filter,
  CheckCircle,
  X,
  AlertTriangle,
  Clock,
  Hospital,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import {
  getActiveRequests,
  getAllRequests,
  createRequest,
  verifyRequest,
  fulfillRequest,
  getHospitals,
  getBloodBanks,
} from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';

const urgencies = ['All', 'critical', 'urgent', 'regular'];
const bloodTypes = ['All', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const Requests: React.FC = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [activeRequests, setActiveRequests] = useState<any[]>([]);
  const [allRequests, setAllRequests] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [bloodBanks, setBloodBanks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [urgency, setUrgency] = useState('All');
  const [bloodType, setBloodType] = useState('All');

  const [form, setForm] = useState({
    hospital_id: '',
    blood_type: 'O+',
    component: 'whole_blood',
    quantity_ml: 450,
    urgency_level: 'urgent',
    patient_name: '',
    reason: '',
    required_by: '',
  });

  useEffect(() => {
    fetchData();
  }, [urgency, bloodType]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (urgency !== 'All') params.urgency_level = urgency;
      if (bloodType !== 'All') params.blood_type = bloodType;

      const [activeRes, allRes, hospRes, bbRes] = await Promise.all([
        getActiveRequests(),
        getAllRequests(params),
        getHospitals(),
        getBloodBanks(),
      ]);
      setActiveRequests(activeRes.data);
      setAllRequests(allRes.data);
      setHospitals(hospRes.data);
      setBloodBanks(bbRes.data);
    } catch (err) {
      showToast('Failed to load requests', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.hospital_id || !form.blood_type || !form.quantity_ml) {
      showToast('Please fill in all required fields', 'warning');
      return;
    }
    try {
      await createRequest({
        hospital_id: Number(form.hospital_id),
        blood_type: form.blood_type,
        component: form.component,
        quantity_ml: form.quantity_ml,
        urgency_level: form.urgency_level,
        patient_name: form.patient_name || undefined,
        reason: form.reason || undefined,
        required_by: form.required_by || undefined,
        requested_by: user?.userId,
      });
      showToast('Blood request created successfully', 'success');
      setShowCreate(false);
      fetchData();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to create request', 'error');
    }
  };

  const handleVerify = async (id: number) => {
    try {
      await verifyRequest(String(id), user?.userId || 1);
      showToast('Request verified', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to verify request', 'error');
    }
  };

  const handleFulfill = async (id: number) => {
    if (bloodBanks.length === 0) {
      showToast('No blood banks available', 'error');
      return;
    }
    try {
      await fulfillRequest(String(id), bloodBanks[0].blood_bank_id, user?.userId || undefined);
      showToast('Request fulfilled', 'success');
      fetchData();
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to fulfill request', 'error');
    }
  };

  const urgencyConfig: Record<string, { color: string; bg: string; icon: React.ReactNode }> = {
    critical: { color: 'text-red-400', bg: 'bg-red-400/10', icon: <AlertTriangle className="w-4 h-4" /> },
    urgent: { color: 'text-amber-400', bg: 'bg-amber-400/10', icon: <Clock className="w-4 h-4" /> },
    regular: { color: 'text-emerald-400', bg: 'bg-emerald-400/10', icon: <CheckCircle className="w-4 h-4" /> },
  };

  const statusColors: Record<string, string> = {
    active: 'text-emerald-400 bg-emerald-400/10',
    pending_verification: 'text-amber-400 bg-amber-400/10',
    fulfilled: 'text-blue-400 bg-blue-400/10',
    cancelled: 'text-slate-400 bg-slate-400/10',
    expired: 'text-crimson bg-crimson/10',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Blood Requests</h1>
          <p className="text-sm text-silver mt-1">Manage and track blood requests</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-crimson to-crimson-deep rounded-xl text-sm font-medium text-white hover:shadow-glow transition-all"
        >
          <Plus className="w-4 h-4" />
          New Request
        </button>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <GlassCard delay={0}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-crimson/10 flex items-center justify-center">
              <HeartPulse className="w-5 h-5 text-crimson" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">{activeRequests.length}</p>
              <p className="text-xs text-silver">Active Requests</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.1}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {activeRequests.filter((r) => r.urgency_level === 'critical').length}
              </p>
              <p className="text-xs text-silver">Critical</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.2}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {activeRequests.filter((r) => r.urgency_level === 'urgent').length}
              </p>
              <p className="text-xs text-silver">Urgent</p>
            </div>
          </div>
        </GlassCard>
        <GlassCard delay={0.3}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-mono-data text-white">
                {allRequests.filter((r) => r.status === 'fulfilled').length}
              </p>
              <p className="text-xs text-silver">Fulfilled</p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Active Emergency Requests */}
      {activeRequests.length > 0 && (
        <GlassCard delay={0.4}>
          <h2 className="text-lg font-display font-semibold text-white mb-4 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-crimson" />
            Active Emergency Requests
          </h2>
          <div className="space-y-3">
            {activeRequests.map((req, i) => {
              const uConfig = urgencyConfig[req.urgency_level] || urgencyConfig.regular;
              return (
                <motion.div
                  key={req.request_id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="glass-card p-4 border-l-4 border-l-crimson hover:-translate-y-1 hover:shadow-glow transition-all"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="px-2 py-1 bg-crimson/10 text-crimson rounded text-xs font-bold">
                          {req.blood_type}
                        </span>
                        <span className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${uConfig.bg} ${uConfig.color}`}>
                          {uConfig.icon}
                          {req.urgency_level}
                        </span>
                        <span className={`px-2 py-1 rounded text-xs font-medium capitalize ${statusColors[req.status] || 'text-silver bg-white/5'}`}>
                          {req.status?.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-white">
                        {req.patient_name || 'Unknown Patient'}
                      </p>
                      <div className="flex items-center gap-3 mt-1 text-xs text-silver">
                        <span className="flex items-center gap-1">
                          <Hospital className="w-3 h-3" />
                          {req.hospital_name}
                        </span>
                        <span>{req.quantity_ml} ml {req.component}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {req.status === 'pending_verification' && (
                        <button
                          onClick={() => handleVerify(req.request_id)}
                          className="px-3 py-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg text-xs font-medium hover:bg-emerald-500/30 transition-all"
                        >
                          Verify
                        </button>
                      )}
                      {req.status === 'active' && (
                        <button
                          onClick={() => handleFulfill(req.request_id)}
                          className="px-3 py-1.5 bg-crimson/20 text-crimson rounded-lg text-xs font-medium hover:bg-crimson/30 transition-all"
                        >
                          Fulfill
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* Filters */}
      <GlassCard delay={0.5}>
        <div className="flex flex-wrap items-center gap-4">
          <Filter className="w-4 h-4 text-silver" />
          <div className="flex items-center gap-2">
            <span className="text-xs text-silver uppercase tracking-wider">Urgency</span>
            <div className="flex gap-1">
              {urgencies.map((u) => (
                <button
                  key={u}
                  onClick={() => setUrgency(u)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                    urgency === u
                      ? 'bg-crimson text-white'
                      : 'bg-white/5 text-silver hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          <div className="h-6 w-px bg-white/10" />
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
        </div>
      </GlassCard>

      {/* All Requests Table */}
      <GlassCard delay={0.6} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10">
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">ID</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Patient</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Type</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Hospital</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Urgency</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Status</th>
                <th className="text-left text-xs font-medium text-silver uppercase tracking-wider py-3 px-4">Qty</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
                  </td>
                </tr>
              ) : allRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-silver">No requests found</td>
                </tr>
              ) : (
                allRequests.map((req, i) => {
                  const uConfig = urgencyConfig[req.urgency_level] || urgencyConfig.regular;
                  return (
                    <motion.tr
                      key={req.request_id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                      className="border-b border-white/5 hover:bg-white/5 transition-colors"
                    >
                      <td className="py-3 px-4 text-sm font-mono-data text-white/70">#{req.request_id}</td>
                      <td className="py-3 px-4 text-sm text-white">{req.patient_name || 'N/A'}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-1 bg-crimson/10 text-crimson rounded text-xs font-medium">
                          {req.blood_type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-silver">{req.hospital_name}</td>
                      <td className="py-3 px-4">
                        <span className={`flex items-center gap-1 text-xs font-medium ${uConfig.color}`}>
                          {uConfig.icon}
                          {req.urgency_level}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-xs font-medium capitalize ${statusColors[req.status] || 'text-silver bg-white/5'}`}>
                          {req.status?.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm font-mono-data text-white">{req.quantity_ml} ml</td>
                    </motion.tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Create Request Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="glass-card w-full max-w-lg max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-display font-bold text-white">New Blood Request</h2>
              <button
                onClick={() => setShowCreate(false)}
                className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-silver hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                  Hospital *
                </label>
                <select
                  value={form.hospital_id}
                  onChange={(e) => setForm({ ...form, hospital_id: e.target.value })}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white outline-none focus:border-crimson/50"
                >
                  <option value="" className="bg-[#1a1a1f]">Select Hospital</option>
                  {hospitals.map((h) => (
                    <option key={h.hospital_id} value={h.hospital_id} className="bg-[#1a1a1f]">
                      {h.name} - {h.city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                    Blood Type *
                  </label>
                  <select
                    value={form.blood_type}
                    onChange={(e) => setForm({ ...form, blood_type: e.target.value })}
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white outline-none focus:border-crimson/50"
                  >
                    {bloodTypes.filter((b) => b !== 'All').map((bt) => (
                      <option key={bt} value={bt} className="bg-[#1a1a1f]">{bt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                    Component *
                  </label>
                  <select
                    value={form.component}
                    onChange={(e) => setForm({ ...form, component: e.target.value })}
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white outline-none focus:border-crimson/50"
                  >
                    <option value="whole_blood" className="bg-[#1a1a1f]">Whole Blood</option>
                    <option value="plasma" className="bg-[#1a1a1f]">Plasma</option>
                    <option value="platelets" className="bg-[#1a1a1f]">Platelets</option>
                    <option value="rbc" className="bg-[#1a1a1f]">RBC</option>
                    <option value="ffp" className="bg-[#1a1a1f]">FFP</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                    Quantity (ml) *
                  </label>
                  <input
                    type="number"
                    value={form.quantity_ml}
                    onChange={(e) => setForm({ ...form, quantity_ml: Number(e.target.value) })}
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white outline-none focus:border-crimson/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                    Urgency *
                  </label>
                  <select
                    value={form.urgency_level}
                    onChange={(e) => setForm({ ...form, urgency_level: e.target.value })}
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white outline-none focus:border-crimson/50"
                  >
                    <option value="critical" className="bg-[#1a1a1f]">Critical</option>
                    <option value="urgent" className="bg-[#1a1a1f]">Urgent</option>
                    <option value="regular" className="bg-[#1a1a1f]">Regular</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                  Patient Name
                </label>
                <input
                  type="text"
                  value={form.patient_name}
                  onChange={(e) => setForm({ ...form, patient_name: e.target.value })}
                  placeholder="Patient full name"
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-silver/50 outline-none focus:border-crimson/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                  Reason
                </label>
                <input
                  type="text"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Medical reason for request"
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-silver/50 outline-none focus:border-crimson/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-silver uppercase tracking-wider mb-2">
                  Required By
                </label>
                <input
                  type="datetime-local"
                  value={form.required_by}
                  onChange={(e) => setForm({ ...form, required_by: e.target.value })}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white outline-none focus:border-crimson/50"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-gradient-to-r from-crimson to-crimson-deep rounded-xl text-sm font-semibold text-white hover:shadow-glow transition-all"
              >
                Create Request
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default Requests;
