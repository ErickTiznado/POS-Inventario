import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { resetMockAuthState } from '@/services/spec01-client';

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockAuthState();
  });

  it('renders the PIN-only lock screen without exposing user names', async () => {
    render(<App />);
    expect(await screen.findByText('Tiendas Bros')).toBeInTheDocument();
    expect(screen.getByLabelText('PIN de 4 dígitos')).toBeInTheDocument();
    expect(screen.queryByText('Kevin Bonilla')).not.toBeInTheDocument();
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
  });
});
