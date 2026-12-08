# Tiendas Bros POS — Índice Maestro de Especificaciones de Diseño y Datos (`specs/`)

> **Versión:** 1.0  
> **Fecha:** 4 de diciembre de 2026  
> **Documentos maestros:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (v1.5) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (v2.0)  
> **Fuente real analizada:** `Sistema_Inventario_TiendasBros.xlsx` (9 hojas, 390 productos activos, 3,894 líneas de venta, 13 categorías, 27 proveedores, 6 retiros históricos)

Este directorio define las **especificaciones de diseño y enlace de datos (SDD)** de cada pantalla y componente de Tiendas Bros POS. Cada especificación detalla:
1. **Árbol de componentes UI** compuestos exclusivamente desde `src/components/ui/` (`shadcn/ui` sobre Radix UI).
2. **Origen de datos exacto** (tabla SQLite local, comando Tauri Rust, estado local o espejo `localStorage`).
3. **Contrato de datos campo por campo** (nombre, tipo TypeScript/Rust, formato visual, mapeo exacto a hoja/columna del Excel y visibilidad por rol `owner` | `cashier`).
4. **Criterios de aceptación BDD (`Dado / Cuando / Entonces`)** trazables a pruebas en Rust (`cargo test` / `cucumber-rs`), Vitest y Playwright E2E.

---

## 1. Índice de Especificaciones

| Archivo | Módulo / Alcance | Hojas de Excel Digitalizadas |
|---|---|---|
| [01-shell-auth-personalizacion.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/01-shell-auth-personalizacion.md) | Shell PC/Tablet, Barra de Estado, Acceso por PIN, Escalación, Vinculación y `Personalización` | *(Infraestructura transversal de tienda y roles)* |
| [02-caja-pos.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/02-caja-pos.md) | Punto de Venta (Caja), Escáner HID, Vinculación al vuelo, Cobro en efectivo e Historial de Tickets | `Ventas` (15 cols) + `Inventario ` (precios/códigos) |
| [03-inventario-catalogos.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/03-inventario-catalogos.md) | Inventario, Ficha de Producto (General, Códigos `1:N`, Presentaciones, Kardex), Reposición, Proveedores y Categorías | `Inventario ` (17 cols) + `Alertas` (izq.) |
| [04-compras.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/04-compras.md) | Compras (conversión Paquete → Unidad), recálculo de costo promedio ponderado e Historial de Compras | `Compras` (8 cols, 4 tipos de `Nota`) |
| [05-cierres-retiros.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/05-cierres-retiros.md) | Caja del Día (Apertura, Movimientos, Fusión offline, Pre-check, Arqueo USD), Cierre Diario, Cierre Semanal y Retiros | `Cierre diario` (15 cols) + `Cierre semanal` (23 cols) |
| [06-conteo-fisico-dashboard.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/06-conteo-fisico-dashboard.md) | Conteo Físico en pasillo (Tablet/PC) y Dashboard Ejecutivo + Salud de Datos | `Revisión stock` (15 cols) + `Resumen` + `Dashboard` + `Alertas` (`CONTROL DE DATOS`) |
| [07-ajustes-importador-excel.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/specs/07-ajustes-importador-excel.md) | Ajustes de Tienda/Ticket, Hardware/LAN Print Relay, Usuarios/PINs, Dispositivos/Sync e Importador Guiado de Excel | Las 9 hojas completas de `Sistema_Inventario_TiendasBros.xlsx` |

---

## 2. Mapa Maestro de Trazabilidad: Excel Real → SQLite/Supabase → UI

| Hoja Excel (Nombre exacto) | Columnas / Bloques Reales | Tablas SQLite / Supabase | Pantallas UI Destino |
|---|---|---|---|
| `'Inventario '` *(nota: incluye espacio final)* | 17 cols: `Código`, `Producto`, `Categoría`, `Proveedor`, `Fecha compra`, `Unidades por paquete`, `Paquetes comprados`, `Unidades compradas`, `Costo por paquete ($)`, `Costo unitario ($)`, `Precio venta unitario ($)`, `Ganancia por unidad ($)`, `Ganancia total potencial ($)`, `Stock actual`, `Valor inventario ($)`, `Margen (%)`, `Stock inicial` | `products`, `categories`, `suppliers`, `product_barcodes`, `product_presentations`, `inventory_movements` | `Inventario`, `Caja`, `Dashboard`, `Importar Excel` |
| `'Ventas'` | 15 cols: `Fecha`, `Código`, `Producto`, `Cantidad vendida`, `Precio venta unitario ($)`, `Venta total ($)`, `Costo unitario ($)`, `Costo total ($)`, `Ganancia ($)`, `Fecha de cierre`, `Precio manual ($)`, `Costo manual ($)`, `Producto manual`, `Fecha de venta`, `Código final` | `sales`, `sale_items`, `inventory_movements` (`sale` / `sale_void`) | `Caja`, `Historial de Tickets`, `Cierres`, `Dashboard` |
| `'Compras'` | 8 cols: `Fecha`, `Código`, `Producto`, `Unidades compradas`, `Costo total ($)`, `Costo unitario ($)`, `Proveedor`, `Nota` (`Saldo inicial`, `Recompra`, `Conteo físico`, `Ajuste de inventario`) | `purchases`, `purchase_items`, `inventory_movements` (`initial_balance` / `purchase` / `physical_count`) | `Compras`, `Inventario (Kardex)`, `Importar Excel` |
| `'Cierre diario'` | Tabla diaria (`Fecha`, `Venta total`, `Unidades vendidas`, `Ganancia`, `Líneas de venta`, `Margen`) + bloques `CONTROL GENERAL`, `SEMANA ACTUAL`, `TOTAL HISTÓRICO` | Vista agregada sobre `sales` + `cash_sessions` + `cash_session_movements` | `Cierres → Caja del Día`, `Cierres → Historial Diario`, `Dashboard` |
| `'Cierre semanal'` | Tabla ciclos (`Inicio`, `Fin`, `Venta total`, `Costo registrado`, `Ganancia`, `Unidades`, `Líneas`, `Margen`, `Estado`) + `CONTROL DE RETIROS` + `HISTORIAL DE RETIROS` (`Fecha de retiro`, `Período incluido`, `Venta cubierta`, `Ganancia retirada`, `Responsable`, `Estado`, `Última fila de Ventas`, `Venta por fechas`, `Diferencia vs retiro`, `Revision`) | `weekly_cycles`, `profit_withdrawals` | `Cierres → Cierre Semanal y Retiros`, `Dashboard` |
| `'Resumen'` | 5 KPIs: `Productos registrados` (`390`), `Unidades en inventario` (`4,937.67`), `Valor del inventario` (`$3,468.87`), `Ganancia potencial` (`$1,067.45`), `Productos bajo stock mínimo` | Consultas agregadas sobre `products` + `inventory_movements` | `Dashboard` (Fila 1), `Inventario` (Tira KPI) |
| `'Dashboard'` | `Stock negativo`, `Stock critico`, `Ventas sin costo`, tabla `Top Productos (Producto, Unidades)` | Consultas agregadas sobre `products` + `sale_items` | `Dashboard` (Fila 2 y Fila 3) |
| `'Alertas'` | Izq: `Producto`, `Stock`, `Estado` (`Stock crítico`); Der: `CONTROL DE DATOS` (11 métricas de integridad) | Consultas de salud sobre `products`, `sales`, `purchases`, `sync_outbox` | `Dashboard (Salud de Datos)`, `Inventario (Lista de Reposición)` |
| `'Revisión stock'` | Izq: `Código`, `Producto`, `Stock antes`, `Ventas registradas`, `Conteo físico`, `Ajuste aplicado`, `Stock final`, `Resultado`; Der: lista `Agotado` | `physical_counts`, `physical_count_items`, `inventory_movements` (`physical_count`) | `Conteo Físico`, `Inventario (Filtros)` |

---

## 3. Convenciones Globales de Contratos de Datos

1. **Identificadores:** Todas las entidades persistentes usan `id: string` (**UUIDv7**). Los códigos internos de catálogo (`internal_code: number`) conservan la secuencia entera del Excel (`1`–`392` y consecutivos `393+`).
2. **Precisión monetaria y numérica:**
   - **En almacenamiento/Rust:** Montos monetarios de venta, caja y totales se manejan en enteros de diezmilésimas o centavos exactos (`i64` en **centavos** para dinero en efectivo/precios de venta: `$1.75` → `175`; y **diezmilésimas de USD** `i64` para costos unitarios ponderados: `$0.4517` → `4517`), evitando errores de punto flotante (`IEEE 754`).
   - **En DTOs Frontend (TypeScript):** Se exponen como `number` normalizados junto a utilidades puras de formateo (`formatCurrencyUsd` → `$1.75` con `tabular-nums`; `formatUnitCostUsd` → hasta 4 decimales en detalle de compra).
   - **Cantidades / Stock (`quantity_units: number`):** Soporta decimales con precisión de 4 dígitos (necesario para ítems fraccionarios heredados del Excel como `#165 Pan trillizos hojitas`, stock `2.6667`, mientras la mayoría opera con enteros).
3. **Fechas y zona horaria:** Almacenadas en **ISO-8601 UTC** (`2026-11-29T15:00:00Z`) y formateadas/agrupadas en la UI usando la zona horaria fija de la tienda **`America/El_Salvador` (`UTC-6`)**.
4. **Visibilidad por rol (`UserRole = 'owner' | 'cashier'`):**
   - El backend Rust **no retorna** campos confidenciales (`avg_unit_cost`, `last_package_cost`, `unit_cost_snapshot`, `total_cost`, `total_profit`, `margin_pct`, `inventory_value_usd`, `potential_profit_usd`, `impact_usd`) cuando el usuario activo tiene rol `cashier` (devuelve `null` o usa DTOs segregados sin esas propiedades), asegurando defensa en profundidad además del ocultamiento visual en React.
5. **Convención de comandos Tauri:** Todos los comandos siguen `verb_noun` en `snake_case` en Rust (ej. `complete_cash_sale`, `get_inventory_page`) invocados desde hooks tipados en `src/hooks/` (nunca `invoke()` directo dentro de componentes visuales).
