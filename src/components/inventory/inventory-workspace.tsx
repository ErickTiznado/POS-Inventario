import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, ScanBarcode, Search } from 'lucide-react';
import { toast } from 'sonner';
import { InventoryKpiStrip } from '@/components/inventory/inventory-kpi-strip';
import { ProductDetailSheet } from '@/components/inventory/product-detail-sheet';
import { CameraBarcodeScannerDialog } from '@/components/pos/camera-barcode-scanner-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '@/components/ui/input-group';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ActiveUserDto } from '@/domain/spec01';
import { formatCentsUsd, formatStockX10k } from '@/domain/spec02';
import {
  formatMarginBps,
  formatMicroUsd,
  type CategoryDto,
  type InventoryFilterChip,
  type InventoryKpiSummaryDto,
  type InventoryProductRowDto,
  type SupplierDto,
  type SupplierReorderGroupDto,
} from '@/domain/spec03';
import { useBarcodeInput } from '@/hooks/use-barcode-input';
import {
  getInventoryKpis,
  getInventoryPage,
  getReorderBySupplier,
  listCategories,
  listSuppliers,
  upsertCategory,
  upsertSupplier,
} from '@/services/spec03-client';

interface InventoryWorkspaceProps {
  readonly activeUser: ActiveUserDto;
}

const FILTER_CHIPS: readonly { key: InventoryFilterChip; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'low_stock', label: 'Stock bajo' },
  { key: 'out_of_stock', label: 'Agotado' },
  { key: 'negative_stock', label: 'Negativo' },
  { key: 'no_barcode', label: 'Sin código' },
  { key: 'no_price', label: 'Sin precio' },
  { key: 'needs_count', label: 'Requiere conteo' },
  { key: 'quick_access', label: 'Acceso rápido' },
];

export function InventoryWorkspace({ activeUser }: InventoryWorkspaceProps) {
  const isOwner = activeUser.role === 'owner';

  const [kpis, setKpis] = useState<InventoryKpiSummaryDto | null>(null);
  const [rows, setRows] = useState<readonly InventoryProductRowDto[]>([]);
  const [reorderGroups, setReorderGroups] = useState<readonly SupplierReorderGroupDto[]>([]);
  const [categories, setCategories] = useState<readonly CategoryDto[]>([]);
  const [suppliers, setSuppliers] = useState<readonly SupplierDto[]>([]);

  const [query, setQuery] = useState('');
  const [filterChip, setFilterChip] = useState<InventoryFilterChip>('all');
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierPhone, setNewSupplierPhone] = useState('');

  const refreshAll = useCallback(async () => {
    const [kpiData, pageData, reorderData, catData, supData] = await Promise.all([
      getInventoryKpis(activeUser.id),
      getInventoryPage(activeUser.id, { query, filterChip, page: 1, pageSize: 50 }),
      getReorderBySupplier(activeUser.id),
      listCategories(activeUser.id),
      listSuppliers(activeUser.id),
    ]);
    setKpis(kpiData);
    setRows(pageData.items);
    setReorderGroups(reorderData);
    setCategories(catData);
    setSuppliers(supData);
  }, [activeUser.id, filterChip, query]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const { emitScan } = useBarcodeInput({
    enabled: !isSheetOpen && !isCameraOpen,
    onScan: (event) => {
      setQuery(event.code);
    },
  });

  const handleCreateCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newCategoryName.trim()) {
      return;
    }
    await upsertCategory(activeUser.id, { name: newCategoryName });
    setNewCategoryName('');
    await refreshAll();
    toast.success('Categoría agregada.');
  };

  const handleCreateSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newSupplierName.trim()) {
      return;
    }
    await upsertSupplier(activeUser.id, {
      name: newSupplierName,
      phone: newSupplierPhone || null,
      notes: null,
    });
    setNewSupplierName('');
    setNewSupplierPhone('');
    await refreshAll();
    toast.success('Proveedor agregado.');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventario</h1>
          <p className="text-sm text-muted-foreground">
            Catálogo maestro, códigos de barras, presentaciones y reposición.
          </p>
        </div>

        {isOwner ? (
          <Button
            type="button"
            onClick={() => {
              setSelectedProductId(null);
              setIsSheetOpen(true);
            }}
          >
            <Plus className="mr-1.5 size-4" aria-hidden="true" />
            Nuevo Producto
          </Button>
        ) : null}
      </div>

      {kpis ? <InventoryKpiStrip summary={kpis} isOwner={isOwner} /> : null}

      <Tabs defaultValue="products">
        <TabsList>
          <TabsTrigger value="products">Productos</TabsTrigger>
          <TabsTrigger value="reorder">Reposición</TabsTrigger>
          {isOwner ? <TabsTrigger value="suppliers">Proveedores</TabsTrigger> : null}
          {isOwner ? <TabsTrigger value="categories">Categorías</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="products" className="mt-4 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <InputGroup className="max-w-md flex-1">
              <InputGroupAddon align="inline-start">
                <Search className="size-4 text-muted-foreground" aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, código interno o barras…"
                aria-label="Buscar en inventario"
              />
            </InputGroup>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setIsCameraOpen(true)}
              aria-label="Escanear en inventario con cámara"
            >
              <ScanBarcode className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <ToggleGroup
            type="single"
            value={filterChip}
            onValueChange={(value) => {
              if (value) {
                setFilterChip(value as InventoryFilterChip);
              }
            }}
            className="flex flex-wrap justify-start gap-1.5"
            aria-label="Filtros de inventario"
          >
            {FILTER_CHIPS.map((chip) => (
              <ToggleGroupItem key={chip.key} value={chip.key} variant="outline" size="sm">
                {chip.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Cód.</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead className="hidden md:table-cell">Categoría</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  {isOwner ? <TableHead className="text-right">Costo</TableHead> : null}
                  {isOwner ? <TableHead className="text-right">Margen</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={isOwner ? 7 : 5}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      No hay productos que coincidan con el filtro actual.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow
                      key={row.id}
                      onClick={() => {
                        setSelectedProductId(row.id);
                        setIsSheetOpen(true);
                      }}
                      className="cursor-pointer"
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        #{row.internalCode}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{row.name}</span>
                          {row.barcodeCount === 0 ? (
                            <Badge variant="outline" className="text-[10px]">
                              Sin código
                            </Badge>
                          ) : null}
                          {row.needsPhysicalCount ? (
                            <Badge variant="destructive" className="text-[10px]">
                              Conteo
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                        {row.categoryName}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        <Badge
                          variant={
                            row.currentStockX10k <= 0
                              ? 'destructive'
                              : row.currentStockX10k <= row.minStockX10k
                                ? 'secondary'
                                : 'outline'
                          }
                        >
                          {formatStockX10k(row.currentStockX10k)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {row.salePriceCents !== null ? (
                          formatCentsUsd(row.salePriceCents)
                        ) : (
                          <Badge variant="destructive" className="text-[10px]">
                            Sin precio
                          </Badge>
                        )}
                      </TableCell>
                      {isOwner ? (
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatMicroUsd(row.avgUnitCostMicroUsd)}
                        </TableCell>
                      ) : null}
                      {isOwner ? (
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatMarginBps(row.marginBps)}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="reorder" className="mt-4 flex flex-col gap-3">
          {reorderGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todos los productos están por encima de su stock mínimo.
            </p>
          ) : (
            reorderGroups.map((group) => (
              <Card key={group.supplierId} className="shadow-none">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{group.supplierName}</CardTitle>
                    {group.supplierPhone ? (
                      <Badge variant="outline" className="font-mono text-xs">
                        {group.supplierPhone}
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead className="text-right">Actual</TableHead>
                        <TableHead className="text-right">Mínimo</TableHead>
                        <TableHead className="text-right">Sugerido</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((item) => (
                        <TableRow key={item.productId}>
                          <TableCell className="text-sm font-medium">
                            #{item.internalCode} · {item.name}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {formatStockX10k(item.currentStockX10k)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {formatStockX10k(item.minStockX10k)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {item.suggestedPackages
                              ? `${item.suggestedPackages} paq.`
                              : `${formatStockX10k(item.deficitX10k)} unid.`}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {isOwner ? (
          <TabsContent value="suppliers" className="mt-4 flex flex-col gap-4">
            <form onSubmit={handleCreateSupplier} className="flex flex-wrap gap-2">
              <Input
                required
                value={newSupplierName}
                onChange={(e) => setNewSupplierName(e.target.value)}
                placeholder="Nombre del proveedor"
                className="max-w-xs"
              />
              <Input
                value={newSupplierPhone}
                onChange={(e) => setNewSupplierPhone(e.target.value)}
                placeholder="Teléfono (opcional)"
                className="max-w-44 font-mono"
              />
              <Button type="submit" size="sm">
                <Plus className="mr-1 size-3.5" aria-hidden="true" />
                Agregar proveedor
              </Button>
            </form>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proveedor</TableHead>
                    <TableHead>Teléfono</TableHead>
                    <TableHead className="text-right">Productos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((sup) => (
                    <TableRow key={sup.id}>
                      <TableCell className="font-medium">{sup.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {sup.phone ?? '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {sup.productCount}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        ) : null}

        {isOwner ? (
          <TabsContent value="categories" className="mt-4 flex flex-col gap-4">
            <form onSubmit={handleCreateCategory} className="flex flex-wrap gap-2">
              <Input
                required
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Nombre de nueva categoría"
                className="max-w-xs"
              />
              <Button type="submit" size="sm">
                <Plus className="mr-1 size-3.5" aria-hidden="true" />
                Agregar categoría
              </Button>
            </form>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Categoría</TableHead>
                    <TableHead className="text-right">Productos</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categories.map((cat) => (
                    <TableRow key={cat.id}>
                      <TableCell className="font-medium">{cat.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {cat.productCount}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        ) : null}
      </Tabs>

      <ProductDetailSheet
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
        productId={selectedProductId}
        actorUserId={activeUser.id}
        isOwner={isOwner}
        categories={categories}
        suppliers={suppliers}
        onSaved={refreshAll}
      />

      <CameraBarcodeScannerDialog
        open={isCameraOpen}
        onOpenChange={setIsCameraOpen}
        onDetected={(code) => emitScan(code, 'camera')}
      />
    </div>
  );
}
