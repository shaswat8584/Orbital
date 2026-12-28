import React from 'react';
import { cn } from '../../lib/utils.js';

export function Table({ className, wrapperClassName, children, ...props }) {
  return (
    <div
      className={cn(
        'theme-table w-full overflow-x-auto rounded-lg border border-border bg-surface',
        wrapperClassName
      )}
    >
      <table className={cn('w-full border-collapse text-left text-xs', className)} {...props}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ className, children, ...props }) {
  return (
    <thead
      className={cn(
        'border-b border-border bg-surface text-xs font-medium text-text-muted',
        className
      )}
      {...props}
    >
      {children}
    </thead>
  );
}

export function TableBody({ className, children, ...props }) {
  return (
    <tbody className={cn('divide-y divide-border', className)} {...props}>
      {children}
    </tbody>
  );
}

export function TableRow({ className, children, ...props }) {
  return (
    <tr
      className={cn('h-10 transition-colors hover:bg-surface-hover', className)}
      {...props}
    >
      {children}
    </tr>
  );
}

export function TableHead({ className, children, ...props }) {
  return (
    <th
      className={cn('h-9 px-4 py-2 text-left font-medium text-text-muted whitespace-nowrap', className)}
      {...props}
    >
      {children}
    </th>
  );
}

export function TableCell({ className, children, ...props }) {
  return (
    <td className={cn('px-4 py-2 align-middle text-text-primary', className)} {...props}>
      {children}
    </td>
  );
}

export function TableEmpty({ colSpan = 1, className, children }) {
  return (
    <tr>
      <td colSpan={colSpan} className={cn('px-4 py-12 text-center text-xs text-text-muted', className)}>
        {children}
      </td>
    </tr>
  );
}
