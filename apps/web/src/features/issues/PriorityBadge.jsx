import React from 'react';
import { AlertCircle, SignalHigh, SignalMedium, SignalLow, Minus } from 'lucide-react';

export function PriorityBadge({ priority = 'none', showLabel = false }) {
  const configs = {
    urgent: {
      label: 'Urgent',
      icon: AlertCircle,
      color: 'text-danger',
      bg: 'bg-danger/10 border-danger/25',
    },
    high: {
      label: 'High',
      icon: SignalHigh,
      color: 'text-warning',
      bg: 'bg-warning/10 border-warning/25',
    },
    medium: {
      label: 'Medium',
      icon: SignalMedium,
      color: 'text-accent',
      bg: 'bg-accent/10 border-accent/25',
    },
    low: {
      label: 'Low',
      icon: SignalLow,
      color: 'text-text-muted',
      bg: 'bg-surface-active border-border',
    },
    none: {
      label: 'No priority',
      icon: Minus,
      color: 'text-text-muted',
      bg: 'bg-surface border-border',
    },
  };

  const config = configs[priority] || configs.none;
  const Icon = config.icon;

  if (!showLabel) {
    return (
      <span
        title={`Priority: ${config.label}`}
        className={`p-1 rounded flex items-center justify-center ${config.color}`}
      >
        <Icon className="w-3.5 h-3.5" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border ${config.bg} ${config.color}`}
    >
      <Icon className="w-3 h-3" />
      <span>{config.label}</span>
    </span>
  );
}

export default PriorityBadge;
