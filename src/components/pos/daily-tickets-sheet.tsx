import { Printer, ReceiptText, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { formatCentsUsd, type SessionTicketSummaryDto } from '@/domain/spec02';

interface DailyTicketsSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tickets: readonly SessionTicketSummaryDto[];
  readonly onReprint: (saleId: string, ticketNumber: string) => Promise<void>;
  readonly onRequestVoid: (ticket: SessionTicketSummaryDto) => void;
}

export function DailyTicketsSheet({
  open,
  onOpenChange,
  tickets,
  onReprint,
  onRequestVoid,
}: DailyTicketsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg"
      >
        <SheetHeader>
          <SheetTitle>Historial de Tickets del Día</SheetTitle>
          <SheetDescription>
            Tickets emitidos en la sesión de caja activa.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-2 flex flex-col gap-2.5 px-4 pb-6">
          {tickets.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ReceiptText className="size-5" aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle className="text-base">Sin tickets aún</EmptyTitle>
                <EmptyDescription>
                  Los cobros que realices en este turno aparecerán aquí.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            tickets.map((ticket) => (
              <div
                key={ticket.id}
                className="flex flex-col gap-2 rounded-md border bg-card p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold">
                      {ticket.ticketNumber}
                    </span>
                    <Badge
                      variant={ticket.status === 'voided' ? 'destructive' : 'secondary'}
                      className="text-[10px]"
                    >
                      {ticket.status === 'voided' ? 'Anulado' : 'Completado'}
                    </Badge>
                    {ticket.printStatus === 'unprinted' ? (
                      <Badge variant="outline" className="text-[10px]">
                        Sin imprimir
                      </Badge>
                    ) : null}
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums">
                    {formatCentsUsd(ticket.totalCents)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {ticket.cashierName} · {ticket.itemCount}{' '}
                    {ticket.itemCount === 1 ? 'artículo' : 'artículos'}
                  </span>
                  <span className="font-mono tabular-nums">
                    Vuelto: {formatCentsUsd(ticket.changeGivenCents)}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void onReprint(ticket.id, ticket.ticketNumber)}
                  >
                    <Printer className="mr-1.5 size-3.5" aria-hidden="true" />
                    Reimprimir
                  </Button>
                  {ticket.status === 'completed' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => onRequestVoid(ticket)}
                    >
                      <XCircle className="mr-1.5 size-3.5" aria-hidden="true" />
                      Anular
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
