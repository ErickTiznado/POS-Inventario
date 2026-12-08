import { invoke } from '@tauri-apps/api/core';
import type {
  ActiveUserDto,
  BootstrapStateDto,
  LinkDevicePayload,
  OwnerAuthorizationResultDto,
  PersonalizationConfigDto,
  SaveDeviceErgonomicsPayload,
  SaveStorePersonalizationPayload,
  TopBarStatusDto,
  VerifyPinResultDto,
} from '@/domain/spec01';
import {
  DEFAULT_THEME_SNAPSHOT,
  persistThemeSnapshot,
  readStoredThemeSnapshot,
} from '@/domain/theme';

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_SECONDS = 30;

interface MockUserRecord extends ActiveUserDto {
  readonly pin: string;
}

interface MockAttemptState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

const MOCK_USERS: readonly MockUserRecord[] = [
  {
    id: '01950000-0000-7000-8000-000000000001',
    name: 'Kevin Bonilla',
    initials: 'KB',
    role: 'owner',
    canAccessPhysicalCount: true,
    pin: '1234',
  },
  {
    id: '01950000-0000-7000-8000-000000000002',
    name: 'Ana',
    initials: 'AN',
    role: 'cashier',
    canAccessPhysicalCount: false,
    pin: '0000',
  },
];

const mockAttempts = new Map<string, MockAttemptState>();
let mockStoreName = 'Tiendas Bros';
let mockPendingCount = 0;
let mockLastSyncIso: string | null = new Date().toISOString();

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function toPublicUser(record: MockUserRecord): ActiveUserDto {
  return {
    id: record.id,
    name: record.name,
    initials: record.initials,
    role: record.role,
    canAccessPhysicalCount: record.canAccessPhysicalCount,
  };
}

function buildMockTopBarStatus(): TopBarStatusDto {
  return {
    storeName: mockStoreName,
    cashSession: {
      status: 'closed',
      sessionId: null,
      openedAtIso: null,
    },
    sync: {
      state: mockPendingCount > 0 ? 'offline_pending' : 'synced',
      pendingCount: mockPendingCount,
      errorReason: null,
      errorDetail: null,
      devices: [
        {
          deviceId: '01950000-0000-7000-8000-000000000010',
          name: 'Caja PC',
          codePrefix: 'PC',
          lastSyncAtIso: mockLastSyncIso,
          pendingCount: mockPendingCount,
        },
      ],
    },
    printer: {
      mode: 'unconfigured',
      status: 'offline',
      label: 'Sin impresora',
      lastError: null,
    },
  };
}

export function resetMockAuthState(): void {
  mockAttempts.clear();
  mockPendingCount = 0;
}

export async function getRuntimePlatform(): Promise<'windows' | 'android'> {
  if (isTauriRuntime()) {
    return invoke<'windows' | 'android'>('get_runtime_platform');
  }
  return 'windows';
}

export async function getBootstrapState(): Promise<BootstrapStateDto> {
  if (isTauriRuntime()) {
    return invoke<BootstrapStateDto>('get_bootstrap_state');
  }

  const stored = readStoredThemeSnapshot();
  return {
    isDeviceLinked: true,
    storeName: mockStoreName,
    personalization: {
      primaryPreset: stored.primaryPreset,
      primaryCustomHex: stored.primaryCustomHex,
      themeMode: stored.themeMode,
      reduceMotion: stored.reduceMotion,
    },
    users: MOCK_USERS.map(toPublicUser),
    topBarStatus: buildMockTopBarStatus(),
  };
}

export async function linkDeviceWithSupabase(
  payload: LinkDevicePayload
): Promise<BootstrapStateDto> {
  if (isTauriRuntime()) {
    return invoke<BootstrapStateDto>('link_device_with_supabase', { payload });
  }
  mockStoreName = 'Tiendas Bros';
  return getBootstrapState();
}

export async function verifyUserPin(
  userId: string,
  pin: string
): Promise<VerifyPinResultDto> {
  if (isTauriRuntime()) {
    return invoke<VerifyPinResultDto>('verify_user_pin', { userId, pin });
  }

  const now = Date.now();
  const attemptState = mockAttempts.get(userId) ?? {
    failedAttempts: 0,
    lockedUntilMs: null,
  };

  if (attemptState.lockedUntilMs && now < attemptState.lockedUntilMs) {
    const remaining = Math.max(1, Math.ceil((attemptState.lockedUntilMs - now) / 1000));
    return {
      ok: false,
      user: null,
      failedAttempts: MAX_PIN_ATTEMPTS,
      lockoutSeconds: remaining,
      errorMessage: `Demasiados intentos fallidos. Espera ${remaining} s para reintentar.`,
    };
  }

  if (attemptState.lockedUntilMs && now >= attemptState.lockedUntilMs) {
    attemptState.failedAttempts = 0;
    attemptState.lockedUntilMs = null;
  }

  const matched = MOCK_USERS.find((candidate) => candidate.id === userId);
  if (!matched) {
    return {
      ok: false,
      user: null,
      failedAttempts: 0,
      lockoutSeconds: 0,
      errorMessage: 'Usuario no encontrado o inactivo.',
    };
  }

  if (matched.pin !== pin) {
    attemptState.failedAttempts += 1;
    if (attemptState.failedAttempts >= MAX_PIN_ATTEMPTS) {
      attemptState.lockedUntilMs = now + PIN_LOCKOUT_SECONDS * 1000;
      mockAttempts.set(userId, attemptState);
      return {
        ok: false,
        user: null,
        failedAttempts: attemptState.failedAttempts,
        lockoutSeconds: PIN_LOCKOUT_SECONDS,
        errorMessage: `Demasiados intentos fallidos. Espera ${PIN_LOCKOUT_SECONDS} s para reintentar.`,
      };
    }

    mockAttempts.set(userId, attemptState);
    return {
      ok: false,
      user: null,
      failedAttempts: attemptState.failedAttempts,
      lockoutSeconds: 0,
      errorMessage: `PIN incorrecto (${attemptState.failedAttempts}/${MAX_PIN_ATTEMPTS} intentos).`,
    };
  }

  mockAttempts.delete(userId);
  return {
    ok: true,
    user: toPublicUser(matched),
    failedAttempts: 0,
    lockoutSeconds: 0,
    errorMessage: null,
  };
}

export async function authorizeOwnerPin(
  pin: string,
  ownerUserId?: string
): Promise<OwnerAuthorizationResultDto> {
  if (isTauriRuntime()) {
    return invoke<OwnerAuthorizationResultDto>('authorize_owner_pin', {
      ownerUserId: ownerUserId ?? null,
      pin,
    });
  }

  const owners = MOCK_USERS.filter(
    (candidate) =>
      candidate.role === 'owner' && (!ownerUserId || candidate.id === ownerUserId)
  );
  const matched = owners.find((owner) => owner.pin === pin);
  if (!matched) {
    return {
      ok: false,
      authorizedByUserId: null,
      authorizedByName: null,
      errorMessage: 'PIN de Dueño inválido.',
    };
  }

  return {
    ok: true,
    authorizedByUserId: matched.id,
    authorizedByName: matched.name,
    errorMessage: null,
  };
}

export async function getTopBarStatus(): Promise<TopBarStatusDto> {
  if (isTauriRuntime()) {
    return invoke<TopBarStatusDto>('get_top_bar_status');
  }
  return buildMockTopBarStatus();
}

export async function triggerManualSync(): Promise<TopBarStatusDto> {
  if (isTauriRuntime()) {
    return invoke<TopBarStatusDto>('trigger_manual_sync');
  }
  mockPendingCount = 0;
  mockLastSyncIso = new Date().toISOString();
  return buildMockTopBarStatus();
}

export async function saveStorePersonalization(
  payload: SaveStorePersonalizationPayload
): Promise<PersonalizationConfigDto> {
  if (isTauriRuntime()) {
    const updated = await invoke<PersonalizationConfigDto>('save_store_personalization', {
      payload,
    });
    persistThemeSnapshot(updated);
    return updated;
  }

  const current = readStoredThemeSnapshot();
  const updated: PersonalizationConfigDto = {
    primaryPreset: payload.primaryPreset,
    primaryCustomHex: payload.primaryCustomHex,
    themeMode: current.themeMode ?? DEFAULT_THEME_SNAPSHOT.themeMode,
    reduceMotion: current.reduceMotion ?? DEFAULT_THEME_SNAPSHOT.reduceMotion,
  };
  mockPendingCount += 1;
  persistThemeSnapshot(updated);
  return updated;
}

export async function saveDeviceErgonomics(
  payload: SaveDeviceErgonomicsPayload
): Promise<PersonalizationConfigDto> {
  if (isTauriRuntime()) {
    const updated = await invoke<PersonalizationConfigDto>('save_device_ergonomics', {
      payload,
    });
    persistThemeSnapshot(updated);
    return updated;
  }

  const current = readStoredThemeSnapshot();
  const updated: PersonalizationConfigDto = {
    primaryPreset: current.primaryPreset ?? DEFAULT_THEME_SNAPSHOT.primaryPreset,
    primaryCustomHex: current.primaryCustomHex ?? null,
    themeMode: payload.themeMode,
    reduceMotion: payload.reduceMotion,
  };
  persistThemeSnapshot(updated);
  return updated;
}

export async function printTestTicket(): Promise<string> {
  if (isTauriRuntime()) {
    return invoke<string>('print_test_ticket');
  }
  return 'Ticket de prueba enviado a la cola local de impresión.';
}
