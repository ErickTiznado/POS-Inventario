export type BarcodeSource = 'hid' | 'camera' | 'lan_remote';

export interface BarcodeScanEvent {
  readonly code: string;
  readonly source: BarcodeSource;
  readonly scannedAtMs: number;
}

export interface PosPresentationDto {
  readonly id: string;
  readonly name: string;
  readonly unitsQuantityX10k: number;
  readonly salePriceCents: number;
  readonly barcode: string | null;
}

export interface PosProductDto {
  readonly id: string;
  readonly internalCode: number;
  readonly name: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly salePriceCents: number | null;
  readonly currentStockX10k: number;
  readonly minStockX10k: number;
  readonly isQuickAccess: boolean;
  readonly isTaxExempt: boolean;
  readonly presentations: readonly PosPresentationDto[];
}

export interface BarcodeLookupResultDto {
  readonly product: PosProductDto;
  readonly matchedPresentationId: string | null;
}

export interface CartLineState {
  readonly lineKey: string;
  readonly productId: string | null;
  readonly internalCode: number | null;
  readonly productName: string;
  readonly presentationId: string | null;
  readonly presentationName: string | null;
  readonly unitsPerPresentationX10k: number;
  readonly lineQuantity: number;
  readonly unitPriceCents: number;
  readonly lineTotalCents: number;
  readonly theoreticalStockX10k: number | null;
  readonly isStockInsufficient: boolean;
  readonly isManualPrice: boolean;
  readonly isManualItem: boolean;
  readonly manualUnitCostMicroUsd: number | null;
  readonly authorizedByUserId: string | null;
  readonly justScannedAt: number | null;
  readonly availablePresentations: readonly PosPresentationDto[];
  readonly baseUnitPriceCents: number | null;
}

export interface CompleteCashSaleItemInput {
  readonly productId: string | null;
  readonly presentationId: string | null;
  readonly productNameSnapshot: string;
  readonly lineQuantity: number;
  readonly unitsPerPresentationX10k: number;
  readonly unitPriceCents: number;
  readonly isManualPrice: boolean;
  readonly isManualItem: boolean;
  readonly manualUnitCostMicroUsd: number | null;
  readonly authorizedByUserId: string | null;
}

export interface CompleteCashSaleInput {
  readonly userId: string;
  readonly cashSessionId: string;
  readonly cashReceivedCents: number;
  readonly items: readonly CompleteCashSaleItemInput[];
}

export interface CompleteCashSaleResultDto {
  readonly saleId: string;
  readonly ticketNumber: string;
  readonly totalCents: number;
  readonly cashReceivedCents: number;
  readonly changeGivenCents: number;
  readonly printStatus: 'printed' | 'unprinted';
}

export interface SessionTicketItemDto {
  readonly productName: string;
  readonly quantityUnitsX10k: number;
  readonly unitPriceCents: number;
  readonly lineTotalCents: number;
}

export interface SessionTicketSummaryDto {
  readonly id: string;
  readonly ticketNumber: string;
  readonly soldAtIso: string;
  readonly cashierName: string;
  readonly itemCount: number;
  readonly totalCents: number;
  readonly cashReceivedCents: number;
  readonly changeGivenCents: number;
  readonly status: 'completed' | 'voided';
  readonly printStatus: 'printed' | 'unprinted';
  readonly items: readonly SessionTicketItemDto[];
}

export const UNIT_X10K = 10_000;

export function formatCentsUsd(cents: number): string {
  const dollars = cents / 100;
  return `$${dollars.toFixed(2)}`;
}

export function formatStockX10k(stockX10k: number): string {
  const value = stockX10k / UNIT_X10K;
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(2).replace(/\.?0+$/, '');
}
