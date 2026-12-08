import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { resetMockAuthState } from '@/services/spec01-client';
import { resetMockPosState } from '@/services/spec02-client';

async function loginAndOpenRegister(pin: string) {
  const user = userEvent.setup();
  render(<App />);

  const pinInput = await screen.findByLabelText('PIN de 4 dígitos');
  await user.type(pinInput, pin);

  const openButton = await screen.findByRole('button', { name: 'Abrir Caja' });
  await user.click(openButton);

  const confirmOpen = await screen.findByRole('button', { name: 'Confirmar apertura' });
  await user.click(confirmOpen);

  await screen.findByText('TICKET');
  return user;
}

describe('Spec 02 BDD — Caja POS, Escáner Unificado y Cobro en Efectivo', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockAuthState();
    resetMockPosState();
  });

  it('Dado una caja abierta, cuando agrego Coca cola lata y cobro con +$5, calcula vuelto y guarda en historial', async () => {
    const user = await loginAndOpenRegister('1234');

    await user.click(await screen.findByRole('button', { name: /Coca cola lata/i }));
    await user.click(screen.getByRole('button', { name: /COBRAR \$1\.00/i }));

    await user.click(await screen.findByRole('button', { name: '+$5' }));
    expect(screen.getByText('$4.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Confirmar Cobro e Imprimir/i }));

    expect(await screen.findByText('Ticket vacío')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Historial/i }));
    expect(await screen.findByText('PC-000001')).toBeInTheDocument();
  }, 15_000);

  it('Dado el escáner por cámara, cuando detecta código de presentación 7411009990030, preselecciona Cartón 30 huevos ($5.00)', async () => {
    const user = await loginAndOpenRegister('1234');

    await user.click(screen.getByRole('button', { name: 'Escanear con cámara' }));
    const manualBarcodeInput = await screen.findByLabelText('Código de barras manual');
    await user.type(manualBarcodeInput, '7411009990030');
    await user.click(screen.getByRole('button', { name: 'Escanear' }));

    expect(await screen.findByRole('button', { name: /COBRAR \$5\.00/i })).toBeInTheDocument();
  });

  it('Dado Cerveza Regia con stock 1, cuando agrego 2 unidades, muestra aviso de stock insuficiente sin bloquear', async () => {
    const user = await loginAndOpenRegister('1234');

    const regiaButton = await screen.findByRole('button', { name: /Cerveza Regia 16 Oz/i });
    await user.click(regiaButton);
    await user.click(regiaButton);

    expect(
      await screen.findByText('Stock insuficiente en sistema — se marcará para conteo físico')
    ).toBeInTheDocument();
  });
});
