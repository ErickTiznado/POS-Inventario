import { useState } from 'react';
import {
  AlertTriangle,
  History,
  Minus,
  Pause,
  Play,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import type { InputModality } from '@/domain/spec01';
import { formatCentsUsd, type CartLineState } from '@/domain/spec02';

interface LiveTicketPanelProps {
  readonly lines: readonly CartLineState[];
  readonly totalCents: number;
  readonly itemCount: number;
  readonly hasPausedTicket: boolean;
  readonly pausedTotalCents: number;
  readonly modality: InputModality;
  readonly onUpdateQuantity: (lineKey: string, delta: number) => void;
  readonly onChangePresentation: (lineKey: string, presentationId: string | null) => void;
  readonly onRequestManualPrice: (line: CartLineState) => void;
  readonly onPauseTicket: () => void;
  readonly onResumeTicket: () => void;
  readonly onClearCart: () => void;
  readonly onOpenHistory: () => void;
  readonly onOpenCheckout: () => void;
}

export function LiveTicketPanel({
  lines,
  totalCents,
  itemCount,
  hasPausedTicket,
  pausedTotalCents,
  modality,
  onUpdateQuantity,
  onChangePresentation,
  onRequestManualPrice,
  onPauseTicket,
  onResumeTicket,
  onClearCart,
  onOpenHistory,
  onOpenCheckout,
}: LiveTicketPanelProps) {
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  const handleClearClick = () => {
    if (lines.length >= 2) {
      setIsClearConfirmOpen(true);
      return;
    }
    onClearCart();
  };

  return (
    <>
      <Card className="flex min-h-[420px] flex-col shadow-none lg:h-full">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3">
          <CardTitle className="text-sm font-semibold tracking-wide">TICKET</CardTitle>
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={onOpenHistory}>
              <History className="mr-1 size-3.5" aria-hidden="true" />
              Historial
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={lines.length === 0}
              onClick={onPauseTicket}
            >
              <Pause className="mr-1 size-3.5" aria-hidden="true" />
              Pausar
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={lines.length === 0}
              onClick={handleClearClick}
              className="text-destructive hover:text-destructive"
              aria-label="Vaciar ticket"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </CardHeader>

        {hasPausedTicket ? (
          <div className="px-4 pb-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onResumeTicket}
              className="w-full justify-between"
            >
              <span className="flex items-center gap-1.5 text-xs">
                <Play className="size-3.5" aria-hidden="true" />
                Retomar ticket en espera
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {formatCentsUsd(pausedTotalCents)}
              </span>
            </Button>
          </div>
        ) : null}

        <Separator />

        <CardContent className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
          {lines.length === 0 ? (
            <Empty className="my-auto border-0 py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ShoppingCart className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">Ticket vacío</EmptyTitle>
                <EmptyDescription>
                  Escanea un producto o elige un acceso rápido para iniciar una venta.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            lines.map((line) => (
              <div
                key={line.lineKey}
                className="flex flex-col gap-2 rounded-md border bg-background p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{line.productName}</span>
                      {line.isManualItem ? (
                        <Badge variant="secondary" className="text-[10px]">
                          Manual
                        </Badge>
                      ) : null}
                      {line.isManualPrice ? (
                        <Badge variant="outline" className="text-[10px]">
                          Precio manual
                        </Badge>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRequestManualPrice(line)}
                      className="font-mono text-xs text-muted-foreground underline-offset-2 hover:underline tabular-nums"
                      title="Editar precio manual"
                    >
                      {formatCentsUsd(line.unitPriceCents)} c/u
                    </button>
                  </div>

                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatCentsUsd(line.lineTotalCents)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className={modality === 'touch' ? 'size-10' : 'size-8'}
                      onClick={() => onUpdateQuantity(line.lineKey, -1)}
                      aria-label={`Disminuir ${line.productName}`}
                    >
                      <Minus className="size-3.5" aria-hidden="true" />
                    </Button>
                    <span className="w-7 text-center font-mono text-sm font-medium tabular-nums">
                      {line.lineQuantity}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className={modality === 'touch' ? 'size-10' : 'size-8'}
                      onClick={() => onUpdateQuantity(line.lineKey, 1)}
                      aria-label={`Aumentar ${line.productName}`}
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  {line.availablePresentations.length > 0 ? (
                    <Select
                      value={line.presentationId ?? '__unit__'}
                      onValueChange={(value) =>
                        onChangePresentation(
                          line.lineKey,
                          value === '__unit__' ? null : value
                        )
                      }
                    >
                      <SelectTrigger
                        className="h-8 w-44 text-xs"
                        aria-label={`Presentación de ${line.productName}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__unit__">
                          Unidad ({formatCentsUsd(line.baseUnitPriceCents ?? line.unitPriceCents)})
                        </SelectItem>
                        {line.availablePresentations.map((pres) => (
                          <SelectItem key={pres.id} value={pres.id}>
                            {pres.name} ({formatCentsUsd(pres.salePriceCents)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>

                {line.isStockInsufficient ? (
                  <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Stock insuficiente en sistema — se marcará para conteo físico</span>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>

        <Separator />

        <CardFooter className="flex flex-col gap-3 p-4">
          <div className="flex w-full items-baseline justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              {itemCount} {itemCount === 1 ? 'artículo' : 'artículos'}
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold uppercase text-muted-foreground">Total</span>
              <span className="font-mono text-2xl font-bold tracking-tight tabular-nums">
                {formatCentsUsd(totalCents)}
              </span>
            </div>
          </div>

          <Button
            type="button"
            disabled={lines.length === 0}
            onClick={onOpenCheckout}
            className={`w-full font-semibold ${modality === 'touch' ? 'h-14 text-base' : 'h-12'}`}
          >
            COBRAR {formatCentsUsd(totalCents)} (F12)
          </Button>
        </CardFooter>
      </Card>

      <AlertDialog open={isClearConfirmOpen} onOpenChange={setIsClearConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Vaciar el ticket actual?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán los {lines.length} artículos del ticket en curso.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onClearCart();
                setIsClearConfirmOpen(false);
              }}
            >
              Vaciar ticket
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
