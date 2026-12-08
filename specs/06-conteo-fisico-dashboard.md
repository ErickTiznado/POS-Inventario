# Spec 06 — Conteo Físico y Dashboard Ejecutivo / Salud de Datos

> **Módulos:** Módulo 5 (`Conteo Físico`) y Módulo 6 (`Dashboard Ejecutivo`, Solo Dueño)  
> **Hojas Excel digitalizadas:** `Revisión stock` (15 columnas: conteos aplicados + agotados), `Resumen` (5 KPIs), `Dashboard` (alertas + Top Productos) y `Alertas` (`CONTROL DE DATOS`)  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§5 M5, §5 M6, §6) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§7.6, §7.7)

---

## 1. Mapeo Exacto desde Excel (`Revisión stock`, `Resumen`, `Dashboard`, `Alertas`)

| Hoja Excel | Columnas / Métricas Reales | Destino en la App |
|---|---|---|
| `Revisión stock` (izq.) | `Código`, `Producto`, `Stock antes`, `Ventas registradas`, `Conteo físico`, `Ajuste aplicado`, `Stock final`, `Resultado` (`Conteo aplicado`) | `physical_counts` + `physical_count_items` + `inventory_movements` (`movement_type = 'physical_count'`, preservando `avg_unit_cost`) |
| `Revisión stock` (der.) | `Código`, `Producto`, `Unidades registradas`, `Unidades vendidas`, `Stock actual`, `Estado actual` (`Agotado`) | `Inventario` (filtro `Agotados`) y `Dashboard → Salud de Datos` |
| `Resumen` | `Productos registrados` (`390`), `Unidades en inventario` (`4,937.67`), `Valor del inventario` (`$3,468.87`), `Ganancia potencial` (`$1,067.45`), `Productos bajo stock mínimo` | `Dashboard` (Fila 1 KPIs) e `Inventario` (Tira KPI) |
| `Dashboard` | `Stock negativo`, `Stock critico`, `Ventas sin costo`, Top Productos (`Fósforos antorcha`, `Huevos`, `Pilsener vidrio 330 ml`, `Sopa Maruchan`, etc.) | `Dashboard` (Fila 2 Salud de Datos + Fila 3 `TopProductsRankedTable`) |
| `Alertas` (`CONTROL DE DATOS`) | `Ventas sin costo`, `Productos sin costo`, `Productos sin precio de venta`, `Compras con codigo no encontrado` | `Dashboard → DataHealthCard` (métricas vivas sobre SQLite + estado de dispositivos y sincronización) |

---

## 2. Módulo 5: Conteo Físico (`PhysicalCountPage`)

### 2.1 Fuentes de Datos y Comandos Tauri
| Comando Rust | Tipo | Tablas | Propósito |
|---|---|---|---|
| `get_physical_count_scopes_summary` | Query | `products`, `inventory_movements`, `physical_counts` | Contadores de productos en `Pendiente de conteo físico`, total activos y listado de sesiones pasadas. |
| `start_physical_count_session` | Mutation | `physical_counts`, `physical_count_items`, `products`, `inventory_movements` | Toma snapshot de `theoretical_stock` para el alcance elegido (`pending` \| `category` \| `supplier` \| `general`) y abre sesión en estado `in_progress`. |
| `update_physical_count_item` | Mutation | `physical_count_items` | Guarda `counted_stock` por fila en SQLite local (seguro ante cierre accidental de la Tablet en pasillo). |
| `apply_physical_count_adjustments` | Mutation | `physical_counts`, `physical_count_items`, `inventory_movements`, `products`, `sync_outbox` | Aplica ajustes **solo para filas con `counted_stock !== null`**: inserta `quantity_delta = counted - theoretical` con `movement_type = 'physical_count'` **sin alterar `products.avg_unit_cost`**, limpia `needs_physical_count = false` y cierra la sesión. |

### 2.2 Contrato de Datos (`PhysicalCountRowDto`)
```ts
export type PhysicalCountScope = 'pending' | 'category' | 'supplier' | 'general';

export interface PhysicalCountRowDto {
  itemId: string;
  productId: string;
  internalCode: number;
  productName: string;
  barcodes: string[];             // Permite salto directo al escanear en pasillo
  theoreticalStock: number;
  countedStock: number | null;    // null = aún no contado (no se ajusta al aplicar)
  adjustmentDelta: number | null; // countedStock - theoreticalStock
  impactUsd: number | null;       // adjustmentDelta * avgUnitCost — null si role === 'cashier'
}
```

### 2.3 Componentes UI (Optimizado para Tablet en Pasillo + PC)
- **Control de acceso:** Visible para `owner`, y para `cashier` únicamente cuando `store_settings.allow_cashier_physical_count === true` (ocultando `impactUsd` tanto en backend como en UI).
- **Paso 1 (`CountScopeSelector`):**
  - 3 `Card` interactivos:
    1. `Pendiente de conteo físico` (`Badge` con total de ítems con `needs_physical_count = true` o `stock < 0`).
    2. `Por Categoría o Proveedor` (`Combobox` para elegir ej. *Helados Sarita* o *Pan Sinaí*).
    3. `Conteo General` (todo el catálogo activo).
  - Pestaña secundaria `Historial de Conteos` (`Table` con fecha, alcance, usuario, ítems ajustados y detalle en `Sheet`/`Drawer`).
- **Paso 2 (`PhysicalCountWorkspace`):**
  - **Barra superior fija:** `Progress` (`"{countedItems} / {totalItems} contados"`), `InputGroup` de búsqueda/escáner inalámbrico activo y botón primario `Revisar y Aplicar Ajustes`.
  - **Escáner en pasillo:** Al escanear un código de barras vinculado en la sesión activa, el listado salta a la página/fila del producto, lo resalta (`180ms`) y enfoca su campo `Contado`.
  - **Lista paginada (50 filas/página en `Conteo General`):** Cada `PhysicalCountRow` muestra `productName` + `internalCode`, `Teórico` (`tabular-nums`), campo numérico `Contado` (`44px`–`48px`, `inputMode="decimal"` o pad táctil con `inputMode="none"`), `Ajuste (+/-)` (`Badge` `success`/`destructive`/`secondary`) y `Impacto ($)` *(solo Dueño)*. Las filas en blanco permanecen intactas.
  - **`ApplyCountAdjustmentsDialog` (`AlertDialog`):** Resume total de productos contados, cuántos cambian de stock, unidades netas de ajuste (`+/-`) e impacto monetario total *(solo Dueño)* antes de confirmar.

---

## 3. Módulo 6: Dashboard Ejecutivo y Salud de Datos (`DashboardPage` — Solo Dueño)

### 3.1 Fuentes de Datos y Comandos Tauri
| Comando Rust | Tipo | Tablas | Propósito |
|---|---|---|---|
| `get_executive_dashboard` | Query (**Solo Dueño**) | `sales`, `sale_items`, `products`, `inventory_movements`, `weekly_cycles`, `profit_withdrawals`, `product_barcodes`, `devices`, `sync_outbox` | Consolida en una sola lectura SQLite los 4 KPIs, indicadores de Salud de Datos, serie temporal (14 o 30 días) y Top 10 productos. |

### 3.2 Contrato de Datos (`ExecutiveDashboardDto`)
```ts
export interface ExecutiveDashboardDto {
  kpis: {
    todaySalesUsd: number;
    todayProfitUsd: number;
    dailyAverageSalesUsd: number;       // Comparativo vs promedio histórico ($139.34 base)
    todayDeltaVsAvgPct: number;
    currentWeekSalesUsd: number;
    currentWeekProfitUsd: number;
    nextWeeklyCutoffIso: string;        // Próximo domingo 9:00 a. m. America/El_Salvador
    pendingWithdrawalProfitUsd: number; // Ganancia pendiente de retiro
    inventoryValueUsd: number;          // Valor total en estantería
    potentialProfitUsd: number;         // Ganancia potencial en estantería
  };
  dataHealth: {
    outOfStockCount: number;            // stock <= 0
    lowStockCount: number;              // 0 < stock <= min_stock
    needsPhysicalCountTotal: number;    // needs_physical_count || stock < 0
    withoutBarcodeCount: number;        // sin código de fábrica vinculado
    withoutSalePriceCount: number;      // sale_price IS NULL (ej. #355)
    devicesSummary: Array<{
      name: string;
      codePrefix: string;
      syncState: 'synced' | 'offline_pending' | 'error';
      lastSyncAtIso: string | null;
    }>;
  };
  dailyTrend: Array<{
    dateLocal: string;                  // "2026-11-26"
    salesUsd: number;
    profitUsd: number;
  }>;
  topProductsByUnits: Array<{
    productId: string;
    productName: string;
    unitsSold: number;
    salesUsd: number;
    profitUsd: number;
  }>;
  topProductsByProfit: Array<{
    productId: string;
    productName: string;
    unitsSold: number;
    salesUsd: number;
    profitUsd: number;
  }>;
}
```

### 3.3 Componentes UI
1. **`ExecutiveKpiGrid` (4 `Card` planos — `grid-cols-2 lg:grid-cols-4`):**
   - `Ventas de hoy`: `todaySalesUsd` (`kpi-value`), subtítulo `Ganancia: $X.XX · {+/-Y%} vs promedio`.
   - `Ciclo semanal actual`: `currentWeekSalesUsd`, subtítulo `Ganancia: $X.XX · Corte dom 9:00 a. m. (en Xd Yh)`.
   - `Ganancia pendiente de retiro`: `pendingWithdrawalProfitUsd`, enlace directo a `/cierres?tab=semanal`.
   - `Valor del inventario`: `inventoryValueUsd`, subtítulo `Ganancia potencial: $X.XX`.
2. **`DataHealthCard` (`Card` plano accionable):**
   - Lista horizontal/grilla de contadores clicables (cada uno navega directo al filtro correspondiente en `Inventario` o `Conteo Físico`):
     - `Agotados` (`outOfStockCount`) → `/inventario?filter=out_of_stock`
     - `Stock crítico` (`lowStockCount`) → `/inventario?filter=low_stock`
     - `Pendiente de conteo físico` (`needsPhysicalCountTotal`) → `/conteo-fisico?scope=pending`
     - `Sin código de barras` (`withoutBarcodeCount`) → `/inventario?filter=no_barcode`
     - `Sin precio de venta` (`withoutSalePriceCount`) → alerta `destructive` si `> 0`
     - Estado resumido de `Caja PC`, `Tablet Mostrador` y `Supabase`.
3. **Fila 3 (2 `Card` en `grid-cols-1 lg:grid-cols-2`):**
   - **`DailySalesProfitChart`:** `Chart` (Recharts) con `ToggleGroup` `14 días | 30 días`, series `--chart-1` (Ventas) y `--chart-2` (Ganancia), tooltips con montos en `tabular-nums`.
   - **`TopProductsRankedTable`:** `ToggleGroup` `Unidades | Ganancia` + tabla compacta de 10 filas (sin SVG Recharts) mostrando posición `#1–#10`, nombre completo del producto, barra proporcional CSS inline (`--primary`), unidades y monto en `tabular-nums`.

---

## 4. Escenarios de Aceptación BDD

```gherkin
Característica: Conteo físico auditado sin contaminar costos y Dashboard ejecutivo

  Escenario: Conteo físico aplica ajustes solo en filas contadas y preserva costo promedio
    Dado que "Takis fuego morado" tiene stock teórico -1 y avg_unit_cost $0.5883
    Y "Corn Flakes" tiene stock teórico 0 y avg_unit_cost $1.8000
    Cuando inicio un conteo físico de "Pendiente de conteo físico"
    Y registro conteo físico 2 para "Takis fuego morado", dejando "Corn Flakes" en blanco
    Y confirmo "Revisar y Aplicar Ajustes"
    Entonces "Takis fuego morado" recibe un movimiento Kardex tipo "physical_count" con delta +3 (stock final 2)
    Y su avg_unit_cost permanece exactamente en $0.5883
    Y su bandera needs_physical_count cambia a false
    Y "Corn Flakes" no recibe ningún movimiento de ajuste

  Escenario: Cajero habilitado ejecuta conteo físico sin ver impacto monetario
    Dado que store_settings.allow_cashier_physical_count es true
    Cuando "Ana" (cashier) abre una sesión de conteo físico
    Entonces el backend retorna impactUsd = null en todas las filas
    Y ni la tabla ni el diálogo de confirmación muestran montos en dólares

  Escenario: Dashboard consolida KPIs y redirige desde Salud de Datos al filtro exacto
    Dado que existen 1 producto sin precio de venta y 12 productos agotados
    Cuando el Dueño abre "Dashboard" y hace clic en "Agotados (12)"
    Entonces la aplicación navega a "Inventario" con el filtro "Agotados" preseleccionado
```
