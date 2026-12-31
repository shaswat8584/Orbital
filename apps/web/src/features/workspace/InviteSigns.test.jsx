import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { InviteSigns } from './InviteSigns.jsx';

it('answers with the yes and no signs', () => {
  const onAccept = vi.fn();
  const onDecline = vi.fn();
  render(<InviteSigns question="Join Moon Bakery?" canDecline onAccept={onAccept} onDecline={onDecline} />);

  fireEvent.click(screen.getByRole('button', { name: 'Yes, join' }));
  fireEvent.click(screen.getByRole('button', { name: 'No, decline' }));

  expect(onAccept).toHaveBeenCalledTimes(1);
  expect(onDecline).toHaveBeenCalledTimes(1);
});

it('has no "no" sign for an invite link, and both stay still while an answer is sent', () => {
  const { container } = render(
    <InviteSigns question="Accepting invitation..." canDecline={false} picked="accept" disabled onAccept={() => {}} onDecline={() => {}} />
  );

  expect(screen.queryByRole('button', { name: 'No, decline' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Yes, join' })).toBeDisabled();
  expect(container.firstChild).toHaveAttribute('data-picked', 'accept');
});
