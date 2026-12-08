import { useEffect, useState, type FormEvent } from 'react';
import { Banknote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { formatCentsUsd } from '@/domain/spec02';

interface CashCheckoutDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly totalCents: number;
  readonly onConfirmSale: (cashReceivedCents: number) => Promise<void>;
}

const QUICK_ADD_CENTS = [100, 500, 1000, 2000] as const;

export function CashCheckoutDialog({
  open,
  onOpenChange,
  totalCents,
  onConfirmSale,
}: CashCheckoutDialogProps) {
  const [cashInput, setCashInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCashInput('');
    }
  }, [open]);

  const parsedDollars = Number.parseFloat(cashInput.replace(',', '.'));
  const cashReceivedCents = Number.isNaN(parsedDollars)
    ? 0
    : Math.max(0, Math.round(parsedDollars * 100));
  const diffCents = cashReceivedCents - totalCents;
  const canConfirm = cashReceivedCents >= totalCents && totalCents > 0 && !isSubmitting;

  const handleAddAmount = (addCents: number) => {
    const nextCents = cashReceivedCents + addCents;
    setCashInput((nextCents / 100).toFixed(2));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canConfirm) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onConfirmSale(cashReceivedCents);
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="size-5 text-primary" aria-hidden="true" />
            Cobro en Efectivo
          </DialogTitle>
          <DialogDescription>
            Ingresa el efectivo recibido para calcular el vuelto y emitir el ticket.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between rounded-md border bg-muted/40 px-4 py-3">
            <span className="text-xs font-medium uppercase text-muted-foreground">
              Total a pagar
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums">
              {formatCentsUsd(totalCents)}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="cash-received-input" className="text-xs font-medium">
              Efectivo recibido ($ USD)
            </label>
            <Input
              id="cash-received-input"
              type="number"
              step="0.01"
              min="0"
              value={cashInput}
              onChange={(e) => setCashInput(e.target.value)}
              placeholder="0.00"
              className="h-12 font-mono text-xl tabular-nums"
              autoFocus
            />

            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setCashInput((totalCents / 100).toFixed(2))}
              >
                Exacto
              </Button>
              {QUICK_ADD_CENTS.map((cents) => (
                <Button
                  key={cents}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAddAmount(cents)}
                >
                  +${cents / 100}
                </Button>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCashInput('')}
              >
                Borrar
              </Button>
            </div>
          </div>

          <Separator />

          <div
            className={`flex items-baseline justify-between rounded-md border px-4 py-3 ${
              diffCents >= 0
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-destructive/40 bg-destructive/10 text-destructive'
            }`}
          >
            <span className="text-xs font-semibold uppercase">
              {diffCents >= 0 ? 'Vuelto / Cambio' : 'Faltan'}
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums">
              {formatCentsUsd(Math.abs(diffCents))}
            </span>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={!canConfirm}>
              {isSubmitting ? <Spinner className="mr-2" /> : null}
              Confirmar Cobro e Imprimir
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
