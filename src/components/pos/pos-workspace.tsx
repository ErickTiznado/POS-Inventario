import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { OwnerPinEscalationDialog } from '@/components/auth/owner-pin-escalation-dialog';
import { CameraBarcodeScannerDialog } from '@/components/pos/camera-barcode-scanner-dialog';
import { CashCheckoutDialog } from '@/components/pos/cash-checkout-dialog';
import { ClosedRegisterGate } from '@/components/pos/closed-register-gate';
import { DailyTicketsSheet } from '@/components/pos/daily-tickets-sheet';
import { LiveTicketPanel } from '@/components/pos/live-ticket-panel';
import {
  ManualItemDialog,
  ManualPriceDialog,
} from '@/components/pos/manual-pos-dialogs';
import { PosCatalogPane } from '@/components/pos/pos-catalog-pane';
import { UnknownBarcodeLinkDialog } from '@/components/pos/unknown-barcode-link-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type {
  ActiveUserDto,
  CashSessionBarDto,
  InputModality,
  OwnerEscalationReason,
  TopBarStatusDto,
} from '@/domain/spec01';
import {
  formatCentsUsd,
  type BarcodeScanEvent,
  type CartLineState,
  type PosProductDto,
  type SessionTicketSummaryDto,
} from '@/domain/spec02';
import { useBarcodeInput } from '@/hooks/use-barcode-input';
import { usePosCart } from '@/hooks/use-pos-cart';
import {
  completeCashSale,
  getQuickAccessCatalog,
  getSessionTickets,
  linkBarcodeToProduct,
  lookupProductByBarcode,
  openCashSession,
  openDrawerNoSale,
  printSaleTicket,
  searchPosProducts,
  unlinkBarcode,
  voidSaleTicket,
} from '@/services/spec02-client';

interface PosWorkspaceProps {
  readonly activeUser: ActiveUserDto;
  readonly owners: readonly ActiveUserDto[];
  readonly cashSession: CashSessionBarDto;
  readonly modality: InputModality;
  readonly onTopBarStatusChange: (nextStatus: TopBarStatusDto) => void;
}

interface PendingEscalation {
  readonly reason: OwnerEscalationReason;
  readonly summary: string;
  readonly onAuthorized: (ownerUserId: string) => void;
}

export function PosWorkspace({
  activeUser,
  owners,
  cashSession,
  modality,
  onTopBarStatusChange,
}: PosWorkspaceProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [quickCatalog, setQuickCatalog] = useState<readonly PosProductDto[]>([]);
  const [searchResults, setSearchResults] = useState<readonly PosProductDto[]>([]);
  const [sessionTickets, setSessionTickets] = useState<readonly SessionTicketSummaryDto[]>([]);

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isManualItemOpen, setIsManualItemOpen] = useState(false);
  const [manualPriceLine, setManualPriceLine] = useState<CartLineState | null>(null);
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [pendingEscalation, setPendingEscalation] = useState<PendingEscalation | null>(null);

  const cart = usePosCart();

  const refreshCatalog = useCallback(async () => {
    const items = await getQuickAccessCatalog();
    setQuickCatalog(items);
  }, []);

  const refreshTickets = useCallback(async () => {
    if (!cashSession.sessionId) {
      return;
    }
    const tickets = await getSessionTickets(cashSession.sessionId);
    setSessionTickets(tickets);
  }, [cashSession.sessionId]);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void searchPosProducts(searchQuery).then(setSearchResults);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleAddProduct = useCallback(
    (product: PosProductDto, matchedPresentationId?: string | null) => {
      const result = cart.addProduct(product, matchedPresentationId);
      if (!result.added && result.reason === 'missing_price') {
        toast.warning(
          `${product.name} (#${product.internalCode}) no tiene precio de venta asignado.`
        );
      }
    },
    [cart]
  );

  const handleBarcodeScan = useCallback(
    async (event: BarcodeScanEvent) => {
      const found = await lookupProductByBarcode(event.code);
      if (found) {
        handleAddProduct(found.product, found.matchedPresentationId);
        return;
      }
      setUnknownBarcode(event.code);
    },
    [handleAddProduct]
  );

  const isAnyModalOpen =
    isCheckoutOpen ||
    isCameraOpen ||
    isHistoryOpen ||
    isManualItemOpen ||
    Boolean(manualPriceLine) ||
    Boolean(unknownBarcode) ||
    Boolean(pendingEscalation);

  const { emitScan } = useBarcodeInput({
    enabled: cashSession.status !== 'closed' && !isAnyModalOpen,
    onScan: (event) => {
      void handleBarcodeScan(event);
    },
  });

  const requireOwnerOrRun = useCallback(
    (
      reason: OwnerEscalationReason,
      summary: string,
      action: (authorizedByUserId: string) => void
    ) => {
      if (activeUser.role === 'owner') {
        action(activeUser.id);
        return;
      }
      setPendingEscalation({ reason, summary, onAuthorized: action });
    },
    [activeUser.id, activeUser.role]
  );

  const handleOpenDrawerNoSale = useCallback(() => {
    if (!cashSession.sessionId) {
      return;
    }
    requireOwnerOrRun('Abrir gaveta sin venta', 'Registro de auditoría en turno', (ownerId) => {
      void openDrawerNoSale(cashSession.sessionId!, activeUser.id, ownerId).then(() => {
        toast.success('Gaveta abierta (evento auditado).');
      });
    });
  }, [activeUser.id, cashSession.sessionId, requireOwnerOrRun]);

  useEffect(() => {
    if (cashSession.status === 'closed') {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (event.key === 'F8') {
        event.preventDefault();
        handleOpenDrawerNoSale();
      } else if (event.key === 'F9') {
        event.preventDefault();
        setIsManualItemOpen(true);
      } else if (event.key === 'F12' && cart.lines.length > 0 && !isAnyModalOpen) {
        event.preventDefault();
        setIsCheckoutOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart.lines.length, cashSession.status, handleOpenDrawerNoSale, isAnyModalOpen]);

  const categories = useMemo(() => {
    const unique = new Set(quickCatalog.map((item) => item.categoryName));
    return Array.from(unique).sort();
  }, [quickCatalog]);

  const displayedProducts = useMemo(() => {
    if (searchQuery.trim()) {
      return searchResults;
    }
    if (selectedCategory === 'Todos') {
      return quickCatalog;
    }
    return quickCatalog.filter((item) => item.categoryName === selectedCategory);
  }, [quickCatalog, searchQuery, searchResults, selectedCategory]);

  if (cashSession.status === 'closed') {
    return (
      <ClosedRegisterGate
        onOpenCashSession={async (openingFloatCents) => {
          const nextTopBar = await openCashSession(activeUser.id, openingFloatCents);
          onTopBarStatusChange(nextTopBar);
          toast.success(`Caja abierta con fondo inicial ${formatCentsUsd(openingFloatCents)}.`);
        }}
      />
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      {cashSession.status === 'merged_pending_review' ? (
        <Alert>
          <AlertTriangle className="size-4" aria-hidden="true" />
          <AlertTitle>Caja abierta · Revisar fusión</AlertTitle>
          <AlertDescription>
            Puedes seguir cobrando normalmente. Recuerda revisar la fusión de sesiones en Cierres.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,1fr)]">
        <PosCatalogPane
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          searchInputRef={searchInputRef}
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          products={displayedProducts}
          modality={modality}
          onSelectProduct={(product) => handleAddProduct(product)}
          onOpenCameraScanner={() => setIsCameraOpen(true)}
          onOpenDrawerNoSale={handleOpenDrawerNoSale}
          onOpenManualItem={() => setIsManualItemOpen(true)}
        />

        <LiveTicketPanel
          lines={cart.lines}
          totalCents={cart.totalCents}
          itemCount={cart.itemCount}
          hasPausedTicket={Boolean(cart.pausedLines)}
          pausedTotalCents={cart.pausedTotalCents}
          modality={modality}
          onUpdateQuantity={cart.updateLineQuantity}
          onChangePresentation={cart.changeLinePresentation}
          onRequestManualPrice={(line) => setManualPriceLine(line)}
          onPauseTicket={cart.pauseCurrentTicket}
          onResumeTicket={cart.resumePausedTicket}
          onClearCart={cart.clearCart}
          onOpenHistory={() => {
            void refreshTickets();
            setIsHistoryOpen(true);
          }}
          onOpenCheckout={() => setIsCheckoutOpen(true)}
        />
      </div>

      <CameraBarcodeScannerDialog
        open={isCameraOpen}
        onOpenChange={setIsCameraOpen}
        onDetected={(code) => emitScan(code, 'camera')}
      />

      <UnknownBarcodeLinkDialog
        barcode={unknownBarcode}
        onClose={() => setUnknownBarcode(null)}
        onConfirmLink={async (product, barcode) => {
          await linkBarcodeToProduct(product.id, barcode, activeUser.id);
          handleAddProduct(product);
          toast.success(`Código vinculado a ${product.name}`, {
            duration: 10_000,
            action: {
              label: 'Deshacer',
              onClick: () => {
                void unlinkBarcode(barcode).then(() => {
                  toast.info('Vinculación deshecha.');
                });
              },
            },
          });
        }}
      />

      <CashCheckoutDialog
        open={isCheckoutOpen}
        onOpenChange={setIsCheckoutOpen}
        totalCents={cart.totalCents}
        onConfirmSale={async (cashReceivedCents) => {
          if (!cashSession.sessionId) {
            return;
          }
          const result = await completeCashSale({
            userId: activeUser.id,
            cashSessionId: cashSession.sessionId,
            cashReceivedCents,
            items: cart.lines.map((line) => ({
              productId: line.productId,
              presentationId: line.presentationId,
              productNameSnapshot: line.productName,
              lineQuantity: line.lineQuantity,
              unitsPerPresentationX10k: line.unitsPerPresentationX10k,
              unitPriceCents: line.unitPriceCents,
              isManualPrice: line.isManualPrice,
              isManualItem: line.isManualItem,
              manualUnitCostMicroUsd: line.manualUnitCostMicroUsd,
              authorizedByUserId: line.authorizedByUserId,
            })),
          });

          cart.clearCart();
          void refreshCatalog();
          void refreshTickets();

          const printStatus = await printSaleTicket(result.saleId);
          if (printStatus === 'printed') {
            toast.success(
              `Ticket ${result.ticketNumber} impreso · Vuelto ${formatCentsUsd(result.changeGivenCents)}`
            );
          } else {
            toast.warning(
              `Venta ${result.ticketNumber} guardada · Vuelto ${formatCentsUsd(result.changeGivenCents)} (Sin imprimir)`
            );
          }
        }}
      />

      <ManualItemDialog
        open={isManualItemOpen}
        onOpenChange={setIsManualItemOpen}
        isOwner={activeUser.role === 'owner'}
        onSubmit={(payload) => {
          requireOwnerOrRun(
            'Producto manual',
            `${payload.productName} · ${formatCentsUsd(payload.unitPriceCents)}`,
            (ownerId) => {
              cart.addManualItem({
                ...payload,
                authorizedByUserId: activeUser.role === 'cashier' ? ownerId : null,
              });
            }
          );
        }}
      />

      <ManualPriceDialog
        line={manualPriceLine}
        onClose={() => setManualPriceLine(null)}
        onSubmit={(lineKey, newUnitPriceCents) => {
          const lineName = manualPriceLine?.productName ?? 'Artículo';
          requireOwnerOrRun(
            'Cambio de precio manual',
            `${lineName} → ${formatCentsUsd(newUnitPriceCents)}`,
            (ownerId) => {
              cart.setManualPrice(
                lineKey,
                newUnitPriceCents,
                activeUser.role === 'cashier' ? ownerId : null
              );
            }
          );
        }}
      />

      <DailyTicketsSheet
        open={isHistoryOpen}
        onOpenChange={setIsHistoryOpen}
        tickets={sessionTickets}
        onReprint={async (saleId, ticketNumber) => {
          const status = await printSaleTicket(saleId);
          toast.info(
            status === 'printed'
              ? `Ticket ${ticketNumber} reimpreso.`
              : `Impresora no configurada para ${ticketNumber}.`
          );
        }}
        onRequestVoid={(ticket) => {
          requireOwnerOrRun(
            'Anular ticket',
            `${ticket.ticketNumber} · ${formatCentsUsd(ticket.totalCents)}`,
            (ownerId) => {
              void voidSaleTicket(ticket.id, activeUser.id, ownerId).then(() => {
                void refreshTickets();
                void refreshCatalog();
                toast.success(`Ticket ${ticket.ticketNumber} anulado y stock revertido.`);
              });
            }
          );
        }}
      />

      <OwnerPinEscalationDialog
        open={Boolean(pendingEscalation)}
        onOpenChange={(open) => !open && setPendingEscalation(null)}
        reasonLabel={pendingEscalation?.reason ?? 'Abrir gaveta sin venta'}
        summaryText={pendingEscalation?.summary ?? ''}
        owners={owners}
        onAuthorized={(ownerUserId) => {
          const callback = pendingEscalation?.onAuthorized;
          setPendingEscalation(null);
          callback?.(ownerUserId);
        }}
      />
    </div>
  );
}
