import React from 'react';
import { cn } from '../../lib/utils.js';

function getInitials(name) {
  if (!name || typeof name !== 'string') return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

export function AvatarStack({
  items = [],
  max = 3,
  size = 'md',
  className,
}) {
  const visible = items.slice(0, max);
  const overflow = Math.max(0, items.length - visible.length);
  const sizeClass =
    size === 'sm'
      ? 'h-5 w-5 text-[10px]'
      : size === 'lg'
        ? 'h-7 w-7 text-xs'
        : 'h-6 w-6 text-xs';

  return (
    <div className={cn('flex items-center -space-x-1', className)}>
      {visible.map((item, idx) => {
        const name = item?.name || item?.email || 'User';
        const src = item?.avatarUrl || item?.src;
        const key = item?.id || item?._id || item?.email || `${name}-${idx}`;

        if (src) {
          return (
            <img
              key={key}
              src={src}
              alt={name}
              title={name}
              className={cn(
                sizeClass,
                'shrink-0 rounded-md border border-border bg-surface object-cover'
              )}
            />
          );
        }

        return (
          <span
            key={key}
            title={name}
            className={cn(
              sizeClass,
              'inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-surface font-mono font-medium tabular-nums text-text-primary'
            )}
          >
            {getInitials(name)}
          </span>
        );
      })}
      {overflow > 0 && (
        <span
          className={cn(
            sizeClass,
            'inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-surface-hover font-mono font-medium tabular-nums text-text-muted'
          )}
          title={`${overflow} more`}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}
