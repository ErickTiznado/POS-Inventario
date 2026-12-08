# Spec 04 — Compras y Abastecimiento (Conversión Paquete → Unidad)

> **Módulo:** Módulo 3 (`Compras`, Solo Dueño)  
> **Hoja Excel digitalizada:** `Compras` (8 columnas + 4 tipos reales de `Nota`: `Saldo inicial`, `Recompra`, `Conteo físico`, `Ajuste de inventario`)  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§5 M3, §6) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§6.3, §7.4)

---

## 1. Mapeo Exacto desde Excel (`Compras`) hacia Datos del Módulo

| Columna Excel (`Compras`) | Campo BD (`purchases` / `purchase_items`) | Regla de Negocio |
|---|---|---|
| `Fecha` | `purchases.purchased_at` | Fecha real de factura/entrada (corrigiendo fechas invertidas en el importador). |
| `Código` / `Producto` | `purchase_items.product_id` | Enlace a `products`; solo productos activos. |
| `Unidades compradas` | `purchase_items.total_units` | En modo Paquete: `packages_qty * units_per_package`; en modo Unidad: `units_qty`. |
| `Costo total ($)` | `purchase_items.total_cost` | Inversión total de la línea (`packages_qty * package_cost` o monto directo). |
| `Costo unitario ($)` | `purchase_items.unit_cost` | `total_cost / total_units` (precisión de 4 decimales internos). |
| `Proveedor` | `purchases.supplier_id` | FK a `suppliers` (27 proveedores del Excel). |
| `Nota` | `purchases.invoice_number` / `notes` | Las notas de ajuste (`Conteo físico`, `Ajuste de inventario`) ya NO pasan por Compras: se gestionan en Módulo 5 (Conteo Físico) para no contaminar el costo promedio ponderado. |
| *(Mejora Fase 1)* | `packages_qty`, `units_per_package`, `package_cost` | Preserva el detalle exacto de paquetes/cajas/fardos y actualiza `products.last_package_cost`. |

---

## 2. Fuentes de Datos y Comandos Tauri

| Comando Rust | Tipo | Tablas | Propósito |
|---|---|---|---|
| `create_purchase_batch` | Mutation (Solo Dueño) | `purchases`, `purchase_items`, `products`, `inventory_movements`, `sync_outbox` | Transacción atómica: registra cabecera e ítems, inserta deltas `+total_units` tipo `purchase` en Kardex, recalcula `products.avg_unit_cost` (costo promedio ponderado), actualiza `last_package_cost` y opcionalmente actualiza `sale_price` si el dueño lo editó inline. |
| `get_purchases_history_page` | Query (Solo Dueño) | `purchases`, `suppliers`, `purchase_items` | Lista paginada (50 filas/página) filtrable por proveedor, rango de fechas y producto. |
| `get_purchase_detail` | Query (Solo Dueño) | `purchases`, `purchase_items`, `products` | Detalle completo de una compra para `PurchaseDetailSheet`. |

---

## 3. Contratos de Datos (DTOs) y Fórmula de Costo Promedio

```ts
export type PurchaseEntryMode = 'package' | 'unit';

export interface DraftPurchaseLine {
  lineKey: string;
  productId: string;
  internalCode: number;
  productName: string;
  currentStock: number;           // Stock actual antes de la compra
  currentAvgUnitCost: number;     // Costo promedio actual
  currentSalePrice: number;       // Precio de venta actual
  entryMode: PurchaseEntryMode;   // 'package' | 'unit'
  // Modo paquete:
  packagesQty: number;
  unitsPerPackage: number;        // Precargado de products.units_per_package, editable
  packageCost: number;
  // Modo unidad:
  directUnitsQty: number;
  directTotalCost: number;
  // Derivados en vivo:
  computedTotalUnits: number;     // packagesQty * unitsPerPackage | directUnitsQty
  computedTotalCost: number;      // packagesQty * packageCost | directTotalCost
  computedLineUnitCost: number;   // computedTotalCost / computedTotalUnits
  projectedAvgUnitCost: number;   // ((max(currentStock, 0) * currentAvgUnitCost) + computedTotalCost) / (max(currentStock, 0) + computedTotalUnits)
  projectedMarginPct: number;     // (newSalePrice - projectedAvgUnitCost) / newSalePrice
  // Edición inline de precio si margen < 10%:
  updatedSalePrice: number | null;
}

export interface CreatePurchaseBatchInput {
  supplierId: string;
  purchasedAtIso: string;
  invoiceNumber: string | null;
  notes: string | null;
  items: Array<{
    productId: string;
    entryMode: PurchaseEntryMode;
    packagesQty: number | null;
    unitsPerPackage: number | null;
    packageCost: number | null;
    totalUnits: number;
    totalCost: number;
    newSalePrice: number | null;  // Si el dueño decidió ajustar precio de venta inline
  }>;
}

export interface PurchaseHistoryRowDto {
  id: string;
  purchasedAtIso: string;
  supplierName: string;
  invoiceNumber: string | null;
  itemsCount: number;
  totalUnits: number;
  totalCostUsd: number;
  recordedByUserName: string;
}
```

**Fórmula obligatoria de Costo Promedio Ponderado (verificada en Rust y preview TS):**
$$\text{Costo promedio nuevo} = \frac{(\max(\text{Stock anterior}, 0) \times \text{Costo anterior}) + \text{Costo total compra}}{\max(\text{Stock anterior}, 0) + \text{Unidades compradas}}$$

---

## 4. Especificación de Componentes UI

### 4.1 Estructura Principal (`PurchasesPage` — Solo Dueño)
- **Componentes `shadcn/ui`:** `Tabs` (`Nueva Compra` | `Historial de Compras`), `Card`, `FieldGroup`, `Field`, `Combobox`, `Input`, `InputGroup`, `ToggleGroup`, `Table`, `Badge`, `Button`, `Alert`, `Sheet`/`Drawer`, `Sonner`.

### 4.2 Tab 1: `Nueva Compra`
1. **`NewPurchaseHeaderCard` (`Card` plano):**
   - `Combobox` `Proveedor` (obligatorio, los 27 proveedores + búsqueda).
   - `Input` `Fecha de compra` (default hoy en `America/El_Salvador`).
   - `Input` `# Factura / Nota` (opcional).
2. **`PurchaseProductAdderBar`:**
   - `InputGroup` para buscar por nombre/código `1`–`392` o escanear código de fábrica (agrega nueva `DraftPurchaseLine` con `unitsPerPackage` precargado desde `products`).
3. **`PurchaseLineEditorTable`:**
   - Columnas por línea:
     - `Producto` (`name` + `internalCode` + stock actual).
     - `Modo`: `ToggleGroup` compacto **`Paquete` | `Unidad`**.
     - Inputs dinámicos según modo:
       - `Paquete`: `Paquetes` × `Uds/paq` + `Costo/paq ($)` → muestra `= {computedTotalUnits} uds`.
       - `Unidad`: `Unidades` + `Costo total ($)`.
     - `Costo unit. compra` y `Nuevo prom.` (`tabular-nums`, hasta 4 decimales ej. `$0.4517`).
     - `Margen proyectado`: `Badge` en `tabular-nums`. Si `projectedMarginPct < 0.10`: muestra `Badge` `warning` (`"Margen bajo ({pct}%)"`) y un control inline `Actualizar precio ($)` (`InputGroup` precargado con `currentSalePrice`) para subir el precio de venta en el mismo flujo.
     - Botón eliminar línea.
4. **`PurchaseSummaryFooter` (pie fijo):**
   - Resumen: `{lineCount} productos · {sumTotalUnits} unidades · Inversión total: ${sumTotalCost}` (`kpi-value` `tabular-nums`).
   - `Button` primario `Confirmar Compra y Sumar al Inventario` (deshabilitado si falta proveedor, sin líneas o alguna línea tiene `totalUnits <= 0` o `totalCost <= 0`).

### 4.3 Tab 2: `Historial de Compras`
- Barra de filtros: `Combobox` Proveedor, selector de rango de fechas, búsqueda de producto.
- Tabla paginada (`TanStack Table`, 50 filas/página) mostrando `PurchaseHistoryRowDto` + total invertido del rango filtrado en el encabezado.
- Clic en fila abre `PurchaseDetailSheet` (`Sheet` PC / `Drawer` Tablet) listando las líneas compradas (`Paquetes`, `Uds/paq`, `Unidades`, `Costo total`, `Costo unit.`).

---

## 5. Escenarios de Aceptación BDD

```gherkin
Característica: Registro de compras con conversión paquete a unidad y costo promedio ponderado

  Escenario: Compra en modo Paquete convierte a unidades y recalcula costo promedio ponderado
    Dado que "Powerade Azul 500 ml" tiene stock actual 10 y costo promedio $0.6000
    Y su configuración es 6 unidades por paquete con precio de venta $1.00
    Cuando registro una compra de 2 paquetes a $3.90 por paquete (costo total $7.80, 12 unidades)
    Y confirmo la compra
    Entonces el stock de "Powerade Azul 500 ml" sube a 22 unidades mediante un movimiento Kardex tipo "purchase" (+12)
    Y el nuevo costo promedio ponderado es $0.6273 ((10 * 0.60 + 7.80) / 22)
    Y last_package_cost se actualiza a $3.90

  Escenario: Stock previo negativo no distorsiona el costo promedio ponderado
    Dado que "Marquesote Sinaí" tiene stock actual -2 y costo promedio anterior $0.5000
    Cuando registro una compra de 10 unidades por costo total $6.00
    Entonces el cálculo usa max(-2, 0) = 0 para el stock previo
    Y el nuevo costo promedio ponderado es exactamente $0.6000
    Y el stock en Kardex pasa a 8 unidades (-2 + 10)

  Escenario: Alerta de margen bajo permite actualizar precio de venta inline
    Dado que "Coca-Cola 3 Lt" tiene precio de venta $2.75 y stock 0
    Cuando ingreso una compra de 1 paquete de 4 unidades a $10.40 ($2.60 por unidad, margen 5.5%)
    Entonces la línea muestra la insignia de advertencia "Margen bajo (5.5%)"
    Cuando actualizo el precio de venta inline a $3.00 y confirmo la compra
    Entonces products.sale_price queda actualizado a $3.00 atómicamente con la compra
```
