# Spec 02 — Punto de Venta (`Caja`), Escáner HID, Cobro e Historial de Tickets

> **Módulo:** Módulo 1 (`Caja / POS`)  
> **Hojas Excel digitalizadas:** `Ventas` (15 columnas) + precios/códigos de `Inventario `  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§4.2, §4.3, §5 M1) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§7.2, §8.1)

---

## 1. Mapeo Exacto desde Excel (`Ventas`) hacia Datos del POS

| Columna Excel (`Ventas`) | Campo Sistema (`sales` / `sale_items`) | Origen / Regla de Cálculo en Tiempo Real |
|---|---|---|
| `Fecha` / `Fecha de venta` / `Fecha de cierre` | `sales.sold_at` (ISO-8601 UTC) | Timestamp real del dispositivo al confirmar cobro (agrupado por día/ciclo en `America/El_Salvador`). |
| `Código` / `Código final` | `products.internal_code` (`1`–`392`+) | Resuelto por escaneo en `product_barcodes`, búsqueda por código corto o botón de acceso rápido. |
| `Producto` | `sale_items.product_name_snapshot` | Copia inmutable del nombre del producto al momento de vender. |
| `Cantidad vendida` | `sale_items.quantity_units` | `line_qty * presentation.units_quantity` (ej. 1 cartón = `30` unidades base descontadas del Kardex). |
| `Precio venta unitario ($)` | `sale_items.unit_price` | Tomado de `products.sale_price` o `product_presentations.sale_price`. |
| `Venta total ($)` | `sale_items.line_total` / `sales.total` | `SUM(line_total)` con IVA 13% incluido (en Fase 1, `iva_amount` se calcula internamente: `total - (total / 1.13)` para ítems gravados). |
| `Costo unitario ($)` | `sale_items.unit_cost_snapshot` | Snapshot de `products.avg_unit_cost` al instante de venta (**oculto al Cajero**). |
| `Costo total ($)` | `sales.total_cost` | `SUM(quantity_units * unit_cost_snapshot)` (**oculto al Cajero**). |
| `Ganancia ($)` | `sale_items.line_profit` / `sales.total_profit` | `line_total - line_cost` (**oculto al Cajero**). |
| `Precio manual ($)` | `sale_items.is_manual_price` + `unit_price` | Requiere `OwnerPinEscalationDialog` si el usuario activo es `cashier`. |
| `Producto manual` + `Costo manual ($)` | `sale_items.is_manual_item` (`product_id = null`) + `product_name_snapshot` + `unit_cost_snapshot` | Caso real del Excel: `Mix de michelada`. Requiere `OwnerPinEscalationDialog` si es `cashier`. |
| *(Nuevo en Fase 1)* | `sales.ticket_number`, `cash_received`, `change_given`, `cash_session_id`, `device_id`, `user_id`, `authorized_by_user_id`, `print_status` | Correlativo sin colisiones (`PC-000142` / `TB-000038`), vuelto en efectivo, sesión compartida y estado de impresión. |

---

## 2. Fuentes de Datos y Comandos Tauri

| Comando Rust / Estado | Tipo | Tablas / Servicios | Propósito |
|---|---|---|---|
| `open_cash_session` | Mutation | `cash_sessions`, `sync_outbox` | Abre turno de caja con fondo inicial (`openingFloatCents`) y `userId` explícito (reutilizado por Spec 05). |
| `lookup_product_by_barcode` | Query | `product_barcodes`, `product_presentations`, `products`, `inventory_movements` | Busca un código de fábrica en `product_barcodes` **y** en `product_presentations.barcode`; retorna `{ product, matchedPresentationId }` o `null`. |
| `search_pos_products` | Query | `products`, `categories`, `product_presentations`, `inventory_movements` | Búsqueda instantánea por nombre o `internal_code` (`1`–`392`), solo productos `is_active = true`. |
| `get_quick_access_catalog` | Query | `products`, `categories`, `product_presentations`, `inventory_movements` | Carga productos con `is_quick_access = true` agrupados por categoría (ej. *Pan y Tortilla*, *Huevos*, *Lácteos*, *Helados*). |
| `link_barcode_to_product` | Mutation | `product_barcodes` (+ `sync_outbox`) | Asocia código de fábrica a un producto existente (recibe `userId` explícito). |
| `unlink_barcode` | Mutation | `product_barcodes` (+ `sync_outbox`) | Usado por el botón `Deshacer` (10 s) en el `Sonner` de vinculación al vuelo. |
| `complete_cash_sale` | Mutation | `sales`, `sale_items`, `inventory_movements`, `products`, `sync_outbox` | Transacción `BEGIN IMMEDIATE` en SQLite: recibe `userId` explícito, genera `ticket_number` (`PC-000142` / `TB-000038`), calcula y valida totales, IVA (`is_tax_exempt`), costos y ganancias server-side en Rust, inserta deltas `-quantity_units_x10k` en Kardex, marca `needs_physical_count = 1` si `stock_after < 0`, y encola en `sync_outbox`. |
| `print_sale_ticket` | Side-effect | ESC/POS USB (PC) o LAN Print Relay (Tablet) | Envía ticket 80 mm + pulso RJ11 (si `drawer_kick_enabled`). Si `printer_mode === 'unconfigured'`, deja `print_status = 'unprinted'` sin error bloqueante. Nunca revierte una venta ya guardada. |
| `open_drawer_no_sale` | Mutation | ESC/POS RJ11 + `cash_session_movements` (auditoría) | Abre gaveta sin venta registrando `userId` y `authorizedByUserId`. |
| `get_session_tickets` | Query | `sales`, `sale_items`, `users` | Lista tickets de la sesión activa para reimpresión o anulación. |
| `void_sale_ticket` | Mutation | `sales`, `inventory_movements` (`sale_void`), `sync_outbox` | Recibe `userId` y `authorizedByUserId`, marca `sales.status = 'voided'` e inserta movimientos inversos `+quantity_units_x10k` en Kardex. |

---

## 3. Contratos de Datos (DTOs — Enteros Exactos IPC)

> **Convención IPC (EGM):** Todos los montos y cantidades viajan en enteros exactos alineados a `0001_initial_schema.sql` (`*Cents` = centavos USD, `*MicroUsd` = diezmilésimas de USD, `*X10k` = diezmilésimas de unidad). El formateo a `$X.XX` ocurre únicamente en la capa visual. Los costos (`avg_unit_cost_micro_usd`) **nunca** se exponen en `PosProductDto`.

```ts
export type BarcodeSource = 'hid' | 'camera' | 'lan_remote';

export interface BarcodeScanEvent {
  readonly code: string;
  readonly source: BarcodeSource;
  readonly scannedAtMs: number;
}

export interface PosPresentationDto {
  readonly id: string;
  readonly name: string;               // ej. "Cartón 30 huevos", "Medio cartón"
  readonly unitsQuantityX10k: number;  // 300000 (30), 150000 (15)
  readonly salePriceCents: number;     // 500 ($5.00), 250 ($2.50)
  readonly barcode: string | null;     // Código propio del paquete/cartón si existe
}

export interface PosProductDto {
  readonly id: string;
  readonly internalCode: number;       // 1..392+
  readonly name: string;               // ej. "Huevos", "Coca-Cola 3 Lt"
  readonly categoryId: string;
  readonly categoryName: string;       // ej. "Bebidas", "Pan y Tortilla"
  readonly salePriceCents: number | null; // null en anomalías sin precio (ej. #355)
  readonly currentStockX10k: number;   // SUM(inventory_movements.quantity_delta_x10k)
  readonly minStockX10k: number;       // products.min_stock_x10k (para badge warning)
  readonly isQuickAccess: boolean;
  readonly isTaxExempt: boolean;
  readonly presentations: readonly PosPresentationDto[];
}

export interface BarcodeLookupResultDto {
  readonly product: PosProductDto;
  readonly matchedPresentationId: string | null;
}

export interface CartLineState {
  readonly lineKey: string;            // UUID temporal de fila en carrito
  readonly productId: string | null;   // null si isManualItem === true
  readonly internalCode: number | null;
  readonly productName: string;
  readonly presentationId: string | null;
  readonly presentationName: string | null;
  readonly unitsPerPresentationX10k: number; // 10000 (1) por defecto, 300000 (30) si Cartón
  readonly lineQuantity: number;       // Cantidad de presentaciones/unidades en carrito
  readonly unitPriceCents: number;     // Precio por presentación/unidad en centavos
  readonly lineTotalCents: number;     // lineQuantity * unitPriceCents
  readonly theoreticalStockX10k: number | null;
  readonly isStockInsufficient: boolean; // theoreticalStockX10k !== null && (theoreticalStockX10k - lineQuantity * unitsPerPresentationX10k) < 0
  readonly isManualPrice: boolean;
  readonly isManualItem: boolean;
  readonly manualUnitCostMicroUsd: number | null;
  readonly authorizedByUserId: string | null;
  readonly justScannedAt: number | null; // Dispara resaltado CSS 180ms
}

export interface CompleteCashSaleInput {
  readonly userId: string;
  readonly cashSessionId: string;
  readonly cashReceivedCents: number;
  readonly items: readonly {
    readonly productId: string | null;
    readonly presentationId: string | null;
    readonly productNameSnapshot: string;
    readonly lineQuantity: number;
    readonly unitsPerPresentationX10k: number;
    readonly unitPriceCents: number;
    readonly isManualPrice: boolean;
    readonly isManualItem: boolean;
    readonly manualUnitCostMicroUsd: number | null;
    readonly authorizedByUserId: string | null;
  }[];
}

export interface SessionTicketSummaryDto {
  readonly id: string;
  readonly ticketNumber: string;       // "PC-000142" | "TB-000038"
  readonly soldAtIso: string;
  readonly cashierName: string;
  readonly itemCount: number;
  readonly totalCents: number;
  readonly cashReceivedCents: number;
  readonly changeGivenCents: number;
  readonly status: 'completed' | 'voided';
  readonly printStatus: 'printed' | 'unprinted';
  readonly items: readonly {
    readonly productName: string;
    readonly quantityUnitsX10k: number;
    readonly unitPriceCents: number;
    readonly lineTotalCents: number;
  }[];
}
```

---

## 4. Especificación de Componentes UI

### 4.1 `ClosedRegisterGate` (Compuerta cuando `cashSession.status === 'closed'`)
- **Componentes `shadcn/ui`:** `Empty`, `Button`, `Dialog`.
- **Fuente:** `TopBarStatusDto.cashSession.status`.
- **Comportamiento:**
  - Si `status === 'closed'`: reemplaza el workspace de Caja con un mensaje claro (*"La caja está cerrada. Registra el fondo inicial para comenzar a cobrar."*) y `Button` `Abrir Caja` que abre `OpenCashSessionDialog` (implementado de forma mínima en Spec 02 con `open_cash_session(userId, openingFloatCents)` y reutilizado en Spec 05).
  - Si `status === 'merged_pending_review'`: permite seguir cobrando con un banner informativo no bloqueante recordando revisar la fusión en `Cierres`.

### 4.2 `PosProductCatalogPane` (Panel Izquierdo: 58% PC / 55% Tablet Horizontal / 100% Tablet Vertical)
- **Sub-componentes:**
  1. **`PosSearchBar`:** `InputGroup` + `InputGroupInput` (`F2`) + `InputGroupAddon` (lupa a la izquierda, `Badge` `"Lector listo"` y botón icono `ScanBarcode` para abrir `CameraBarcodeScannerDialog` a la derecha). Al escribir, consulta `search_pos_products` con debounce `120ms`.
  2. **`QuickAccessCategoryTabs`:** `Tabs` / `ToggleGroup` (`F4` enfoca esta barra) con `Todos` + categorías que tengan productos con `is_quick_access = true` (ej. *Pan y Tortilla*, *Lácteos*, *Helados*, *Bebidas*).
  3. **`QuickAccessGrid` / `SearchResultsList`:** Grilla de `Button` `outline` planos (`min-h` `64px` PC / `72px` Tablet) mostrando:
     - `name` (máx. 2 líneas)
     - `salePrice` en `tabular-nums` (o `Badge` `warning` `"Sin precio"` si `salePrice === null`)
     - `internalCode` en `caption` `font-mono` y stock actual (`Badge` `warning` si `<= min_stock`, `destructive` si `<= 0`).
  4. **`PosActionStrip` (pie del panel izquierdo en PC):** Botones `Button` `outline`: `[F4 Categorías]`, `[F8 Abrir Gaveta*]`, `[F9 Producto Manual*]`.

### 4.3 `LiveTicketPanel` (Panel Derecho PC/Tablet Horizontal o `Drawer` `88dvh` en Tablet Vertical)
- **Componentes `shadcn/ui`:** `Card`, `Button`, `Badge`, `Select`, `Separator`, `Empty`, `AlertDialog`, `Drawer`.
- **Cabecera del Ticket:**
  - Título `TICKET` + botón `Historial` (abre `DailyTicketsSheet`) + botón `Pausar` (`Button` `outline`, guarda 1 ticket en estado local) + botón `Vaciar` (`Button` `ghost` `destructive`; si `items.length >= 2`, abre `AlertDialog` `"¿Vaciar los N artículos del ticket actual?"`).
- **`PausedTicketBanner` (condicional):** Si existe 1 ticket pausado en local, muestra un bloque compacto con `Button` `"Retomar ticket en espera · $X.XX"` (al retomar, si el carrito actual tiene ítems, advierte antes de reemplazar).
- **Lista de `CartLineItem`:**
  - Muestra `productName` (con `Badge` `"Manual"` si `isManualItem`), `unitPrice` clicable para editar precio manual (`tabular-nums`, pide PIN Dueño si `cashier`), `lineTotal` en `tabular-nums` alineado a la derecha.
  - Controles `−` / `quantity` / `+` (`32px` PC / `44px` Tablet; `−` en `1` elimina la línea).
  - Si `presentations.length > 0`, muestra `Select` inline (`Unidad $0.18` | `Medio cartón $2.50` | `Cartón 30 $5.00`).
  - Si `isStockInsufficient === true`, muestra aviso inline `warning` (`"Stock insuficiente en sistema — se marcará para conteo físico"`).
  - Estado vacío: `Empty` (*"Escanea un producto o elige un acceso rápido para iniciar una venta"*).
- **Pie fijo de Ticket:**
  - Contador de artículos (`SUM(quantity)`), `TOTAL` en `display-amount` `tabular-nums` y botón primario **`COBRAR $XX.XX (F12)`** (`48px` PC / `56px` Tablet, deshabilitado si carrito vacío).

### 4.4 `UnknownBarcodeLinkDialog` (Vinculación al Vuelo de Código de Fábrica)
- **Componentes `shadcn/ui`:** `Dialog`, `Command`, `Badge`, `Button`, `Alert`, `Sonner`.
- **Flujo exacto:**
  1. Se dispara automáticamente cuando `useGlobalHidScanner` detecta un código no encontrado en `lookup_product_by_barcode` (y no hay otro modal abierto).
  2. Muestra el código escaneado en `font-mono` (ej. `7411001801234`) y un `Command` con foco inmediato sobre `products`.
  3. Al elegir un producto, muestra tarjeta de confirmación con **Nombre del producto + Código interno + Precio de venta (`$X.XX`)** y botón `Confirmar y agregar al ticket` (evita vínculos accidentales de precios erróneos).
  4. Al confirmar: ejecuta `link_barcode_to_product`, agrega `+1` al carrito, cierra el `Dialog` y dispara `Sonner` (`"Código vinculado a {name}"`) con botón **`Deshacer` (10 s)** que invoca `unlink_barcode`.
  5. Si el usuario es `owner`, incluye botón secundario `Crear producto nuevo con este código`.

### 4.5 `CashCheckoutDialog` (PC: `Dialog` / Tablet: `Drawer`)
- **Componentes `shadcn/ui`:** `Dialog` / `Drawer`, `InputGroup`, `Button`, `Separator`, `Spinner`, `Sonner`.
- **Campos y datos:**
  - `Total a pagar` (`display-amount`, `tabular-nums`, derivado de `SUM(cart.lineTotal)`).
  - `Efectivo recibido`: campo `Input` de `48px`–`56px` con `inputMode="none"` en Tablet + `TouchNumericPad`.
  - Fila de botones aditivos (`Button` `secondary`): **`Exacto`**, **`+$1`**, **`+$5`**, **`+$10`**, **`+$20`**, **`Borrar`**.
  - Panel de **Vuelto / Cambio** (`display-amount` `tabular-nums`):
    - Si `cashReceived >= total`: fondo `--status-success-bg`, texto `--status-success-foreground`, muestra `$cambio`.
    - Si `cashReceived < total`: fondo `--status-destructive-bg`, texto `--status-destructive-foreground`, muestra `"Faltan $X.XX"`.
  - Botón primario `Confirmar Cobro e Imprimir (Enter)` (deshabilitado si `cashReceived < total` o mientras guarda con `Spinner`).
- **Resultado no bloqueante:** Tras `complete_cash_sale`, cierra el modal y limpia el carrito al instante; invoca `print_sale_ticket` en segundo plano:
  - Éxito → `Sonner` `success` (`"Ticket PC-000142 impreso · Vuelto $3.30"`).
  - Fallo USB/LAN → `Sonner` `warning` (`"Venta guardada · No se pudo imprimir"`, botón `Reintentar`).

### 4.6 `ManualItemDialog` (`F9`) y `ManualPriceDialog`
- **Componentes `shadcn/ui`:** `Dialog`, `FieldGroup`, `Field`, `FieldLabel`, `Input`, `Button`.
- **`ManualItemDialog`:** Campos `productName` (obligatorio, ej. `"Mix de michelada"`), `unitPrice` (`> 0`, obligatorio), `quantity` (default `1`), `estimatedUnitCost` (opcional, visible y editable por Dueño). Si el usuario activo es `cashier`, exige `OwnerPinEscalationDialog` antes de confirmar.
- **`ManualPriceDialog`:** Muestra producto y precio catálogo original (solo lectura) + campo `newUnitPrice` (`> 0`). Exige `OwnerPinEscalationDialog` si el usuario es `cashier`.

### 4.7 `DailyTicketsSheet` (`Sheet` PC / `Drawer` Tablet)
- **Componentes `shadcn/ui`:** `Sheet` / `Drawer`, `InputGroup`, `Table`, `Badge`, `Button`, `AlertDialog`, `Empty`.
- **Fuente:** `get_session_tickets(activeSessionId)`.
- **Datos por fila:** `ticketNumber` (`font-mono`), hora (`HH:mm`), `cashierName`, `itemCount`, `total`, `status` (`Completado` / `Anulado`), `printStatus` (`Badge` `warning` `"Sin imprimir"` si falló impresión).
- **Acciones por ticket:**
  - `Reimprimir` (`Button` `outline`, invoca `print_sale_ticket`).
  - `Anular venta` (`Button` `destructive`, solo en tickets `completed`; abre `AlertDialog` + `OwnerPinEscalationDialog` si es `cashier` → ejecuta `void_sale_ticket`).

---

## 5. Reglas de Arbitraje de Escaneo (`useBarcodeInput`) y Teclado
1. **Adaptador unificado `useBarcodeInput({ enabled, onScan })`:** Centraliza eventos `BarcodeScanEvent` provenientes de:
   - **Pistola HID (`source: 'hid'`):** Escucha ráfagas HID solo cuando **ningún** `Dialog`, `AlertDialog`, `Sheet`, `Drawer` (incluyendo `CameraBarcodeScannerDialog`) ni `InputOTP` esté abierto.
   - **Cámara del dispositivo (`source: 'camera'`):** `CameraBarcodeScannerDialog` usa `BarcodeDetector` nativo (o plugin nativo Android en Tauri v2) limitado a `ean_13`, `ean_8`, `upc_a`, `upc_e`, `code_128`, aplica **cooldown de `1200ms`** por código repetido y ofrece modo *Escaneo único* (cierra al detectar) vs *Continuo*.
   - **Futuro escáner remoto LAN (`source: 'lan_remote'`):** Contrato abierto sin acoplar la UI de Caja.
2. Los atajos `+` y `-` ignoran el evento cuando `document.activeElement` es `INPUT`, `TEXTAREA` o `SELECT`.
3. Producto sin precio (`salePriceCents === null`, ej. `#355 Pan tostado BIMBO`) nunca entra al carrito con `$0.00`: muestra `Alert` indicando asignar precio o autorizar precio manual con PIN de Dueño.

---

## 6. Escenarios de Aceptación BDD

```gherkin
Característica: Cobro en mostrador, escáner HID y vinculación al vuelo

  Escenario: Escaneo de código de fábrica y cobro en efectivo con vuelto exacto
    Dado que existe una sesión de caja abierta en "Caja PC"
    Y el producto "Coca cola lata" tiene precio $1.00, stock 44 y código vinculado "7411001000011"
    Cuando escaneo "7411001000011" dos veces
    Y presiono F12, pulso "+$5" y confirmo el cobro
    Entonces se guarda la venta con total $2.00, efectivo $5.00 y vuelto $3.00
    Y se inserta un movimiento Kardex con quantity_delta -2
    Y el carrito queda vacío listo para el siguiente cliente

  Escenario: Vinculación al vuelo de código desconocido con opción Deshacer
    Dado que "Takis fuego morado" ($0.75) no tiene código de barras vinculado
    Cuando escaneo el código de fábrica "7501000266111" en Caja
    Entonces se abre el modal de vinculación con el código "7501000266111"
    Cuando busco "Takis fuego morado", verifico su precio "$0.75" y confirmo
    Entonces el código queda guardado en product_barcodes y se agrega 1 unidad al carrito
    Y aparece una notificación con botón "Deshacer" durante 10 segundos

  Escenario: Venta de presentación por volumen descuenta unidades base reales
    Dado que "Huevos" tiene stock 40, precio unitario $0.18 y presentación "Cartón 30 huevos" a $5.00
    Cuando agrego "Huevos" al carrito y cambio su presentación a "Cartón 30 huevos"
    Y confirmo el cobro con "Exacto"
    Entonces el total cobrado es $5.00
    Y el stock restante de "Huevos" en Kardex es 10 unidades

  Escenario: Venta con stock insuficiente no bloquea la fila pero marca conteo físico
    Dado que "Cerveza Regia 16 Oz" tiene stock actual 1
    Cuando agrego 2 unidades de "Cerveza Regia 16 Oz" al carrito
    Entonces se muestra el aviso "Stock insuficiente en sistema — se marcará para conteo físico"
    Y al completar la venta, el producto queda con stock -1 y needs_physical_count = true

  Escenario: Venta en Tablet sin conexión a la PC no bloquea el cobro y permite reimprimir
    Dado que "Tablet Mostrador" pierde conexión Wi-Fi con el LAN Print Relay de la PC
    Cuando completo una venta de $3.50 en la Tablet
    Entonces la venta se guarda en SQLite local con print_status = "unprinted"
    Y aparece una notificación "Venta guardada · No se pudo imprimir" con botón "Reintentar"
    Y el ticket aparece en "Historial de Tickets del Día" con la etiqueta "Sin imprimir"

  Escenario: Captura HID pausada evita corrupción de montos en modal de cobro
    Dado que el modal "Cobro en Efectivo" está abierto con foco en "Efectivo recibido"
    Cuando el lector de barras emite una ráfaga accidental de 13 dígitos
    Entonces la captura global HID está pausada y el evento no agrega ítems al carrito

  Escenario: Anulación de ticket revierte stock mediante movimiento Kardex inverso
    Dado que existe el ticket completado "PC-000015" por 3 unidades de "Bimbolete"
    Cuando el Cajero solicita anular "PC-000015" y el Dueño ingresa su PIN válido
    Entonces "PC-000015" cambia a status = "voided" con authorized_by_user_id del Dueño
    Y se inserta un movimiento Kardex tipo "sale_void" con quantity_delta +3

  Escenario: Escaneo por cámara usa el mismo flujo unificado que la pistola HID
    Dado que abro el escáner por cámara desde la barra de búsqueda de Caja
    Cuando la cámara detecta un código vinculado a "Coca cola lata"
    Entonces se agrega 1 unidad al carrito respetando el cooldown de 1200ms
    Y si el código no existe en catálogo, se abre "UnknownBarcodeLinkDialog"

  Escenario: Escaneo de código de barras de presentación preselecciona el volumen correcto
    Dado que "Huevos" tiene una presentación "Cartón 30 huevos" con barcode "7411009990030"
    Cuando escaneo "7411009990030"
    Entonces se agrega al carrito directamente con la presentación "Cartón 30 huevos" ($5.00)
```
