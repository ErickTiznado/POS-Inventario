# Tiendas Bros POS — Sistema de Diseño y Especificación UX/UI (`design.md`)

> **Versión:** 2.0 (Consolidado tras auditoría EGM Etapas 5–8)  
> **Fecha:** 3 de diciembre de 2026  
> **Especificación funcional base:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (v1.5)  
> **Stack UI:** `shadcn/ui` sobre **Radix UI** (estilo `nova`), Tailwind CSS v4, `lucide-react`, `TanStack Table`, `Sonner`, `Recharts` (solo gráfica de tendencia)  
> **Línea base mínima de ejecución:** Windows 10/11 (WebView2) y Android 10+ (Android System WebView ≥ 111)

## Contexto de Referencia

Tiendas Bros POS es una aplicación **offline-first** construida sobre **Tauri v2** (backend Rust + SQLite embebido en cada dispositivo) con sincronización en segundo plano hacia **Supabase** (PostgreSQL). Opera en una sola tienda minorista en El Salvador (moneda USD `$`, catálogo inicial migrado desde Excel de ~390 productos con códigos internos `1`–`392` mayoritariamente sin código de barras de fábrica). En Fase 1, la tienda cobra exclusivamente en **efectivo** mostrando precios con IVA 13% incluido (el desglose fiscal y DTE se reservan para Fase 2). Una PC Windows (con impresora térmica USB 80 mm y gaveta RJ11) y una Tablet Android (imprimiendo vía **LAN Print Relay** sobre el Wi-Fi local de la tienda) cobran en paralelo sobre **una sola caja física compartida**. Los esquemas detallados (`store_settings`, `devices`, `product_barcodes`, `cash_session_movements`, `sync_outbox`) y las reglas contables viven en [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) y en las especificaciones modulares `specs/<modulo>.md`.

---

## 1. Objetivos, No-Objetivos y Principios Visuales

### 1.1 Objetivos y No-Objetivos (Fase 1)

| En Alcance (Objetivos de Diseño) | Fuera de Alcance (No-Objetivos Fase 1) |
|---|---|
| Definir tokens semánticos completos (tema plano neutro claro y oscuro) y el selector abierto de **color primario** en `Ajustes → Personalización`. | Definir identidad gráfica definitiva, logotipo o manual de marca del cliente. |
| Especificar flujos operativos de mostrador (escáner HID, cobro en efectivo, vinculación de código al vuelo, caja compartida, inventario, compras, cierres, conteo físico e importación Excel). | Pantallas de Facturación Electrónica (FCF/CCF/clientes fiscales/DTE de Hacienda — Fase 2). |
| Desacoplar la ergonomía de entrada (`teclado/puntero` en PC vs. `táctil` en Tablet) de los breakpoints de distribución de columnas. | Soporte para pantallas de teléfono (`< 540px` CSS) o diálogos nativos de impresión del navegador/SO. |
| Mantener consistencia estricta componiendo únicamente piezas del catálogo `shadcn/ui` (Radix UI) y transiciones CSS nativas. | Configuración UI de impresoras TCP/Bluetooth, exportación de inventario, página showcase interna o librerías JS de animación (`motion/react`). |

### 1.2 Principios Visuales y Operativos
1. **Tema plano (*flat*) y neutro por defecto:** Jerarquía construida mediante contraste tonal entre superficies, bordes estructurales de `1px` y tipografía tabular — sin gradientes decorativos, glassmorphism ni sombras difusas en tarjetas.
2. **Personalización sin pérdida de contraste:** El Dueño puede cambiar el **color primario** de la tienda desde `Ajustes → Personalización` sin alterar fondos, textos ni colores de estado financiero/stock.
3. **Consistencia estricta de componentes:** Todas las pantallas se ensamblan únicamente con los componentes autorizados de `src/components/ui/` (Sección 4.3) y tokens CSS semánticos (Sección 2).
4. **Ergonomía por modalidad de entrada:** Los tamaños de controles y teclados en pantalla responden a si el terminal es PC o Tablet táctil, evitando que un escalado de Windows (ej. `1366×768` al 125%) reciba interfaz móvil o que una tablet horizontal reciba botones de `32px`.
5. **Movimiento funcional e interrumpible:** Transiciones CSS breves (`120ms–240ms`) que confirman estado y pulsaciones sin bloquear escaneos consecutivos ni añadir animaciones secuenciales al cargar pantallas.

---

## 2. Sistema de Color, Tokens CSS y Personalización

Todas las vistas consumen **exclusivamente tokens semánticos**. Queda prohibido utilizar clases de color literales (como `bg-blue-500` o `text-emerald-600`) o valores hexadecimales directos en componentes de negocio.

> **Desambiguación terminológica:** En este documento, **"color primario"** refiere siempre al token personalizable `--primary` (acciones principales, foco y estado seleccionado). El token `--accent` es una superficie neutra inmutable reservada para estados hover de menús y selección secundaria.

### 2.1 Paleta Base Plana (Tema Neutro por Defecto)

| Rol Visual | Variable CSS | Modo Claro | Modo Oscuro | Uso Exacto |
|---|---|---|---|---|
| Fondo de página (Canvas) | `--background` | `#F8F9FA` | `#0E1012` | Fondo base de la aplicación |
| Texto principal | `--foreground` | `#111315` | `#F4F5F7` | Títulos, montos, etiquetas principales |
| Superficie de tarjeta / panel | `--card` | `#FFFFFF` | `#16191D` | Tarjetas, tablas, ticket de caja, paneles |
| Texto sobre tarjeta | `--card-foreground` | `#111315` | `#F4F5F7` | Contenido textual dentro de `--card` |
| Superficie flotante | `--popover` | `#FFFFFF` | `#1A1E24` | `Dialog`, `Sheet`, `Drawer`, `Popover`, `DropdownMenu` |
| Texto sobre superficie flotante | `--popover-foreground` | `#111315` | `#F4F5F7` | Contenido textual en overlays |
| Barra lateral / riel | `--sidebar` | `#F1F3F5` | `#1C2026` | Navegación lateral en PC y Tablet horizontal |
| Texto de barra lateral | `--sidebar-foreground` | `#111315` | `#F4F5F7` | Ítems e íconos en `--sidebar` |
| Primario de barra lateral | `--sidebar-primary` | `#18181B` | `#F4F5F7` | Indicador de ruta activa en `--sidebar` |
| Superficie secundaria / muted | `--muted` | `#F1F3F5` | `#1C2026` | Encabezados de tabla, filas alternas, fondos atenuados |
| Texto secundario / metadata | `--muted-foreground` | `#5C6470` | `#9AA2AE` | Subtítulos, categorías, timestamps, placeholders |
| Borde estructural (`1px`) | `--border` | `#E2E5E9` | `#282E36` | Divisores, contornos de tarjetas y filas de tabla |
| Borde de campos de entrada | `--input` | `#D1D6DD` | `#343C47` | Contorno en reposo de inputs y selects |
| Acción primaria (default neutro) | `--primary` | `#18181B` | `#F4F5F7` | Botón principal, foco activo, elemento seleccionado |
| Texto sobre primario | `--primary-foreground` | `#FFFFFF` | `#111315` | Texto e ícono sobre `--primary` |
| Primario en hover/activo | `--primary-active` | `#27272A` | `#E2E5E9` | Estado `:hover` y `:active` del botón primario |
| Acción secundaria | `--secondary` | `#ECEEF1` | `#232830` | Botones secundarios y acciones auxiliares |
| Texto sobre secundario | `--secondary-foreground` | `#111315` | `#F4F5F7` | Texto e ícono sobre `--secondary` |
| Hover sutil / selección de menú | `--accent` | `#EAECEF` | `#252B34` | Hover de menú, fila seleccionada, tab activo |
| Texto sobre `--accent` | `--accent-foreground` | `#111315` | `#F4F5F7` | Texto sobre `--accent` |
| Anillo de foco (teclado) | `--ring` | `#18181B` | `#D1D6DD` | Contorno `focus-visible` (opacidad `40%`) |
| Acción destructiva | `--destructive` | `#B91C1C` | `#DC2626` | Botones de anulación o eliminación irreversible |
| Texto sobre destructivo | `--destructive-foreground` | `#FFFFFF` | `#FFFFFF` | Texto e ícono sobre `--destructive` |
| Serie gráfica 1 (Ventas) | `--chart-1` | `#18181B` | `#F4F5F7` | Serie principal en gráfica de tendencia diaria |
| Serie gráfica 2 (Ganancia) | `--chart-2` | `#15803D` | `#4ADE80` | Serie secundaria de ganancia diaria |
| Series gráficas auxiliares 3–5 | `--chart-3` / `4` / `5` | `#475569` / `#64748B` / `#94A3B8` | `#94A3B8` / `#64748B` / `#475569` | Series de soporte futuro |

### 2.2 Tokens Semánticos de Estado (Inmutables ante Personalización)

Estos tokens no cambian al personalizar el color primario, manteniendo consistencia visual en alertas de caja y stock. Todo indicador de estado financiero o de inventario acompaña el color con un ícono y signo (`+` / `-`) para accesibilidad ante daltonismo.

| Estado | Sub-tokens (`-foreground` / `-bg` / `-border`) | Modo Claro | Modo Oscuro | Uso en Tiendas Bros POS |
|---|---|---|---|---|
| **Success** | `--status-success-{foreground,bg,border}` | `#15803D` / `#ECFDF3` / `#BBF7D0` | `#4ADE80` / `#0D2818` / `#166534` | Venta completada, caja cuadrada, sincronizado, stock sano |
| **Warning** | `--status-warning-{foreground,bg,border}` | `#B45309` / `#FFFBEB` / `#FDE68A` | `#FBBF24` / `#2B1F08` / `#92400E` | Stock crítico, venta bajo stock, offline con pendientes, margen `< 10%` |
| **Destructive** | `--status-destructive-{foreground,bg,border}` | `#B91C1C` / `#FEF2F2` / `#FECACA` | `#F87171` / `#2C1012` / `#991B1B` | Faltante en caja, error de validación, error de sincronización, anulación |
| **Info** | `--status-info-{foreground,bg,border}` | `#1D4ED8` / `#EFF6FF` / `#BFDBFE` | `#60A5FA` / `#0F1E3A` / `#1E40AF` | Sobrante en caja, sincronización en curso, avisos operativos |

### 2.3 Personalización (`Ajustes → Personalización`)

La configuración visual se divide en dos alcances para evitar conflictos ergonómicos entre PC y Tablet:
- **Alcance de Tienda (sincronizado vía `store_settings`):** **Color primario** (`primary_preset`, `primary_custom_hex`). Sobrescribe únicamente `--primary`, `--primary-foreground`, `--primary-active`, `--ring`, `--sidebar-primary` y `--chart-1`.
- **Alcance de Dispositivo (local por terminal en `devices`):** **Modo de apariencia** (`Claro` | `Oscuro` | `Sistema`) y **Reducir animaciones** (`reduce_motion`).

#### Paleta de Colores Primarios Predefinidos (Pares Claro / Oscuro sin colisión con alertas)
Se excluyen rojo y ámbar de los predefinidos para evitar colisión visual con `--status-destructive` y `--status-warning`. Cada par verifica contraste WCAG AA (`>= 4.5:1`) entre `--primary` y `--primary-foreground`, y visibilidad suficiente de `--ring` sobre `--card` en ambos modos:

| Clave | Nombre | Claro (`--primary` / `--primary-active` / fg) | Oscuro (`--primary` / `--primary-active` / fg) |
|---|---|---|---|
| `neutral` | Plano Neutro *(Default)* | `#18181B` / `#27272A` / `#FFFFFF` | `#F4F5F7` / `#E2E5E9` / `#111315` |
| `cobalt` | Azul Cobalto | `#1E40AF` / `#1E3A8A` / `#FFFFFF` | `#60A5FA` / `#3B82F6` / `#0E1012` |
| `teal` | Verde Petróleo | `#0F766E` / `#115E59` / `#FFFFFF` | `#2DD4BF` / `#14B8A6` / `#0E1012` |
| `indigo` | Índigo | `#4338CA` / `#3730A3` / `#FFFFFF` | `#818CF8` / `#6366F1` / `#0E1012` |
| `plum` | Ciruela Sobria | `#7E22CE` / `#6B21A8` / `#FFFFFF` | `#C084FC` / `#A855F7` / `#0E1012` |
| `charcoal-warm` | Café Grafito | `#44403C` / `#292524` / `#FFFFFF` | `#D6D3D1` / `#A8A29E` / `#0E1012` |

#### Color Personalizado (`custom`) e Hidratación sin Parpadeo
- **Color libre (`#RRGGBB`):** Además de los 6 predefinidos, el Dueño puede ingresar o seleccionar cualquier color hexadecimal. El sistema calcula la luminancia relativa WCAG para asignar automáticamente `#FFFFFF` o `#111315` a `--primary-foreground`. Si el contraste entre el color elegido y `--primary-foreground` o entre el color y `--card` es inferior a `4.5:1`, muestra un `Alert` informativo advirtiendo baja legibilidad (sin modificar automáticamente el tono elegido).
- **Aplicación inmediata:** Al seleccionar una muestra de color o cambiar el tema, los tokens se reflejan en vivo sobre la propia aplicación (sin panel sandbox duplicado), con botones `Guardar Personalización` y `Restablecer tema plano neutro`.
- **Hidratación previa al primer pintado (sin FOUC):** Los tokens activos y el modo local se replican en un espejo síncrono (`localStorage`) leído por un script bloqueante antes del primer render y reconciliado con SQLite al montar la app.

---

## 3. Tipografía y Formato Numérico

Se utiliza una única familia sans-serif por defecto para toda la interfaz y una fuente monoespaciada únicamente para códigos técnicos. Ambas fuentes se empaquetan localmente en el bundle para operar sin conexión a internet.

- **Familia principal (`--font-sans`):** `Inter`, `system-ui`, `-apple-system`, `sans-serif`.
- **Familia técnica (`--font-mono`):** `JetBrains Mono`, `ui-monospace`, `monospace` — usada exclusivamente en códigos de barras EAN/UPC, códigos internos (`1`–`392`), números de ticket (`PC-000142`) y códigos hexadecimales en Personalización.

### 3.1 Escala Tipográfica Fija (No Fluida)

| Token / Nivel | Tamaño | Line-height | Peso | Tracking | Uso |
|---|---|---|---|---|---|
| `display-amount` | `30px` (`1.875rem`) | `1.15` | `700` | `-0.02em` | Total a cobrar y Vuelto en modal de pago |
| `kpi-value` | `24px` (`1.5rem`) | `1.2` | `600` | `-0.02em` | Cifras principales en tarjetas KPI |
| `page-title` | `20px` (`1.25rem`) | `1.3` | `600` | `-0.015em` | Título de pantalla (Inventario, Compras, Cierres) |
| `section-title` | `16px` (`1rem`) | `1.35` | `600` | `-0.01em` | Encabezados de `Card`, `Dialog`, `Sheet` |
| `body` | `14px` (`0.875rem`) | `1.45` | `400` / `500` | `0` | Filas de tabla, nombres de producto, formularios |
| `label` | `13px` (`0.8125rem`) | `1.3` | `500` | `0` | Etiquetas de campos, pestañas, encabezados de columna |
| `caption` | `12px` (`0.75rem`) | `1.35` | `400` / `500` | `0.01em` | `Badge`, timestamps, descripciones de ayuda, estado de sync |

### 3.2 Reglas Numéricas y Monetarias
- Todos los montos, cantidades, stocks, márgenes y fechas usan `tabular-nums` (`font-variant-numeric: tabular-nums`) y alineación a la derecha en tablas para evitar desplazamiento horizontal al actualizar valores.
- La moneda oficial es **USD (`$`)** con 2 decimales (`$0.18`, `$139.34`). En el desglose interno de costo unitario de compras se permiten hasta 4 decimales (`$0.4333`), redondeando a 2 en resúmenes.
- Todos los precios mostrados en Caja y Catálogo durante Fase 1 incluyen el 13% de IVA de El Salvador (el desglose interno de IVA no se muestra en Fase 1).

---

## 4. Geometría, Elevación Plana, Ergonomía y Catálogo `shadcn/ui`

### 4.1 Elevación Plana y Radios
- **Radios semánticos:** `4px` (elementos internos compactos), `6px` (ítems de menú y selects), `8px` (botones, inputs, tabs, popovers), `10px` (tarjetas, dialogs, sheets), `9999px` (`Badge` de estado).
- **Nivel 0 — Canvas:** Superficie `--background`, sin borde ni sombra.
- **Nivel 1 — Superficies estructurales (`Card`, tablas, panel de ticket, barra lateral):** Superficie `--card` o `--sidebar`, borde sólido de `1px` con `--border` y sin sombra. La separación visual proviene exclusivamente del contraste entre `--background` y `--card` más el borde de `1px`.
- **Nivel 2 — Superficies flotantes (`Dialog`, `Sheet`, `Drawer`, `Popover`, `DropdownMenu`, `Sonner`):** Superficie `--popover`, borde de `1px` con `--border` y sombra contenida mínima únicamente para separar la capa superior del fondo.

### 4.2 Desacoplamiento de Modalidad de Entrada vs. Breakpoints de Layout

La ergonomía de controles **nunca se infiere solo del ancho en píxeles** (un monitor Windows `1366×768` al 125% expone `~1093px` CSS, mientras una tablet Android horizontal puede superar `1280px` CSS):

1. **Modalidad de Entrada (Plataforma Tauri + `pointer: coarse`):**
   - **Modo Escritorio (`windows` / puntero fino):** Inputs y botones de formulario de `36px`, acciones primarias de `40px`, botón **COBRAR** y teclas numéricas de `48px`, accesos rápidos de `64px`, controles `−`/`+` de `32px × 32px`, filas de tabla de `40px`.
   - **Modo Táctil (`android` / `pointer: coarse`):** Objetivos táctiles mínimos de `44px` en inputs, selects y controles `−`/`+`; acciones primarias de `48px`; botón **COBRAR** y teclas numéricas de `56px`; botones de acceso rápido de `72px`; filas de tabla de `52px`; etiquetas siempre visibles sin depender de `Tooltip` por hover; teclados numéricos en pantalla obligatoriamente emparejados con `inputMode="none"` en el campo enfocado para impedir que el teclado virtual de Android tape el teclado numérico propio.
2. **Breakpoints de Layout (solo distribución de columnas y navegación):**
   - **Horizontal amplio (`>= 960px`):** Vistas divididas en 2 columnas (`Caja` 58/42 en PC, 55/45 en Tablet horizontal). En Tablet horizontal se usa un **riel lateral izquierdo de `64px`** en lugar de barra inferior para conservar la altura útil en pantallas de `1024×600`.
   - **Vertical compacto (`540px–959px`, cubriendo tablets de 8"–10" a DPR 1.33–1.5):** Distribución apilada en 1 columna, barra de navegación inferior fija (`60px`) y carrito de Caja en `Drawer` (`88dvh`).

### 4.3 Catálogo Cerrado de Componentes `shadcn/ui` (Radix UI)

Toda la interfaz se construye sobre `shadcn/ui` con primitivas **Radix UI** (estilo `nova`) e íconos `lucide-react`. Cada necesidad de interfaz tiene un único componente autorizado:

| Necesidad de Interfaz | Componente Autorizado (`src/components/ui`) | Regla de Uso |
|---|---|---|
| Acciones y botones | `Button` | Variantes estándar (`default`, `secondary`, `outline`, `ghost`, `destructive`) |
| Contenedores estructurales | `Card` | Composición completa (`Header`, `Title`, `Description`, `Content`, `Footer`) |
| Formularios y validación | `FieldGroup` + `Field` + `FieldLabel` + `FieldDescription` | Estados de error vinculados de forma accesible al control |
| Campos de texto y grupos con prefijo/botón | `Input` / `InputGroup` | Prefijos (`$`, lupa, indicador de escáner) integrados dentro del grupo |
| Selección simple / buscable | `Select` / `Combobox` | `Select` para listas cortas (`<= 8`); `Combobox` para proveedores/categorías |
| Interruptores binarios | `Switch` | Preferencias en Ajustes y banderas de producto |
| Código PIN de 4 dígitos | `InputOTP` | Enmascarado, compatible con teclado físico y pad táctil (`inputMode="none"`) |
| Filtros o alternadores (2–6 opciones) | `ToggleGroup` | Filtros de inventario, modo `Paquete | Unidad`, tema `Claro | Oscuro | Sistema` |
| Navegación interna de pantalla | `Tabs` | Separación de sub-módulos (Compras, Cierres, Ficha de producto, Ajustes PC) |
| Tablas de datos | `Table` + `@tanstack/react-table` | Paginación obligatoria (50 filas/página), ordenamiento y montos alineados a la derecha |
| Confirmaciones destructivas | `AlertDialog` | Anulación de venta, vaciado de carrito (`>= 2` ítems), ajuste masivo, cierre con pendientes |
| Detalles laterales / móviles sin perder tabla | `Sheet` (PC) / `Drawer` (Tablet) | Ficha de producto, Kardex, menú `Más`, carrito en Tablet vertical |
| Ventanas modales focales | `Dialog` | Cobro en efectivo, vinculación de código al vuelo, escalación por PIN, movimientos de caja |
| Avisos persistentes en pantalla | `Alert` | Pre-check de sincronización, sesión duplicada offline, contraste bajo, stock insuficiente |
| Notificaciones transitorias | `Sonner` | Confirmación de cobro/impresión, reintento de impresión, `Deshacer` vínculo de código |
| Estados vacíos | `Empty` | Carrito vacío, caja cerrada, búsquedas sin coincidencias |
| Estados de carga | `Skeleton` / `Spinner` | `Skeleton` en tablas/tarjetas; `Spinner` dentro de `Button` deshabilitado |
| Indicadores de estado e identidad | `Badge` / `Avatar` / `Progress` | Estado de sesión/stock, usuario activo, progreso de vinculación de códigos y carga inicial |
| Menús y ayuda contextual | `Popover` / `DropdownMenu` / `Tooltip` | Detalle de sync/impresora, menú de usuario, ayuda en riel PC |
| Búsqueda rápida focal | `Command` (dentro de `Dialog`) | Vinculación rápida de código desconocido contra el catálogo |
| Separadores visuales | `Separator` | División entre bloques lógicos |
| Gráfica de tendencia temporal | `Chart` (wrapper de Recharts) | Solo tendencia diaria Ventas vs. Ganancia en Dashboard |

---

## 5. Reglas de Movimiento (Transiciones CSS y Primitivas `shadcn/ui`)

Todas las micro-interacciones se resuelven mediante transiciones CSS y las animaciones integradas de Radix UI / `shadcn/ui`, sin librerías JS de animación adicionales:

- **Curvas obligatorias:** Usar desaceleración rápida (`ease-out`) para entradas, popovers y feedback, y curva de desplazamiento suave para `Drawer`/`Sheet`. Prohibido `ease-in` (retrasa la respuesta visual inicial).
- **Escala inicial:** Ningún overlay entra desde `scale(0)`; `Dialog` y `Popover` entran desde escala `0.96` con transición de opacidad (`150ms–200ms`). Los `Popover` y `DropdownMenu` anclan su origen al disparador; los `Dialog` escalan desde el centro.
- **Presupuesto de tiempos:**
  - Pulsación de botón / tecla POS: `120ms` con leve reducción de escala (`0.97`) para confirmación táctil.
  - Resaltado de línea escaneada en carrito: destello tonal breve (`180ms`, `--primary` con baja opacidad hacia transparente), interrumpible ante escaneos seguidos.
  - Cambio de monto total/vuelto: actualización directa con transición breve de opacidad (`140ms`) sin rebotes.
  - `Sheet` / `Drawer`: `240ms` con gesto de cierre interrumpible en Tablet.
  - Cambio entre pantallas principales: transición instantánea (`0ms`) sin animaciones secuenciales de entrada.
  - Error de PIN en `InputOTP`: oscilación horizontal breve (`240ms`) y limpieza automática del campo.
- **Movimiento reducido:** Si el sistema operativo reporta `prefers-reduced-motion: reduce` o el ajuste local `Reducir animaciones` está activo, se desactivan traslaciones y escalas, manteniendo cambios instantáneos de color y foco.

---

## 6. Navegación, Barra de Estado y Patrón Responsivo de Administración

### 6.1 Barra Superior Persistente (`44px` en PC / `48px` en Tablet)
Visible en todas las pantallas operativas para exponer el estado crítico del sistema sin abrir Ajustes:
- **Izquierda:** Nombre de la tienda (`Tiendas Bros`) + `Badge` interactivo de la **caja compartida** (`Caja Abierta` en `success`, `Caja Cerrada` en `muted`, o `Caja Abierta · Revisar fusión` en `warning` cuando existió doble apertura offline). Al hacer clic navega a `Caja del Día`.
- **Derecha (3 controles compactos):**
  1. **Sincronización (`Popover`):** 4 estados explícitos:
     - `Sincronizado` (`success`)
     - `Sincronizando` (`info` + `Spinner`)
     - `Offline · N pendientes` (`warning`)
     - `Error de sincronización` (`destructive` — distingue en el `Popover` si el proyecto gratuito de Supabase está pausado por inactividad de 7 días, si expiró la sesión o si un elemento de `sync_outbox` falló, con botón `Reintentar ahora` y enlace a diagnóstico).
     El `Popover` lista última sincronización de PC, Tablet y nube.
  2. **Impresora (`Popover`):** `Epson USB` (PC) | `Vía PC (Wi-Fi)` (Tablet) | `Sin impresora` (`warning`). Incluye botón `Imprimir ticket de prueba` y estado de conexión del LAN Print Relay.
  3. **Usuario activo (`DropdownMenu`):** `Avatar` con iniciales, nombre y rol (`Dueño` / `Cajero`), con acciones `Cambiar usuario (PIN)` y `Bloquear pantalla`.

### 6.2 Navegación por Plataforma y Rol

| Plataforma / Orientación | Componente de Navegación | Regla de Comportamiento |
|---|---|---|
| **PC (Windows)** | Barra lateral izquierda fija/colapsable (`232px` expandida o `64px` colapsada) | Estado controlado manualmente por el usuario (sin cambio automático de ancho al navegar entre rutas). |
| **Tablet Horizontal (`>= 960px`)** | Riel lateral izquierdo (`64px`) con ícono + etiqueta corta visible | Preserva altura vertical en pantallas `1024×600` sin depender de hover. |
| **Tablet Vertical (`540px–959px`)** | Barra inferior fija (`60px`) | Para Cajero muestra sus 3–4 accesos directos; para Dueño muestra 4 accesos principales (`Caja`, `Dashboard`, `Inventario`, `Cierres`) + botón `Más` que abre un `Sheet` con botones de `48px` (`Compras`, `Conteo Físico`, `Ajustes`). |

**Visibilidad de rutas por rol (alineada con `product.md` §3.2):**
- **Cajero:** `Caja`, `Inventario` *(solo consulta y vinculación de código de barras; oculta costos, ganancias, márgenes y valor de inventario)*, `Cierre Diario` *(acceso exclusivo a Tab 1: Caja del Día)*, y `Conteo Físico` *(visible solo si el Dueño activó el permiso en Ajustes; oculta columna `Impacto ($)` )*.
- **Dueño:** `Caja`, `Dashboard`, `Inventario`, `Compras`, `Cierres y Retiros`, `Conteo Físico`, `Ajustes`.

### 6.3 Patrón Responsivo Universal para Pantallas Administrativas
Aplica de forma uniforme a `Inventario`, `Compras`, `Cierres y Retiros`, `Dashboard` y `Ajustes` (solo `Caja` y `Conteo Físico` definen layouts duales propios):
- Encabezado con `page-title` a la izquierda y acción primaria a la derecha (`Button` de altura según modalidad).
- Tiras KPI en grilla adaptable (4 columnas en `>= 960px`, 2 columnas en `< 960px`).
- Tablas `TanStack Table` con paginación de **50 filas por página**, scroll horizontal contenido en pantallas estrechas y columnas numéricas alineadas a la derecha.
- Formularios de detalle/edición abiertos en `Sheet` lateral (`520px`) en PC y en `Drawer` (`88dvh`) en Tablet para no perder el contexto de la tabla.

---

## 7. Especificación de Pantallas Clave

### 7.1 Acceso, Primera Vinculación y Cambio Rápido por PIN
- **Bloqueo / Cambio de usuario:** `Card` centrado (`max-w-sm`) con selector de usuario (`ToggleGroup` con nombre y `Badge` de rol), `InputOTP` de 4 dígitos y teclado numérico táctil integrado en Tablet (`inputMode="none"` en el input). En PC el foco permite digitar los 4 dígitos y entrar automáticamente.
- **Protección contra fuerza bruta:** Tras **5 intentos fallidos consecutivos**, el acceso se bloquea temporalmente durante **30 segundos** mostrando un contador regresivo en un `Alert` `warning` antes de permitir nuevos intentos.
- **Primera vinculación del terminal (una sola vez):** Formulario `FieldGroup` con cuenta Supabase (correo y contraseña de la tienda), nombre del dispositivo y prefijo único (`PC` / `TB`, validado contra terminales existentes para evitar colisiones de numeración). Si no hay internet en el primer arranque, muestra un `Alert` claro indicando que la vinculación inicial requiere conexión única. Al vincular, muestra una barra `Progress` de descarga inicial del catálogo, códigos y usuarios.

### 7.2 Punto de Venta (`Caja`)

#### Estado de Compuerta: Caja Cerrada
Si no existe una sesión abierta compartida (`Caja Cerrada`), la pantalla de Caja muestra un bloque `Empty` centrado indicando que se debe abrir la caja antes de vender, con botón primario directo `Abrir Caja` (abre el diálogo de fondo inicial sin obligar a cambiar de pantalla).

#### Layout Dual (PC y Tablet)
- **PC (`>= 960px`, división 58% / 42% sin scroll de página):**
```text
+---------------------------------------------------------------------------------+
| [Tiendas Bros] [● Caja Abierta]     [● Sincronizado] [🖨 Epson] [Kevin ▾]       |
+----+-----------------------------------------+----------------------------------+
|    | [🔍 Nombre o código 1–392 (F2) [Lector]]| TICKET  [Historial] [Pausar] [🗑]|
| 🛒 | [Todos][Pan][Huevos][Lácteos][Helados]  |----------------------------------|
| 📊 | +----------+ +----------+ +----------+  | 2× Coca-Cola Lata          $1.70 |
| 📦 | | Pan      | | Huevos   | | Hielo    |  |    $0.85 c/u · [- 2 +]           |
| 🚚 | | Sinaí    | | Unidad   | | Bolsa    |  | 1× Huevos [Cartón 30 ▾]    $5.00 |
| 🧾 | | $0.25    | | $0.18    | | $0.50    |  |    ⚠ Stock insuficiente (conteo) |
| 📋 | +----------+ +----------+ +----------+  |                                  |
|    | (Grilla de Accesos Rápidos / Búsqueda)  |----------------------------------|
|    |                                         | Artículos: 3                     |
|    |                                         | TOTAL                      $6.70 |
| ⚙  | [F4 Categorías] [F8 Gaveta*] [F9 Manual*]| [     COBRAR  $6.70  (F12)    ] |
+----+-----------------------------------------+----------------------------------+
```
*\*Solicitan PIN de Dueño de uso único si el usuario activo es Cajero.*

- **Tablet Horizontal (`>= 960px`):** División 55% / 45% junto al riel izquierdo de `64px`, botones de acceso rápido de `72px` y botón `COBRAR` de `56px`.
- **Tablet Vertical (`540px–959px`):** Pantalla dedicada a búsqueda y accesos rápidos táctiles, más barra inferior flotante fija (`3 ítems · $6.70 · Ver Ticket / Cobrar`) que abre el carrito en un `Drawer` de `88dvh`.

#### Interacciones y Reglas Críticas de Caja
1. **Reglas del Escáner HID y Teclado:**
   - La escucha global del lector 2D HID está activa **únicamente cuando la pantalla de Caja está en estado inactivo del carrito** (sin modales abiertos). Al abrirse cualquier `Dialog`, `AlertDialog` o `InputOTP`, la captura global se pausa automáticamente (salvo campos marcados explícitamente como *"Escanear código"*).
   - Los atajos `+`/`-` se deshabilitan mientras cualquier campo de texto o número tenga foco.
   - Si se escanea un producto sin precio de venta configurado, se muestra un `Alert` bloqueando su adición automática e indicando que el Dueño debe asignarle precio (o permitir precio manual con PIN de Dueño).
   - *Nota operativa Android:* Al emparejar un lector Bluetooth HID en Tablet, se habilita durante la instalación la opción de Android *"Mostrar teclado virtual"* para no bloquear búsquedas de texto; los pads numéricos propios usan `inputMode="none"`.
2. **Vinculación al Vuelo de Código Desconocido (`Dialog` — 1 búsqueda + Enter):**
   - Al escanear un código no presente en `product_barcodes`, abre `Dialog` mostrando el código en `font-mono` y un `Command` enfocado para buscar en el catálogo.
   - Al seleccionar un producto, muestra confirmación clara con **nombre y precio de venta** antes de guardar (o con un clic confirmatorio), vincula el código, suma `+1` al carrito y dispara un `Sonner` con botón **`Deshacer` (10 segundos)** para revertir cualquier error del Cajero. El Dueño dispone además de la acción secundaria `Crear producto nuevo con este código`.
3. **Presentaciones, Stock Insuficiente y Acciones de Carrito:**
   - **Presentaciones por volumen:** Si el producto tiene presentaciones (`Huevos`: Unidad `$0.18` / Cartón 30 `$5.00`), la línea muestra un `Select` compacto para alternar sin borrar el ítem.
   - **Aviso no bloqueante de stock insuficiente:** Se activa únicamente cuando `stock_teorico - cantidad_en_carrito < 0` (vender la última unidad disponible `1 → 0` no dispara alerta). Muestra una etiqueta `warning` en la línea y marca el producto como `Pendiente de conteo físico` sin bloquear el cobro.
   - **Pausar venta (`[Pausar]`):** Guarda máximo **1 ticket en espera** en estado local del dispositivo. Mientras existe un ticket pausado, aparece un `Button` destacado (`Retomar ticket en espera · $X.XX`) en la cabecera del ticket; el Cierre Z advierte si hay un ticket pausado sin cobrar.
   - **Vaciar carrito (`[🗑]`):** Si el carrito tiene `>= 2` líneas, exige confirmación mediante `AlertDialog` para evitar borrados accidentales en pantalla táctil.
   - **Cambio manual de precio y producto manual (`F9`):** Hacer clic sobre el precio unitario de una línea o pulsar `F9` abre un `Dialog` para editar precio o crear un ítem manual (nombre, precio y costo estimado opcional). Si el usuario es Cajero, exige primero el modal de escalación por PIN de Dueño.
4. **Escalación por PIN de Dueño (`Dialog` de uso único):**
   - Muestra el motivo exacto de la autorización (`Cambio de precio manual`, `Producto manual`, `Anular ticket`, `Abrir gaveta sin venta`, `Movimiento de caja`) y `InputOTP` de 4 dígitos (con selector de Dueño si existen múltiples Dueños activos). Registra `authorized_by_user_id` estrictamente para esa operación, sin elevar los permisos de la sesión.
5. **Cobro en Efectivo (`Dialog` en PC / `Drawer` en Tablet):**
   - Muestra **Total a pagar** (`display-amount`), **Efectivo recibido** (campo de `48px`–`56px` con foco, `inputMode="none"` en Tablet + teclado numérico táctil) y botones aditivos alineados con `product.md`: **`Exacto`**, **`+$1`**, **`+$5`**, **`+$10`**, **`+$20`** (más botón `Borrar`).
   - Muestra **Vuelto** en `display-amount` (`status-success` si el efectivo alcanza; `status-destructive` indicando `Faltan $X.XX` si es insuficiente).
   - Al confirmar (`Enter` o botón primario): persiste inmediatamente en SQLite local (sin bloquear por red ni impresora), limpia el carrito y solicita impresión 80 mm + pulso RJ11. Si la impresora USB o el LAN Print Relay fallan, muestra un `Sonner` `warning` (`Venta guardada · No se pudo imprimir`) con botón **`Reintentar`** y marca el ticket como `Sin imprimir`.
6. **Historial de Tickets del Día (acceso directo en cabecera de Ticket):**
   - Abre un `Sheet`/`Drawer` listado con todos los tickets de la sesión activa (buscable por número `PC-000142` / `TB-000038`, mostrando `Badge` `Sin imprimir` si corresponde), con acciones de **`Reimprimir`** (1 clic/toque) y **`Anular venta`** (exige `AlertDialog` + PIN de Dueño).

### 7.3 Inventario, Reposición, Proveedores y Categorías
Sigue el patrón administrativo universal (§6.3) con `Tabs` superiores para el Dueño: `Productos`, `Lista de Reposición` (agrupada por proveedor para ítems agotados o bajo stock mínimo) y `Proveedores y Categorías` (gestión CRUD de los catálogos).
- **Tab Productos:** Tira KPI (Productos activos, Agotados/Crítico, `Progress` de códigos de barras vinculados `X / N`, y Valor total del inventario **solo para Dueño**); `InputGroup` de búsqueda + `ToggleGroup` (`Todos`, `Agotados`, `Stock crítico`, `Pendiente de conteo físico`, `Sin código`) + `Combobox` de Categoría y Proveedor; tabla paginada (50 filas/página; columnas `Costo unit.` y `Margen %` ocultas al Cajero).
- **Ficha de Producto (`Sheet` PC / `Drawer` Tablet):** `Tabs` internas `General` (incluye switch `Acceso rápido en caja` y `Stock mínimo`), `Códigos de barras` (`1:N`, con campo dedicado *"Escanear para agregar código"*), `Presentaciones` y `Kardex` (tabla paginada inmutable de deltas con dispositivo y usuario).

### 7.4 Compras y Abastecimiento (Paquete → Unidad)
Organizado exclusivamente en **`Tabs`**: `Nueva Compra` e `Historial de Compras`.
- **Tab Nueva Compra:** `Card` de cabecera (`Combobox` de Proveedor, fecha, # factura/nota opcional); buscador/escáner para agregar líneas; por cada línea, `ToggleGroup` **`Paquete` | `Unidad`** (calculando en vivo `Total unidades` y `Costo unitario resultante`); si el margen proyectado cae `< 10%`, muestra `Badge` `warning` con edición inline del precio de venta; pie fijo con `Total inversión ($)` y botón `Confirmar Compra y Sumar al Inventario`.
- **Tab Historial de Compras:** Filtros por `Combobox` de Proveedor, rango de fechas y producto; tabla paginada con totales invertidos y detalle de ítems en `Sheet`/`Drawer`.

### 7.5 Apertura, Cierre Diario, Cierre Semanal y Retiros
Usa `Tabs` superiores con visibilidad estricta por rol:
1. **Tab 1: Caja del Día (Cajero y Dueño):**
   - Si `Caja Cerrada`: tarjeta de apertura para registrar **Fondo inicial** y botón `Abrir Caja`.
   - Si `Caja Abierta`:
     - **Compuerta de sesión duplicada offline (`status = merged`):** Si PC y Tablet abrieron caja sin conexión y se fusionaron al sincronizar, aparece un `Alert` `warning` obligatorio mostrando ambos fondos registrados y exigiendo confirmar el **fondo inicial único real de la gaveta** antes de habilitar el Cierre Z.
     - **Pre-check de Sincronización:** Muestra el estado de PC y Tablet (`Sincronizado · 0 pendientes` o `Alert` `warning` si hay ventas pendientes en otro terminal). Si el usuario intenta cerrar con dispositivos desincronizados, se exige confirmación consciente en un `AlertDialog`.
     - **Movimientos menores de caja:** Botón secundario **`+ Movimiento de caja`** que abre un `Dialog` (`Tipo: Ingreso | Salida`, monto USD, motivo; pide PIN de Dueño si lo registra un Cajero) y listado colapsable de movimientos del turno.
     - **Desglose de efectivo esperado:** `Fondo inicial + Ventas PC + Ventas Tablet + Ingresos caja − Salidas caja = Efectivo esperado en gaveta`.
     - **Arqueo físico:** `ToggleGroup` `Total directo | Denominaciones USD` separando explícitamente **Billetes (`$100, $50, $20, $10, $5, $1`)** y **Monedas (`$1, $0.25, $0.10, $0.05, $0.01`)**. Muestra diferencia en vivo (`Cuadrada $0.00`, `Sobrante +$X`, `Faltante -$X`), notas y botón `Cerrar Caja e Imprimir Cierre Z`. *(El Cierre Z impreso por un Cajero incluye solo totales de efectivo y ventas, omitiendo costos y márgenes).*
2. **Tab 2: Historial de Cierres Diarios (Solo Dueño):** Tabla paginada con Fecha, Tickets, Unidades, Venta Total, Costo, Ganancia, Margen `%` y Diferencia de arqueo.
3. **Tab 3: Cierre Semanal y Retiros de Ganancia (Solo Dueño):**
   - **Bloque A (KPIs acumulados):** Ganancia histórica generada, Ganancia retirada y **Ganancia pendiente de retiro**.
   - **Bloque B (Ciclos vs. Retiros):** Tabla de ciclos lunes–domingo (corte configurable, por defecto domingo 9:00 a. m.) separada del botón primario `+ Registrar Retiro de Ganancia` (`Dialog` con Responsable, Período cubierto, Monto retirado, Fecha/hora y Notas) y columna de diferencia entre ganancia del ciclo y monto retirado.

### 7.6 Conteo Físico (Optimizado para Tablet en Pasillo)
Accessible al Dueño, y al Cajero únicamente si el Dueño activó `Permitir conteo físico a cajeros` en Ajustes (en cuyo caso se oculta `Impacto ($)`).
- **Paso 1 — Selección de alcance e historial:** 3 tarjetas seleccionables (`Pendiente de conteo físico` con contador, `Por Categoría o Proveedor`, `Conteo General`) + pestaña o enlace `Historial de Conteos` con sesiones anteriores.
- **Paso 2 — Toma de conteo (Dual PC / Tablet):** Escáner inalámbrico activo para saltar al producto escaneado y enfocar su campo numérico (`inputMode="none"` si se usa pad táctil); tabla/lista paginada (50 filas/página en `Conteo General`); cada fila muestra Producto + código, `Teórico`, campo `Contado` (tamaño según modalidad) y `Ajuste (+/-)` (+ `Impacto ($)` solo Dueño). Las filas dejadas en blanco no se alteran. Botón `Revisar y Aplicar Ajustes` abre `AlertDialog` resumen antes de registrar los movimientos en Kardex.

### 7.7 Dashboard Ejecutivo y Salud de Datos (Solo Dueño)
- **Fila 1 (4 tarjetas KPI):** `Ventas de hoy` (con ganancia del día y delta vs. promedio diario), `Ciclo semanal actual` (con cuenta regresiva al corte domingo 9:00 a. m.), `Ganancia pendiente de retiro` (enlace directo a Retiros) y `Valor del inventario` (con ganancia potencial).
- **Fila 2 (Panel de Salud de Datos):** `Card` con contadores interactivos enlazados a sus filtros: *Agotados*, *Stock crítico*, *Pendiente de conteo físico*, *Sin código de barras*, *Sin precio de venta* y *Estado de dispositivos (PC / Tablet / Nube)*.
- **Fila 3 (2 tarjetas):** Izquierda — gráfica `Chart` (Recharts) de tendencia diaria Ventas vs. Ganancia (`ToggleGroup` `14 días | 30 días` con tooltips en `tabular-nums`); Derecha — **tabla compacta de Top 10 productos** (alternable `Unidades | Ganancia`) con barras proporcionales CSS inline para evitar truncamiento de nombres largos.

### 7.8 Ajustes (Solo Dueño)
Usa `Tabs` horizontales en PC y un `Select` superior de sección en Tablet vertical:
1. **`Personalización`:** Selector de color primario sincronizado (6 predefinidos + `custom` con alerta pasiva WCAG), modo `Claro | Oscuro | Sistema` local, switch `Reducir animaciones` local, `Guardar Personalización` y `Restablecer tema plano neutro`.
2. **`Tienda y Ticket`:** Nombre, dirección, teléfono, encabezado/pie de ticket 80 mm, ancho de columnas (`42` o `48` caracteres) y horario de corte semanal.
3. **`Hardware e Impresión`:**
   - En **PC:** Selector de impresora térmica USB local, botones `Imprimir ticket de prueba` y `Probar gaveta RJ11`, IP local visible y token de vinculación del LAN Print Relay (con opción de regenerar).
   - En **Tablet:** Campos `IP local de PC` + `Token de vinculación`, botón `Probar conexión`, y switch `Abrir gaveta al cobrar desde Tablet`.
4. **`Usuarios y PINs`:** Alta/edición/desactivación de usuarios, cambio de PIN de 4 dígitos y switch global `Permitir conteo físico a cajeros`.
5. **`Dispositivos y Sincronización`:** Terminales registradas (`PC`, `TB`), cola `sync_outbox`, diagnóstico de errores (incluyendo aviso si Supabase está pausado) y reintento manual.
6. **`Importar Excel`:** Flujo de 3 pasos con encabezado numerado estándar (`1. Cargar .xlsx` → `2. Sanear anomalías` → `3. Cuadre e importación`):
   - **Paso 2 (Tabla interactiva de saneamiento):** Presenta por categoría las anomalías detectadas del archivo real: corrección sugerida de fechas invertidas y alerta de `1900-01-07`, omisión propuesta del duplicado `#326`, campo obligatorio para asignar precio al `#355`, importación solo historial del huérfano `#166`, regla de tratamiento de cantidades fraccionarias (`#165` — normalización a unidades enteras o conservación decimal explícita) y propuesta editable de `stock mínimo` inicial.
   - **Paso 3 (Confirmación e idempotencia):** Muestra el cuadre contra el valor de inventario y totales históricos del Excel; si ya existe una importación previa completada, bloquea la re-importación accidental detrás de un `AlertDialog` explícito.

---

## 8. Atajos de Teclado (PC), Estados Obligatorios y Estándares de Calidad UI

### 8.1 Atajos Globales en Caja (PC)
En Windows (WebView2), el contenedor Tauri intercepta y deshabilita los atajos nativos del navegador (`F12` DevTools en producción y `Ctrl + P` diálogo del sistema) para enrutarlos a la app. Todos los atajos de una sola tecla (`+`, `-`) se ignoran cuando el foco está dentro de un campo de texto/número o cuando existe un modal abierto.

| Atajo | Acción |
|---|---|
| `F2` | Enfocar buscador de producto (nombre o código interno `1`–`392`) |
| `F4` | Enfocar la barra de pestañas de categorías de Accesos Rápidos |
| `F8` | Abrir gaveta sin venta *(solicita PIN de Dueño si es Cajero)* |
| `F9` | Abrir modal de producto manual *(solicita PIN de Dueño si es Cajero)* |
| `F12` | Abrir modal de Cobro en efectivo |
| `Ctrl + P` | Reimprimir último ticket completado |
| `Ctrl + L` | Bloquear pantalla / Cambiar usuario por PIN |
| `ESC` | Cerrar modal/panel activo o cancelar selección |
| `+` / `-` | Sumar o restar `1` unidad a la última línea seleccionada del ticket *(solo sin input enfocado)* |

### 8.2 Checklist de Estados Obligatorios por Componente
Todo componente interactivo y pantalla debe cubrir explícitamente los siguientes 8 estados:
- **Reposo (`default`):** Jerarquía plana con bordes `--border`.
- **Hover (`hover`):** Cambio tonal con `--accent` o `--primary-active` en puntero fino.
- **Foco visible (`focus-visible`):** Anillo `--ring` visible para navegación por teclado.
- **Activo (`active`):** Confirmación breve de pulsación (`120ms`).
- **Deshabilitado (`disabled`):** Opacidad atenuada sin interacción.
- **Carga (`loading`):** `Skeleton` en bloques/tablas o `Spinner` dentro del `Button` deshabilitado.
- **Error (`error`):** Control marcado inválido + mensaje en español cotidiano (no técnico).
- **Vacío (`empty`):** Componente `Empty` con instrucción accionable.

### 8.3 Prácticas Requeridas y Prohibidas

| Práctica Requerida | Práctica Prohibida |
|---|---|
| Componer todas las vistas exclusivamente desde `src/components/ui/` y variables CSS semánticas. | Crear elementos estilizados ad-hoc, `div` interactivos sin rol o colores literales en vistas. |
| Mantener elevación plana (`1px` con `--border`) y contraste WCAG AA (`>= 4.5:1`) en modo claro y oscuro. | Usar sombras difusas en tarjetas, gradientes en botones o glassmorphism. |
| Aplicar `tabular-nums` a todo monto, cantidad, stock, porcentaje y fecha. | Dejar cifras con ancho proporcional provocando desplazamiento horizontal de columnas. |
| Validar todas las vistas en PC (`1366×768` al 125% y `1920×1080`) y Tablet (`1024×600` horizontal y `600×960` vertical). | Acoplar ergonomía táctil solo al ancho `1280px` o dejar botones `< 44px` en Tablet. |
| Redactar mensajes claros en español cotidiano (*"No se encontró el código"*, *"Faltan $1.50"*). | Exponer errores técnicos crudos (*"SQLITE_BUSY"*, *"HTTP 500"*). |
| Confirmar escaneos y cobros con transiciones CSS de `120ms–240ms` interrumpibles. | Bloquear escaneos consecutivos con animaciones largas o confirmaciones redundantes. |

---

## 9. Alternativas Evaluadas

| Decisión | Alternativa Rechazada | Razón del Rechazo y Compromiso Aceptado |
|---|---|---|
| **`shadcn/ui` sobre Radix UI** | `shadcn/ui` sobre Base UI (`@base-ui/react`) | Radix UI cuenta con compatibilidad madura y verificada con `InputOTP`, `vaul` (`Drawer`), `cmdk` (`Command`) y `Sonner`; Base UI exige adaptaciones de `render` vs `asChild` sin beneficio operativo en Fase 1. |
| **Transiciones CSS + primitivas `shadcn/ui`** | `motion/react` (Framer Motion) | Ninguna interacción del POS requiere física de resortes ni *shared-element layouts*; omitir `motion/react` reduce bundle, evita sobrecarga en tablets Android económicas y simplifica las pruebas BDD/Vitest (`>= 90%` coverage). |
| **Paginación `TanStack Table` (50 filas/página)** | Virtualización (`@tanstack/react-virtual`) | El catálogo es de ~390 productos; virtualizar filas con inputs numéricos en Conteo Físico introduce pérdida de foco en Android y pruebas E2E frágiles sin ganancia real de rendimiento. |
| **Riel lateral (`64px`) en Tablet horizontal (`>= 960px`)** | Barra inferior fija en todas las orientaciones Tablet | En tablets `1024×600`, barra superior (`48px`) + barra inferior (`60px`) consumen 18% de la altura útil y comprimen el carrito de Caja. |
| **Tabla compacta con barras CSS para Top 10** | Gráfica horizontal SVG con Recharts | Nombres de tienda minorista largos se truncan en ejes SVG y dificultan leer cifras tabulares; la tabla con barras CSS es más legible y liviana. |
| **IP local + token en LAN Print Relay** | Descubrimiento mDNS/UDP + emparejamiento QR | mDNS/UDP es inestable con Windows Defender y routers domésticos; la instalación presencial de Fase 1 permite fijar IP/DHCP en el router en menos de 1 minuto. |

---

## 10. Riesgos, Límites y Mitigaciones

| Riesgo / Límite | Impacto Operativo | Mitigación Definida en el Diseño |
|---|---|---|
| **Colisión de lector HID con modales o inputs activos** | Escaneo accidental inyecta dígitos en PIN o efectivo recibido; `+`/`-` rompe escritura de nombres con guión. | Captura HID pausada automáticamente mientras cualquier modal esté abierto; `+`/`-` bloqueados si un campo de texto/número tiene foco. |
| **Lector Bluetooth HID oculta el teclado virtual en Android** | Impide escribir búsquedas o notas en Tablet al conectar `Steren COM-5975` por Bluetooth. | Pads numéricos propios con `inputMode="none"` en PIN/Cobro/Conteo + activación documentada de *"Mostrar teclado virtual"* en Android durante instalación. |
| **WebView antiguo en tablets Android económicas (`Chrome < 111`)** | Fallo de utilidades Tailwind v4 (`color-mix()`, `@property`). | Línea base obligatoria declarada (**Android 10+ con Android System WebView ≥ 111**) verificada durante instalación presencial. |
| **Pausa automática de Supabase gratuito (7 días sin uso)** | Fallo de sincronización al reabrir tras cierre prolongado de la tienda. | Operación offline intacta + cuarto estado explícito `Error de sincronización` con diagnóstico claro en el `Popover` y reintento manual. |
| **Fallo de impresora USB o LAN Print Relay durante cobro en Tablet** | Bloqueo de fila si el cobro esperara confirmación física de papel. | Guardado SQLite inmediato sin bloqueo, `Sonner` `warning` con `Reintentar` y reimpresión en 1 toque desde `Historial de Tickets del Día` (`Badge` `Sin imprimir`). |
| **Doble apertura offline de caja compartida (PC + Tablet)** | Posible duplicidad de fondo inicial al cerrar caja. | Banner bloqueante en `Caja del Día` exigiendo confirmar el fondo inicial único antes de habilitar el Cierre Z. |
| **Color personalizado (`custom`) con bajo contraste** | Botones primarios o anillos de foco difíciles de leer en mostrador. | Cálculo automático WCAG de `--primary-foreground` + `Alert` pasivo si contraste `< 4.5:1` + botón de restablecimiento inmediato al tema plano neutro. |

---

## 11. Criterios de Verificación de Diseño (Antes de Etapa 3 `specs/`)

1. Aprobación explícita del usuario sobre este documento `design.md` v2.0 (tema plano neutro, `Personalización` con alcance tienda/dispositivo y flujos PC + Tablet).
2. Auditoría **obligatoria** con **EGM (`egm-review`)** — completada en Etapas 5–8 y remediada en esta v2.0 — para detectar y resolver contradicciones entre [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) y `design.md` antes de redactar las especificaciones modulares `specs/<modulo>.md` y levantar el scaffolding técnico.
