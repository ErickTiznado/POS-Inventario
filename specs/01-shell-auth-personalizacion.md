# Spec 01 — Shell Responsivo, Barra de Estado, Acceso por PIN y Personalización

> **Módulo:** Infraestructura UI transversal, Autenticación Offline y `Ajustes → Personalización`  
> **Referencias:** [product.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/product.md) (§3, §4.3, §6) · [design.md](file:///c:/Users/50370/Documents/Kio-Freelance/Pos-TiendaBros/design.md) (§2, §4.2, §6, §7.1, §7.8)

---

## 1. Fuentes de Datos y Comandos Tauri

| Fuente / Comando Rust | Tipo | Tablas / Almacenamiento | Descripción |
|---|---|---|---|
| `get_bootstrap_state` | Query | `store_settings`, `devices`, `users`, `cash_sessions` | Determina si el dispositivo ya está vinculado, carga tokens de tema, lista de usuarios activos y estado de caja abierta. |
| `link_device_with_supabase` | Mutation | Supabase Auth + `devices`, `store_settings`, `users` | Vincula el terminal una sola vez, valida unicidad de `code_prefix` (`PC`/`TB`) y descarga catálogo/usuarios iniciales. |
| `verify_user_pin` | Mutation | `users` (hash Argon2/bcrypt local) | Verifica PIN de 4 dígitos 100% offline; aplica contador local de 5 fallos → bloqueo 30 s. |
| `authorize_owner_pin` | Mutation | `users` (solo `role = 'owner'`) | Valida PIN de Dueño para una acción puntual y retorna `authorized_by_user_id` de uso único. |
| `get_top_bar_status` | Query / Event | `cash_sessions`, `sync_outbox`, `devices`, printer service | Emite cambios en vivo de caja compartida, cola de sync (incluyendo errores/pausa Supabase) y estado de impresora/LAN Relay. |
| `trigger_manual_sync` | Mutation | `sync_outbox` ↔ Supabase | Fuerza corrida inmediata del motor de sincronización Rust. |
| `save_store_personalization` | Mutation | `store_settings` (+ `sync_outbox`) | Guarda `primary_preset` y `primary_custom_hex` (sincronizado entre PC y Tablet). |
| `save_device_ergonomics` | Mutation | `devices` (SQLite local) + espejo `localStorage` | Guarda `theme_mode` (`light` \| `dark` \| `system`) y `reduce_motion` localmente por dispositivo. |

---

## 2. Contratos de Datos (DTOs)

```ts
export type UserRole = 'owner' | 'cashier';
export type InputModality = 'pointer' | 'touch';
export type PrimaryPresetKey = 'neutral' | 'cobalt' | 'teal' | 'indigo' | 'plum' | 'charcoal-warm' | 'custom';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface ActiveUserDto {
  id: string;                 // UUIDv7 (users.id)
  name: string;               // ej. "Kevin Bonilla", "Cajero Turno AM"
  initials: string;           // Derivado: "KB"
  role: UserRole;             // 'owner' | 'cashier'
  canAccessPhysicalCount: boolean; // true si owner, o store_settings.allow_cashier_physical_count
}

export interface TopBarStatusDto {
  storeName: string;          // store_settings.store_name ("Tiendas Bros")
  cashSession: {
    status: 'open' | 'closed' | 'merged_pending_review';
    sessionId: string | null;
    openedAtIso: string | null;
  };
  sync: {
    state: 'synced' | 'syncing' | 'offline_pending' | 'error';
    pendingCount: number;     // COUNT(*) FROM sync_outbox WHERE status != 'synced'
    errorReason: 'supabase_paused' | 'auth_expired' | 'outbox_failed' | null;
    errorDetail: string | null;
    devices: Array<{
      deviceId: string;
      name: string;           // "Caja PC", "Tablet Mostrador"
      codePrefix: string;     // "PC", "TB"
      lastSyncAtIso: string | null;
      pendingCount: number;
    }>;
  };
  printer: {
    mode: 'usb_local' | 'lan_relay' | 'unconfigured';
    status: 'ready' | 'offline' | 'error';
    label: string;            // "Epson USB", "Vía PC (Wi-Fi)", "Sin impresora"
    lastError: string | null;
  };
}

export interface PersonalizationConfigDto {
  // Alcance Tienda (sincronizado vía store_settings)
  primaryPreset: PrimaryPresetKey;
  primaryCustomHex: string | null; // "#RRGGBB" cuando primaryPreset === 'custom'
  // Alcance Dispositivo (local en devices + espejo localStorage)
  themeMode: ThemeMode;
  reduceMotion: boolean;
}
```

---

## 3. Especificación de Componentes UI

### 3.1 `AppShell` y Navegación Responsiva
- **Componentes `shadcn/ui`:** `Button`, `Tooltip`, `Sheet`, `Separator`.
- **Fuente de modalidad:** Hook `useInputModality()` que combina plataforma Tauri (`windows` vs `android`) + media query `(pointer: coarse)`. Breakpoint de layout separado en `960px`.
- **Sub-componentes:**
  1. **`DesktopSidebar` (PC Windows):**
     - Estado `isCollapsed: boolean` persistido en `localStorage` (controlado manualmente por el usuario; nunca cambia automáticamente de ancho al navegar).
     - Datos: Lista de rutas filtradas por `ActiveUserDto.role` y `canAccessPhysicalCount`.
  2. **`TabletSideRail` (Tablet horizontal `>= 960px`):**
     - Riel izquierdo fijo de `64px` con ícono `lucide-react` + etiqueta corta visible debajo (sin depender de hover).
  3. **`TabletBottomNav` + `MoreModulesSheet` (Tablet vertical `540px–959px`):**
     - Barra inferior fija (`60px`):
       - Rol `cashier`: `Caja`, `Inventario`, `Cierre Diario` (+ `Conteo Físico` si `canAccessPhysicalCount`).
       - Rol `owner`: `Caja`, `Dashboard`, `Inventario`, `Cierres`, `Más` (abre `Sheet` con botones `48px` para `Compras`, `Conteo Físico`, `Ajustes`).

### 3.2 `TopStatusBar` (`44px` PC / `48px` Tablet)
- **Componentes `shadcn/ui`:** `Badge`, `Button`, `Popover`, `DropdownMenu`, `Avatar`, `Spinner`, `Alert`, `Separator`.
- **Elementos exactos y origen de datos:**
  1. **`StoreBrandTitle`:** Muestra `TopBarStatusDto.storeName` (`"Tiendas Bros"`).
  2. **`CashSessionBadge`:** `Badge` interactivo (navega a `/cierres?tab=caja-dia`):
     - `status === 'open'` → variante `success`, texto `"Caja Abierta"`.
     - `status === 'closed'` → variante `secondary`, texto `"Caja Cerrada"`.
     - `status === 'merged_pending_review'` → variante `warning`, texto `"Caja Abierta · Revisar fusión"`.
  3. **`SyncStatusPopover`:**
     - Disparador: `Button` `ghost` con indicador de estado (`Sincronizado`, `Sincronizando`, `Offline · {pendingCount} pendientes`, `Error de sincronización`).
     - Contenido `Popover`: Lista de `sync.devices` (`name`, `codePrefix`, `lastSyncAtIso` relativo, `pendingCount`); si `sync.state === 'error'`, muestra `Alert` `destructive` con mensaje específico (ej. *"El proyecto de Supabase puede estar pausado tras 7 días sin actividad. Tus ventas siguen guardándose localmente."*), botón `Sincronizar ahora` (`trigger_manual_sync`) y enlace a `Ajustes → Dispositivos`.
  4. **`PrinterStatusPopover`:**
     - Disparador: `Button` `ghost` con ícono de impresora + `printer.label`.
     - Contenido `Popover`: Estado de conexión actual, `lastError` si existe, y `Button` `Imprimir ticket de prueba` (invoca `print_test_ticket`).
  5. **`UserMenuDropdown`:**
     - Disparador: `Avatar` (`initials`) + `name` + `Badge` (`Dueño` / `Cajero`).
     - Menú: `Cambiar usuario (PIN)` (`Ctrl + L`) y `Bloquear pantalla`.

### 3.3 `DeviceOnboardingScreen` (Primera Vinculación — Una Sola Vez)
- **Componentes `shadcn/ui`:** `Card`, `FieldGroup`, `Field`, `FieldLabel`, `FieldDescription`, `Input`, `Button`, `Alert`, `Progress`, `Spinner`.
- **Campos del formulario:**
  - `email` (`string`, obligatorio, correo de la cuenta tienda en Supabase)
  - `password` (`string`, obligatorio, enmascarado)
  - `deviceName` (`string`, obligatorio, ej. `"Caja PC"`, `"Tablet Mostrador"`)
  - `codePrefix` (`string`, obligatorio, 2–4 letras mayúsculas ej. `"PC"`, `"TB"`, validado en servidor contra `devices.code_prefix` para impedir duplicados)
- **Estados:**
  - Sin internet: `Alert` `warning` bloqueando envío (*"Conecta este dispositivo a internet una sola vez para vincularlo con la tienda"*).
  - Descarga inicial: Barra `Progress` mostrando progreso de sincronización de `users`, `categories`, `suppliers`, `products` y `product_barcodes` antes de redirigir a `PinLockScreen`.

### 3.4 `PinLockScreen` (Acceso y Cambio Rápido de Turno Offline)
- **Componentes `shadcn/ui`:** `Card`, `ToggleGroup`, `InputOTP`, `Badge`, `Button`, `Alert`.
- **Datos:** Lista `users` activos desde SQLite local (`id`, `name`, `role`).
- **Interacciones:**
  - Seleccionar usuario en `ToggleGroup` → enfoca `InputOTP` (4 dígitos).
  - En modalidad `touch` (Tablet): renderiza `TouchNumericPad` (`0–9` + `Borrar`, botones `56px`) y aplica `inputMode="none"` al `InputOTP`.
  - Al completar el 4.º dígito, ejecuta `verify_user_pin` automáticamente.
  - Si falla: incrementa contador local, aplica oscilación CSS `240ms` y limpia los 4 slots. Al 5.º fallo consecutivo, deshabilita entrada por **30 segundos** con contador regresivo visible en `Alert` `warning`.

### 3.5 `OwnerPinEscalationDialog` (Autorización de Uso Único)
- **Componentes `shadcn/ui`:** `Dialog`, `Select` *(solo si existen `> 1` usuarios `owner` activos)*, `InputOTP`, `Alert`, `Button`.
- **Props recibidos:** `reasonLabel` (`"Cambio de precio manual"` | `"Producto manual"` | `"Anular ticket"` | `"Abrir gaveta sin venta"` | `"Movimiento de caja"`), `summaryText` (ej. `"Ticket PC-000142 · $6.70"`), callback `onAuthorized(authorizedByUserId: string)`.
- **Regla de seguridad:** Nunca cambia `ActiveUserDto`; el `authorizedByUserId` se envía únicamente en la mutación que invocó el diálogo y se descarta al cerrar.

### 3.6 `PersonalizacionTab` (Dentro de `Ajustes`, Solo Dueño)
- **Componentes `shadcn/ui`:** `Card`, `FieldGroup`, `Field`, `FieldLabel`, `ToggleGroup`, `InputGroup`, `Switch`, `Alert`, `Button`, `Separator`.
- **Bloque A — Identidad de Tienda (Sincronizado vía `store_settings`):**
  - Grilla de 6 muestras de color predefinidas (`neutral`, `cobalt`, `teal`, `indigo`, `plum`, `charcoal-warm`) con indicador de selección y contraste AA garantizado en modo claro y oscuro.
  - Opción `Personalizado`: selector nativo de color + campo `Input` en `font-mono` (`#RRGGBB`).
  - Validador WCAG pasivo: calcula contraste de `--primary` contra `--primary-foreground` (`#FFFFFF` o `#111315`) y contra `--card`; si `< 4.5:1`, despliega `Alert` `warning` (*"Este color tiene bajo contraste en mostrador (X.X:1). Se recomienda un tono más oscuro/claro."*).
- **Bloque B — Ergonomía de Este Dispositivo (Local en `devices` + `localStorage`):**
  - `ToggleGroup` `Modo de apariencia`: `Claro` | `Oscuro` | `Sistema`.
  - `Switch` `Reducir animaciones`: desactiva transiciones de escala/desplazamiento en este terminal.
- **Acciones:** `Restablecer tema plano neutro` (`Button` `outline`) y `Guardar Personalización` (`Button` `default`). Los cambios se aplican en vivo sobre la app actual y se revierten si el usuario abandona sin guardar.

---

## 4. Escenarios de Aceptación BDD

```gherkin
Característica: Acceso offline por PIN, barra de estado y personalización

  Escenario: Cambio de turno offline en menos de 2 segundos
    Dado que el dispositivo "Caja PC" está vinculado y no tiene conexión a internet
    Y existen los usuarios locales "Kevin Bonilla" (owner) y "Ana" (cashier)
    Cuando selecciono "Ana" e ingreso su PIN válido de 4 dígitos
    Entonces la aplicación abre la pantalla "Caja" con rol "cashier"
    Y el menú lateral oculta "Dashboard", "Compras" y "Ajustes"

  Escenario: Bloqueo temporal tras 5 intentos fallidos de PIN
    Dado que estoy en la pantalla de bloqueo con el usuario "Kevin Bonilla" seleccionado
    Cuando ingreso un PIN incorrecto 5 veces consecutivas
    Entonces el campo InputOTP se deshabilita durante 30 segundos
    Y se muestra una alerta con cuenta regresiva en segundos antes de reintentar

  Escenario: Escalación por PIN de Dueño de uso único no eleva la sesión del Cajero
    Dado que el usuario activo es "Ana" con rol "cashier"
    Cuando autorizo "Abrir gaveta sin venta" ingresando el PIN válido de "Kevin Bonilla"
    Entonces el evento registra authorized_by_user_id igual al ID de "Kevin Bonilla"
    Y el usuario activo en la barra superior continúa siendo "Ana" (cashier)

  Escenario: Personalización separa color primario de tienda y modo oscuro local
    Dado que "Kevin Bonilla" guarda el color primario "teal" y el modo "dark" en "Caja PC"
    Cuando "Tablet Mostrador" sincroniza con Supabase
    Entonces "Tablet Mostrador" aplica el color primario "teal"
    Y conserva su propio modo de apariencia local ("light") sin sobrescribirlo

  Escenario: Error de sincronización por pausa de Supabase no bloquea la operación
    Dado que Supabase devuelve error de proyecto pausado tras 7 días de inactividad
    Cuando se refresca el estado de la barra superior
    Entonces el indicador de sincronización cambia a "Error de sincronización"
    Y el Popover explica la pausa de Supabase permitiendo seguir vendiendo offline
```
