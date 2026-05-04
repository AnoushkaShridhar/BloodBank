import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  AlertTriangle,
  Clock,
  Droplets,
  Award,
  Calendar,
  CheckCircle,
  HeartPulse,
  Info,
  CheckCheck,
} from 'lucide-react';
import GlassCard from '@/components/GlassCard';
import { getNotifications, markNotificationRead } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';

const typeConfig: Record<string, { icon: React.ReactNode; color: string; bg: string; label: string }> = {
  low_stock: { icon: <AlertTriangle className="w-4 h-4" />, color: 'text-amber-400', bg: 'bg-amber-400/10', label: 'Low Stock' },
  expiry_alert: { icon: <Clock className="w-4 h-4" />, color: 'text-orange-400', bg: 'bg-orange-400/10', label: 'Expiring' },
  donation_due: { icon: <Droplets className="w-4 h-4" />, color: 'text-crimson', bg: 'bg-crimson/10', label: 'Donation' },
  emergency_request: { icon: <HeartPulse className="w-4 h-4" />, color: 'text-red-400', bg: 'bg-red-400/10', label: 'Emergency' },
  badge_earned: { icon: <Award className="w-4 h-4" />, color: 'text-yellow-400', bg: 'bg-yellow-400/10', label: 'Badge' },
  camp_upcoming: { icon: <Calendar className="w-4 h-4" />, color: 'text-emerald-400', bg: 'bg-emerald-400/10', label: 'Camp' },
  request_fulfilled: { icon: <CheckCircle className="w-4 h-4" />, color: 'text-blue-400', bg: 'bg-blue-400/10', label: 'Fulfilled' },
  health_alert: { icon: <Info className="w-4 h-4" />, color: 'text-purple-400', bg: 'bg-purple-400/10', label: 'Health' },
};

const Notifications: React.FC = () => {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.userId) {
      fetchNotifications();
    }
  }, [user]);

  const fetchNotifications = async () => {
    if (!user?.userId) return;
    try {
      const res = await getNotifications(String(user.userId));
      setNotifications(res.data);
    } catch (err) {
      showToast('Failed to load notifications', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await markNotificationRead(String(id));
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === id ? { ...n, is_read: true } : n))
      );
      showToast('Marked as read', 'success');
    } catch (err) {
      showToast('Failed to mark as read', 'error');
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">Notifications</h1>
          <p className="text-sm text-silver mt-1">
            {unreadCount > 0 ? `${unreadCount} unread notifications` : 'All caught up'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={() => {
              notifications.filter((n) => !n.is_read).forEach((n) => handleMarkRead(n.notification_id));
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-xs font-medium text-silver hover:text-white hover:bg-white/10 transition-all"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        )}
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="py-12 text-center">
            <div className="w-6 h-6 border-2 border-crimson/30 border-t-crimson rounded-full animate-spin mx-auto" />
          </div>
        ) : notifications.length === 0 ? (
          <GlassCard>
            <div className="text-center py-12">
              <Bell className="w-12 h-12 text-silver/30 mx-auto mb-4" />
              <p className="text-silver">No notifications yet</p>
            </div>
          </GlassCard>
        ) : (
          notifications.map((notif, i) => {
            const tConfig = typeConfig[notif.type] || typeConfig.health_alert;
            return (
              <motion.div
                key={notif.notification_id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <GlassCard
                  className={`!p-4 ${!notif.is_read ? 'border-l-4 border-l-crimson' : ''}`}
                  hover={!notif.is_read}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-10 h-10 rounded-xl ${tConfig.bg} flex items-center justify-center flex-shrink-0 ${tConfig.color}`}>
                      {tConfig.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs font-medium ${tConfig.color}`}>{tConfig.label}</span>
                        {!notif.is_read && (
                          <span className="w-2 h-2 rounded-full bg-crimson" />
                        )}
                      </div>
                      <h4 className="text-sm font-medium text-white">{notif.title}</h4>
                      <p className="text-xs text-silver mt-1">{notif.message}</p>
                      <p className="text-[10px] text-silver/50 mt-2">
                        {new Date(notif.created_at).toLocaleString()}
                      </p>
                    </div>
                    {!notif.is_read && (
                      <button
                        onClick={() => handleMarkRead(notif.notification_id)}
                        className="px-3 py-1.5 bg-white/5 rounded-lg text-xs text-silver hover:text-white hover:bg-white/10 transition-all flex-shrink-0"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </GlassCard>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Notifications;
