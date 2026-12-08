import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { resetMockAuthState } from '@/services/spec01-client';

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockAuthState();
  });

  it('renders the offline PIN lock screen for Tiendas Bros', async () => {
    render(<App />);
    expect(await screen.findByText('Tiendas Bros')).toBeInTheDocument();
    expect(screen.getByText('Kevin Bonilla')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
  });
});
