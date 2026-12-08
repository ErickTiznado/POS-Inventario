import { expect, test } from '@playwright/test';

test.describe('Tiendas Bros POS — Smoke E2E (PC & Tablet)', () => {
  test('renders application shell with flat neutral theme without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        consoleErrors.push(message.text());
      }
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Tiendas Bros POS' })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
