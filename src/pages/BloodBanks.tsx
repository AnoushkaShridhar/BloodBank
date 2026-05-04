import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, MapPin, Droplets, Package, ChevronRight } from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import { getBloodBanks, getBloodBankStock } from '@/services/api';
import { useToast } from '@/components/Toast';

const BloodBanks: React.FC = () => {
  const { showToast } = useToast();
  const [banks, setBanks] = useState<any[]>([]);
  const [selectedBank, setSelectedBank] = useState<any | null>(null);
  const [stock, setStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBanks();
  }, []);

  const fetchBanks = async () => {
    try {
      const res = await getBloodBanks();
      setBanks(res.data);
    } catch (err) {
      showToast('Failed to load blood banks', 'error');
    } finally {
      setLoading(false);
    }
  };

  const viewStock = async (bank: any) => {
    setSelectedBank(bank);
    try {
      const res = await getBloodBankStock(String(bank.blood_bank_id));
      setStock(res.data);
    } catch (err) {
      showToast('Failed to load stock details', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Blood Banks</h1>
          <p className="text-sm text-silver mt-1">Verified blood bank facilities</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <div className="lg:col-span-2 py-12 text-center">
            <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
          </div>
        ) : banks.length === 0 ? (
          <GlassCard className="lg:col-span-2">
            <p className="text-center text-silver py-8">No blood banks found</p>
          </GlassCard>
        ) : (
          banks.map((bank, i) => (
            <motion.div
              key={bank.blood_bank_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
            >
              <GlassCard
                hover
                className={`cursor-pointer ${selectedBank?.blood_bank_id === bank.blood_bank_id ? 'glow-crimson border-crimson/30' : ''}`}
              >
                <div onClick={() => viewStock(bank)}>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-crimson/20 to-crimson/5 flex items-center justify-center">
                        <Building2 className="w-6 h-6 text-crimson" />
                      </div>
                      <div>
                        <h3 className="text-base font-semibold text-white">{bank.name}</h3>
                        <div className="flex items-center gap-1 text-xs text-silver">
                          <MapPin className="w-3 h-3" />
                          {bank.city}, {bank.state}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-silver" />
                  </div>

                  <div className="grid grid-cols-3 gap-3 mt-4">
                    <div className="p-2 rounded-lg bg-white/5">
                      <p className="text-xs text-silver">Phone</p>
                      <p className="text-xs text-white font-mono-data">{bank.phone}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5">
                      <p className="text-xs text-silver">Capacity</p>
                      <p className="text-xs text-white font-mono-data">{(bank.capacity_ml / 1000).toFixed(0)}L</p>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5">
                      <p className="text-xs text-silver">License</p>
                      <p className="text-xs text-white font-mono-data truncate">{bank.license_number}</p>
                    </div>
                  </div>

                  {bank.operating_hours && (
                    <p className="mt-3 text-xs text-silver">
                      Hours: {bank.operating_hours}
                    </p>
                  )}
                </div>

                {/* Stock Detail */}
                {selectedBank?.blood_bank_id === bank.blood_bank_id && stock.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="mt-4 pt-4 border-t border-white/10"
                  >
                    <h4 className="text-sm font-medium text-white mb-3 flex items-center gap-2">
                      <Package className="w-4 h-4 text-crimson" />
                      Current Stock
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {stock.map((s) => (
                        <div key={`${s.blood_type}-${s.component}`} className="p-2 rounded-lg bg-white/5">
                          <div className="flex items-center gap-2">
                            <Droplets className="w-3 h-3 text-crimson" />
                            <span className="text-xs font-medium text-white">{s.blood_type}</span>
                          </div>
                          <p className="text-[10px] text-silver capitalize">{s.component}</p>
                          <p className="text-xs font-mono-data text-white">{s.units} units ({s.total_ml}ml)</p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </GlassCard>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
};

export default BloodBanks;
