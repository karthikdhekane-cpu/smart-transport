'use client';
import { motion } from 'framer-motion';
import clsx from 'clsx';

interface MetricCardProps {
  label: string;
  value: string;
  detail?: string;
  icon: string;
  tone?: 'green' | 'amber' | 'red';
}

export default function MetricCard({ label, value, detail, icon, tone = 'green' }: MetricCardProps) {
  const colorMap: Record<'green' | 'amber' | 'red', string> = {
    green: 'text-[#00C853] neon-text',
    amber: 'text-[#FFD700] gold-text',
    red: 'text-red-400',
  };

  const bgMap: Record<'green' | 'amber' | 'red', string> = {
    green: 'glass-green',
    amber: 'glass-gold',
    red: 'bg-red-500/10 border border-red-500/20',
  };

  const subTone = tone === 'green' ? 'green' : tone === 'amber' ? 'amber' : 'red';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      className={clsx('rounded-2xl p-4 flex items-center gap-4', bgMap[tone])}
    >
      <div className="text-2xl">{icon}</div>
      <div>
        <div className={clsx('text-xl font-black', colorMap[subTone])}>{value}</div>
        <div className="text-xs text-gray-400 mt-0.5">{label}</div>
        {detail && <div className="text-xs text-gray-500 mt-0.5">{detail}</div>}
      </div>
    </motion.div>
  );
}
