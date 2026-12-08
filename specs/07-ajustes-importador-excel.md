# Spec 07 — Ajustes del Sistema, Hardware/LAN Relay e Importador Guiado de Excel

> **Módulo:** Módulo 7 (`Ajustes` + `Importador Guiado de Excel`, Solo Dueño)  
> **Fuente real digitalizada:** Las 9 hojas de `Sistema_Inventario_TiendasBros.xlsx` (`'Inventario '`, `'Ventas'`, `'Compras'`, `'Cierre diario'`, `'Cierre semanal'`, `'Resumen'`, `'Dashboard'`, `'Alertas'`, `'Revisión stock'`)  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§4.2, §5 M7, §6) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§7.8)

---

## 1. Estructura de `SettingsPage` (Solo Dueño)
- **Navegación interna:** `Tabs` horizontales en PC (`>= 960px`); `Select` de sección en la parte superior en Tablet vertical (`< 960px`).
- **6 Secciones:**
  1. `Personalización` *(especificada en [Spec 01](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/01-shell-auth-personalizacion.md#L121-L133))*
  2. `Tienda y Ticket`
  3. `Hardware e Impresión`
  4. `Usuarios y PINs`
  5. `Dispositivos y Sincronización`
  6. `Importar Excel`

---

## 2. Especificación de Sub-secciones de Ajustes (2 a 5)

### 2.1 `StoreAndTicketSettingsForm` (`Tienda y Ticket`)
- **Fuente / Comandos:** `get_store_settings` / `update_store_settings` (`store_settings` + `sync_outbox`).
- **Componentes `shadcn/ui`:** `Card`, `FieldGroup`, `Field`, `Input`, `ToggleGroup`, `Select`, `Button`, `Sonner`.
- **Campos exactos:**
  - `storeName` (`"Tiendas Bros"`), `address`, `phone`
  - `receiptHeaderText` (línea adicional de encabezado), `receiptFooterText` (ej. `"¡Gracias por su compra!"`)
  - `receiptColumnWidth`: `ToggleGroup` **`42 columnas` | `48 columnas`** (impresoras térmicas 80 mm de 72 mm vs 80 mm imprimibles)
  - `weeklyCutoffDay` (default `Domingo`) y `weeklyCutoffTime` (default `09:00`, zona `America/El_Salvador`).

### 2.2 `HardwarePrinterSettingsForm` (`Hardware e Impresión` — Fase 1)
- **Fuente / Comandos:** `list_local_usb_printers`, `save_device_printer_config`, `test_print_receipt`, `test_cash_drawer_kick`, `regenerate_lan_relay_token`, `test_lan_relay_connection`.
- **Componentes `shadcn/ui`:** `Card`, `FieldGroup`, `Field`, `Select`, `Input`, `InputGroup`, `Switch`, `Button`, `Badge`, `Alert`, `Sonner`.
- **Vista en PC Windows:**
  - `Select` `Impresora térmica USB local` (lista impresoras instaladas ej. `EPSON TM-T20III Receipt`).
  - Botones `Imprimir ticket de prueba` y `Probar pulso de gaveta RJ11`.
  - Bloque `LAN Print Relay (para Tablet Android)`: muestra `IP local de esta PC` (solo lectura + botón copiar), `Puerto` (ej. `49152`), `Token de vinculación` (enmascarado + copiar + `Regenerar token` con `AlertDialog`).
- **Vista en Tablet Android:**
  - `Input` `IP local de la PC` (ej. `192.168.1.50`), `Input` `Token de vinculación`, botón `Probar conexión e imprimir prueba`.
  - `Switch` `Abrir gaveta de dinero al cobrar desde Tablet` (`devices.drawer_kick_enabled`).
  - *Sin selectores TCP/Bluetooth en Fase 1 (YAGNI).*

### 2.3 `UsersAndPinsManager` (`Usuarios y PINs`)
- **Fuente / Comandos:** `list_users`, `upsert_user`, `reset_user_pin`, `toggle_user_active`, `set_allow_cashier_physical_count`.
- **Componentes `shadcn/ui`:** `Card`, `Table`, `Badge`, `Switch`, `Button`, `Dialog`, `InputOTP`, `FieldGroup`, `Select`.
- **Datos por fila:** `name`, `role` (`Dueño` | `Cajero`), `isActive` (`Switch`, impide desactivar el último `owner` activo), acciones `Editar` y `Cambiar PIN (4 dígitos)`.
- **Permiso global en cabecera:** `Switch` **`Permitir conteo físico a cajeros`** (`store_settings.allow_cashier_physical_count`, default `false`).

### 2.4 `DevicesAndSyncPanel` (`Dispositivos y Sincronización`)
- **Fuente / Comandos:** `get_devices_and_outbox_status`, `trigger_manual_sync`, `retry_failed_outbox_items`.
- **Componentes `shadcn/ui`:** `Card`, `Table`, `Badge`, `Button`, `Alert`, `Separator`.
- **Datos:**
  - Tabla de terminales (`devices`): `name`, `codePrefix` (`PC`/`TB`), `platform` (`windows`/`android`), `lastSyncAtIso`, estado.
  - Estado de `sync_outbox` local: `pendingCount`, `failedCount`, `lastErrorReason` (muestra `Alert` `destructive` explícito si Supabase está pausado por inactividad de 7 días), botones `Sincronizar ahora` y `Reintentar fallidos`.

---

## 3. Módulo 7: Importador Guiado de Excel (`ExcelImportWizard`)

Herramienta dedicada para migrar limpiamente `Sistema_Inventario_TiendasBros.xlsx` con verificación matemática exacta y saneamiento interactivo de todas las anomalías reales detectadas en el archivo.

### 3.1 Fuentes de Datos y Comandos Tauri
| Comando Rust | Tipo | Tablas | Propósito |
|---|---|---|---|
| `analyze_excel_workbook` | Query / Parser (Rust `calamine`) | *(Solo lectura de `.xlsx`/`.xls`)* | Parsea las hojas (normalizando nombres con `trim()`, ej. `'Inventario '` → `'Inventario'`), descarta filas plantilla vacías (`393..3002`), detecta las anomalías exactas y retorna un plan interactivo de saneamiento. |
| `get_import_history_status` | Query | `store_settings` / `import_runs` | Verifica si ya se completó una importación previa (guardia de idempotencia). |
| `execute_atomic_excel_import` | Mutation (**Solo Dueño**) | `categories`, `suppliers`, `products`, `purchases`, `purchase_items`, `sales`, `sale_items`, `inventory_movements`, `weekly_cycles`, `profit_withdrawals`, `sync_outbox` | Ejecuta la migración en una sola transacción SQLite usando las decisiones del Paso 2 y retorna el cuadre final verificado. |

### 3.2 Reglas Exactas de Parseo sobre `Sistema_Inventario_TiendasBros.xlsx`

| Hoja Real | Reglas Obligatorias del Parser Rust (`calamine`) |
|---|---|
| `'Inventario '` *(con espacio final)* | Hacer `trim()` al nombre de hoja. Leer filas mientras `Producto` no sea nulo/vacío (ignorar filas plantilla `393..3002` que tienen `Código` entero pero `Producto = None`). Extraer 13 `categories` y 27 `suppliers` únicos con `trim()`. |
| `'Compras'` | Clasificar por columna `Nota`: `'Saldo inicial'` → `inventory_movements` (`initial_balance`); `'Recompra'` → `purchases` + `purchase_items` + `inventory_movements` (`purchase`); `'Conteo físico'` / `'Ajuste de inventario'` → `inventory_movements` (`physical_count`, sin alterar costo promedio ponderado). |
| `'Ventas'` | Usar `'Fecha de venta'` / `'Fecha de cierre'` (o rellenar por arrastre desde `'Fecha'` cuando esté en blanco `''`). Detectar ventas manuales cuando `'Producto manual'` o `'Precio manual ($)'` esté poblado. Usar `'Código final'` como referencia de producto. |
| `'Cierre semanal'` (cols 14–23) | Importar los 6 registros históricos de `HISTORIAL DE RETIROS` (`Fecha de retiro`, `Período incluido`, `Venta cubierta`, `Ganancia retirada`, `Responsable` = `Kevin Bonilla`, `Diferencia vs retiro`) en `profit_withdrawals` para preservar la ganancia retirada (`$1,444.18`) y pendiente (`$141.99`). |

### 3.3 Contratos de Datos (`ExcelAnalysisReportDto`)

```ts
export type AnomalyKind =
  | 'inverted_purchase_date'   // ej. 2026-05-10 -> 2026-10-05; 1900-01-07
  | 'duplicate_product'        // #326 "XXDOBLE REGRISTRO (Leche Pinito)XX"
  | 'missing_sale_price'       // #355 "Pan tostado BIMBO" (BLOQUEANTE hasta ingresar precio o confirmar)
  | 'orphan_deleted_code'      // #166 "Mix de michelada" (sin fila en Inventario, con historial)
  | 'fractional_quantity'      // #165 "Pan trillizos hojitas" (stock 2.6667, ventas 0.4167 / 0.0417)
  | 'inflated_min_stock';      // 215 alertas críticas del Excel -> sugerir stock mínimo razonable

export interface ExcelAnomalyItemDto {
  anomalyId: string;
  kind: AnomalyKind;
  severity: 'blocking' | 'auto_fixable' | 'review';
  sheetName: string;
  rowNumber: number;
  code: number | null;
  productName: string;
  description: string;
  suggestedAction: string;
  // Resolución editable por el usuario en Paso 2:
  resolution: {
    action: 'apply_fix' | 'omit_row' | 'import_history_only' | 'set_price' | 'keep_fractional' | 'round_integer';
    overridePriceUsd?: number | null;
    overrideDateIso?: string | null;
  };
}

export interface ExcelAnalysisReportDto {
  fileName: string;
  detectedCounts: {
    activeProducts: number;     // 390 (389 tras omitir duplicado #326)
    categories: number;         // 13
    suppliers: number;          // 27
    purchaseRows: number;
    saleLines: number;          // 3,894
    historicalWithdrawals: number; // 6
    skippedBlankTemplateRows: number; // ~2,610 (filas 393..3002)
  };
  excelBaselineTotals: {
    inventoryUnits: number;     // ~4,937.67
    inventoryValueUsd: number;  // ~$3,468.87
    historicalSalesUsd: number; // ~$6,966.80
    historicalProfitUsd: number;// ~$1,586.17
    withdrawnProfitUsd: number; // $1,444.18
  };
  anomalies: ExcelAnomalyItemDto[];
  defaultMinStockRule: {
    mode: 'auto_by_velocity' | 'fixed_value';
    fixedValue: number;         // ej. 3 unidades por defecto si el dueño elige valor fijo
  };
}
```

### 3.4 Componentes UI del Asistente (`ExcelImportWizard` — Encabezado Numerado de 3 Pasos)
Usa un encabezado numerado simple (`1. Cargar archivo` → `2. Revisar y sanear anomalías` → `3. Confirmar cuadre`), sin componente `Stepper` externo:
1. **`Step1UploadCard`:**
   - Si ya existe una importación previa completada (`get_import_history_status`), muestra `Alert` `warning` advirtiendo que la base ya fue migrada y bloqueando una segunda importación accidental detrás de un `AlertDialog` explícito.
   - Botón nativo Tauri (`dialog.open`) para elegir `.xlsx`/`.xls` + botón `Analizar archivo` (`Spinner` mientras parsea).
2. **`Step2AnomalyRemediationTable`:**
   - Resumen de conteos detectados (`390 productos`, `13 categorías`, `27 proveedores`, `3,894 líneas de venta`, `6 retiros`, `2,610 filas plantilla omitidas`).
   - Tabla interactiva agrupada por anomalía:
     - **Bloqueantes (`destructive`):** `#355 Pan tostado BIMBO` → `InputGroup` inline para digitar `Precio de venta ($)` antes de habilitar `Continuar` (o casilla explícita *"Importar sin precio y asignar luego"*).
     - **Auto-corregibles (`warning`):** Fechas invertidas en `Compras` (`2026-05-10 → 2026-10-05`, `2026-07-10 → 2026-10-07`, `2026-09-10 → 2026-10-09`, `2026-12-10 → 2026-10-12`, `1900-01-07 → fecha corregible`), duplicado `#326 XXDOBLE REGRISTRO (Leche Pinito)XX` (propuesta: `Omitir producto`), huérfano `#166 Mix de michelada` (propuesta: `Importar solo como historial contable`).
     - **Cantidades fraccionarias (`#165 Pan trillizos hojitas`):** `ToggleGroup` `Conservar decimales (2.6667)` | `Normalizar a entero`.
     - **Stock mínimo inicial:** `ToggleGroup` `Calcular automáticamente por rotación` | `Fijar mínimo base (ej. 3 uds)` (evitando heredar las 215 falsas alertas críticas del Excel).
3. **`Step3ReconciliationSummary`:**
   - Tabla comparativa lado a lado **`Excel original` vs. `Resultado a importar`**: Productos activos, Unidades en inventario, Valor del inventario (`$`), Ventas históricas (`$`), Ganancia histórica (`$`) y Retiros históricos (`$`).
   - Botón primario `Ejecutar Importación Atómica` → `Progress` → confirmación final con enlace directo a `Inventario` y `Dashboard`.

---

## 4. Escenarios de Aceptación BDD

```gherkin
Característica: Ajustes de hardware e importación guiada del Excel real de Tiendas Bros

  Escenario: Análisis del Excel real detecta hojas con espacio, omite plantilla y señala las 5 anomalías
    Dado que selecciono el archivo "Sistema_Inventario_TiendasBros.xlsx" en "Ajustes → Importar Excel"
    Cuando ejecuto "Analizar archivo"
    Entonces el parser reconoce la hoja "Inventario " (con espacio final) y omite las filas vacías 393..3002
    Y reporta 390 productos brutos, 13 categorías, 27 proveedores, 3,894 líneas de venta y 6 retiros históricos
    Y lista como anomalías: duplicado #326, falta de precio en #355 (bloqueante), huérfano #166, fraccionario #165 y fechas invertidas en Compras

  Escenario: Importación atómica cuadra inventario y ganancia pendiente tras sanear anomalías
    Dado que en el Paso 2 asigno precio $1.50 al producto #355, omito el duplicado #326, importo #166 solo como historial y aplico corrección de fechas
    Cuando confirmo "Ejecutar Importación Atómica" en el Paso 3
    Entonces SQLite queda poblado con los productos activos, historial de ventas, compras y los 6 retiros de "Kevin Bonilla"
    Y la ganancia retirada acumulada equivale a $1,444.18
    Y todos los registros quedan encolados en sync_outbox para respaldo en Supabase

  Escenario: Guardia de idempotencia impide re-importar accidentalmente el mismo Excel
    Dado que la importación inicial ya fue completada con éxito
    Cuando el Dueño vuelve a abrir "Ajustes → Importar Excel"
    Entonces aparece una alerta indicando que el catálogo ya fue importado
    Y cualquier re-importación exige confirmación explícita en un AlertDialog

  Escenario: Configuración de LAN Print Relay en Tablet valida conexión y permiso de gaveta
    Dado que en "Tablet Mostrador" ingreso la IP local "192.168.1.50" y el token de tienda
    Y desactivo el switch "Abrir gaveta al cobrar desde Tablet"
    Cuando pulso "Probar conexión" y la PC responde OK
    Entonces el estado de impresora en la barra superior cambia a "Vía PC (Wi-Fi)"
    Y las ventas desde Tablet imprimen ticket 80 mm sin disparar el pulso RJ11 de la gaveta
```
