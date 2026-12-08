import { DeviceOnboardingScreen } from '@/components/auth/device-onboarding-screen';
import { PinLockScreen } from '@/components/auth/pin-lock-screen';
import { InventoryWorkspace } from '@/components/inventory/inventory-workspace';
import { AppShell } from '@/components/layout/app-shell';
import { PosWorkspace } from '@/components/pos/pos-workspace';
import { PersonalizacionTab } from '@/components/settings/personalizacion-tab';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Toaster } from '@/components/ui/sonner';
import { Spinner } from '@/components/ui/spinner';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { AppRouteKey } from '@/domain/spec01';
import { useInputModality } from '@/hooks/use-input-modality';
import { usePosSession } from '@/hooks/use-pos-session';

const PLACEHOLDER_ROUTE_META: Record<
  Exclude<AppRouteKey, 'caja' | 'ajustes'>,
  { title: string; spec: string }
> = {
  dashboard: { title: 'Dashboard Ejecutivo', spec: 'Spec 06 — Próximo módulo' },
  inventario: { title: 'Inventario y Catálogos', spec: 'Spec 03 — Próximo módulo' },
  compras: { title: 'Compras y Reposición', spec: 'Spec 04 — Próximo módulo' },
  cierres: { title: 'Cierres y Retiros', spec: 'Spec 05 — Próximo módulo' },
  'conteo-fisico': { title: 'Conteo Físico', spec: 'Spec 06 — Próximo módulo' },
};

export function App() {
  const { modality, isCompactViewport } = useInputModality();
  const {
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
  } = usePosSession();

  if (isLoading || !bootstrap) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" />
          <span>Cargando Tiendas Bros POS…</span>
        </div>
      </main>
    );
  }

  if (!bootstrap.isDeviceLinked) {
    return (
      <TooltipProvider delayDuration={250}>
        <DeviceOnboardingScreen onLinkDevice={handleLinkDevice} />
        <Toaster position="bottom-right" />
      </TooltipProvider>
    );
  }

  if (!activeUser) {
    return (
      <TooltipProvider delayDuration={250}>
        <PinLockScreen
          storeName={bootstrap.storeName}
          modality={modality}
          onAuthenticated={handleLoginSuccess}
        />
        <Toaster position="bottom-right" />
      </TooltipProvider>
    );
  }

  const ownerUsers = bootstrap.users.filter((user) => user.role === 'owner');

  return (
    <TooltipProvider delayDuration={250}>
      <AppShell
        activeUser={activeUser}
        activeRoute={activeRoute}
        topBarStatus={bootstrap.topBarStatus}
        modality={modality}
        isCompactViewport={isCompactViewport}
        isSyncing={isSyncing}
        onNavigate={setActiveRoute}
        onManualSync={handleManualSync}
        onPrintTestTicket={handlePrintTestTicket}
        onLockSession={handleLockSession}
      >
        {activeRoute === 'caja' ? (
          <PosWorkspace
            activeUser={activeUser}
            owners={ownerUsers}
            cashSession={bootstrap.topBarStatus.cashSession}
            modality={modality}
            onTopBarStatusChange={updateTopBarStatus}
          />
        ) : activeRoute === 'inventario' ? (
          <InventoryWorkspace activeUser={activeUser} />
        ) : activeRoute === 'ajustes' && activeUser.role === 'owner' ? (
          <PersonalizacionTab
            savedConfig={bootstrap.personalization}
            onPreview={applyPersonalizationLive}
            onSave={handleSavePersonalization}
            onReset={handleResetPersonalization}
          />
        ) : (
          <Card className="mx-auto max-w-2xl shadow-none">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>
                  {
                    PLACEHOLDER_ROUTE_META[
                      activeRoute === 'ajustes' ? 'dashboard' : activeRoute
                    ].title
                  }
                </CardTitle>
                <Badge variant="secondary">
                  {
                    PLACEHOLDER_ROUTE_META[
                      activeRoute === 'ajustes' ? 'dashboard' : activeRoute
                    ].spec
                  }
                </Badge>
              </div>
              <CardDescription>
                Sesión activa: {activeUser.name} (
                {activeUser.role === 'owner' ? 'Dueño' : 'Cajero'}).
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </AppShell>

      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
