import React from 'react';
import { X } from 'lucide-react';

export function LabelBadge({ label, onRemove, size = 'sm' }) {
  if (!label) return null;

  const color = label.color || '#8B7CFF';
  const isSmall = size === 'sm';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border transition-colors ${
        isSmall ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1'
      }`}
      style={{
        backgroundColor: `${color}15`,
        borderColor: `${color}35`,
        color: color,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: color }}
      />
      <span className="truncate max-w-[120px]">{label.name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(label.id || label._id);
          }}
          className="hover:opacity-75 transition-opacity -mr-0.5"
          title={`Remove ${label.name}`}
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </span>
  );
}

export default LabelBadge;
