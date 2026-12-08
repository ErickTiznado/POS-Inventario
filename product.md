# Tiendas Bros POS — Documento de Producto (`product.md`)

> **Versión:** 1.5 (Aprobado y alineado tras auditoría EGM de `design.md`)  
> **Fecha:** 3 de diciembre de 2026  
> **Cliente:** Tiendas Bros (El Salvador)  
> **Moneda:** USD ($)  
> **Estado:** Alcance y diseño alineados; listo para Etapa 3 (`specs/` y cimientos técnicos)

---

## 1. Visión del Producto y Contexto del Negocio

**Tiendas Bros POS** es un sistema de punto de venta, control de inventario y gestión de caja diseñado específicamente para reemplazar la operación actual en Excel de **Tiendas Bros** por una aplicación **rápida, liviana, offline-first, profesional y elegante**, capaz de operar simultáneamente en **PC de escritorio (Windows)** y **Tablets (Android)**.

### 1.1 Diagnóstico de la Operación Actual (Excel)
El análisis del libro de Excel actual de Tiendas Bros revela una tienda minorista con alta rotación diaria:
- **Catálogo activo:** ~390 productos distribuidos en 13 categorías (Bebidas, Snacks, Alimentos, Helados, Pan y Tortilla, Limpieza, Higiene personal, Desechables, Tabaco, Lácteos, Insecticida, Dulces y Harina) y ~27 proveedores.
- **Volumen operativo real:** 3,894 líneas de venta registradas en 50 días (~78 líneas/día, ~\$139.34 venta promedio diaria, \$6,966.80 acumulados, margen promedio ~22.8%).
- **Valor de inventario actual:** ~4,938 unidades valoradas en ~\$3,468.87 (ganancia potencial de ~\$1,067.45).
- **Dolores actuales que el sistema elimina:**
  - Registro manual de códigos correlativos (`1`–`392`) en lugar de escanear el código de barras de fábrica.
  - Ventas registradas línea por línea sin agrupación en tickets, sin hora exacta ni emisión de comprobante impreso.
  - Fórmulas frágiles en Excel (4 fórmulas sobreescritas, fechas invertidas, productos duplicados, productos sin precio y alertas falsas con 215 productos marcados en "stock crítico").
  - Diferencias históricas en los cierres semanales de domingo a las 9:00 a. m. por falta de marcas de fecha/hora exactas.

### 1.2 Pilares de Experiencia
1. **Velocidad en mostrador:** Escanear, cobrar, dar vuelto, imprimir ticket y abrir gaveta en menos de 5 segundos, con 0 ms de espera de red.
2. **Usabilidad sin fricción:** Interfaz clara para uso con escáner + teclado en PC y 100% táctil en Tablet Android, minimizando errores humanos.
3. **Profesionalismo y elegancia:** Estética sobria, moderna, espaciosa y de alto contraste, con tipografía tabular para cifras monetarias y jerarquía visual impecable.
4. **Confiabilidad offline-first:** La tienda jamás deja de vender ni pierde un centavo si se corta el internet.

---

## 2. Alcance del Proyecto

### 2.1 Fase 1 — Caja e Inventario (Alcance Principal — \$450.00)
Digitalización integral de todas las hojas del Excel más las capacidades de Punto de Venta del presupuesto:
1. **Caja con escáner 2D:** Lectura del código de barras original de fábrica (sin crear códigos nuevos), cobro en efectivo con cálculo de vuelto, apertura/cierre de caja, ticket térmico 80 mm impreso y apertura automática de gaveta.
2. **Inventario en vivo (390+ productos):** Costo por paquete y costo unitario promedio ponderado, stock en tiempo real por Kardex, múltiples códigos de barras por producto, presentaciones por volumen y alertas reales de bajo stock.
3. **Compras con conversión paquete → unidad:** Registro de facturas/compras por proveedor convirtiendo paquetes/cajas/fardos a unidades base y recalculando costo unitario limpio.
4. **Cierre diario, cierre semanal y control de retiros:** Arqueo diario de caja compartida, consolidación por ciclos lunes–domingo (corte habitual domingo 9:00 a. m.), registro independiente de retiros de ganancia y cálculo de ganancia pendiente y diferencias.
5. **Conteo físico con ajustes auditados:** Toma de inventario físico contra stock teórico, cálculo automático de diferencias y aplicación de ajustes trazables.
6. **Importador guiado del Excel actual:** Migración limpia y asistida de inventario, ventas históricas y compras.
7. **Usuarios y roles (Dueño y Cajero):** Acceso rápido offline con PIN de 4 dígitos y escalación por PIN para acciones protegidas.
8. **Instalación multi-dispositivo (Windows + Tablet Android) y capacitación**, más 3 meses de ajustes sin costo según propuesta.

### 2.2 Bases Construidas para Fase 2 — Facturación Electrónica El Salvador (\$250.00)
Sin saturar la interfaz de Fase 1, el modelo de datos y la arquitectura quedan preparados desde el inicio para:
- Catálogo de clientes fiscales (`NIT`, `NRC`, `nombre / razón social`, `giro / actividad económica`, `dirección`, `correo`, `teléfono`).
- Desglose interno de IVA (13% El Salvador) en cada línea y cabecera de venta (`net_amount`, `iva_amount`, `total_amount`, `tax_exempt`).
- Identificadores listos para DTE (`UUID` / código de generación, tipo de documento: Ticket / FCF / CCF, estado de transmisión a Hacienda).
- La conexión, firma electrónica, pruebas y activación con el Ministerio de Hacienda se ejecutarán en Fase 2 cuando el cliente cuente con sus credenciales de emisor.

### 2.3 Fuera de Alcance en Fase 1
- Conexión activa y transmisión de DTE al Ministerio de Hacienda (Fase 2).
- Cobros integrados con pasarelas de pago, datáfonos o cuentas por cobrar/fiado (el esquema de BD deja preparado `payment_method` para futuras fases, pero Fase 1 opera exclusivamente en **Efectivo**).
- Multi-sucursal (el sistema se diseña limpio para 1 tienda/sucursal).
- Impresión de etiquetas de códigos de barras propios (explícitamente descartado: se leen los códigos que trae cada producto).

---

## 3. Usuarios, Roles y Seguridad Offline

### 3.1 Autenticación Híbrida (Offline-First)
1. **Vinculación inicial del dispositivo (una sola vez con internet):** El dueño inicia sesión con la cuenta de la tienda en Supabase y registra el dispositivo asignándole un nombre y prefijo de terminal (ej. `Caja PC` → prefijo `PC`, `Tablet Mostrador` → prefijo `TB`).
2. **Operación diaria 100% offline con PIN de 4 dígitos:** Cada usuario (**Dueño** o **Cajero**) tiene su perfil sincronizado localmente con su PIN almacenado mediante hash seguro. Cambiar de turno o bloquear la pantalla toma 2 segundos sin depender de internet.

### 3.2 Matriz de Permisos

| Capacidad | Cajero | Dueño (Admin) |
|---|---|---|
| Cobrar ventas (escanear, botones rápidos, vuelto, ticket) | Sí | Sí |
| Vincular un código de barras escaneado a un producto existente | Sí | Sí |
| Abrir caja (fondo inicial) y realizar arqueo/cierre diario | Sí | Sí |
| Ver stock actual y buscar productos | Sí | Sí |
| Cambiar precio manualmente en caja / agregar ítem manual | Solo con PIN de Dueño | Sí |
| Anular una venta / devolución | Solo con PIN de Dueño | Sí |
| Abrir gaveta sin venta (cambio de billetes) | Solo con PIN de Dueño | Sí |
| Ver costos unitarios, ganancias y márgenes reales | No (oculto por defecto) | Sí |
| Crear/editar/eliminar productos y precios de catálogo | No | Sí |
| Registrar compras y gestionar proveedores | No | Sí |
| Ejecutar conteos físicos y aplicar ajustes de inventario | No (o habilitable) | Sí |
| Ver cierre semanal y registrar retiros de ganancia | No | Sí |
| Importar Excel y gestionar usuarios/PINs/configuración y Personalización | No | Sí |

---

## 4. Arquitectura Técnica, Hardware y Estrategia Offline-First

### 4.1 Stack Tecnológico
- **Framework de aplicación:** **Tauri v2** (un solo proyecto compilado nativamente para **Windows `.msi/.exe`** y **Android `.apk`**).
- **Backend local:** **Rust** — ultraliviano, seguro en memoria, arranque instantáneo, manejo directo de base de datos local, sincronización y comunicación ESC/POS con hardware.
- **Interfaz de usuario (Frontend):** **React + TypeScript + Tailwind CSS v4** apoyado en **shadcn/ui sobre Radix UI**, acompañado de **Lucide Icons** (`lucide-react`), **TanStack Table** y **Sonner** (con línea base mínima de ejecución: **Windows 10/11 WebView2** y **Android 10+ con Android System WebView ≥ 111**). Usar un sistema de componentes probado garantiza consistencia visual y de interacción estricta en toda la app (PC y Tablet), accesibilidad por teclado/táctil y cero estilos improvisados por pantalla.
- **Base de datos local (fuente de verdad en caja):** **SQLite** embebido en Rust (`sqlx` / `rusqlite`) en modo WAL para máxima velocidad y durabilidad.
- **Base de datos en la nube (respaldo y sincronización):** **Supabase (PostgreSQL — Capa Gratuita)**.
  - *Viabilidad de capa gratuita:* Con ~30,000 filas/año de movimientos, el crecimiento anual es < 15 MB/año frente a los 500 MB incluidos.
  - *Nota operativa:* Supabase pausa proyectos gratuitos tras 7 días sin actividad. La operación diaria de la tienda lo mantiene activo; si la tienda cerrara más de 7 días, la app sigue operando 100% offline y sincroniza todo al reactivar el proyecto.

### 4.2 Hardware Soportado (Fase 1) y Solución de Impresión Simultánea
Equipos cotizados en el presupuesto:
- **Impresora térmica 80 mm USB con puerto RJ11:** Epson TM-T20III (alternativa: 3nStar RPT006B).
- **Gaveta de dinero RJ11 (conectada a la impresora):** ZKTeco ZKC0508 (alternativa: 3nStar CD326).
- **Lector 2D (barras y QR) HID (USB / Bluetooth / 2.4 GHz):** Steren COM-5975 (alternativa: 3nStar SC415).

**Cómo logramos cobro e impresión simultánea desde PC y Tablet con una sola impresora USB:**
1. **En PC Windows:** El backend en Rust imprime directamente en formato **ESC/POS** hacia la impresora térmica USB (sin diálogos del navegador) y envía el comando ESC/POS de pulso RJ11 para abrir la gaveta automáticamente al completar cobros en efectivo.
2. **En Tablet Android (Impresión vía Wi-Fi local — LAN Print Relay):** La app de PC expone un micro-servicio local protegido en la red Wi-Fi de la tienda (autenticado con token de tienda). Cuando la Tablet completa una venta, envía el trabajo de impresión ESC/POS por Wi-Fi local a la PC, y la PC imprime el ticket al instante (y dispara la gaveta si está configurado así).
3. **Resiliencia:** Si la PC está apagada o no hay Wi-Fi local, la Tablet igual completa y guarda la venta en su SQLite local sin detenerse, dejando el ticket disponible para reimprimir al recuperar conexión. Además, el módulo de impresión queda preparado para impresoras ESC/POS directas por red TCP (`:9100`) o Bluetooth si en el futuro adquieren una segunda impresora.

### 4.3 Salvaguardas Críticas para "Una Sola Caja Compartida" (PC + Tablet)
Operar **una sola caja física compartida** entre dos dispositivos offline-first requiere reglas estrictas para evitar descuadres, colisiones o pérdida de stock:

1. **Kardex inmutable por deltas (nunca sobrescribir stock):**
   - Ningún dispositivo envía `"stock = 21"`. Toda venta, compra o ajuste genera un registro inmutable en `inventory_movements` con un `delta` (ej. `-2`, `+24`, `+5`).
   - Si PC vende 2 latas y Tablet vende 1 lata estando ambas sin internet, al sincronizar se aplican ambos deltas (`-3` total) de forma exacta.
2. **Numeración de tickets libre de colisiones:**
   - Cada venta usa un `UUIDv7` como clave primaria y un código legible con prefijo del dispositivo (ej. `PC-000142`, `TB-000038`), evitando duplicados aunque operen offline.
3. **Sesión única de caja activa y fusión segura:**
   - Al abrir caja en PC (o Tablet), el evento `cash_session` se propaga inmediatamente por LAN y/o Supabase para que el otro dispositivo se **una a la misma sesión abierta**.
   - Si en un escenario extremo sin red ni Wi-Fi ambos dispositivos abren caja por separado el mismo día, al reconectar el motor de sincronización detecta la duplicidad, **consolida todas las ventas bajo la sesión principal** y muestra una alerta explícita al dueño/cajero antes del cierre para confirmar el fondo inicial único.
4. **Pre-check de sincronización antes del Arqueo de Caja:**
   - Antes de cerrar la caja del día, el sistema ejecuta una verificación automática y muestra el estado de todos los dispositivos vinculados (ej. *`PC: sincronizado` · `Tablet: sincronizada hace 1 min, 0 ventas pendientes`*).
   - Si el otro dispositivo tiene ventas sin subir o lleva tiempo desconectado, muestra una advertencia clara para sincronizar antes de contar el dinero (permitiendo continuar solo con confirmación consciente).
5. **Desglose por dispositivo dentro del arqueo único:**
   - Aunque el conteo físico de billetes y monedas es único (una sola gaveta), la pantalla de cierre muestra el desglose informativo: `Fondo inicial + Ventas PC + Ventas Tablet ± Movimientos = Efectivo esperado en gaveta`, facilitando detectar el origen de cualquier diferencia al instante.

---

## 5. Especificación Funcional por Módulo

### Módulo 1: Punto de Venta (Caja)
El corazón del sistema. Diseñado para que el escáner trabaje a máxima velocidad sin que el cajero tenga que soltar los productos.

- **Escaneo inteligente de código de barras de fábrica:**
  - Escucha global del lector HID (sin tener que hacer clic manual en un campo de texto).
  - Un escaneo agrega `+1` unidad al carrito y emite una confirmación visual/sonora sutil; escanear el mismo producto nuevamente incrementa su cantidad.
  - **Multi-código de barras por producto:** Permite vincular varios EAN/UPC distintos a un mismo producto (ideal para ítems agrupados del Excel como `Gaseosas varias lata`, `Gatorade Variedad 600 ml`, `Jabon PROTEX VARIEDAD`, `Galleta sponch variedad`).
  - **Vinculación al vuelo (onboarding progresivo):** Como los 390 productos importados del Excel inician sin código de barras, al escanear un código desconocido en caja aparece un modal ultrarrápido (< 3 segundos): *"Código `741100...` no registrado → Buscar y vincular a producto existente (o crear nuevo)"*. Una vez vinculado, queda guardado y se agrega directo al carrito.
- **Productos sin código de barras (Botones Rápidos + Búsqueda):**
  - Panel configurable de **Accesos Rápidos** agrupado por pestañas/categorías frecuentes (ej. *Pan Sinaí*, *Huevos*, *Queso y Crema*, *Helados*, *Hielo y Sueltos*) para tocar y agregar en 1 clic.
  - Búsqueda instantánea por nombre o por el **código interno corto (`1`–`392`)** que ya conocen de memoria.
- **Presentaciones y precios por volumen:**
  - Un producto puede tener precios alternativos por cantidad/presentación (ej. `Huevos`: Unidad `1 ud = $0.18`, Cartón `30 uds = $5.00`, Medio cartón `15 uds = $2.50`; o `Cerveza`: Unidad vs. Six-pack).
  - Al seleccionar la presentación en caja, cobra el precio del paquete y descuenta automáticamente la cantidad exacta de unidades base del inventario.
- **Control de stock 0 en mostrador:**
  - Si un producto tiene stock ≤ 0 en el sistema, **no bloquea la venta** para no frenar la fila; muestra una insignia discreta de aviso en la línea del carrito y marca automáticamente el producto con la bandera `"Revisar en conteo físico"`.
- **Ajustes excepcionales con PIN de Dueño:**
  - Por defecto los precios son fijos desde catálogo.
  - Con autorización por **PIN del Dueño** en pantalla, se puede: (a) modificar el precio unitario de una línea, (b) agregar un **producto manual / preparado** (ej. `Mix de michelada`, con nombre, precio y costo estimado opcional), o (c) anular un ticket recién emitido (revirtiendo su stock mediante movimiento inverso en Kardex).
- **Cobro en efectivo y Ticket 80 mm:**
  - Atajos rápidos de efectivo recibido (`Exacto`, `+$1`, `+$5`, `+$10`, `+$20` o teclado numérico).
  - Cálculo en grande y claro del **Vuelto / Cambio**.
  - Al confirmar: guarda en SQLite, descuenta stock, imprime ticket térmico de 80 mm (encabezado Tiendas Bros, fecha/hora, # ticket, cajero, detalle, total, efectivo, vuelto, pie de agradecimiento) y envía pulso RJ11 para abrir la gaveta.
  - Opción de **pausar/retomar venta** (1 ticket en espera) por si un cliente olvida un producto mientras hay fila.

---

### Módulo 2: Inventario y Catálogo de Productos
Digitaliza y mejora la hoja `Inventario` del Excel.

- **Ficha de producto:**
  - Código interno (conserva `1`–`392` y autogenera consecutivos para nuevos).
  - Nombre, Categoría, Proveedor principal, Estado (activo/inactivo).
  - **Lista de códigos de barras asociados** (0, 1 o muchos códigos EAN/UPC/QR).
  - **Unidad de compra por paquete** (ej. 6, 12, 24, 30 unidades por paquete) y **Último costo por paquete** de referencia.
  - **Costo unitario promedio ponderado** (calculado automáticamente a partir de compras, solo visible para el Dueño).
  - **Precio de venta unitario**, ganancia por unidad (`$`) y margen (`%`) calculados en tiempo real.
  - **Presentaciones de venta opcionales** (ej. Cartón 30 uds → `$5.00`).
  - **Stock mínimo configurable** (umbral real para alertas de reposición, reemplazando la lógica inflada del Excel).
  - **Indicador de "Acceso rápido en caja"** (para fijar en el panel táctil del POS) y bandera `"Pendiente de conteo físico"`.
- **Vistas y filtros clave:**
  - Todos | Agotados (`stock = 0`) | Stock crítico (`0 < stock <= stock_minimo`) | Negativos / Por verificar | Sin código de barras asignado.
  - Historial de movimientos (Kardex completo por producto: saldo inicial, compras, ventas, anulaciones y ajustes de conteo físico).
  - Indicador de **Progreso de escaneo**: muestra cuántos de los 390 productos ya tienen su código de barras de fábrica vinculado.

---

### Módulo 3: Compras y Abastecimiento (Paquete → Unidad)
Digitaliza y mejora la hoja `Compras` del Excel.

- **Registro de compra por lote/factura:**
  - Permite seleccionar Proveedor, fecha de compra, número de factura/nota (opcional) y agregar múltiples productos en una sola entrada.
- **Conversión automática de paquete a unidad:**
  - El dueño puede elegir cómo ingresar cada línea:
    - **Modo Paquete:** `Paquetes comprados` × `Unidades por paquete` (precargado desde el producto, editable) + `Costo por paquete` o `Costo total` → calcula automáticamente `Unidades totales` y `Costo unitario`.
    - **Modo Unidad:** `Unidades compradas` + `Costo total` (o costo unitario).
- **Cálculo limpio de Costo Promedio Ponderado:**
  - Al confirmar la compra, suma el stock vía Kardex y recalcula el costo promedio ponderado real:
    $$\text{Costo promedio nuevo} = \frac{(\max(\text{Stock anterior}, 0) \times \text{Costo anterior}) + \text{Costo total compra}}{\max(\text{Stock anterior}, 0) + \text{Unidades compradas}}$$
  - Alerta visual si el nuevo costo unitario subió y dejó el margen por debajo de un umbral saludable (ej. `< 10%`), permitiendo actualizar el precio de venta desde ahí mismo.
- **Historial de compras:** Filtrable por proveedor, fecha o producto, con totales invertidos.

---

### Módulo 4: Apertura de Caja, Cierre Diario, Cierre Semanal y Control de Retiros
Digitaliza las hojas `CIERRE DIARIO DE VENTAS` y `CIERRE SEMANAL DE CAJA` + agrega el arqueo de caja de Fase 1.

#### 4.1 Apertura y Arqueo Diario de Caja (Efectivo)
- **Apertura:** Registro del fondo inicial (sencillo/cambio) con el que arranca la gaveta del día.
- **Movimientos de caja (opcionales):** Retiro parcial de seguridad o ingreso de sencillo durante el día (para no descuadrar la gaveta).
- **Cierre / Arqueo:**
  - Pre-check automático del estado de sincronización de PC y Tablet.
  - Desglose de efectivo esperado: `Fondo inicial + Ventas PC + Ventas Tablet + Ingresos - Salidas`.
  - Contador asistido por denominaciones de USD (billetes `$100, $50, $20, $10, $5, $1` y monedas `$1, $0.25, $0.10, $0.05, $0.01`) o ingreso directo del total contado.
  - Cálculo inmediato de **Diferencia (Cuadrada / Sobrante / Faltante)** + nota explicativa + opción de imprimir **Ticket de Cierre Z (80 mm)**.

#### 4.2 Cierre Diario de Ventas
- Tabla histórica y resumen por día: Fecha, Venta total, Costo total, Ganancia neta, Margen (`%`), Unidades vendidas, Tickets emitidos y Líneas de venta.

#### 4.3 Cierre Semanal y Control de Retiros de Ganancia
Conserva la disciplina financiera exacta de Tiendas Bros, ahora automatizada con timestamps reales:
- **Ciclos semanales:** Lunes a Domingo, con regla configurable de corte habitual (por defecto: **Domingo 9:00 a. m.**).
- **Separación estricta entre Cierre de Ciclo y Retiro de Ganancia:**
  - El **Cierre Semanal** consolida automáticamente todas las ventas dentro del rango exacto de fecha y hora del ciclo (eliminando las discrepancias históricas que ocurrían en Excel).
  - El **Registro de Retiro de Ganancia** es una acción independiente del Dueño donde se registra: Fecha/hora del retiro, Responsable (ej. *Kevin Bonilla*), Período/ciclo que cubre, Venta cubierta, Monto retirado (`$`) y notas.
- **Control acumulado en vivo:**
  - Venta total histórica, Costo histórico, Ganancia histórica acumulada.
  - Ganancia retirada acumulada vs. **Ganancia pendiente de retiro**.
  - Auditoría automática de diferencias entre ganancia generada y monto retirado por período.

---

### Módulo 5: Conteo Físico y Ajustes de Inventario
Digitaliza y agiliza la hoja de `Conteo físico` del Excel (especialmente cómodo desde la **Tablet Android** recorriendo los pasillos con la pistola inalámbrica).

- **Modos de conteo:**
  - **Conteo rápido de pendientes:** Lista automáticamente los productos marcados por haberse vendido en stock 0 o tener stock negativo.
  - **Conteo dirigido:** Filtrado por categoría (ej. *Helados Sarita*, *Pan Sinaí*, *Bebidas*) o por proveedor.
  - **Conteo general:** Todo el catálogo.
- **Flujo asistido con escáner:**
  - Escanear un producto lo ubica de inmediato para digitar su existencia física real.
  - Muestra en tiempo real: `Stock teórico en sistema` | `Conteo físico` | `Ajuste (+/-)` | `Impacto en valor ($)`.
- **Aplicación auditada:**
  - Al finalizar el conteo, genera los movimientos de tipo `physical_count_adjustment` en el Kardex con costo unitario preservado (no contamina el costo promedio ponderado), limpia la bandera `"Pendiente de conteo"` y guarda el historial completo de cada sesión de conteo.

---

### Módulo 6: Dashboard Ejecutivo y Salud de Datos (Solo Dueño)
Digitaliza el `Resumen` y `DASHBOARD AUTOMATIZADO` del Excel en una vista ejecutiva clara y accionable:
- **Tarjetas KPI principales:**
  - Venta de hoy y ganancia de hoy (con comparativo frente al promedio diario).
  - Venta y ganancia del ciclo semanal actual + cuenta regresiva al próximo corte (domingo 9:00 a. m.).
  - **Ganancia pendiente de retiro**.
  - Valor total del inventario y ganancia potencial en estantería.
- **Acciones rápidas / Alertas operativas:**
  - Productos agotados y bajo stock mínimo (con acceso directo a lista de reposición por proveedor).
  - **Panel de Salud de Datos:** Productos sin precio de venta, productos con stock negativo/pendientes de conteo, productos sin código de barras vinculado, y estado de sincronización de dispositivos (PC / Tablet / Nube).
- **Gráficas limpias:** Tendencia de ventas/ganancias diarias y Top productos más vendidos / con mayor rotación.

---

### Módulo 7: Importador Guiado del Excel Actual
Herramienta integrada (ejecutable una vez en la puesta en marcha y reutilizable si se requiere) para migrar el archivo `.xlsx`/`.xls` de Tiendas Bros:
1. **Carga y análisis previo:** Lee las hojas de `Inventario`, `Ventas`, `Compras` y `Retiros históricos`.
2. **Saneamiento automático con vista previa interactiva:**
   - Corrige fechas invertidas detectadas (ej. `2026-05-10` → `2026-10-05`, `2026-07-10` → `2026-10-07`, y alerta sobre `1900-01-07`).
   - Detecta y propone omitir el registro duplicado `326 XXDOBLE REGRISTRO (Leche Pinito)XX`.
   - Detecta productos sin precio de venta (`355 Pan tostado BIMBO`) y solicita asignarlo antes de confirmar.
   - Identifica códigos huérfanos eliminados (`166 Mix de michelada`) para importarlos solo como historial contable sin crear producto activo.
   - Permite revisar el tratamiento de cantidades fraccionarias (`165 Pan trillizos hojitas`) y sugerir un **stock mínimo inicial razonable** por producto (evitando importar 215 falsas alertas críticas).
3. **Importación atómica y verificable:** Inserta el catálogo, reconstruye el historial de ventas/compras/retiros para preservar las métricas acumuladas y genera un resumen de validación (cuadrando valor de inventario y totales históricos).

---

## 6. Modelo de Datos Conceptual (SQLite ↔ Supabase)

Todas las tablas usan **`UUID` (v7)** como llave primaria, `created_at`, `updated_at`, `deleted_at` (soft delete cuando aplica) y metadatos de sincronización (`synced_at`, `device_id`) para garantizar sincronización bidireccional confiable.

### Tablas Principales
1. **`store_settings`**: Configuración sincronizada de la tienda (nombre, dirección, teléfono, horario de corte semanal, encabezado/pie de ticket, ancho de columnas `42`/`48`, bandera `phase2_dte_enabled`, tasa IVA `0.13`, token de impresión LAN, permiso `allow_cashier_physical_count`, y color primario de marca en **Personalización**: `primary_preset`, `primary_custom_hex`).
2. **`devices`**: Dispositivos registrados (`id`, `name`, `code_prefix` único ej. `PC`/`TB`, `platform`, `last_sync_at`, `printer_config`, `drawer_kick_enabled`, y preferencias ergonómicas locales del terminal: `theme_mode` [`light` | `dark` | `system`], `reduce_motion`).
3. **`users`**: Usuarios locales/nube (`id`, `name`, `role` [`owner` | `cashier`], `pin_hash`, `is_active`).
4. **`categories`** y **`suppliers`**: Catálogos normalizados de categorías y proveedores.
5. **`products`**: `id`, `internal_code`, `name`, `category_id`, `supplier_id`, `units_per_package`, `last_package_cost`, `avg_unit_cost`, `sale_price`, `min_stock`, `is_quick_access`, `needs_physical_count`, `is_tax_exempt`, `is_active`.
6. **`product_barcodes`**: `id`, `product_id`, `barcode` (único), `label` (opcional, ej. sabor/variedad). *(Relación 1:N).*
7. **`product_presentations`**: `id`, `product_id`, `name` (ej. *Cartón 30 huevos*), `units_quantity` (`30`), `sale_price` (`5.00`), `barcode` (opcional).
8. **`customers`** *(Base Fase 2)*: `id`, `name`, `nit`, `nrc`, `giro`, `address`, `email`, `phone`.
9. **`cash_sessions`**: `id`, `opened_at`, `opened_by`, `opening_device_id`, `opening_float`, `closed_at`, `closed_by`, `expected_cash`, `counted_cash`, `difference`, `status` (`open` | `closed` | `merged`), `notes`.
10. **`cash_session_movements`**: Ingresos o retiros menores de efectivo durante el día en la gaveta.
11. **`sales`**: `id`, `ticket_number` (`PC-000001`), `cash_session_id`, `device_id`, `user_id`, `sold_at`, `subtotal`, `iva_amount`, `total`, `total_cost`, `total_profit`, `payment_method` (`cash`), `cash_received`, `change_given`, `status` (`completed` | `voided`), `authorized_by_user_id`, `customer_id` *(Fase 2)*, `document_type` (`ticket` | `fcf` | `ccf`), `dte_status` *(Fase 2)*.
12. **`sale_items`**: `id`, `sale_id`, `product_id` (nullable si es ítem manual), `presentation_id` (nullable), `product_name_snapshot`, `quantity_units`, `unit_price`, `unit_cost_snapshot`, `line_total`, `line_profit`, `is_manual_price`, `is_manual_item`.
13. **`purchases`** y **`purchase_items`**: Compras por proveedor con `packages_qty`, `units_per_package`, `total_units`, `package_cost`, `total_cost`, `unit_cost`.
14. **`inventory_movements` (Kardex inmutable)**: `id`, `product_id`, `movement_type` (`initial_balance` | `purchase` | `sale` | `sale_void` | `physical_count`), `quantity_delta`, `unit_cost_snapshot`, `reference_id`, `device_id`, `user_id`, `occurred_at`.
15. **`physical_counts`** y **`physical_count_items`**: Sesiones de conteo físico con `theoretical_stock`, `counted_stock`, `adjustment_delta`.
16. **`weekly_cycles`** y **`profit_withdrawals`**: Cierres semanales lunes–domingo y registro independiente de retiros de ganancia con responsable y diferencias.
17. **`sync_outbox`** *(solo SQLite local)*: Cola transaccional de cambios pendientes por subir a Supabase con reintentos exponenciales.

---

## 7. Lineamientos de Diseño UX/UI (Siguiente Etapa)

Antes de escribir código, la fase de diseño deberá cumplir estos principios:
- **Consistencia pura basada en framework de componentes:** Toda la interfaz (Caja, Inventario, Compras, Cierres, Conteo Físico, Dashboard, tablas, formularios, modales y notificaciones) se ensamblará exclusivamente usando los componentes estandarizados del **framework UI seleccionado** (centralizados en `components/ui`) y un único sistema de *design tokens* (paleta semántica, tipografía, radios, bordes, espaciado y estados interactivos). Ninguna pantalla creará variantes visuales ad-hoc fuera del sistema.
- **Tema plano y neutro por defecto + Personalización abierta de color:** La interfaz parte de un **tema plano (flat)** en escala neutra de alto contraste (bordes nítidos de 1 px en lugar de sombras pesadas o gradientes), sin comprometerse con colores de marca mientras no se cuente con la identidad visual definitiva del cliente. Dentro de **Ajustes → Personalización**, el Dueño puede elegir libremente el color principal de acento (paleta curada con contraste AA garantizado o selector hexadecimal personalizado) y modo claro/oscuro, sincronizando la apariencia en PC y Tablet mediante CSS tokens semánticos.
- **Claridad operativa sobre adorno:** Interfaz limpia de luz natural/neutra (modo claro principal de alta legibilidad bajo iluminación de tienda, con opción de tema oscuro en Personalización), tipografía moderna sans-serif con `tabular-nums` en todos los montos y cantidades.
- **Adaptación real Escritorio + Tablet:**
  - En **PC (monitor):** Pantalla dividida de caja — búsqueda/botones rápidos a la izquierda, ticket en vivo + teclado de cobro a la derecha, atajos de teclado (`F2` buscar, `F4` botones rápidos, `F12` cobrar, `ESC` cancelar).
  - En **Tablet Android:** Áreas táctiles amplias (mínimo 44–48 px), barra inferior o lateral colapsable, flujo de cobro con teclado numérico cómodo para dedos y pantalla de conteo físico optimizada para caminar por la tienda.
- **Estados visibles y confiables:** Indicador sutil pero siempre accesible de estado de conexión (`En línea / Sincronizado`, `Offline — X pendientes`), impresora (`Lista` / `Vía PC`) y usuario activo con botón rápido de cambio de PIN.
- **Jerarquía de errores amigable:** Mensajes claros en español cotidiano (sin jerga técnica) que guíen al cajero y al dueño en el momento exacto.

---

## 8. Reglas de Ingeniería, Metodología y Calidad (SDD + BDD)

El desarrollo técnico de Tiendas Bros POS seguirá estándares estrictos de ingeniería desde el primer commit para garantizar cero regresiones en dinero e inventario:

### 8.1 Desarrollo Guiado por Especificaciones (SDD — Spec-Driven Development)
- **La especificación es la fuente de verdad:** Ninguna funcionalidad, tabla, comando Rust o pantalla se implementa sin una especificación escrita y validada previamente.
- **Jerarquía de especificaciones en el repositorio:**
  1. `product.md` — Visión, alcance global, reglas de negocio y arquitectura del producto.
  2. `design.md` — Sistema de diseño, framework de componentes UI, tokens y flujos de pantallas (PC + Tablet).
  3. `specs/<modulo>.md` — Especificación funcional y técnica por módulo (contratos de datos, comandos Tauri, reglas de negocio, casos borde y escenarios de aceptación en Gherkin/BDD).
- **Ciclo obligatorio por módulo:** `Spec redactada y auditada con EGM` → `Escenarios BDD` → `Contratos (SQL / Rust / TS)` → `Implementación modular` → `Verificación de tests, coverage y E2E`.
- **Auditoría EGM para todas las especificaciones:** Tanto `product.md`, `design.md` como cada `specs/<modulo>.md` se redactan y revisan con **EGM** (`egm-draft`, `egm-review`, `egm-review-loop`, `egm-drift-report` y sus agentes revisores: `egm-design`, `egm-implementation-readiness`, `egm-zoom-out`, `egm-comprehension`, `egm-structural`, `egm-codebase-details`) para garantizar especificaciones sin ambigüedades, sin sobrediseño y alineadas al código real.
- Todo cambio de regla de negocio se refleja primero en su `spec` y luego en pruebas y código.

### 8.2 Pruebas Guiadas por Comportamiento (BDD — Behavior-Driven Development)
- Todas las pruebas se diseñan alrededor del **comportamiento observable del negocio y del usuario** usando la estructura **`Dado / Cuando / Entonces` (`Given / When / Then`)**, trazables 1:1 contra los criterios de aceptación de cada `specs/<modulo>.md`.
- **Núcleo Rust (Dominio, SQLite, Kardex, Sync y ESC/POS):** Escenarios BDD en formato Gherkin (`.feature` ejecutados con `cucumber-rs` / `cargo test`) validando reglas contables, costo promedio ponderado, deltas de inventario, fusión de sesión de caja compartida y corte semanal.
- **Frontend (React + TypeScript):** Pruebas BDD con **Vitest + Testing Library** validando flujos de interacción reales (escaneo HID, botones rápidos, cobro y vuelto, escalación por PIN, alertas de stock 0 y estados offline/online).

### 8.3 Meta de Cobertura (Coverage ≥ 90%)
- **Objetivo global:** Alcanzar y mantener al menos **90% de cobertura de código** tanto en backend **Rust** (medido con `cargo-llvm-cov`) como en frontend **TypeScript/React** (medido con `Vitest` + `@vitest/coverage-v8`).
- **Rutas críticas financieras e inventario (~100%):** Cálculos de totales/vuelto/IVA, costo promedio ponderado, Kardex inmutable por deltas, cola offline (`sync_outbox`), conciliación de caja compartida PC+Tablet y cierres semanales/retiros.
- **Regla de integración:** Ningún cambio se sube a ramas del repositorio sin compilar limpiamente (Rust + TypeScript + build Tauri) y pasar la suite de pruebas respetando el umbral de cobertura.

### 8.4 Pruebas End-to-End (E2E) de Toda la Aplicación
- Toda la aplicación contará con una **suite E2E automatizada** cubriendo los flujos completos tanto en resolución **Escritorio (PC)** como **Tablet**, utilizando **Playwright** (flujos completos de interfaz, estado offline/online y responsividad) y **Tauri WebDriver (`tauri-driver`)** para validación E2E integrada contra el binario nativo con SQLite y comandos Rust reales.
- **Flujos E2E obligatorios de cobertura completa:**
  1. Vinculación inicial de dispositivo, inicio de sesión por PIN de 4 dígitos y control estricto de permisos (Cajero vs. Dueño + escalación por PIN).
  2. Apertura de caja, cobro completo con escáner de código de barras de fábrica, cálculo de vuelto, registro de Kardex, emisión de comando de ticket/gaveta y anulación autorizada.
  3. Vinculación al vuelo de un código de barras nuevo escaneado en caja y su re-escaneo inmediato.
  4. Venta por accesos rápidos táctiles, presentaciones por volumen (ej. cartón de huevos) y aviso no bloqueante de stock 0 con bandera de conteo físico.
  5. Registro de compra con conversión paquete → unidad y verificación de recálculo de costo promedio ponderado.
  6. Operación simultánea de caja compartida (PC + Tablet): ventas concurrentes offline, sincronización por deltas sin colisiones, pre-check de sincronización y arqueo único con desglose por dispositivo.
  7. Conteo físico completo con aplicación de ajustes auditados sin alterar el costo promedio ponderado.
  8. Cierre diario, cierre semanal lunes–domingo (corte 9:00 a. m.) y registro independiente de retiros de ganancia con cálculo de pendiente y diferencias.
  9. Importación guiada del Excel actual de Tiendas Bros verificando saneamiento de anomalías y cuadre exacto de inventario e históricos.

### 8.5 Ecosistema de Skills y Agentes por Etapa
Para asegurar nivel de ingeniería senior y consistencia visual/técnica en todo el ciclo de vida, el proyecto fija el uso obligatorio de las siguientes skills ya instaladas:

| Etapa | Skills / Agentes Oficiales del Proyecto | Propósito Clave |
|---|---|---|
| **Especificaciones (SDD)** | **EGM** (`egm-draft`, `egm-review`, `egm-review-loop`, `egm-resolve`, `egm-drift-report` + revisores `egm-*`) | Redactar y auditar `product.md`, `design.md` y cada `specs/<modulo>.md` sin ambigüedades ni drift contra el código. |
| **Diseño UX/UI y Craft** | **`impeccable`**, **`design-taste-frontend`** *(Taste)*, **`emil-design-eng`**, **`ui-ux-pro-max`**, **`web-design-guidelines`** | Estética sobria y elegante ("anti-slop"), jerarquía visual, tokens, pulido de detalles de interacción, accesibilidad y auditoría UX. |
| **Sistema de Componentes** | **`shadcn`** | Mantener consistencia pura en toda la UI componiendo exclusivamente piezas estandarizadas (`components/ui`) con tokens unificados. |
| **Animaciones y Movimiento** | **`motion-designer`** *(criterios de temporización y curvas)* | Micro-interacciones rápidas y sutiles resueltas con transiciones CSS y primitivas nativas de `shadcn/ui` (sin sobrecarga runtime de librerías JS de animación en tablets). |
| **Ingeniería y Código** | **`solid`**, **`clean-code`**, **`best-practices`**, **`vercel-react-best-practices`** | Arquitectura desacoplada, funciones atómicas, rendimiento óptimo en React/TypeScript, seguridad y código mantenible. |
| **Pruebas E2E** | **`playwright-cli`** | Automatización y verificación E2E completa de todos los flujos en PC y Tablet. |

---

## 9. Hoja de Ruta Sugerida (Bajo Flujo SDD + BDD)

1. **Etapa actual — Cierre de `product.md`:** Revisar, ajustar y aprobar la especificación maestra del producto.
2. **Etapa 2 — Diseño del Sistema (`design.md`):** Selección definitiva y tematización del framework de componentes UI, paleta, tipografía, arquitectura de navegación y diseño de pantallas clave (PC + Tablet).
3. **Etapa 3 — Especificaciones Detalladas y Cimientos Técnicos (SDD):** Redacción de `specs/` base, scaffolding de Tauri v2 + Rust + SQLite + Supabase + pipeline de pruebas BDD, cobertura (≥ 90%) y E2E, autenticación por PIN y servicio ESC/POS + LAN Print Relay.
4. **Etapa 4 — Construcción Iterativa por Módulo (Spec → BDD → Código → E2E):** Entrega módulo por módulo (Caja, Inventario, Compras, Cierres/Retiros, Conteo Físico, Dashboard e Importador de Excel) validando cobertura ≥ 90% y pruebas E2E en cada iteración.
5. **Etapa 5 — Pruebas con Hardware Real y Migración:** Validación física con impresora térmica 80 mm, gaveta RJ11, lector 2D, PC Windows + Tablet Android, importación del Excel real de Tiendas Bros y capacitación.
6. **Fase 2 (Posterior):** Activación de Facturación Electrónica (FCF y CCF) con el Ministerio de Hacienda bajo el mismo rigor SDD + BDD + E2E.
