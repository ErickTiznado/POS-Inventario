# Spec 05 — Caja del Día, Cierre Diario, Cierre Semanal y Control de Retiros

> **Módulo:** Módulo 4 (`Cierres y Retiros`)  
> **Hojas Excel digitalizadas:** `Cierre diario` (15 columnas: tabla diaria + `CONTROL GENERAL`, `SEMANA ACTUAL`, `TOTAL HISTÓRICO`) y `Cierre semanal` (23 columnas: tabla semanal + `CONTROL DE RETIROS` + `HISTORIAL DE RETIROS`)  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§4.3, §5 M4, §6) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§6.2, §7.5)

---

## 1. Mapeo Exacto desde Excel (`Cierre diario` y `Cierre semanal`) hacia la UI

### 1.1 Hoja `Cierre diario`
| Bloque / Columna Excel | Campo Sistema / UI | Visibilidad |
|---|---|---|
| `Fecha`, `Venta total`, `Unidades vendidas`, `Ganancia`, `Líneas de venta`, `Margen` | `Tab 2: Historial de Cierres Diarios` (agregado sobre `sales` + `sale_items` con `status = 'completed'`) + `Tickets emitidos` y `Diferencia de arqueo` | **Solo Dueño** (`Tab 2` oculto al Cajero) |
| `TOTAL HISTÓRICO`: `Venta total acumulada` (`$6,966.80`), `Costo total acumulado` (`$5,380.63`), `Ganancia total acumulada` (`$1,586.17`), `Margen histórico` (`22.8%`), `Venta promedio por día` (`$139.34`), `Ganancia retirada (histórico)` (`$1,444.18`), `Ganancia pendiente de retiro` (`$141.99`) | `Tab 3: Cierre Semanal y Retiros` (Bloque A) + `Dashboard` (Fila 1) | **Solo Dueño** |

### 1.2 Hoja `Cierre semanal`
| Bloque / Columna Excel | Campo BD (`weekly_cycles` / `profit_withdrawals`) | Regla de Negocio |
|---|---|---|
| `Inicio`, `Fin`, `Venta total`, `Costo registrado`, `Ganancia`, `Unidades`, `Líneas`, `Margen`, `Estado` (`Cerrada` \| `Abierta` \| `Pendiente`) | `weekly_cycles` (ciclos lunes–domingo con corte exacto por timestamp `Domingo 9:00 a. m.` en `America/El_Salvador`) | Consolida ventas automáticamente eliminando discrepancias por filas manuales del Excel. |
| `HISTORIAL DE RETIROS`: `Fecha de retiro`, `Período incluido`, `Venta cubierta`, `Ganancia retirada`, `Responsable` (ej. `Kevin Bonilla`), `Estado`, `Venta por fechas`, `Diferencia vs retiro`, `Revision` | `profit_withdrawals` (registro **independiente** del cierre del ciclo semanal) | Permite auditar diferencia entre ganancia generada del ciclo y monto retirado; no descuenta de `Salidas caja` salvo que se registre además un movimiento de gaveta explícito. |

---

## 2. Fuentes de Datos y Comandos Tauri

| Comando Rust | Tipo | Tablas | Propósito |
|---|---|---|---|
| `get_active_cash_session_summary` | Query | `cash_sessions`, `cash_session_movements`, `sales`, `devices`, `sync_outbox` | Carga estado de caja actual, desglose `Ventas PC + Ventas Tablet`, movimientos del turno, pre-check de sincronización por terminal y estado de fusión (`merged_pending_review`). |
| `open_cash_session` | Mutation | `cash_sessions`, `sync_outbox` | Abre sesión compartida registrando `opening_float`, `opened_by`, `opening_device_id`. |
| `confirm_merged_cash_session_float` | Mutation | `cash_sessions`, `sync_outbox` | Resuelve una doble apertura offline (`status = 'merged'`) fijando el fondo inicial único real de la gaveta y habilitando el Cierre Z. |
| `record_cash_session_movement` | Mutation | `cash_session_movements`, `sync_outbox` | Registra ingreso de sencillo (`cash_in`) o retiro parcial de seguridad (`cash_out`) durante el turno (exige `authorized_by_user_id` si lo inicia un Cajero). |
| `close_cash_session` | Mutation | `cash_sessions`, `sync_outbox` + ESC/POS Z-report | Cierra la sesión guardando `expected_cash`, `counted_cash`, `difference`, `notes`, `closed_by` e imprime Cierre Z 80 mm (sin costos ni márgenes cuando lo imprime un Cajero). |
| `get_daily_closings_history_page` | Query (**Solo Dueño**) | `sales`, `sale_items`, `cash_sessions` | Historial paginado (50 días/página) con ventas, costos, ganancia, margen `%` y diferencia de arqueo. |
| `get_weekly_cycles_and_withdrawals` | Query (**Solo Dueño**) | `weekly_cycles`, `profit_withdrawals`, `sales` | KPIs históricos acumulados + ciclos semanales + historial de retiros y diferencias. |
| `register_profit_withdrawal` | Mutation (**Solo Dueño**) | `profit_withdrawals`, `sync_outbox` | Registra un retiro de ganancia independiente con responsable, período, venta cubierta, monto retirado y notas. |

---

## 3. Contratos de Datos (DTOs)

```ts
export interface ActiveCashSessionDto {
  sessionId: string | null;
  status: 'closed' | 'open' | 'merged_pending_review';
  openedAtIso: string | null;
  openedByName: string | null;
  openingFloat: number;
  // Solo poblado si status === 'merged_pending_review':
  mergedCandidates: Array<{
    deviceName: string;       // "Caja PC" | "Tablet Mostrador"
    openedAtIso: string;
    openingFloat: number;
  }>;
  // Desglose por dispositivo (siempre visible en Tab 1, sin costos ni márgenes):
  salesByDevice: Array<{
    deviceId: string;
    deviceName: string;       // "Caja PC", "Tablet Mostrador"
    codePrefix: string;       // "PC", "TB"
    ticketsCount: number;
    salesTotalUsd: number;
  }>;
  cashInTotalUsd: number;
  cashOutTotalUsd: number;
  expectedCashUsd: number;    // openingFloat + SUM(salesByDevice) + cashIn - cashOut
  movements: Array<{
    id: string;
    occurredAtIso: string;
    movementType: 'cash_in' | 'cash_out';
    amountUsd: number;
    reason: string;
    recordedByName: string;
    authorizedByName: string | null;
  }>;
  syncPrecheck: {
    allDevicesSynced: boolean;
    devices: Array<{
      deviceName: string;
      codePrefix: string;
      lastSyncAtIso: string | null;
      pendingOutboxCount: number;
      isReachable: boolean;
    }>;
  };
  hasPausedTicket: boolean;   // Advertencia antes de Cierre Z
}

export interface UsdDenominationCounts {
  bills: { b100: number; b50: number; b20: number; b10: number; b5: number; b1: number };
  coins: { c100: number; c25: number; c10: number; c5: number; c1: number }; // c100 = moneda $1 El Salvador
}

export interface DailyClosingRowDto {
  dateLocal: string;          // "2026-11-26"
  ticketsCount: number;
  saleLinesCount: number;
  unitsSold: number;
  salesTotalUsd: number;
  costTotalUsd: number;       // Solo Dueño
  profitTotalUsd: number;     // Solo Dueño
  marginPct: number;          // Solo Dueño
  drawerDifferenceUsd: number | null; // null si fue importado de Excel sin arqueo físico
}

export interface WeeklyCyclesAndWithdrawalsDto {
  summary: {
    historicalSalesUsd: number;
    historicalCostUsd: number;
    historicalProfitUsd: number;
    totalWithdrawnProfitUsd: number;
    pendingWithdrawalProfitUsd: number; // historicalProfitUsd - totalWithdrawnProfitUsd
  };
  cycles: Array<{
    id: string;
    weekStartDate: string;    // Lunes
    weekEndDate: string;      // Domingo (corte 9:00 a. m.)
    salesTotalUsd: number;
    costTotalUsd: number;
    profitTotalUsd: number;
    unitsSold: number;
    linesCount: number;
    marginPct: number;
    status: 'open' | 'closed';
  }>;
  withdrawals: Array<{
    id: string;
    withdrawnAtIso: string;
    periodLabel: string;      // ej. "16/11/2026–22/11/2026"
    responsibleName: string;  // ej. "Kevin Bonilla"
    coveredSalesUsd: number;
    withdrawnProfitUsd: number;
    cycleProfitAuditUsd: number;
    differenceUsd: number;    // withdrawnProfitUsd - cycleProfitAuditUsd (o vs venta por fechas en históricos)
    notes: string | null;
  }>;
}
```

---

## 4. Especificación de Componentes UI

### 4.1 Estructura de `ClosingsPage`
- **Componentes `shadcn/ui`:** `Tabs`, `Card`, `Alert`, `AlertDialog`, `Dialog`, `FieldGroup`, `Field`, `Input`, `InputGroup`, `ToggleGroup`, `Table`, `Badge`, `Button`, `Separator`, `Sonner`.
- **Segregación por rol:**
  - `cashier`: Renderiza únicamente `Tab 1: Caja del Día` (sin mostrar pestañas 2 ni 3).
  - `owner`: Renderiza las 3 `Tabs`: `Caja del Día`, `Historial de Cierres Diarios`, `Cierre Semanal y Retiros`.

### 4.2 Tab 1: `Caja del Día` (Cajero y Dueño)
1. **`OpenCashSessionCard` (cuando `status === 'closed'`):**
   - `Card` centrado con `Field` `Fondo inicial en gaveta ($)` (`tabular-nums`) y `Button` `Abrir Caja`.
2. **`MergedSessionReconciliationAlert` (cuando `status === 'merged_pending_review'`):**
   - `Alert` `warning` persistente y bloqueante del Cierre Z: muestra los dos fondos registrados offline (`PC: $X.XX` y `Tablet: $Y.YY`), campo para confirmar el **fondo inicial único real de la gaveta** y `Button` `Confirmar fondo único` (`confirm_merged_cash_session_float`).
3. **`SyncPrecheckBanner`:**
   - Muestra una fila por dispositivo (`Caja PC`, `Tablet Mostrador`) con `Badge` `success` (`Sincronizado · 0 pendientes`) o `warning` (`Pendiente / Desconectado`) y botón `Sincronizar ahora`.
4. **`ExpectedCashBreakdownCard` (`Card` plano):**
   - Desglose en `tabular-nums`:
     - `Fondo inicial`: `$openingFloat`
     - Por cada dispositivo en `salesByDevice`: `+ Ventas {deviceName} ({ticketsCount} tickets)`: `$salesTotalUsd`
     - `+ Ingresos de caja`: `$cashInTotalUsd`
     - `− Salidas de caja`: `$cashOutTotalUsd`
     - `Separator` → **`Efectivo esperado en gaveta`**: `$expectedCashUsd` (`kpi-value`).
   - Botón secundario **`+ Movimiento de caja`** → abre `CashMovementDialog` (`ToggleGroup` `Ingreso | Salida`, monto `$`, motivo obligatorio; exige `OwnerPinEscalationDialog` si el usuario es `cashier`) + lista colapsable de `movements`.
5. **`PhysicalCashCountCard` (`UsdDenominationCounter`):**
   - `ToggleGroup`: `Total directo` | `Contar por denominaciones USD`.
   - En modo `Denominaciones USD`: dos columnas claras:
     - **Billetes:** `$100`, `$50`, `$20`, `$10`, `$5`, `$1` (cantidad × valor = subtotal en `tabular-nums`).
     - **Monedas:** **`$1` (moneda)**, `$0.25`, `$0.10`, `$0.05`, `$0.01`.
   - Resultado en vivo de **Diferencia (`countedCash - expectedCash`)**:
     - `=== 0`: `Badge` `success` (`Cuadrada · $0.00`).
     - `> 0`: `Badge` `info` (`Sobrante · +$X.XX`).
     - `< 0`: `Badge` `destructive` (`Faltante · -$X.XX`).
   - Campo `Notas de cierre` (obligatorio si `difference !== 0`) + `Button` `Cerrar Caja e Imprimir Cierre Z` (deshabilitado si `status === 'merged_pending_review'`).
   - Si `!syncPrecheck.allDevicesSynced` o `hasPausedTicket`: abre `AlertDialog` de confirmación consciente antes de ejecutar `close_cash_session`.

### 4.3 Tab 2: `Historial de Cierres Diarios` (Solo Dueño)
- Tabla paginada (`TanStack Table`, 50 filas/página) con `DailyClosingRowDto`: `Fecha`, `Tickets`, `Líneas`, `Unidades`, `Venta Total`, `Costo`, `Ganancia`, `Margen %`, `Diferencia Arqueo`.

### 4.4 Tab 3: `Cierre Semanal y Retiros de Ganancia` (Solo Dueño)
1. **`WeeklyProfitKpiRow` (3 tarjetas KPI planas):**
   - `Ganancia histórica generada` (`historicalProfitUsd`)
   - `Ganancia retirada acumulada` (`totalWithdrawnProfitUsd`)
   - **`Ganancia pendiente de retiro`** (`pendingWithdrawalProfitUsd`, destacada en `kpi-value`)
2. **`WeeklyCyclesTable`:** Ciclos lunes–domingo (corte domingo 9:00 a. m.) con `Inicio`, `Fin`, `Venta`, `Costo`, `Ganancia`, `Margen %`, `Unidades`, `Estado` (`Badge`).
3. **`ProfitWithdrawalsSection`:** Encabezado con botón primario **`+ Registrar Retiro de Ganancia`** (`RegisterWithdrawalDialog`: `Responsable` precargado con último responsable ej. `Kevin Bonilla`, `Período cubierto`, `Venta cubierta ($)`, `Monto retirado ($)`, `Fecha/hora`, `Notas`) + tabla histórica con `Diferencia` (`Badge` `success` si `0.00`, `warning` si hay diferencia).

---

## 5. Escenarios de Aceptación BDD

```gherkin
Característica: Arqueo de caja compartida, cierre diario y retiros semanales independientes

  Escenario: Arqueo diario consolida ventas de PC y Tablet y calcula diferencia con moneda de $1
    Dado que la caja compartida abrió con fondo inicial $50.00
    Y "Caja PC" registró ventas completadas por $80.00 y "Tablet Mostrador" por $45.00
    Y se registró una salida de caja de $10.00 autorizada por el Dueño
    Cuando ingreso 8 billetes de $20, 4 billetes de $1 y 1 moneda de $1 en el contador USD ($165.00)
    Entonces el efectivo esperado en gaveta es $165.00
    Y la diferencia mostrada es "Cuadrada · $0.00"

  Escenario: Doble apertura offline bloquea Cierre Z hasta confirmar fondo único
    Dado que PC y Tablet abrieron sesión de caja estando sin conexión con fondos $50.00 y $50.00
    Cuando ambos dispositivos sincronizan y el sistema fusiona las sesiones (status = "merged")
    Entonces "Caja del Día" muestra la alerta de sesión duplicada y deshabilita "Cerrar Caja e Imprimir Cierre Z"
    Cuando el Dueño confirma el fondo inicial único real de $50.00
    Entonces el efectivo esperado usa $50.00 y se habilita el botón de cierre

  Escenario: Pre-check exige confirmación consciente si la Tablet tiene ventas sin sincronizar
    Dado que "Tablet Mostrador" reporta 2 ventas pendientes en sync_outbox
    Cuando el usuario pulsa "Cerrar Caja e Imprimir Cierre Z"
    Entonces se abre un AlertDialog advirtiendo los 2 registros sin sincronizar de "Tablet Mostrador"
    Y el cierre solo procede si el usuario confirma explícitamente

  Escenario: Cajero no ve costos ni márgenes en Cierre Diario ni en el Cierre Z
    Dado que inicio sesión como "Ana" con rol "cashier"
    Cuando abro "Cierre Diario"
    Entonces solo se muestra la pestaña "Caja del Día" y los endpoints de Historial Diario y Semanal rechazan el rol "cashier"
    Y el ticket de Cierre Z impreso omite costos unitarios, ganancias y márgenes

  Escenario: Registro de retiro semanal descuenta ganancia pendiente sin alterar el ciclo
    Dado que la ganancia histórica acumulada es $1,586.17 y la retirada previa es $1,444.18 (pendiente $141.99)
    Cuando el Dueño registra un retiro de $100.00 a nombre de "Kevin Bonilla"
    Entonces la ganancia retirada acumulada sube a $1,544.18 y la ganancia pendiente baja a $41.99
    Y las ventas y ganancias del ciclo semanal permanecen intactas
```
