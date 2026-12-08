export type InventoryFilterChip =
  | 'all'
  | 'low_stock'
  | 'out_of_stock'
  | 'negative_stock'
  | 'no_barcode'
  | 'no_price'
  | 'needs_count'
  | 'quick_access';

export interface InventoryKpiSummaryDto {
  readonly activeProductsCount: number;
  readonly totalUnitsX10k: number;
  readonly lowStockCount: number;
  readonly inventoryValueCents: number | null;
  readonly potentialProfitCents: number | null;
}

export interface InventoryProductRowDto {
  readonly id: string;
  readonly internalCode: number;
  readonly name: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly supplierId: string;
  readonly supplierName: string;
  readonly barcodeCount: number;
  readonly currentStockX10k: number;
  readonly minStockX10k: number;
  readonly salePriceCents: number | null;
  readonly avgUnitCostMicroUsd: number | null;
  readonly marginBps: number | null;
  readonly isQuickAccess: boolean;
  readonly isTaxExempt: boolean;
  readonly needsPhysicalCount: boolean;
  readonly isActive: boolean;
}

export interface ProductBarcodeDto {
  readonly id: string;
  readonly barcode: string;
  readonly label: string | null;
  readonly createdAtIso: string;
}

export interface ProductPresentationDetailDto {
  readonly id: string;
  readonly name: string;
  readonly unitsQuantityX10k: number;
  readonly salePriceCents: number;
  readonly barcode: string | null;
}

export interface ProductDetailDto extends InventoryProductRowDto {
  readonly unitsPerPackage: number | null;
  readonly lastPackageCostCents: number | null;
  readonly barcodes: readonly ProductBarcodeDto[];
  readonly presentations: readonly ProductPresentationDetailDto[];
}

export interface UpsertProductInput {
  readonly id?: string | null;
  readonly name: string;
  readonly categoryId: string;
  readonly supplierId: string;
  readonly salePriceCents: number | null;
  readonly minStockX10k: number;
  readonly unitsPerPackage: number | null;
  readonly isQuickAccess: boolean;
  readonly isTaxExempt: boolean;
  readonly isActive: boolean;
  readonly initialStockX10k?: number;
}

export interface UpsertPresentationInput {
  readonly id?: string | null;
  readonly productId: string;
  readonly name: string;
  readonly unitsQuantityX10k: number;
  readonly salePriceCents: number;
  readonly barcode: string | null;
}

export interface ProductKardexEntryDto {
  readonly id: string;
  readonly occurredAtIso: string;
  readonly movementType:
    | 'initial_balance'
    | 'purchase'
    | 'sale'
    | 'sale_void'
    | 'physical_count'
    | 'manual_adjustment';
  readonly quantityDeltaX10k: number;
  readonly resultingBalanceX10k: number;
  readonly unitCostSnapshotMicroUsd: number | null;
  readonly referenceLabel: string;
  readonly userName: string;
}

export interface SupplierReorderGroupDto {
  readonly supplierId: string;
  readonly supplierName: string;
  readonly supplierPhone: string | null;
  readonly items: readonly {
    readonly productId: string;
    readonly internalCode: number;
    readonly name: string;
    readonly currentStockX10k: number;
    readonly minStockX10k: number;
    readonly deficitX10k: number;
    readonly unitsPerPackage: number | null;
    readonly suggestedPackages: number | null;
    readonly lastPackageCostCents: number | null;
  }[];
}

export interface CategoryDto {
  readonly id: string;
  readonly name: string;
  readonly productCount: number;
}

export interface SupplierDto {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly notes: string | null;
  readonly productCount: number;
}

export interface PagedResultDto<T> {
  readonly items: readonly T[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export function formatMarginBps(marginBps: number | null): string {
  if (marginBps === null) {
    return '—';
  }
  return `${(marginBps / 100).toFixed(1)}%`;
}

export function formatMicroUsd(microUsd: number | null): string {
  if (microUsd === null) {
    return '—';
  }
  const dollars = microUsd / 10_000;
  return `$${dollars.toFixed(2)}`;
}
