# Spec 03 — Inventario, Ficha de Producto, Reposición, Proveedores y Categorías

> **Módulo:** Módulo 2 (`Inventario y Catálogo`)  
> **Hojas Excel digitalizadas:** `'Inventario '` (17 columnas, 390 productos) + `'Alertas'` (columna izquierda `Stock crítico`)  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§3.2, §5 M2, §6) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§6.3, §7.3)

---

## 1. Mapeo Exacto desde Excel (`'Inventario '`) hacia el Modelo y la UI

| Columna Excel (`'Inventario '`) | Campo BD / DTO | Visibilidad Rol | Regla / Nota |
|---|---|---|---|
| `Código` | `products.internal_code` | Ambos | Entero único (`1`–`392` importado, autogenerado `MAX+1` para nuevos). |
| `Producto` | `products.name` | Ambos | Texto obligatorio (ej. `Coca-Cola 3 Lt`). |
| `Categoría` | `categories.name` (FK `category_id`) | Ambos | 13 categorías iniciales (`Alimentos`, `Bebidas`, `Desechables`, `Dulces`, `Harina`, `Helados`, `Higiene personal`, `Insecticida`, `Limpieza`, `Lácteos`, `Pan y Tortilla`, `Snacks`, `Tabaco`). |
| `Proveedor` | `suppliers.name` (FK `supplier_id`) | Ambos | 27 proveedores iniciales (`Maxi despensa`, `Tiendas Galo`, `ILC`, `Sarita`, `BIMBO`, `Pan Sinaí`, etc.). |
| `Fecha compra` | Derivado `last_purchase_at` | Solo Dueño | Última compra registrada en `purchases` (reemplaza fecha manual de Excel). |
| `Unidades por paquete` | `products.units_per_package` | Ambos (edición Dueño) | Precarga el conversor de Compras (ej. `6`, `12`, `24`, `30`; nullable si se compra suelto). |
| `Paquetes comprados` / `Unidades compradas` | Agregado desde `purchase_items` | Solo Dueño | Historial trazable en Kardex y tab de Compras. |
| `Costo por paquete ($)` | `products.last_package_cost` | **Solo Dueño** | Referencia del último costo de paquete comprado. |
| `Costo unitario ($)` | `products.avg_unit_cost` | **Solo Dueño** | Costo promedio ponderado recalculado automáticamente en Compras; no editado manualmente en operación normal. |
| `Precio venta unitario ($)` | `products.sale_price` | Ambos (edición Dueño) | Precio USD con IVA incluido (nullable solo si se importó anomalía sin corregir; obligatorio al crear/editar). |
| `Ganancia por unidad ($)` | Derivado: `sale_price - avg_unit_cost` | **Solo Dueño** | Calculado en vivo en ficha y tabla. |
| `Ganancia total potencial ($)` | Derivado: `max(stock, 0) * (sale_price - avg_unit_cost)` | **Solo Dueño** | Agregado en KPI de inventario y Dashboard. |
| `Stock actual` | Derivado Kardex: `SUM(inventory_movements.quantity_delta)` | Ambos | Nunca sobrescrito directamente; siempre calculado desde `inventory_movements`. |
| `Valor inventario ($)` | Derivado: `max(stock, 0) * avg_unit_cost` | **Solo Dueño** | Cuadra con `Resumen` (`$3,468.87` al importar). |
| `Margen (%)` | Derivado: `(sale_price - avg_unit_cost) / sale_price` | **Solo Dueño** | Mostrado como porcentaje (`27.9%`); alerta si `< 10%`. |
| `Stock inicial` | Movimiento Kardex `initial_balance` | Solo Dueño | Trazable como primer registro del Kardex del producto. |
| *(Mejoras Fase 1)* | `min_stock`, `is_quick_access`, `needs_physical_count`, `product_barcodes[]`, `product_presentations[]` | Según campo | Reemplaza las 215 falsas alertas críticas del Excel con umbrales reales por producto. |

---

## 2. Fuentes de Datos y Comandos Tauri

| Comando Rust | Tipo | Tablas | Propósito |
|---|---|---|---|
| `get_inventory_summary` | Query | `products`, `inventory_movements`, `product_barcodes` | Retorna contadores KPI (total activos, agotados, bajo mínimo, con código vinculado y —solo si `owner`— valor total y ganancia potencial). |
| `get_inventory_page` | Query | `products`, `categories`, `suppliers`, `product_barcodes`, `inventory_movements` | Paginación SQLite (`pageSize = 50`), búsqueda por texto/código/barras, filtro de estado, categoría y proveedor. Segrega campos financieros si `role = 'cashier'`. |
| `get_product_detail` | Query | `products`, `product_barcodes`, `product_presentations` | Detalle completo de ficha para `ProductDetailSheet`. |
| `upsert_product` | Mutation (Solo Dueño) | `products`, `inventory_movements` (si nuevo con stock inicial), `sync_outbox` | Crea o actualiza ficha de producto. |
| `add_product_barcode` / `remove_product_barcode` | Mutation | `product_barcodes`, `sync_outbox` | Gestión `1:N` de códigos de fábrica (el Cajero puede agregar códigos; solo Dueño elimina). |
| `upsert_product_presentation` / `delete_product_presentation` | Mutation (Solo Dueño) | `product_presentations`, `sync_outbox` | Configura precios por volumen (ej. Cartón 30 huevos → `$5.00`). |
| `get_product_kardex_page` | Query | `inventory_movements`, `devices`, `users` | Historial paginado (50 filas/página) de movimientos inmutables del producto. |
| `get_reorder_list_by_supplier` | Query (Solo Dueño) | `products`, `suppliers`, `inventory_movements` | Agrupa productos con `stock <= min_stock` por proveedor con cantidad sugerida de reposición. |
| `list_categories` / `upsert_category` / `list_suppliers` / `upsert_supplier` | Query / Mutation | `categories`, `suppliers`, `sync_outbox` | CRUD de los catálogos de categorías y proveedores. |

---

## 3. Contratos de Datos (DTOs)

```ts
export type InventoryFilterKey =
  | 'all'
  | 'out_of_stock'        // currentStock <= 0
  | 'low_stock'           // currentStock > 0 && currentStock <= minStock
  | 'needs_physical_count'// needsPhysicalCount === true || currentStock < 0
  | 'no_barcode';         // barcodeCount === 0

export interface InventorySummaryDto {
  activeProductsCount: number;    // ej. 390
  outOfStockCount: number;
  lowStockCount: number;
  needsPhysicalCountTotal: number;
  productsWithBarcodeCount: number; // para Progress de vinculación
  // Campos exclusivos de role === 'owner' (null si cashier)
  inventoryValueUsd: number | null;
  potentialProfitUsd: number | null;
}

export interface InventoryRowDto {
  id: string;
  internalCode: number;
  name: string;
  categoryName: string;
  supplierName: string;
  currentStock: number;
  minStock: number;
  salePrice: number | null;
  barcodeCount: number;
  isQuickAccess: boolean;
  needsPhysicalCount: boolean;
  stockStatus: 'healthy' | 'low' | 'out' | 'negative';
  // Exclusivos de role === 'owner' (null si cashier)
  avgUnitCost: number | null;
  marginPct: number | null;
}

export interface KardexEntryDto {
  id: string;
  occurredAtIso: string;
  movementType: 'initial_balance' | 'purchase' | 'sale' | 'sale_void' | 'physical_count';
  quantityDelta: number;          // +24, -2, +5
  resultingBalance: number;       // Saldo acumulado en ventana
  deviceCodePrefix: string;       // "PC" | "TB"
  userName: string;
  referenceLabel: string;         // ej. "Ticket PC-000142", "Compra #18", "Conteo Físico"
  unitCostSnapshot: number | null;// Solo Dueño
}

export interface SupplierReorderGroupDto {
  supplierId: string;
  supplierName: string;
  itemsCount: number;
  items: Array<{
    productId: string;
    internalCode: number;
    productName: string;
    currentStock: number;
    minStock: number;
    unitsPerPackage: number | null;
    lastPackageCost: number | null;
  }>;
}
```

---

## 4. Especificación de Componentes UI

### 4.1 Estructura Principal (`InventoryPage`)
- **Componentes `shadcn/ui`:** `Tabs`, `Button`, `Card`, `Progress`, `InputGroup`, `ToggleGroup`, `Combobox`, `Table`, `Badge`, `Skeleton`, `Empty`.
- **Navegación interna por rol:**
  - `owner`: `Tabs` (`Productos`, `Lista de Reposición`, `Proveedores y Categorías`) + botón primario `+ Nuevo Producto`.
  - `cashier`: Vista directa de `Productos` (sin botón crear ni tabs administrativas).

### 4.2 `InventoryKpiStrip` (4 Tarjetas Planas — Grilla `grid-cols-2 lg:grid-cols-4`)
1. `Productos activos`: `activeProductsCount` (`kpi-value`, `tabular-nums`).
2. `Alertas de stock`: `{outOfStockCount} agotados · {lowStockCount} críticos` (clicable para aplicar filtro).
3. **`BarcodeProgressCard`:** `Progress` mostrando `{productsWithBarcodeCount} / {activeProductsCount}` códigos de fábrica vinculados (`%` calculado; clicable para filtrar `Sin código`).
4. *(Solo Dueño)* `Valor del inventario`: `inventoryValueUsd` + subtítulo `Ganancia potencial: {potentialProfitUsd}`. *(Para Cajero: tarjeta reemplazada por `Pendiente de conteo físico`: `needsPhysicalCountTotal`).*

### 4.3 `InventoryToolbar` y `InventoryDataTable` (`TanStack Table`, 50 filas/página)
- **Filtros:** `InputGroup` (búsqueda por nombre, código `1`–`392` o escaneo de código de barras), `ToggleGroup` (`Todos`, `Agotados`, `Stock crítico`, `Pendiente de conteo físico`, `Sin código`), `Combobox` de Categoría y `Combobox` de Proveedor.
- **Columnas visibles:**
  - Comunes: `Código` (`font-mono`), `Producto` (con `Badge` si `needsPhysicalCount` o `isQuickAccess`), `Categoría`, `Stock` (`tabular-nums` + `Badge` semántico), `Precio` (`tabular-nums`), `Códigos` (`barcodeCount`).
  - Solo Dueño: `Costo unit.` (`tabular-nums`), `Margen %` (`tabular-nums`, `warning` si `< 10%`), `Acciones` (`Editar` / `Kardex`).
- **Interacción de fila:** Clic/toque abre `ProductDetailSheet` (`Sheet` `520px` PC / `Drawer` `88dvh` Tablet).

### 4.4 `ProductDetailSheet` (4 `Tabs` Internas)
1. **`General`:** `FieldGroup` con `internalCode`, `name`, `categoryId` (`Combobox`), `supplierId` (`Combobox`), `unitsPerPackage`, `salePrice`, `minStock`, `Switch` `Acceso rápido en caja`, `Switch` `Producto activo`. Solo Dueño ve `avgUnitCost` (solo lectura, alimentado por compras), `lastPackageCost`, ganancia unitaria y margen en vivo. Para Cajero todos los campos son de solo lectura.
2. **`Códigos de barras (1:N)`:** Campo dedicado `"Escanear para agregar otro código"` (habilita captura HID en este campo incluso dentro del `Sheet`) + campo opcional `label` (ej. `"Sabor Uva"`, `"Lata Roja"` para productos agrupados *"Variedad"* como `Gatorade Variedad 600 ml` o `Jabon PROTEX VARIEDAD`). Botón eliminar código solo para Dueño.
3. **`Presentaciones`:** Lista de precios por volumen (`name`, `unitsQuantity`, `salePrice`, `barcode` opcional) con formulario inline para agregar/editar (Solo Dueño).
4. **`Kardex`:** Tabla paginada (50 filas/página) desde `get_product_kardex_page` con fecha/hora, tipo de movimiento (`Badge`), `quantityDelta` (`+`/`-` en `tabular-nums`), dispositivo (`PC`/`TB`), usuario y referencia.

### 4.5 `ReorderBySupplierTab` (Solo Dueño)
- **Componentes `shadcn/ui`:** `Card`, `Badge`, `Table`, `Button`, `Empty`.
- **Datos:** `get_reorder_list_by_supplier`. Agrupa productos bajo `min_stock` por proveedor (ej. *Maxi despensa*, *Tiendas Galo*, *ILC*, *Pan Sinaí*) con botón directo `Crear compra con este proveedor` que navega a `/compras?supplierId=...` precargando los productos faltantes.

### 4.6 `SuppliersCategoriesTab` (Solo Dueño)
- Dos paneles planos (`Categorías` y `Proveedores`) con tabla simple (`nombre`, `productos asociados`, `editar`) y `Dialog` para crear/renombrar sin eliminar registros con productos vinculados.

---

## 5. Escenarios de Aceptación BDD

```gherkin
Característica: Inventario multi-código, segregación por rol y reposición por proveedor

  Escenario: Cajero consulta inventario sin exposición de costos ni márgenes
    Dado que inicio sesión como "Ana" con rol "cashier"
    Cuando abro la pantalla "Inventario"
    Entonces el backend retorna avgUnitCost = null y marginPct = null en todas las filas
    Y la tabla oculta las columnas "Costo unit." y "Margen %"
    Y la tarjeta "Valor del inventario" no se renderiza

  Escenario: Vincular múltiples códigos de barras a un producto de variedad
    Dado que abro la ficha del producto "Gatorade Variedad 600 ml"
    Cuando ingreso a la pestaña "Códigos de barras" y escaneo "7411001111111" (etiqueta "Azul") y "7411002222222" (etiqueta "Rojo")
    Entonces ambos códigos quedan vinculados al mismo product_id
    Y escanear cualquiera de los dos en Caja agrega "Gatorade Variedad 600 ml" al carrito

  Escenario: Lista de reposición agrupa faltantes por proveedor y prellena compra
    Dado que "Cerveza Regia 16 Oz" (proveedor "PEPSI") tiene stock 2 y stock mínimo 6
    Cuando el Dueño abre "Inventario → Lista de Reposición"
    Entonces aparece el grupo "PEPSI" listando "Cerveza Regia 16 Oz"
    Y al pulsar "Crear compra con este proveedor" se abre "Nueva Compra" con "PEPSI" y el producto precargado
```

---

## 6. Ajustes de Auditoría EGM (Alineación IPC, Seguridad y Escáner Unificado)

1. **Unidades enteras IPC:** Todos los DTOs de Spec 03 usan enteros escalados alineados a `0001_initial_schema.sql`: `*Cents` (centavos USD), `*MicroUsd` (diezmilésimas USD), `*X10k` (diezmilésimas de unidad) y `marginBps` (basis points, `1000` = `10.0%`).
2. **`actorUserId` obligatorio en backend:** Todos los comandos de Spec 03 reciben `actorUserId: string`; Rust resuelve el rol en `users` para redactar costos/márgenes/KPIs financieros cuando es `cashier` y autorizar escrituras solo a `owner`.
3. **Escáner unificado (`useBarcodeInput` + cámara):** Reutilizado en `InventoryToolbar`, `ProductDetailSheet → Códigos de barras` y `Presentaciones`.
4. **Completitud:** Se añade `Switch` `Exento de IVA` (`isTaxExempt`) en `ProductDetailSheet → General`, limpieza de `barcode = NULL` al hacer soft-delete de presentaciones, y DTOs explícitos (`ProductDetailDto`, `UpsertProductInput`, `UpsertPresentationInput`, `CategoryDto`, `SupplierDto`, `PagedResultDto<T>`).
