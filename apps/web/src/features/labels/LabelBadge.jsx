import React from 'react';
import { X } from 'lucide-react';
import { Pill, PillIndicator, PillButton } from '../../components/kibo-ui/index.js';

export function LabelBadge({ label, onRemove, size = 'sm' }) {
  if (!label) return null;

  const color = label.color || '#8B7CFF';
  const isSmall = size === 'sm';

  return (
    <Pill
      className={isSmall ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}
      style={{
        borderColor: `${color}45`,
        color: 'var(--text-primary)',
      }}
    >
      <PillIndicator color={color} />
      <span className="max-w-[120px] truncate">{label.name}</span>
      {onRemove && (
        <PillButton
          onClick={(e) => {
            e.stopPropagation();
            onRemove(label.id || label._id);
          }}
          className="-mr-1 hover:text-text-primary"
          title={`Remove ${label.name}`}
          aria-label={`Remove ${label.name}`}
        >
          <X className="h-3 w-3" />
        </PillButton>
      )}
    </Pill>
  );
}

export default LabelBadge;
