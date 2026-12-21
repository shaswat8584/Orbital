import React from 'react';
import {
  Status,
  StatusIndicator,
  StatusLabel,
} from '../../components/kibo-ui/index.js';

const VALID_CATEGORIES = new Set([
  'backlog',
  'unstarted',
  'started',
  'completed',
  'canceled',
]);

export function StatusPill({ status, category = 'unstarted', size = 'sm' }) {
  const resolvedCategory = VALID_CATEGORIES.has(category) ? category : 'unstarted';
  const isSmall = size === 'sm';

  return (
    <Status
      status={resolvedCategory}
      className={isSmall ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'}
    >
      <StatusIndicator />
      <StatusLabel>{status || resolvedCategory}</StatusLabel>
    </Status>
  );
}

export default StatusPill;
