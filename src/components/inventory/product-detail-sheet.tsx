import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, ScanBarcode, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { CameraBarcodeScannerDialog } from '@/components/pos/camera-barcode-scanner-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCentsUsd, formatStockX10k, UNIT_X10K } from '@/domain/spec02';
import {
  formatMarginBps,
  formatMicroUsd,
  type CategoryDto,
  type ProductDetailDto,
  type ProductKardexEntryDto,
  type SupplierDto,
} from '@/domain/spec03';
import {
  addProductBarcode,
  deletePresentation,
  getProductDetail,
  getProductKardex,
  removeProductBarcode,
  upsertPresentation,
  upsertProduct,
} from '@/services/spec03-client';

interface ProductDetailSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly productId: string | null;
  readonly actorUserId: string;
  readonly isOwner: boolean;
  readonly categories: readonly CategoryDto[];
  readonly suppliers: readonly SupplierDto[];
  readonly onSaved: () => Promise<void>;
}

export function ProductDetailSheet({
  open,
  onOpenChange,
  productId,
  actorUserId,
  isOwner,
  categories,
  suppliers,
  onSaved,
}: ProductDetailSheetProps) {
  const [detail, setDetail] = useState<ProductDetailDto | null>(null);
  const [kardex, setKardex] = useState<readonly ProductKardexEntryDto[]>([]);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [minStock, setMinStock] = useState('3');
  const [unitsPerPackage, setUnitsPerPackage] = useState('');
  const [initialStock, setInitialStock] = useState('0');
  const [isQuickAccess, setIsQuickAccess] = useState(false);
  const [isTaxExempt, setIsTaxExempt] = useState(false);

  const [newBarcode, setNewBarcode] = useState('');
  const [newBarcodeLabel, setNewBarcodeLabel] = useState('');

  const [presName, setPresName] = useState('');
  const [presUnits, setPresUnits] = useState('');
  const [presPrice, setPresPrice] = useState('');
  const [presBarcode, setPresBarcode] = useState('');

  const loadProduct = useCallback(async () => {
    if (!productId) {
      setDetail(null);
      setKardex([]);
      setName('');
      setCategoryId(categories[0]?.id ?? '');
      setSupplierId(suppliers[0]?.id ?? '');
      setSalePrice('');
      setMinStock('3');
      setUnitsPerPackage('');
      setInitialStock('0');
      setIsQuickAccess(false);
      setIsTaxExempt(false);
      return;
    }

    const loaded = await getProductDetail(actorUserId, productId);
    setDetail(loaded);
    setName(loaded.name);
    setCategoryId(loaded.categoryId);
    setSupplierId(loaded.supplierId);
    setSalePrice(loaded.salePriceCents !== null ? (loaded.salePriceCents / 100).toFixed(2) : '');
    setMinStock(formatStockX10k(loaded.minStockX10k));
    setUnitsPerPackage(loaded.unitsPerPackage ? String(loaded.unitsPerPackage) : '');
    setIsQuickAccess(loaded.isQuickAccess);
    setIsTaxExempt(loaded.isTaxExempt);

    const history = await getProductKardex(actorUserId, productId);
    setKardex(history);
  }, [actorUserId, categories, productId, suppliers]);

  useEffect(() => {
    if (open) {
      void loadProduct();
    }
  }, [loadProduct, open]);

  const handleSaveGeneral = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isOwner) {
      return;
    }
    const parsedPrice = salePrice.trim()
      ? Math.round(Number.parseFloat(salePrice.replace(',', '.')) * 100)
      : null;
    const parsedMinStock = Math.round(
      (Number.parseFloat(minStock.replace(',', '.')) || 0) * UNIT_X10K
    );
    const parsedUnitsPkg = unitsPerPackage.trim()
      ? Number.parseInt(unitsPerPackage, 10)
      : null;
    const parsedInitial = !productId
      ? Math.round((Number.parseFloat(initialStock.replace(',', '.')) || 0) * UNIT_X10K)
      : undefined;

    await upsertProduct(actorUserId, {
      id: productId,
      name,
      categoryId,
      supplierId,
      salePriceCents: parsedPrice,
      minStockX10k: parsedMinStock,
      unitsPerPackage: parsedUnitsPkg,
      isQuickAccess,
      isTaxExempt,
      isActive: true,
      initialStockX10k: parsedInitial,
    });
    toast.success(productId ? 'Producto actualizado.' : 'Producto creado.');
    await onSaved();
    onOpenChange(false);
  };

  const handleAddBarcode = async (codeToLink: string) => {
    if (!productId || !codeToLink.trim()) {
      return;
    }
    try {
      await addProductBarcode(actorUserId, productId, codeToLink, newBarcodeLabel || null);
      setNewBarcode('');
      setNewBarcodeLabel('');
      await loadProduct();
      await onSaved();
      toast.success('Código de barras vinculado.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo vincular el código.');
    }
  };

  const handleAddPresentation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!productId || !isOwner) {
      return;
    }
    const unitsNum = Number.parseFloat(presUnits.replace(',', '.'));
    const priceNum = Number.parseFloat(presPrice.replace(',', '.'));
    if (!presName.trim() || Number.isNaN(unitsNum) || unitsNum <= 0 || Number.isNaN(priceNum) || priceNum <= 0) {
      return;
    }
    await upsertPresentation(actorUserId, {
      productId,
      name: presName,
      unitsQuantityX10k: Math.round(unitsNum * UNIT_X10K),
      salePriceCents: Math.round(priceNum * 100),
      barcode: presBarcode.trim() || null,
    });
    setPresName('');
    setPresUnits('');
    setPresPrice('');
    setPresBarcode('');
    await loadProduct();
    toast.success('Presentación guardada.');
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl"
        >
          <SheetHeader className="pb-2">
            <SheetTitle>
              {detail ? `#${detail.internalCode} · ${detail.name}` : 'Nuevo Producto'}
            </SheetTitle>
            <SheetDescription>
              {detail
                ? `Stock actual: ${formatStockX10k(detail.currentStockX10k)} · ${
                    isOwner ? `Margen: ${formatMarginBps(detail.marginBps)}` : 'Modo consulta'
                  }`
                : 'Registra un nuevo artículo en el catálogo de la tienda.'}
            </SheetDescription>
          </SheetHeader>

          <div className="px-4 pb-6">
          <Tabs defaultValue="general" className="mt-2">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="general">General</TabsTrigger>
              <TabsTrigger value="barcodes" disabled={!productId}>
                Códigos
              </TabsTrigger>
              <TabsTrigger value="presentations" disabled={!productId}>
                Presentaciones
              </TabsTrigger>
              <TabsTrigger value="kardex" disabled={!productId}>
                Kardex
              </TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="mt-4">
              <form onSubmit={handleSaveGeneral} className="flex flex-col gap-4">
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="prod-name">Nombre</FieldLabel>
                    <Input
                      id="prod-name"
                      required
                      disabled={!isOwner}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel>Categoría</FieldLabel>
                      <Select
                        disabled={!isOwner}
                        value={categoryId}
                        onValueChange={setCategoryId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                              {cat.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel>Proveedor</FieldLabel>
                      <Select
                        disabled={!isOwner}
                        value={supplierId}
                        onValueChange={setSupplierId}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Proveedor" />
                        </SelectTrigger>
                        <SelectContent>
                          {suppliers.map((sup) => (
                            <SelectItem key={sup.id} value={sup.id}>
                              {sup.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Field>
                      <FieldLabel htmlFor="prod-price">Precio venta ($)</FieldLabel>
                      <Input
                        id="prod-price"
                        type="number"
                        step="0.01"
                        min="0"
                        disabled={!isOwner}
                        value={salePrice}
                        onChange={(e) => setSalePrice(e.target.value)}
                        className="font-mono tabular-nums"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="prod-min-stock">Stock mínimo</FieldLabel>
                      <Input
                        id="prod-min-stock"
                        type="number"
                        step="1"
                        min="0"
                        disabled={!isOwner}
                        value={minStock}
                        onChange={(e) => setMinStock(e.target.value)}
                        className="font-mono tabular-nums"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="prod-pkg">Unid. / paquete</FieldLabel>
                      <Input
                        id="prod-pkg"
                        type="number"
                        min="1"
                        disabled={!isOwner}
                        value={unitsPerPackage}
                        onChange={(e) => setUnitsPerPackage(e.target.value)}
                        className="font-mono tabular-nums"
                      />
                    </Field>
                  </div>

                  {!productId ? (
                    <Field>
                      <FieldLabel htmlFor="prod-initial-stock">Stock inicial</FieldLabel>
                      <Input
                        id="prod-initial-stock"
                        type="number"
                        step="1"
                        min="0"
                        value={initialStock}
                        onChange={(e) => setInitialStock(e.target.value)}
                        className="font-mono tabular-nums"
                      />
                    </Field>
                  ) : null}

                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <label htmlFor="prod-quick-access" className="text-sm font-medium">
                      Acceso rápido en Caja
                    </label>
                    <Switch
                      id="prod-quick-access"
                      disabled={!isOwner}
                      checked={isQuickAccess}
                      onCheckedChange={setIsQuickAccess}
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-md border px-3 py-2">
                    <label htmlFor="prod-tax-exempt" className="text-sm font-medium">
                      Exento de IVA
                    </label>
                    <Switch
                      id="prod-tax-exempt"
                      disabled={!isOwner}
                      checked={isTaxExempt}
                      onCheckedChange={setIsTaxExempt}
                    />
                  </div>
                </FieldGroup>

                {isOwner ? (
                  <Button type="submit" className="w-full">
                    {productId ? 'Guardar cambios' : 'Crear producto'}
                  </Button>
                ) : null}
              </form>
            </TabsContent>

            <TabsContent value="barcodes" className="mt-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <Input
                  value={newBarcode}
                  onChange={(e) => setNewBarcode(e.target.value)}
                  placeholder="Escanear o escribir código…"
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setIsCameraOpen(true)}
                  aria-label="Escanear código con cámara"
                >
                  <ScanBarcode className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleAddBarcode(newBarcode)}
                >
                  <Plus className="mr-1 size-3.5" aria-hidden="true" />
                  Agregar
                </Button>
              </div>
              <Input
                value={newBarcodeLabel}
                onChange={(e) => setNewBarcodeLabel(e.target.value)}
                placeholder="Etiqueta opcional (ej. Lata, Botella 500ml)"
                className="text-xs"
              />

              <div className="flex flex-col gap-1.5">
                {detail?.barcodes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sin códigos de barras vinculados.
                  </p>
                ) : (
                  detail?.barcodes.map((bc) => (
                    <div
                      key={bc.id}
                      className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {bc.barcode}
                        </Badge>
                        {bc.label ? (
                          <span className="text-muted-foreground">{bc.label}</span>
                        ) : null}
                      </div>
                      {isOwner ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive"
                          onClick={() => {
                            if (!productId) {
                              return;
                            }
                            void removeProductBarcode(actorUserId, productId, bc.id).then(() => {
                              void loadProduct();
                              void onSaved();
                            });
                          }}
                          aria-label={`Eliminar código ${bc.barcode}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </TabsContent>

            <TabsContent value="presentations" className="mt-4 flex flex-col gap-4">
              {isOwner ? (
                <form
                  onSubmit={handleAddPresentation}
                  className="grid grid-cols-2 gap-2 rounded-md border p-3"
                >
                  <Input
                    required
                    value={presName}
                    onChange={(e) => setPresName(e.target.value)}
                    placeholder="Nombre (ej. Cartón 30)"
                    className="col-span-2 text-xs"
                  />
                  <Input
                    required
                    type="number"
                    min="1"
                    value={presUnits}
                    onChange={(e) => setPresUnits(e.target.value)}
                    placeholder="Unidades base"
                    className="font-mono text-xs"
                  />
                  <Input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={presPrice}
                    onChange={(e) => setPresPrice(e.target.value)}
                    placeholder="Precio ($)"
                    className="font-mono text-xs"
                  />
                  <Input
                    value={presBarcode}
                    onChange={(e) => setPresBarcode(e.target.value)}
                    placeholder="Código barras opcional"
                    className="col-span-2 font-mono text-xs"
                  />
                  <Button type="submit" size="sm" className="col-span-2">
                    Agregar presentación
                  </Button>
                </form>
              ) : null}

              <div className="flex flex-col gap-1.5">
                {detail?.presentations.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Sin presentaciones adicionales.
                  </p>
                ) : (
                  detail?.presentations.map((pres) => (
                    <div
                      key={pres.id}
                      className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                    >
                      <div className="flex flex-col">
                        <span className="font-medium">{pres.name}</span>
                        <span className="font-mono text-muted-foreground">
                          {formatStockX10k(pres.unitsQuantityX10k)} unid. ·{' '}
                          {formatCentsUsd(pres.salePriceCents)}
                          {pres.barcode ? ` · ${pres.barcode}` : ''}
                        </span>
                      </div>
                      {isOwner ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-destructive"
                          onClick={() => {
                            if (!productId) {
                              return;
                            }
                            void deletePresentation(actorUserId, productId, pres.id).then(() =>
                              loadProduct()
                            );
                          }}
                          aria-label={`Eliminar presentación ${pres.name}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </TabsContent>

            <TabsContent value="kardex" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Movimiento</TableHead>
                    <TableHead className="text-right">Delta</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    {isOwner ? <TableHead className="text-right">Costo</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kardex.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={isOwner ? 4 : 3}
                        className="text-center text-xs text-muted-foreground"
                      >
                        Sin movimientos registrados.
                      </TableCell>
                    </TableRow>
                  ) : (
                    kardex.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="text-xs">
                          <div className="font-medium">{entry.referenceLabel}</div>
                          <div className="text-muted-foreground">{entry.userName}</div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {entry.quantityDeltaX10k > 0 ? '+' : ''}
                          {formatStockX10k(entry.quantityDeltaX10k)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatStockX10k(entry.resultingBalanceX10k)}
                        </TableCell>
                        {isOwner ? (
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {formatMicroUsd(entry.unitCostSnapshotMicroUsd)}
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
          </div>
        </SheetContent>
      </Sheet>

      <CameraBarcodeScannerDialog
        open={isCameraOpen}
        onOpenChange={setIsCameraOpen}
        onDetected={(code) => {
          void handleAddBarcode(code);
        }}
      />
    </>
  );
}
