import { type RefObject } from 'react';
import { KeyRound, PlusCircle, ScanBarcode, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { InputModality } from '@/domain/spec01';
import {
  formatCentsUsd,
  formatStockX10k,
  type PosProductDto,
} from '@/domain/spec02';

interface PosCatalogPaneProps {
  readonly searchQuery: string;
  readonly onSearchQueryChange: (value: string) => void;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly categories: readonly string[];
  readonly selectedCategory: string;
  readonly onSelectCategory: (category: string) => void;
  readonly products: readonly PosProductDto[];
  readonly modality: InputModality;
  readonly onSelectProduct: (product: PosProductDto) => void;
  readonly onOpenCameraScanner: () => void;
  readonly onOpenDrawerNoSale: () => void;
  readonly onOpenManualItem: () => void;
}

export function PosCatalogPane({
  searchQuery,
  onSearchQueryChange,
  searchInputRef,
  categories,
  selectedCategory,
  onSelectCategory,
  products,
  modality,
  onSelectProduct,
  onOpenCameraScanner,
  onOpenDrawerNoSale,
  onOpenManualItem,
}: PosCatalogPaneProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-2">
        <InputGroup className="flex-1">
          <InputGroupAddon align="inline-start">
            <Search className="size-4 text-muted-foreground" aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Buscar por nombre o código interno (F2)…"
            aria-label="Buscar producto"
          />
          <InputGroupAddon align="inline-end">
            <Badge variant="secondary" className="hidden text-[11px] sm:inline-flex">
              Lector listo
            </Badge>
          </InputGroupAddon>
        </InputGroup>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onOpenCameraScanner}
          aria-label="Escanear con cámara"
          title="Escanear con cámara"
        >
          <ScanBarcode className="size-4" aria-hidden="true" />
        </Button>
      </div>

      {!searchQuery.trim() ? (
        <ToggleGroup
          type="single"
          value={selectedCategory}
          onValueChange={(value) => {
            if (value) {
              onSelectCategory(value);
            }
          }}
          className="flex flex-wrap justify-start gap-1.5"
          aria-label="Categorías rápidas"
        >
          <ToggleGroupItem value="Todos" variant="outline" size="sm">
            Todos
          </ToggleGroupItem>
          {categories.map((category) => (
            <ToggleGroupItem key={category} value={category} variant="outline" size="sm">
              {category}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pr-0.5 sm:grid-cols-3">
        {products.map((product) => {
          const isOutOfStock = product.currentStockX10k <= 0;
          const isLowStock =
            !isOutOfStock && product.currentStockX10k <= product.minStockX10k;

          return (
            <Button
              key={product.id}
              type="button"
              variant="outline"
              onClick={() => onSelectProduct(product)}
              className={`flex h-auto flex-col items-start justify-between gap-2 whitespace-normal p-3 text-left ${
                modality === 'touch' ? 'min-h-[76px]' : 'min-h-[68px]'
              }`}
            >
              <div className="flex w-full items-start justify-between gap-1.5">
                <span className="line-clamp-2 text-sm font-medium leading-tight">
                  {product.name}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  #{product.internalCode}
                </span>
              </div>

              <div className="flex w-full items-center justify-between gap-2">
                {product.salePriceCents !== null ? (
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatCentsUsd(product.salePriceCents)}
                  </span>
                ) : (
                  <Badge variant="destructive" className="text-[10px]">
                    Sin precio
                  </Badge>
                )}

                <Badge
                  variant={isOutOfStock ? 'destructive' : isLowStock ? 'secondary' : 'outline'}
                  className="font-mono text-[10px] tabular-nums"
                >
                  {formatStockX10k(product.currentStockX10k)}
                </Badge>
              </div>
            </Button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t pt-2">
        <Button type="button" variant="outline" size="sm" onClick={onOpenDrawerNoSale}>
          <KeyRound className="mr-1.5 size-3.5" aria-hidden="true" />
          Abrir Gaveta (F8)
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onOpenManualItem}>
          <PlusCircle className="mr-1.5 size-3.5" aria-hidden="true" />
          Producto Manual (F9)
        </Button>
      </div>
    </section>
  );
}
