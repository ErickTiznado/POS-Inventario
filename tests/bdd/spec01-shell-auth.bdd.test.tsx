import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { resetMockAuthState } from '@/services/spec01-client';

describe('Spec 01 BDD — Acceso offline por PIN, barra de estado y personalización', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockAuthState();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-primary');
  });

  it('Dado un dispositivo vinculado, cuando Ana (cajero) ingresa su PIN 0000, abre Caja y oculta Dashboard, Compras y Ajustes', async () => {
    const user = userEvent.setup();
    render(<App />);

    const anaButton = await screen.findByRole('radio', { name: /Ana/i });
    await user.click(anaButton);

    const pinInput = screen.getByLabelText('PIN de 4 dígitos');
    await user.type(pinInput, '0000');

    expect(await screen.findByText('Caja (Punto de Venta)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Compras' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajustes' })).not.toBeInTheDocument();
  });

  it('Dado un usuario en bloqueo PIN, cuando falla 5 veces consecutivas, se bloquea durante 30 segundos', async () => {
    const user = userEvent.setup();
    render(<App />);

    const pinInput = await screen.findByLabelText('PIN de 4 dígitos');

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await user.type(pinInput, '9999');
    }

    expect(await screen.findByText('Acceso bloqueado temporalmente')).toBeInTheDocument();
    expect(pinInput).toBeDisabled();
  });

  it('Dado Kevin Bonilla (owner), cuando guarda color primario Verde Petróleo y modo Oscuro, se aplican al documento', async () => {
    const user = userEvent.setup();
    render(<App />);

    const pinInput = await screen.findByLabelText('PIN de 4 dígitos');
    await user.type(pinInput, '1234');

    const ajustesButton = await screen.findByRole('button', { name: 'Ajustes' });
    await user.click(ajustesButton);

    expect(await screen.findByRole('heading', { name: 'Personalización' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Verde Petróleo/i }));
    await user.click(screen.getByRole('radio', { name: /Oscuro/i }));
    await user.click(screen.getByRole('button', { name: 'Guardar Personalización' }));

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-primary')).toBe('teal');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
  });
});
