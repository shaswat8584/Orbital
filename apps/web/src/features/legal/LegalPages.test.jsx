import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import PrivacyPolicyView from './PrivacyPolicyView.jsx';
import DeleteAccountInfoView from './DeleteAccountInfoView.jsx';

const future = { v7_startTransition: true, v7_relativeSplatPath: true };

it('shows the privacy policy with deletion steps and a contact address', () => {
  render(
    <MemoryRouter future={future}>
      <PrivacyPolicyView />
    </MemoryRouter>
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Deleting your account' })).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: /@/ })[0].getAttribute('href')).toMatch(/^mailto:/);
});

it('confirms a finished deletion on the public deletion page', () => {
  render(
    <MemoryRouter initialEntries={['/delete-account?done=1']} future={future}>
      <DeleteAccountInfoView />
    </MemoryRouter>
  );
  expect(screen.getByRole('status')).toHaveTextContent('Your account has been deleted.');
  expect(screen.getByRole('heading', { name: 'What is kept' })).toBeInTheDocument();
});
