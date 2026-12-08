import { useEffect, useState } from 'react';
import { Link2, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { formatCentsUsd, type PosProductDto } from '@/domain/spec02';
import { searchPosProducts } from '@/services/spec02-client';

interface UnknownBarcodeLinkDialogProps {
  readonly barcode: string | null;
  readonly onClose: () => void;
  readonly onConfirmLink: (product: PosProductDto, barcode: string) => Promise<void>;
}

export function UnknownBarcodeLinkDialog({
  barcode,
  onClose,
  onConfirmLink,
}: UnknownBarcodeLinkDialogProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<readonly PosProductDto[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<PosProductDto | null>(null);
  const [isLinking, setIsLinking] = useState(false);

  useEffect(() => {
    if (!barcode) {
      setQuery('');
      setSelectedProduct(null);
      return;
    }
    let isMounted = true;
    searchPosProducts(query)
      .then((products) => {
        if (isMounted) {
          setResults(products);
        }
      })
      .catch(() => undefined);
    return () => {
      isMounted = false;
    };
  }, [barcode, query]);

  const handleConfirm = async () => {
    if (!barcode || !selectedProduct || isLinking) {
      return;
    }
    setIsLinking(true);
    try {
      await onConfirmLink(selectedProduct, barcode);
      onClose();
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <Dialog open={Boolean(barcode)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="size-4 text-primary" aria-hidden="true" />
            Vincular código de barras nuevo
          </DialogTitle>
          <DialogDescription>
            Código escaneado:{' '}
            <Badge variant="outline" className="font-mono">
              {barcode}
            </Badge>
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar producto existente por nombre o código…"
              className="pl-8"
              autoFocus
            />
          </div>

          <div className="flex max-h-52 flex-col gap-1 overflow-y-auto rounded-md border p-1.5">
            {results.map((product) => {
              const isSelected = selectedProduct?.id === product.id;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => setSelectedProduct(product)}
                  className={`flex items-center justify-between rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-accent'
                  }`}
                >
                  <span className="truncate font-medium">
                    #{product.internalCode} · {product.name}
                  </span>
                  <span className="shrink-0 font-mono text-xs tabular-nums">
                    {product.salePriceCents !== null
                      ? formatCentsUsd(product.salePriceCents)
                      : 'Sin precio'}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedProduct ? (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <div className="font-semibold">{selectedProduct.name}</div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Código interno #{selectedProduct.internalCode}</span>
                <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                  {selectedProduct.salePriceCents !== null
                    ? formatCentsUsd(selectedProduct.salePriceCents)
                    : 'Sin precio'}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={!selectedProduct || isLinking}
            onClick={() => void handleConfirm()}
          >
            Confirmar y agregar al ticket
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
