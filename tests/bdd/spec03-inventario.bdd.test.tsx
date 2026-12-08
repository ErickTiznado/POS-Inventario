import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/App';
import { resetMockAuthState } from '@/services/spec01-client';
import { resetMockInventoryState } from '@/services/spec03-client';

async function loginAndGoToInventory(pin: string) {
  const user = userEvent.setup();
  render(<App />);

  const pinInput = await screen.findByLabelText('PIN de 4 dígitos');
  await user.type(pinInput, pin);

  const inventoryNav = await screen.findByRole('button', { name: 'Inventario' });
  await user.click(inventoryNav);

  await screen.findByRole('heading', { name: 'Inventario' });
  return user;
}

describe('Spec 03 BDD — Inventario, Seguridad por Rol y Catálogos', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockAuthState();
    resetMockInventoryState();
  });

  it('Dado un Cajero (0000), cuando abre Inventario, oculta costos, márgenes, KPIs financieros y creación de productos', async () => {
    await loginAndGoToInventory('0000');

    expect(await screen.findByText('Productos activos')).toBeInTheDocument();
    expect(screen.queryByText('Valor inventario')).not.toBeInTheDocument();
    expect(screen.queryByText('Ganancia potencial')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nuevo Producto/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Proveedores' })).not.toBeInTheDocument();
  });

  it('Dado el Dueño (1234), cuando filtra por Sin precio y luego abre Reposición, muestra #355 y los grupos por proveedor', async () => {
    const user = await loginAndGoToInventory('1234');

    expect(await screen.findByText('Valor inventario')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Sin precio' }));
    expect(await screen.findByText('Pan tostado BIMBO')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Reposición' }));
    expect(await screen.findByText('La Constancia / ILC')).toBeInTheDocument();
  }, 15_000);
});
