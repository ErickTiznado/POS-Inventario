import { invoke } from '@tauri-apps/api/core';
import type { TopBarStatusDto } from '@/domain/spec01';
import {
  UNIT_X10K,
  type BarcodeLookupResultDto,
  type CompleteCashSaleInput,
  type CompleteCashSaleResultDto,
  type PosProductDto,
  type SessionTicketSummaryDto,
} from '@/domain/spec02';
import { getTopBarStatus } from '@/services/spec01-client';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

interface MockCatalogEntry {
  product: PosProductDto;
  barcodes: string[];
}

function createInitialMockCatalog(): MockCatalogEntry[] {
  return [
    {
      product: {
        id: 'prod-huevos',
        internalCode: 12,
        name: 'Huevos',
        categoryId: 'cat-huevos',
        categoryName: 'Huevos',
        salePriceCents: 18,
        currentStockX10k: 40 * UNIT_X10K,
        minStockX10k: 15 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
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
      },
      barcodes: [],
    },
    {
      product: {
        id: 'prod-coca-lata',
        internalCode: 45,
        name: 'Coca cola lata',
        categoryId: 'cat-bebidas',
        categoryName: 'Bebidas',
        salePriceCents: 100,
        currentStockX10k: 44 * UNIT_X10K,
        minStockX10k: 12 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: ['7411001000011'],
    },
    {
      product: {
        id: 'prod-coca-3lt',
        internalCode: 46,
        name: 'Coca-Cola 3 Lt',
        categoryId: 'cat-bebidas',
        categoryName: 'Bebidas',
        salePriceCents: 275,
        currentStockX10k: 18 * UNIT_X10K,
        minStockX10k: 6 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: ['7411001000035'],
    },
    {
      product: {
        id: 'prod-takis-fuego',
        internalCode: 88,
        name: 'Takis fuego morado',
        categoryId: 'cat-snacks',
        categoryName: 'Snacks',
        salePriceCents: 75,
        currentStockX10k: 20 * UNIT_X10K,
        minStockX10k: 5 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: [],
    },
    {
      product: {
        id: 'prod-regia-16',
        internalCode: 120,
        name: 'Cerveza Regia 16 Oz',
        categoryId: 'cat-bebidas',
        categoryName: 'Bebidas',
        salePriceCents: 125,
        currentStockX10k: 1 * UNIT_X10K,
        minStockX10k: 6 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: ['7411005500160'],
    },
    {
      product: {
        id: 'prod-pan-frances',
        internalCode: 164,
        name: 'Pan francés (unidad)',
        categoryId: 'cat-pan',
        categoryName: 'Pan y Tortilla',
        salePriceCents: 15,
        currentStockX10k: 60 * UNIT_X10K,
        minStockX10k: 15 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: [],
    },
    {
      product: {
        id: 'prod-bimbolete',
        internalCode: 190,
        name: 'Bimbolete',
        categoryId: 'cat-pan',
        categoryName: 'Pan y Tortilla',
        salePriceCents: 65,
        currentStockX10k: 14 * UNIT_X10K,
        minStockX10k: 4 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: ['7501000112233'],
    },
    {
      product: {
        id: 'prod-leche-salud',
        internalCode: 210,
        name: 'Leche Salud 1 Lt',
        categoryId: 'cat-lacteos',
        categoryName: 'Lácteos',
        salePriceCents: 165,
        currentStockX10k: 10 * UNIT_X10K,
        minStockX10k: 4 * UNIT_X10K,
        isQuickAccess: true,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: ['7411002200100'],
    },
    {
      product: {
        id: 'prod-pan-tostado',
        internalCode: 355,
        name: 'Pan tostado BIMBO',
        categoryId: 'cat-pan',
        categoryName: 'Pan y Tortilla',
        salePriceCents: null,
        currentStockX10k: 5 * UNIT_X10K,
        minStockX10k: 3 * UNIT_X10K,
        isQuickAccess: false,
        isTaxExempt: false,
        presentations: [],
      },
      barcodes: [],
    },
  ];
}

let mockCatalog: MockCatalogEntry[] = createInitialMockCatalog();
let mockTickets: SessionTicketSummaryDto[] = [];
let mockActiveSessionId: string | null = null;
let mockOpenedAtIso: string | null = null;
let mockTicketSequence = 0;

export function resetMockPosState(): void {
  mockCatalog = createInitialMockCatalog();
  mockTickets = [];
  mockActiveSessionId = null;
  mockOpenedAtIso = null;
  mockTicketSequence = 0;
}

export function getMockActiveCashSession(): {
  sessionId: string | null;
  openedAtIso: string | null;
} {
  return {
    sessionId: mockActiveSessionId,
    openedAtIso: mockOpenedAtIso,
  };
}

export async function openCashSession(
  userId: string,
  openingFloatCents: number
): Promise<TopBarStatusDto> {
  if (isTauriRuntime()) {
    return invoke<TopBarStatusDto>('open_cash_session', { userId, openingFloatCents });
  }
  mockActiveSessionId = `session-${Date.now()}`;
  mockOpenedAtIso = new Date().toISOString();
  const base = await getTopBarStatus();
  return {
    ...base,
    cashSession: {
      status: 'open',
      sessionId: mockActiveSessionId,
      openedAtIso: mockOpenedAtIso,
    },
  };
}

export async function lookupProductByBarcode(
  barcode: string
): Promise<BarcodeLookupResultDto | null> {
  if (isTauriRuntime()) {
    return invoke<BarcodeLookupResultDto | null>('lookup_product_by_barcode', { barcode });
  }
  const trimmed = barcode.trim();
  if (!trimmed) {
    return null;
  }

  for (const entry of mockCatalog) {
    const matchedPres = entry.product.presentations.find((p) => p.barcode === trimmed);
    if (matchedPres) {
      return { product: { ...entry.product }, matchedPresentationId: matchedPres.id };
    }
    if (entry.barcodes.includes(trimmed)) {
      return { product: { ...entry.product }, matchedPresentationId: null };
    }
  }
  return null;
}

export async function searchPosProducts(query: string): Promise<PosProductDto[]> {
  if (isTauriRuntime()) {
    return invoke<PosProductDto[]>('search_pos_products', { query });
  }
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return mockCatalog.map((entry) => ({ ...entry.product }));
  }
  return mockCatalog
    .filter(
      (entry) =>
        entry.product.name.toLowerCase().includes(trimmed) ||
        String(entry.product.internalCode) === trimmed
    )
    .map((entry) => ({ ...entry.product }));
}

export async function getQuickAccessCatalog(): Promise<PosProductDto[]> {
  if (isTauriRuntime()) {
    return invoke<PosProductDto[]>('get_quick_access_catalog');
  }
  return mockCatalog
    .filter((entry) => entry.product.isQuickAccess)
    .map((entry) => ({ ...entry.product }));
}

export async function linkBarcodeToProduct(
  productId: string,
  barcode: string,
  userId: string
): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('link_barcode_to_product', { productId, barcode, userId });
    return;
  }
  const entry = mockCatalog.find((candidate) => candidate.product.id === productId);
  if (!entry) {
    throw new Error('Producto no encontrado.');
  }
  if (!entry.barcodes.includes(barcode.trim())) {
    entry.barcodes.push(barcode.trim());
  }
}

export async function unlinkBarcode(barcode: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('unlink_barcode', { barcode });
    return;
  }
  const trimmed = barcode.trim();
  for (const entry of mockCatalog) {
    entry.barcodes = entry.barcodes.filter((code) => code !== trimmed);
  }
}

export async function completeCashSale(
  payload: CompleteCashSaleInput
): Promise<CompleteCashSaleResultDto> {
  if (isTauriRuntime()) {
    return invoke<CompleteCashSaleResultDto>('complete_cash_sale', { payload });
  }
  if (payload.items.length === 0) {
    throw new Error('No puedes cobrar un ticket vacío.');
  }

  const totalCents = payload.items.reduce(
    (acc, item) => acc + item.lineQuantity * item.unitPriceCents,
    0
  );
  if (payload.cashReceivedCents < totalCents) {
    throw new Error('El efectivo recibido es menor al total a pagar.');
  }

  mockTicketSequence += 1;
  const ticketNumber = `PC-${String(mockTicketSequence).padStart(6, '0')}`;
  const saleId = `sale-${Date.now()}-${mockTicketSequence}`;
  const changeGivenCents = payload.cashReceivedCents - totalCents;

  for (const item of payload.items) {
    if (!item.productId) {
      continue;
    }
    const entry = mockCatalog.find((candidate) => candidate.product.id === item.productId);
    if (entry) {
      const delta = item.lineQuantity * item.unitsPerPresentationX10k;
      entry.product = {
        ...entry.product,
        currentStockX10k: entry.product.currentStockX10k - delta,
      };
    }
  }

  const summary: SessionTicketSummaryDto = {
    id: saleId,
    ticketNumber,
    soldAtIso: new Date().toISOString(),
    cashierName: payload.userId.endsWith('000001') ? 'Kevin Bonilla' : 'Ana',
    itemCount: payload.items.reduce((acc, item) => acc + item.lineQuantity, 0),
    totalCents,
    cashReceivedCents: payload.cashReceivedCents,
    changeGivenCents,
    status: 'completed',
    printStatus: 'unprinted',
    items: payload.items.map((item) => ({
      productName: item.productNameSnapshot,
      quantityUnitsX10k: item.lineQuantity * item.unitsPerPresentationX10k,
      unitPriceCents: item.unitPriceCents,
      lineTotalCents: item.lineQuantity * item.unitPriceCents,
    })),
  };
  mockTickets = [summary, ...mockTickets];

  return {
    saleId,
    ticketNumber,
    totalCents,
    cashReceivedCents: payload.cashReceivedCents,
    changeGivenCents,
    printStatus: 'unprinted',
  };
}

export async function printSaleTicket(saleId: string): Promise<'printed' | 'unprinted'> {
  if (isTauriRuntime()) {
    return invoke<'printed' | 'unprinted'>('print_sale_ticket', { saleId });
  }
  return 'unprinted';
}

export async function openDrawerNoSale(
  cashSessionId: string,
  userId: string,
  authorizedByUserId: string
): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('open_drawer_no_sale', { cashSessionId, userId, authorizedByUserId });
  }
}

export async function getSessionTickets(
  cashSessionId: string
): Promise<SessionTicketSummaryDto[]> {
  if (isTauriRuntime()) {
    return invoke<SessionTicketSummaryDto[]>('get_session_tickets', { cashSessionId });
  }
  return [...mockTickets];
}

export async function voidSaleTicket(
  saleId: string,
  userId: string,
  authorizedByUserId: string
): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('void_sale_ticket', { saleId, userId, authorizedByUserId });
    return;
  }
  mockTickets = mockTickets.map((ticket) =>
    ticket.id === saleId ? { ...ticket, status: 'voided' } : ticket
  );
}
