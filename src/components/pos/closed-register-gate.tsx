import { useState, type FormEvent } from 'react';
import { Vault } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

interface ClosedRegisterGateProps {
  readonly onOpenCashSession: (openingFloatCents: number) => Promise<void>;
}

export function ClosedRegisterGate({ onOpenCashSession }: ClosedRegisterGateProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [floatInput, setFloatInput] = useState('20.00');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    const parsed = Number.parseFloat(floatInput.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed < 0) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onOpenCashSession(Math.round(parsed * 100));
      setIsDialogOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Empty className="max-w-md border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Vault className="size-5" aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>La caja está cerrada</EmptyTitle>
          <EmptyDescription>
            Registra el fondo inicial para comenzar a cobrar en esta terminal.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" onClick={() => setIsDialogOpen(true)}>
            Abrir Caja
          </Button>
        </EmptyContent>
      </Empty>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Abrir Caja del Día</DialogTitle>
            <DialogDescription>
              Ingresa el efectivo inicial en gaveta (USD) para habilitar las ventas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="opening-float-input">Fondo inicial ($ USD)</FieldLabel>
                <Input
                  id="opening-float-input"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={floatInput}
                  onChange={(e) => setFloatInput(e.target.value)}
                  className="font-mono text-base tabular-nums"
                  autoFocus
                />
                <FieldDescription>Puedes iniciar en $0.00 si no hay sencillo.</FieldDescription>
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Spinner className="mr-2" /> : null}
                Confirmar apertura
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
