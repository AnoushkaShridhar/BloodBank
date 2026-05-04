import React from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  glow?: boolean;
  delay?: number;
}

const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className,
  hover = true,
  glow = false,
  delay = 0,
}) => {
  return (
    <motion.div
      initial={{ rotateX: 90, opacity: 0, y: 50 }}
      animate={{ rotateX: 0, opacity: 1, y: 0 }}
      transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay }}
      style={{ transformOrigin: 'center top', perspective: 1000 }}
      className={cn(
        'glass-card p-6 transition-all duration-300',
        hover && 'hover:-translate-y-1 hover:shadow-glass cursor-pointer',
        glow && 'glow-crimson',
        className
      )}
    >
      {children}
    </motion.div>
  );
};

export default GlassCard;
