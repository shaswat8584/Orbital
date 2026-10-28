import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LabelBadge } from './LabelBadge.jsx';

describe('LabelBadge component', () => {
  it('renders label name and color dot', () => {
    const label = { id: 'l-1', name: 'Frontend Bug', color: '#F85149' };
    render(<LabelBadge label={label} />);

    expect(screen.getByText('Frontend Bug')).toBeInTheDocument();
  });

  it('triggers onRemove callback when remove button clicked', () => {
    const label = { id: 'l-1', name: 'Urgent', color: '#8B7CFF' };
    const handleRemove = vi.fn();
    render(<LabelBadge label={label} onRemove={handleRemove} />);

    const removeBtn = screen.getByTitle('Remove Urgent');
    expect(removeBtn).toBeInTheDocument();

    fireEvent.click(removeBtn);
    expect(handleRemove).toHaveBeenCalledWith('l-1');
  });

  it('does not render remove button if onRemove is omitted', () => {
    const label = { id: 'l-2', name: 'Design', color: '#58A6FF' };
    render(<LabelBadge label={label} />);

    expect(screen.queryByTitle(/Remove/i)).not.toBeInTheDocument();
  });
});
