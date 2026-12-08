import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { DeviceOnboardingScreen } from '@/components/auth/device-onboarding-screen';
import { OwnerPinEscalationDialog } from '@/components/auth/owner-pin-escalation-dialog';
import { PinLockScreen } from '@/components/auth/pin-lock-screen';
import { AppShell } from '@/components/layout/app-shell';
import { PersonalizacionTab } from '@/components/settings/personalizacion-tab';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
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

const ROUTE_META: Record<Exclude<AppRouteKey, 'ajustes'>, { title: string; spec: string }> = {
  caja: { title: 'Caja (Punto de Venta)', spec: 'Spec 02 — Próximo módulo' },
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
  } = usePosSession();

  const [isEscalationOpen, setIsEscalationOpen] = useState(false);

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
          users={bootstrap.users}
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
        {activeRoute === 'ajustes' && activeUser.role === 'owner' ? (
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
                  {ROUTE_META[activeRoute === 'ajustes' ? 'caja' : activeRoute].title}
                </CardTitle>
                <Badge variant="secondary">
                  {ROUTE_META[activeRoute === 'ajustes' ? 'caja' : activeRoute].spec}
                </Badge>
              </div>
              <CardDescription>
                Sesión activa: {activeUser.name} (
                {activeUser.role === 'owner' ? 'Dueño' : 'Cajero'}).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              {activeUser.role === 'cashier' ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEscalationOpen(true)}
                >
                  <ShieldAlert className="mr-2 size-4" aria-hidden="true" />
                  Probar escalación de Dueño
                </Button>
              ) : null}
            </CardContent>
          </Card>
        )}
      </AppShell>

      <OwnerPinEscalationDialog
        open={isEscalationOpen}
        onOpenChange={setIsEscalationOpen}
        reasonLabel="Abrir gaveta sin venta"
        summaryText="Autorización puntual de demostración"
        owners={ownerUsers}
        onAuthorized={(authorizedByUserId) => {
          toast.success(`Acción autorizada por Dueño (${authorizedByUserId.slice(0, 8)}…).`);
        }}
      />

      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
