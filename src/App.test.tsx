import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('BDD: Arranque inicial de Tiendas Bros POS', () => {
  it('Dado la aplicación recién montada, Cuando se renderiza App, Entonces muestra el título y aplica el tema plano neutro', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Tiendas Bros POS' })).toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-primary')).toBe('neutral');
  });
});
