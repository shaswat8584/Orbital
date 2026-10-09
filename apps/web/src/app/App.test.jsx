import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { App } from './App.jsx';

describe('App Component', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              status: 'ok',
              service: 'orbital-api',
              uptime: 42,
              database: { status: 'connected' },
            }),
        })
      )
    );
  });

  it('renders Orbital header and branding', async () => {
    render(<App />);
    expect(screen.getByText('Orbital')).toBeInTheDocument();
    expect(screen.getByText('Orbital Foundation')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Online')).toBeInTheDocument();
    });
  });

  it('renders system status cards', async () => {
    render(<App />);
    expect(screen.getByText('Express API')).toBeInTheDocument();
    expect(screen.getByText('MongoDB')).toBeInTheDocument();
    expect(screen.getByText('Monorepo')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Connected')).toBeInTheDocument();
    });
  });

  it('renders Phase 0 checklist', async () => {
    render(<App />);
    expect(screen.getByText('Phase 0 Checklist Completed')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Online')).toBeInTheDocument();
    });
  });
});
