import React from 'react';
import { CircleDashed, Circle, Clock, CheckCircle2, XCircle } from 'lucide-react';

export function StatusPill({ status, category = 'unstarted', size = 'sm' }) {
  const categoryConfigs = {
    backlog: {
      icon: CircleDashed,
      color: 'text-text-muted',
      bg: 'bg-surface border-border',
    },
    unstarted: {
      icon: Circle,
      color: 'text-text-secondary',
      bg: 'bg-surface border-border',
    },
    started: {
      icon: Clock,
      color: 'text-accent',
      bg: 'bg-accent/10 border-accent/25',
    },
    completed: {
      icon: CheckCircle2,
      color: 'text-success',
      bg: 'bg-success/10 border-success/25',
    },
    canceled: {
      icon: XCircle,
      color: 'text-text-muted',
      bg: 'bg-surface border-border',
    },
  };

  const config = categoryConfigs[category] || categoryConfigs.unstarted;
  const Icon = config.icon;

  const isSmall = size === 'sm';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border ${config.bg} ${config.color}`}
    >
      <Icon className={isSmall ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      <span>{status || category}</span>
    </span>
  );
}

export default StatusPill;
