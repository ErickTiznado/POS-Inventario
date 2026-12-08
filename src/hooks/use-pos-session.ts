import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type {
  ActiveUserDto,
  AppRouteKey,
  BootstrapStateDto,
  LinkDevicePayload,
  PersonalizationConfigDto,
  TopBarStatusDto,
} from '@/domain/spec01';
import {
  applyThemeSnapshotToDocument,
  DEFAULT_THEME_SNAPSHOT,
  persistThemeSnapshot,
  readStoredThemeSnapshot,
} from '@/domain/theme';
import {
  getBootstrapState,
  getTopBarStatus,
  linkDeviceWithSupabase,
  printTestTicket,
  saveDeviceErgonomics,
  saveStorePersonalization,
  triggerManualSync,
} from '@/services/spec01-client';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function usePosSession() {
  const [bootstrap, setBootstrap] = useState<BootstrapStateDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeUser, setActiveUser] = useState<ActiveUserDto | null>(null);
  const [activeRoute, setActiveRoute] = useState<AppRouteKey>('caja');
  const [isSyncing, setIsSyncing] = useState(false);

  const applyPersonalizationLive = useCallback((config: PersonalizationConfigDto) => {
    applyThemeSnapshotToDocument(config, getSystemPrefersDark());
  }, []);

  useEffect(() => {
    applyThemeSnapshotToDocument(readStoredThemeSnapshot(), getSystemPrefersDark());

    let isMounted = true;
    getBootstrapState()
      .then((state) => {
        if (!isMounted) {
          return;
        }
        setBootstrap(state);
        persistThemeSnapshot(state.personalization);
        applyPersonalizationLive(state.personalization);
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Error al iniciar la aplicación';
        toast.error(message);
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [applyPersonalizationLive]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        setActiveUser(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLoginSuccess = useCallback((user: ActiveUserDto) => {
    setActiveUser(user);
    setActiveRoute('caja');
  }, []);

  const handleLockSession = useCallback(() => {
    setActiveUser(null);
  }, []);

  const handleLinkDevice = useCallback(
    async (payload: LinkDevicePayload) => {
      const state = await linkDeviceWithSupabase(payload);
      setBootstrap(state);
      persistThemeSnapshot(state.personalization);
      applyPersonalizationLive(state.personalization);
      toast.success('Dispositivo vinculado correctamente.');
    },
    [applyPersonalizationLive]
  );

  const handleManualSync = useCallback(async () => {
    setIsSyncing(true);
    try {
      const updatedTopBar: TopBarStatusDto = await triggerManualSync();
      setBootstrap((prev) => (prev ? { ...prev, topBarStatus: updatedTopBar } : prev));
      toast.success('Sincronización completada.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'No se pudo sincronizar';
      toast.error(message);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const handlePrintTestTicket = useCallback(async () => {
    try {
      const message = await printTestTicket();
      toast.success(message);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al imprimir ticket de prueba';
      toast.error(message);
    }
  }, []);

  const handleSavePersonalization = useCallback(
    async (nextConfig: PersonalizationConfigDto) => {
      await saveStorePersonalization({
        primaryPreset: nextConfig.primaryPreset,
        primaryCustomHex: nextConfig.primaryCustomHex,
      });
      const updated = await saveDeviceErgonomics({
        themeMode: nextConfig.themeMode,
        reduceMotion: nextConfig.reduceMotion,
      });
      const updatedTopBar = await getTopBarStatus();
      setBootstrap((prev) =>
        prev
          ? { ...prev, personalization: updated, topBarStatus: updatedTopBar }
          : prev
      );
      persistThemeSnapshot(updated);
      applyPersonalizationLive(updated);
      toast.success('Personalización guardada.');
    },
    [applyPersonalizationLive]
  );

  const handleResetPersonalization = useCallback(async () => {
    await handleSavePersonalization(DEFAULT_THEME_SNAPSHOT);
  }, [handleSavePersonalization]);

  const updateTopBarStatus = useCallback((nextTopBarStatus: TopBarStatusDto) => {
    setBootstrap((prev) =>
      prev ? { ...prev, topBarStatus: nextTopBarStatus } : prev
    );
  }, []);

  return {
    bootstrap,
    isLoading,
    activeUser,
    activeRoute,
    isSyncing,
    setActiveRoute,
    handleLoginSuccess,
    handleLockSession,
    handleLinkDevice,
    handleManualSync,
    handlePrintTestTicket,
    handleSavePersonalization,
    handleResetPersonalization,
    applyPersonalizationLive,
    updateTopBarStatus,
  };
}
