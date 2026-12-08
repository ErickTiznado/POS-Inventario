import type { PrimaryPresetKey, ThemeMode } from '@/domain/theme';

export type UserRole = 'owner' | 'cashier';
export type InputModality = 'pointer' | 'touch';

export type AppRouteKey =
  | 'caja'
  | 'dashboard'
  | 'inventario'
  | 'compras'
  | 'cierres'
  | 'conteo-fisico'
  | 'ajustes';

export interface ActiveUserDto {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly role: UserRole;
  readonly canAccessPhysicalCount: boolean;
}

export interface CashSessionBarDto {
  readonly status: 'open' | 'closed' | 'merged_pending_review';
  readonly sessionId: string | null;
  readonly openedAtIso: string | null;
}

export interface SyncDeviceStatusDto {
  readonly deviceId: string;
  readonly name: string;
  readonly codePrefix: string;
  readonly lastSyncAtIso: string | null;
  readonly pendingCount: number;
}

export interface SyncBarDto {
  readonly state: 'synced' | 'syncing' | 'offline_pending' | 'error';
  readonly pendingCount: number;
  readonly errorReason: 'supabase_paused' | 'auth_expired' | 'outbox_failed' | null;
  readonly errorDetail: string | null;
  readonly devices: readonly SyncDeviceStatusDto[];
}

export interface PrinterBarDto {
  readonly mode: 'usb_local' | 'lan_relay' | 'unconfigured';
  readonly status: 'ready' | 'offline' | 'error';
  readonly label: string;
  readonly lastError: string | null;
}

export interface TopBarStatusDto {
  readonly storeName: string;
  readonly cashSession: CashSessionBarDto;
  readonly sync: SyncBarDto;
  readonly printer: PrinterBarDto;
}

export interface PersonalizationConfigDto {
  readonly primaryPreset: PrimaryPresetKey;
  readonly primaryCustomHex: string | null;
  readonly themeMode: ThemeMode;
  readonly reduceMotion: boolean;
}

export interface BootstrapStateDto {
  readonly isDeviceLinked: boolean;
  readonly storeName: string;
  readonly personalization: PersonalizationConfigDto;
  readonly users: readonly ActiveUserDto[];
  readonly topBarStatus: TopBarStatusDto;
}

export interface VerifyPinResultDto {
  readonly ok: boolean;
  readonly user: ActiveUserDto | null;
  readonly failedAttempts: number;
  readonly lockoutSeconds: number;
  readonly errorMessage: string | null;
}

export interface OwnerAuthorizationResultDto {
  readonly ok: boolean;
  readonly authorizedByUserId: string | null;
  readonly authorizedByName: string | null;
  readonly errorMessage: string | null;
}

export interface LinkDevicePayload {
  readonly email: string;
  readonly password: string;
  readonly deviceName: string;
  readonly codePrefix: string;
}

export interface SaveStorePersonalizationPayload {
  readonly primaryPreset: PrimaryPresetKey;
  readonly primaryCustomHex: string | null;
}

export interface SaveDeviceErgonomicsPayload {
  readonly themeMode: ThemeMode;
  readonly reduceMotion: boolean;
}

export type OwnerEscalationReason =
  | 'Cambio de precio manual'
  | 'Producto manual'
  | 'Anular ticket'
  | 'Abrir gaveta sin venta'
  | 'Movimiento de caja';
