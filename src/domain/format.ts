const USD_CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const UNIT_COST_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatCurrencyUsd(amountUsd: number): string {
  return USD_CURRENCY_FORMATTER.format(amountUsd);
}

export function formatUnitCostUsd(unitCostUsd: number): string {
  return UNIT_COST_FORMATTER.format(unitCostUsd);
}

export function formatPercentage(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function formatStockQuantity(quantity: number): string {
  if (Number.isInteger(quantity)) {
    return String(quantity);
  }
  return Number(quantity.toFixed(4)).toString();
}
