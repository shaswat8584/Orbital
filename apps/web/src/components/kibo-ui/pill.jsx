import React from 'react';
import { cn } from '../../lib/utils.js';

const PILL_VARIANTS = {
  default: 'bg-surface border-border text-text-secondary',
  accent: 'bg-surface-active border-accent/40 text-text-primary',
  success: 'bg-surface border-success/30 text-success',
  warning: 'bg-surface border-warning/30 text-warning',
  danger: 'bg-surface border-danger/30 text-danger',
  ghost: 'bg-transparent border-border text-text-muted',
};

export function Pill({ className, variant = 'default', children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium leading-4 whitespace-nowrap transition-colors',
        PILL_VARIANTS[variant] || PILL_VARIANTS.default,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function PillIndicator({ className, color, variant = 'default', ...props }) {
  const variantColors = {
    default: 'bg-text-muted',
    accent: 'bg-accent-solid',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  };

  return (
    <span
      aria-hidden="true"
      className={cn(
        'h-1.5 w-1.5 shrink-0 rounded-full',
        !color && (variantColors[variant] || variantColors.default),
        className
      )}
      style={color ? { backgroundColor: color } : undefined}
      {...props}
    />
  );
}

export function PillAvatar({ className, src, name, alt, ...props }) {
  const initials = (name || alt || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  if (src) {
    return (
      <img
        src={src}
        alt={alt || name || 'User avatar'}
        className={cn(
          'h-4 w-4 shrink-0 rounded border border-border object-cover',
          className
        )}
        {...props}
      />
    );
  }

  return (
    <span
      className={cn(
        'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-border bg-surface-hover font-mono text-[10px] font-medium tabular-nums text-text-primary',
        className
      )}
      {...props}
    >
      {initials || '?'}
    </span>
  );
}

export function PillAvatarGroup({ className, children, ...props }) {
  return (
    <div className={cn('flex items-center -space-x-1', className)} {...props}>
      {children}
    </div>
  );
}

export function PillIcon({ className, icon: Icon, ...props }) {
  if (!Icon) return null;
  return <Icon className={cn('h-3 w-3 shrink-0', className)} {...props} />;
}

export function PillStatus({ className, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border-r border-border pr-1.5',
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function PillButton({ className, type = 'button', children, ...props }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center rounded p-0.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function PillDelta({ className, value, ...props }) {
  const num = Number(value);
  const isPositive = num > 0;
  const isNegative = num < 0;

  return (
    <span
      className={cn(
        'font-mono text-[11px] font-medium tabular-nums',
        isPositive && 'text-success',
        isNegative && 'text-danger',
        !isPositive && !isNegative && 'text-text-muted',
        className
      )}
      {...props}
    >
      {isPositive ? `+${num}` : `${num}`}
    </span>
  );
}
