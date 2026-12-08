import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatCentsUsd, type CartLineState } from '@/domain/spec02';

interface ManualItemDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly isOwner: boolean;
  readonly onSubmit: (payload: {
    productName: string;
    unitPriceCents: number;
    quantity: number;
    estimatedUnitCostMicroUsd: number | null;
  }) => void;
}

export function ManualItemDialog({
  open,
  onOpenChange,
  isOwner,
  onSubmit,
}: ManualItemDialogProps) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [cost, setCost] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setPrice('');
      setQuantity('1');
      setCost('');
    }
  }, [open]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedPrice = Number.parseFloat(price.replace(',', '.'));
    const parsedQty = Number.parseInt(quantity, 10);
    if (!name.trim() || Number.isNaN(parsedPrice) || parsedPrice <= 0 || Number.isNaN(parsedQty) || parsedQty <= 0) {
      return;
    }
    const parsedCost = Number.parseFloat(cost.replace(',', '.'));
    onSubmit({
      productName: name.trim(),
      unitPriceCents: Math.round(parsedPrice * 100),
      quantity: parsedQty,
      estimatedUnitCostMicroUsd:
        isOwner && !Number.isNaN(parsedCost) && parsedCost >= 0
          ? Math.round(parsedCost * 10_000)
          : null,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Producto Manual (F9)</DialogTitle>
          <DialogDescription>
            Agrega un artículo fuera de catálogo (ej. Mix de michelada).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="manual-item-name">Nombre del producto</FieldLabel>
              <Input
                id="manual-item-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mix de michelada"
                autoFocus
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="manual-item-price">Precio de venta ($ USD)</FieldLabel>
              <Input
                id="manual-item-price"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="manual-item-qty">Cantidad</FieldLabel>
              <Input
                id="manual-item-qty"
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="font-mono tabular-nums"
              />
            </Field>
            {isOwner ? (
              <Field>
                <FieldLabel htmlFor="manual-item-cost">Costo estimado ($ USD, opcional)</FieldLabel>
                <Input
                  id="manual-item-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </Field>
            ) : null}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit">Agregar al ticket</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ManualPriceDialogProps {
  readonly line: CartLineState | null;
  readonly onClose: () => void;
  readonly onSubmit: (lineKey: string, newUnitPriceCents: number) => void;
}

export function ManualPriceDialog({ line, onClose, onSubmit }: ManualPriceDialogProps) {
  const [price, setPrice] = useState('');

  useEffect(() => {
    if (line) {
      setPrice((line.unitPriceCents / 100).toFixed(2));
    }
  }, [line]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!line) {
      return;
    }
    const parsed = Number.parseFloat(price.replace(',', '.'));
    if (Number.isNaN(parsed) || parsed <= 0) {
      return;
    }
    onSubmit(line.lineKey, Math.round(parsed * 100));
    onClose();
  };

  return (
    <Dialog open={Boolean(line)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Cambiar precio manual</DialogTitle>
          <DialogDescription>
            {line?.productName} · Precio actual:{' '}
            {line ? formatCentsUsd(line.unitPriceCents) : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="manual-price-input">Nuevo precio unitario ($ USD)</FieldLabel>
              <Input
                id="manual-price-input"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="font-mono tabular-nums"
                autoFocus
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Aplicar precio</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
