import React from 'react';
import { cn } from '../../lib/utils.js';

const STATUS_STYLES = {
  backlog: {
    container: 'bg-surface border-border text-text-muted',
    dot: 'bg-text-muted',
  },
  unstarted: {
    container: 'bg-surface border-border text-text-secondary',
    dot: 'bg-text-secondary',
  },
  planned: {
    container: 'bg-surface border-border text-text-secondary',
    dot: 'bg-text-secondary',
  },
  started: {
    container: 'bg-surface border-accent/35 text-text-primary',
    dot: 'bg-accent-solid',
  },
  in_progress: {
    container: 'bg-surface border-accent/35 text-text-primary',
    dot: 'bg-accent-solid',
  },
  completed: {
    container: 'bg-surface border-success/35 text-success',
    dot: 'bg-success',
  },
  online: {
    container: 'bg-surface border-success/35 text-success',
    dot: 'bg-success',
  },
  warning: {
    container: 'bg-surface border-warning/35 text-warning',
    dot: 'bg-warning',
  },
  degraded: {
    container: 'bg-surface border-warning/35 text-warning',
    dot: 'bg-warning',
  },
  offline: {
    container: 'bg-surface border-danger/35 text-danger',
    dot: 'bg-danger',
  },
  danger: {
    container: 'bg-surface border-danger/35 text-danger',
    dot: 'bg-danger',
  },
  canceled: {
    container: 'bg-surface border-border text-text-muted',
    dot: 'bg-text-muted',
  },
};

const StatusContext = React.createContext({ status: 'unstarted' });

export function Status({ className, status = 'unstarted', children, ...props }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.unstarted;

  return (
    <StatusContext.Provider value={{ status, style }}>
      <span
        data-status={status}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium leading-4 whitespace-nowrap transition-colors',
          style.container,
          className
        )}
        {...props}
      >
        {children}
      </span>
    </StatusContext.Provider>
  );
}

export function StatusIndicator({ className, color, ...props }) {
  const { style } = React.useContext(StatusContext);

  return (
    <span
      aria-hidden="true"
      className={cn('h-1.5 w-1.5 shrink-0 rounded-full', !color && style?.dot, className)}
      style={color ? { backgroundColor: color } : undefined}
      {...props}
    />
  );
}

export function StatusLabel({ className, children, ...props }) {
  return (
    <span className={cn('leading-4', className)} {...props}>
      {children}
    </span>
  );
}
