import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Hospital, MapPin, Phone, BedDouble, AlertCircle } from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import { getHospitals } from '@/services/api';
import { useToast } from '@/components/Toast';

const Hospitals: React.FC = () => {
  const { showToast } = useToast();
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHospitals();
  }, []);

  const fetchHospitals = async () => {
    try {
      const res = await getHospitals();
      setHospitals(res.data);
    } catch (err) {
      showToast('Failed to load hospitals', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Hospitals</h1>
          <p className="text-sm text-silver mt-1">Verified hospital partners</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading ? (
          <div className="lg:col-span-2 py-12 text-center">
            <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
          </div>
        ) : hospitals.length === 0 ? (
          <GlassCard className="lg:col-span-2">
            <p className="text-center text-silver py-8">No hospitals found</p>
          </GlassCard>
        ) : (
          hospitals.map((hospital, i) => (
            <motion.div
              key={hospital.hospital_id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
            >
              <GlassCard hover>
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500/20 to-blue-500/5 flex items-center justify-center flex-shrink-0">
                    <Hospital className="w-7 h-7 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-semibold text-white">{hospital.name}</h3>
                    <div className="flex items-center gap-1 text-xs text-silver mt-1">
                      <MapPin className="w-3 h-3" />
                      {hospital.address}, {hospital.city}, {hospital.state}
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-white/5">
                        <Phone className="w-3 h-3 text-silver" />
                        <div>
                          <p className="text-[10px] text-silver">Phone</p>
                          <p className="text-xs text-white font-mono-data">{hospital.phone}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-white/5">
                        <BedDouble className="w-3 h-3 text-silver" />
                        <div>
                          <p className="text-[10px] text-silver">Beds Available</p>
                          <p className="text-xs text-white font-mono-data">{hospital.beds_available || 0}</p>
                        </div>
                      </div>
                    </div>

                    {hospital.emergency_contact && (
                      <div className="mt-3 flex items-center gap-2 p-2 rounded-lg bg-crimson/5 border border-crimson/10">
                        <AlertCircle className="w-3 h-3 text-crimson" />
                        <div>
                          <p className="text-[10px] text-silver">Emergency Contact</p>
                          <p className="text-xs text-crimson font-mono-data">{hospital.emergency_contact}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
};

export default Hospitals;
