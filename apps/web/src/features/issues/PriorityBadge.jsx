import React from 'react';
import { AlertCircle, SignalHigh, SignalMedium, SignalLow, Minus } from 'lucide-react';
import { Pill, PillIcon } from '../../components/kibo-ui/index.js';

const PRIORITY_CONFIGS = {
  urgent: {
    label: 'Urgent',
    icon: AlertCircle,
    variant: 'danger',
    iconClass: 'text-danger',
  },
  high: {
    label: 'High',
    icon: SignalHigh,
    variant: 'warning',
    iconClass: 'text-warning',
  },
  medium: {
    label: 'Medium',
    icon: SignalMedium,
    variant: 'accent',
    iconClass: 'text-accent',
  },
  low: {
    label: 'Low',
    icon: SignalLow,
    variant: 'default',
    iconClass: 'text-text-muted',
  },
  none: {
    label: 'No priority',
    icon: Minus,
    variant: 'ghost',
    iconClass: 'text-text-muted',
  },
};

export function PriorityBadge({ priority = 'none', showLabel = false }) {
  const config = PRIORITY_CONFIGS[priority] || PRIORITY_CONFIGS.none;
  const Icon = config.icon;

  if (!showLabel) {
    return (
      <span
        title={`Priority: ${config.label}`}
        className={`inline-flex items-center justify-center rounded p-1 ${config.iconClass}`}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
    );
  }

  return (
    <Pill variant={config.variant} className="text-[11px]">
      <PillIcon icon={Icon} className={config.iconClass} />
      <span>{config.label}</span>
    </Pill>
  );
}

export default PriorityBadge;
