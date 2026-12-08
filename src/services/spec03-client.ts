import { invoke } from '@tauri-apps/api/core';
import { UNIT_X10K } from '@/domain/spec02';
import type {
  CategoryDto,
  InventoryFilterChip,
  InventoryKpiSummaryDto,
  InventoryProductRowDto,
  PagedResultDto,
  ProductBarcodeDto,
  ProductDetailDto,
  ProductKardexEntryDto,
  ProductPresentationDetailDto,
  SupplierDto,
  SupplierReorderGroupDto,
  UpsertPresentationInput,
  UpsertProductInput,
} from '@/domain/spec03';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function isMockOwner(actorUserId: string): boolean {
  return actorUserId.endsWith('000001');
}

function computeMarginBps(
  salePriceCents: number | null,
  avgUnitCostMicroUsd: number
): number | null {
  if (salePriceCents === null || salePriceCents <= 0) {
    return null;
  }
  const priceMicro = salePriceCents * 100;
  return Math.round(((priceMicro - avgUnitCostMicroUsd) * 10_000) / priceMicro);
}

interface MockCategory {
  id: string;
  name: string;
}

interface MockSupplier {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
}

interface MockProductRecord {
  id: string;
  internalCode: number;
  name: string;
  categoryId: string;
  supplierId: string;
  currentStockX10k: number;
  minStockX10k: number;
  salePriceCents: number | null;
  avgUnitCostMicroUsd: number;
  unitsPerPackage: number | null;
  lastPackageCostCents: number | null;
  isQuickAccess: boolean;
  isTaxExempt: boolean;
  needsPhysicalCount: boolean;
  isActive: boolean;
  barcodes: ProductBarcodeDto[];
  presentations: ProductPresentationDetailDto[];
  kardex: ProductKardexEntryDto[];
}

function createInitialCategories(): MockCategory[] {
  return [
    { id: 'cat-huevos', name: 'Huevos' },
    { id: 'cat-bebidas', name: 'Bebidas' },
    { id: 'cat-snacks', name: 'Snacks' },
    { id: 'cat-pan', name: 'Pan y Tortilla' },
    { id: 'cat-lacteos', name: 'Lácteos' },
  ];
}

function createInitialSuppliers(): MockSupplier[] {
  return [
    { id: 'sup-avicola', name: 'Avícola Salvadoreña', phone: '7890-1234', notes: 'Entrega lunes y jueves' },
    { id: 'sup-ilc', name: 'La Constancia / ILC', phone: '7123-4567', notes: 'Preventa martes' },
    { id: 'sup-bimbo', name: 'Grupo Bimbo', phone: '7456-7890', notes: 'Ruta matutina' },
    { id: 'sup-salud', name: 'Lácteos Salud', phone: '7011-2233', notes: null },
  ];
}

function createInitialProducts(): MockProductRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'prod-huevos',
      internalCode: 12,
      name: 'Huevos',
      categoryId: 'cat-huevos',
      supplierId: 'sup-avicola',
      currentStockX10k: 40 * UNIT_X10K,
      minStockX10k: 15 * UNIT_X10K,
      salePriceCents: 18,
      avgUnitCostMicroUsd: 1350,
      unitsPerPackage: 30,
      lastPackageCostCents: 405,
      isQuickAccess: true,
      isTaxExempt: false,
      needsPhysicalCount: false,
      isActive: true,
      barcodes: [],
      presentations: [
        {
          id: 'pres-medio-carton',
          name: 'Medio cartón (15)',
          unitsQuantityX10k: 15 * UNIT_X10K,
          salePriceCents: 250,
          barcode: '7411009990015',
        },
        {
          id: 'pres-carton-30',
          name: 'Cartón 30 huevos',
          unitsQuantityX10k: 30 * UNIT_X10K,
          salePriceCents: 500,
          barcode: '7411009990030',
        },
      ],
      kardex: [
        {
          id: 'k-1',
          occurredAtIso: now,
          movementType: 'initial_balance',
          quantityDeltaX10k: 40 * UNIT_X10K,
          resultingBalanceX10k: 40 * UNIT_X10K,
          unitCostSnapshotMicroUsd: 1350,
          referenceLabel: 'Saldo inicial',
          userName: 'Kevin Bonilla',
        },
      ],
    },
    {
      id: 'prod-coca-lata',
      internalCode: 45,
      name: 'Coca cola lata',
      categoryId: 'cat-bebidas',
      supplierId: 'sup-ilc',
      currentStockX10k: 44 * UNIT_X10K,
      minStockX10k: 12 * UNIT_X10K,
      salePriceCents: 100,
      avgUnitCostMicroUsd: 6800,
      unitsPerPackage: 24,
      lastPackageCostCents: 1632,
      isQuickAccess: true,
      isTaxExempt: false,
      needsPhysicalCount: false,
      isActive: true,
      barcodes: [
        { id: 'bc-coca-1', barcode: '7411001000011', label: 'Lata estándar', createdAtIso: now },
      ],
      presentations: [],
      kardex: [
        {
          id: 'k-2',
          occurredAtIso: now,
          movementType: 'purchase',
          quantityDeltaX10k: 44 * UNIT_X10K,
          resultingBalanceX10k: 44 * UNIT_X10K,
          unitCostSnapshotMicroUsd: 6800,
          referenceLabel: 'Compra #102',
          userName: 'Kevin Bonilla',
        },
      ],
    },
    {
      id: 'prod-regia-16',
      internalCode: 120,
      name: 'Cerveza Regia 16 Oz',
      categoryId: 'cat-bebidas',
      supplierId: 'sup-ilc',
      currentStockX10k: 1 * UNIT_X10K,
      minStockX10k: 6 * UNIT_X10K,
      salePriceCents: 125,
      avgUnitCostMicroUsd: 9200,
      unitsPerPackage: 12,
      lastPackageCostCents: 1104,
      isQuickAccess: true,
      isTaxExempt: false,
      needsPhysicalCount: true,
      isActive: true,
      barcodes: [
        { id: 'bc-regia-1', barcode: '7411005500160', label: 'Botella 16oz', createdAtIso: now },
      ],
      presentations: [],
      kardex: [
        {
          id: 'k-3',
          occurredAtIso: now,
          movementType: 'sale',
          quantityDeltaX10k: -2 * UNIT_X10K,
          resultingBalanceX10k: 1 * UNIT_X10K,
          unitCostSnapshotMicroUsd: 9200,
          referenceLabel: 'Ticket PC-000012',
          userName: 'Ana',
        },
      ],
    },
    {
      id: 'prod-pan-tostado',
      internalCode: 355,
      name: 'Pan tostado BIMBO',
      categoryId: 'cat-pan',
      supplierId: 'sup-bimbo',
      currentStockX10k: 5 * UNIT_X10K,
      minStockX10k: 3 * UNIT_X10K,
      salePriceCents: null,
      avgUnitCostMicroUsd: 11000,
      unitsPerPackage: 10,
      lastPackageCostCents: 1100,
      isQuickAccess: false,
      isTaxExempt: false,
      needsPhysicalCount: false,
      isActive: true,
      barcodes: [],
      presentations: [],
      kardex: [],
    },
    {
      id: 'prod-leche-salud',
      internalCode: 210,
      name: 'Leche Salud 1 Lt',
      categoryId: 'cat-lacteos',
      supplierId: 'sup-salud',
      currentStockX10k: 0,
      minStockX10k: 4 * UNIT_X10K,
      salePriceCents: 165,
      avgUnitCostMicroUsd: 13200,
      unitsPerPackage: 12,
      lastPackageCostCents: 1584,
      isQuickAccess: true,
      isTaxExempt: true,
      needsPhysicalCount: false,
      isActive: true,
      barcodes: [
        { id: 'bc-leche-1', barcode: '7411002200100', label: 'Caja 1Lt', createdAtIso: now },
      ],
      presentations: [],
      kardex: [],
    },
  ];
}

let mockCategories: MockCategory[] = createInitialCategories();
let mockSuppliers: MockSupplier[] = createInitialSuppliers();
let mockProducts: MockProductRecord[] = createInitialProducts();

export function resetMockInventoryState(): void {
  mockCategories = createInitialCategories();
  mockSuppliers = createInitialSuppliers();
  mockProducts = createInitialProducts();
}

function toRowDto(record: MockProductRecord, isOwner: boolean): InventoryProductRowDto {
  const categoryName =
    mockCategories.find((c) => c.id === record.categoryId)?.name ?? 'Sin categoría';
  const supplierName =
    mockSuppliers.find((s) => s.id === record.supplierId)?.name ?? 'Sin proveedor';

  return {
    id: record.id,
    internalCode: record.internalCode,
    name: record.name,
    categoryId: record.categoryId,
    categoryName,
    supplierId: record.supplierId,
    supplierName,
    barcodeCount: record.barcodes.length,
    currentStockX10k: record.currentStockX10k,
    minStockX10k: record.minStockX10k,
    salePriceCents: record.salePriceCents,
    avgUnitCostMicroUsd: isOwner ? record.avgUnitCostMicroUsd : null,
    marginBps: isOwner
      ? computeMarginBps(record.salePriceCents, record.avgUnitCostMicroUsd)
      : null,
    isQuickAccess: record.isQuickAccess,
    isTaxExempt: record.isTaxExempt,
    needsPhysicalCount: record.needsPhysicalCount,
    isActive: record.isActive,
  };
}

export async function getInventoryKpis(
  actorUserId: string
): Promise<InventoryKpiSummaryDto> {
  if (isTauriRuntime()) {
    return invoke<InventoryKpiSummaryDto>('get_inventory_kpis', { actorUserId });
  }
  const isOwner = isMockOwner(actorUserId);
  const active = mockProducts.filter((p) => p.isActive);
  const totalUnitsX10k = active.reduce((acc, p) => acc + p.currentStockX10k, 0);
  const lowStockCount = active.filter((p) => p.currentStockX10k <= p.minStockX10k).length;
  const inventoryValueCents = active.reduce((acc, p) => {
    if (p.currentStockX10k <= 0) {
      return acc;
    }
    return acc + Math.round((p.currentStockX10k * p.avgUnitCostMicroUsd) / 1_000_000);
  }, 0);
  const potentialProfitCents = active.reduce((acc, p) => {
    if (p.currentStockX10k <= 0 || p.salePriceCents === null) {
      return acc;
    }
    const unitProfitMicro = p.salePriceCents * 100 - p.avgUnitCostMicroUsd;
    return acc + Math.round((p.currentStockX10k * unitProfitMicro) / 1_000_000);
  }, 0);

  return {
    activeProductsCount: active.length,
    totalUnitsX10k,
    lowStockCount,
    inventoryValueCents: isOwner ? inventoryValueCents : null,
    potentialProfitCents: isOwner ? potentialProfitCents : null,
  };
}

export async function getInventoryPage(
  actorUserId: string,
  params: {
    query: string;
    filterChip: InventoryFilterChip;
    page: number;
    pageSize: number;
  }
): Promise<PagedResultDto<InventoryProductRowDto>> {
  if (isTauriRuntime()) {
    return invoke<PagedResultDto<InventoryProductRowDto>>('get_inventory_page', {
      actorUserId,
      query: params.query,
      filterChip: params.filterChip,
      page: params.page,
      pageSize: params.pageSize,
    });
  }
  const isOwner = isMockOwner(actorUserId);
  const trimmed = params.query.trim().toLowerCase();

  const filtered = mockProducts
    .map((record) => toRowDto(record, isOwner))
    .filter((row) => {
      if (trimmed) {
        const matchesName = row.name.toLowerCase().includes(trimmed);
        const matchesCode = String(row.internalCode) === trimmed;
        const record = mockProducts.find((p) => p.id === row.id);
        const matchesBarcode = record?.barcodes.some((b) => b.barcode.includes(trimmed));
        if (!matchesName && !matchesCode && !matchesBarcode) {
          return false;
        }
      }
      switch (params.filterChip) {
        case 'low_stock':
          return row.currentStockX10k > 0 && row.currentStockX10k <= row.minStockX10k;
        case 'out_of_stock':
          return row.currentStockX10k === 0;
        case 'negative_stock':
          return row.currentStockX10k < 0;
        case 'no_barcode':
          return row.barcodeCount === 0;
        case 'no_price':
          return row.salePriceCents === null;
        case 'needs_count':
          return row.needsPhysicalCount;
        case 'quick_access':
          return row.isQuickAccess;
        default:
          return true;
      }
    });

  const offset = (params.page - 1) * params.pageSize;
  return {
    items: filtered.slice(offset, offset + params.pageSize),
    totalCount: filtered.length,
    page: params.page,
    pageSize: params.pageSize,
  };
}

export async function getProductDetail(
  actorUserId: string,
  productId: string
): Promise<ProductDetailDto> {
  const isOwner = isMockOwner(actorUserId);
  const record = mockProducts.find((p) => p.id === productId);
  if (!record) {
    throw new Error('Producto no encontrado.');
  }
  return {
    ...toRowDto(record, isOwner),
    unitsPerPackage: record.unitsPerPackage,
    lastPackageCostCents: isOwner ? record.lastPackageCostCents : null,
    barcodes: [...record.barcodes],
    presentations: [...record.presentations],
  };
}

export async function upsertProduct(
  actorUserId: string,
  payload: UpsertProductInput
): Promise<string> {
  if (isTauriRuntime()) {
    return invoke<string>('upsert_product', { actorUserId, payload });
  }
  if (!isMockOwner(actorUserId)) {
    throw new Error('Esta acción requiere permisos de Dueño.');
  }
  if (payload.id) {
    mockProducts = mockProducts.map((p) =>
      p.id === payload.id
        ? {
            ...p,
            name: payload.name.trim(),
            categoryId: payload.categoryId,
            supplierId: payload.supplierId,
            salePriceCents: payload.salePriceCents,
            minStockX10k: payload.minStockX10k,
            unitsPerPackage: payload.unitsPerPackage,
            isQuickAccess: payload.isQuickAccess,
            isTaxExempt: payload.isTaxExempt,
            isActive: payload.isActive,
          }
        : p
    );
    return payload.id;
  }

  const nextCode =
    mockProducts.reduce((max, p) => Math.max(max, p.internalCode), 0) + 1;
  const newId = `prod-${Date.now()}`;
  const initialStock = payload.initialStockX10k ?? 0;
  mockProducts = [
    ...mockProducts,
    {
      id: newId,
      internalCode: nextCode,
      name: payload.name.trim(),
      categoryId: payload.categoryId,
      supplierId: payload.supplierId,
      currentStockX10k: initialStock,
      minStockX10k: payload.minStockX10k,
      salePriceCents: payload.salePriceCents,
      avgUnitCostMicroUsd: 0,
      unitsPerPackage: payload.unitsPerPackage,
      lastPackageCostCents: null,
      isQuickAccess: payload.isQuickAccess,
      isTaxExempt: payload.isTaxExempt,
      needsPhysicalCount: false,
      isActive: payload.isActive,
      barcodes: [],
      presentations: [],
      kardex:
        initialStock > 0
          ? [
              {
                id: `k-${Date.now()}`,
                occurredAtIso: new Date().toISOString(),
                movementType: 'initial_balance',
                quantityDeltaX10k: initialStock,
                resultingBalanceX10k: initialStock,
                unitCostSnapshotMicroUsd: 0,
                referenceLabel: 'Saldo inicial',
                userName: 'Kevin Bonilla',
              },
            ]
          : [],
    },
  ];
  return newId;
}

export async function addProductBarcode(
  actorUserId: string,
  productId: string,
  barcode: string,
  label: string | null
): Promise<ProductBarcodeDto> {
  const trimmed = barcode.trim();
  if (!trimmed) {
    throw new Error('Código de barras vacío.');
  }
  const duplicate = mockProducts.some(
    (p) =>
      p.barcodes.some((b) => b.barcode === trimmed) ||
      p.presentations.some((pr) => pr.barcode === trimmed)
  );
  if (duplicate) {
    throw new Error('Este código de barras ya está asignado a otro producto o presentación.');
  }
  const created: ProductBarcodeDto = {
    id: `bc-${Date.now()}`,
    barcode: trimmed,
    label: label?.trim() || null,
    createdAtIso: new Date().toISOString(),
  };
  mockProducts = mockProducts.map((p) =>
    p.id === productId ? { ...p, barcodes: [...p.barcodes, created] } : p
  );
  void actorUserId;
  return created;
}

export async function removeProductBarcode(
  actorUserId: string,
  productId: string,
  barcodeId: string
): Promise<void> {
  if (!isMockOwner(actorUserId)) {
    throw new Error('Solo el Dueño puede eliminar códigos de barras.');
  }
  mockProducts = mockProducts.map((p) =>
    p.id === productId
      ? { ...p, barcodes: p.barcodes.filter((b) => b.id !== barcodeId) }
      : p
  );
}

export async function upsertPresentation(
  actorUserId: string,
  payload: UpsertPresentationInput
): Promise<void> {
  if (!isMockOwner(actorUserId)) {
    throw new Error('Solo el Dueño puede gestionar presentaciones.');
  }
  const created: ProductPresentationDetailDto = {
    id: payload.id ?? `pres-${Date.now()}`,
    name: payload.name.trim(),
    unitsQuantityX10k: payload.unitsQuantityX10k,
    salePriceCents: payload.salePriceCents,
    barcode: payload.barcode?.trim() || null,
  };
  mockProducts = mockProducts.map((p) => {
    if (p.id !== payload.productId) {
      return p;
    }
    const exists = p.presentations.some((pr) => pr.id === created.id);
    return {
      ...p,
      presentations: exists
        ? p.presentations.map((pr) => (pr.id === created.id ? created : pr))
        : [...p.presentations, created],
    };
  });
}

export async function deletePresentation(
  actorUserId: string,
  productId: string,
  presentationId: string
): Promise<void> {
  if (!isMockOwner(actorUserId)) {
    throw new Error('Solo el Dueño puede eliminar presentaciones.');
  }
  mockProducts = mockProducts.map((p) =>
    p.id === productId
      ? {
          ...p,
          presentations: p.presentations.filter((pr) => pr.id !== presentationId),
        }
      : p
  );
}

export async function getProductKardex(
  actorUserId: string,
  productId: string
): Promise<ProductKardexEntryDto[]> {
  const isOwner = isMockOwner(actorUserId);
  const record = mockProducts.find((p) => p.id === productId);
  if (!record) {
    return [];
  }
  return record.kardex.map((entry) => ({
    ...entry,
    unitCostSnapshotMicroUsd: isOwner ? entry.unitCostSnapshotMicroUsd : null,
  }));
}

export async function getReorderBySupplier(
  actorUserId: string
): Promise<SupplierReorderGroupDto[]> {
  const isOwner = isMockOwner(actorUserId);
  const lowProducts = mockProducts.filter(
    (p) => p.isActive && p.currentStockX10k <= p.minStockX10k
  );

  const grouped = new Map<string, SupplierReorderGroupDto['items'][number][]>();
  for (const product of lowProducts) {
    const deficitX10k = Math.max(0, product.minStockX10k - product.currentStockX10k);
    const suggestedPackages =
      product.unitsPerPackage && product.unitsPerPackage > 0
        ? Math.max(1, Math.ceil(deficitX10k / (product.unitsPerPackage * UNIT_X10K)))
        : null;
    const list = grouped.get(product.supplierId) ?? [];
    list.push({
      productId: product.id,
      internalCode: product.internalCode,
      name: product.name,
      currentStockX10k: product.currentStockX10k,
      minStockX10k: product.minStockX10k,
      deficitX10k,
      unitsPerPackage: product.unitsPerPackage,
      suggestedPackages,
      lastPackageCostCents: isOwner ? product.lastPackageCostCents : null,
    });
    grouped.set(product.supplierId, list);
  }

  return Array.from(grouped.entries()).map(([supplierId, items]) => {
    const sup = mockSuppliers.find((s) => s.id === supplierId);
    return {
      supplierId,
      supplierName: sup?.name ?? 'Sin proveedor',
      supplierPhone: sup?.phone ?? null,
      items,
    };
  });
}

export async function listCategories(actorUserId: string): Promise<CategoryDto[]> {
  if (isTauriRuntime()) {
    return invoke<CategoryDto[]>('list_categories', { actorUserId });
  }
  return mockCategories.map((cat) => ({
    ...cat,
    productCount: mockProducts.filter((p) => p.categoryId === cat.id).length,
  }));
}

export async function upsertCategory(
  actorUserId: string,
  payload: { id?: string | null; name: string }
): Promise<void> {
  if (!isMockOwner(actorUserId)) {
    throw new Error('Solo el Dueño puede gestionar categorías.');
  }
  const trimmed = payload.name.trim();
  if (!trimmed) {
    throw new Error('El nombre de la categoría es obligatorio.');
  }
  if (payload.id) {
    mockCategories = mockCategories.map((c) =>
      c.id === payload.id ? { ...c, name: trimmed } : c
    );
    return;
  }
  mockCategories = [...mockCategories, { id: `cat-${Date.now()}`, name: trimmed }];
}

export async function listSuppliers(actorUserId: string): Promise<SupplierDto[]> {
  if (isTauriRuntime()) {
    return invoke<SupplierDto[]>('list_suppliers', { actorUserId });
  }
  return mockSuppliers.map((sup) => ({
    ...sup,
    productCount: mockProducts.filter((p) => p.supplierId === sup.id).length,
  }));
}

export async function upsertSupplier(
  actorUserId: string,
  payload: { id?: string | null; name: string; phone: string | null; notes: string | null }
): Promise<void> {
  if (!isMockOwner(actorUserId)) {
    throw new Error('Solo el Dueño puede gestionar proveedores.');
  }
  const trimmed = payload.name.trim();
  if (!trimmed) {
    throw new Error('El nombre del proveedor es obligatorio.');
  }
  if (payload.id) {
    mockSuppliers = mockSuppliers.map((s) =>
      s.id === payload.id
        ? { ...s, name: trimmed, phone: payload.phone?.trim() || null, notes: payload.notes?.trim() || null }
        : s
    );
    return;
  }
  mockSuppliers = [
    ...mockSuppliers,
    {
      id: `sup-${Date.now()}`,
      name: trimmed,
      phone: payload.phone?.trim() || null,
      notes: payload.notes?.trim() || null,
    },
  ];
}
