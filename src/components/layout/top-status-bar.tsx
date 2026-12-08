import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Lock,
  Printer,
  RefreshCw,
  UserRoundCheck,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import type {
  ActiveUserDto,
  AppRouteKey,
  InputModality,
  TopBarStatusDto,
} from '@/domain/spec01';

interface TopStatusBarProps {
  readonly status: TopBarStatusDto;
  readonly activeUser: ActiveUserDto;
  readonly modality: InputModality;
  readonly isSyncing: boolean;
  readonly onNavigate: (route: AppRouteKey) => void;
  readonly onManualSync: () => Promise<void>;
  readonly onPrintTestTicket: () => Promise<void>;
  readonly onLockSession: () => void;
}

export function TopStatusBar({
  status,
  activeUser,
  modality,
  isSyncing,
  onNavigate,
  onManualSync,
  onPrintTestTicket,
  onLockSession,
}: TopStatusBarProps) {
  const cashLabel =
    status.cashSession.status === 'open'
      ? 'Caja Abierta'
      : status.cashSession.status === 'merged_pending_review'
        ? 'Caja Abierta · Revisar fusión'
        : 'Caja Cerrada';

  const cashVariant =
    status.cashSession.status === 'open'
      ? 'default'
      : status.cashSession.status === 'merged_pending_review'
        ? 'destructive'
        : 'secondary';

  const syncLabel = isSyncing
    ? 'Sincronizando'
    : status.sync.state === 'error'
      ? 'Error de sincronización'
      : status.sync.state === 'offline_pending'
        ? `Offline · ${status.sync.pendingCount} pendientes`
        : 'Sincronizado';

  return (
    <header
      className={`flex shrink-0 items-center justify-between gap-2 border-b bg-card px-3 ${
        modality === 'touch' ? 'h-12' : 'h-11'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="truncate text-sm font-semibold tracking-tight text-foreground">
          {status.storeName}
        </span>
        <Separator orientation="vertical" className="h-4" />
        <button
          type="button"
          onClick={() => onNavigate('cierres')}
          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Badge variant={cashVariant}>{cashLabel}</Badge>
        </button>
      </div>

      <div className="flex items-center gap-1">
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs">
              {isSyncing ? (
                <Spinner className="size-3.5" />
              ) : status.sync.state === 'error' ? (
                <AlertTriangle className="size-3.5 text-destructive" aria-hidden="true" />
              ) : status.sync.state === 'offline_pending' ? (
                <CloudOff className="size-3.5 text-muted-foreground" aria-hidden="true" />
              ) : (
                <Cloud className="size-3.5 text-primary" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{syncLabel}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Estado de sincronización</span>
                <Badge variant={status.sync.state === 'error' ? 'destructive' : 'secondary'}>
                  {syncLabel}
                </Badge>
              </div>

              {status.sync.state === 'error' ? (
                <Alert variant="destructive">
                  <AlertTitle>Sincronización detenida</AlertTitle>
                  <AlertDescription>
                    {status.sync.errorReason === 'supabase_paused'
                      ? 'El proyecto de Supabase puede estar pausado tras 7 días sin actividad. Tus ventas siguen guardándose localmente.'
                      : (status.sync.errorDetail ??
                        'Ocurrió un error al sincronizar. Tus datos siguen seguros localmente.')}
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-col gap-1.5">
                {status.sync.devices.map((device) => (
                  <div
                    key={device.deviceId}
                    className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono">
                        {device.codePrefix}
                      </Badge>
                      <span className="font-medium">{device.name}</span>
                    </div>
                    <span className="text-muted-foreground tabular-nums">
                      {device.pendingCount} pend.
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void onManualSync()}
                  disabled={isSyncing}
                  className="flex-1"
                >
                  <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
                  Sincronizar ahora
                </Button>
                {activeUser.role === 'owner' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onNavigate('ajustes')}
                  >
                    Ajustes
                  </Button>
                ) : null}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs">
              <Printer className="size-3.5" aria-hidden="true" />
              <span className="hidden md:inline">{status.printer.label}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Impresora</span>
                <Badge variant={status.printer.status === 'ready' ? 'default' : 'secondary'}>
                  {status.printer.label}
                </Badge>
              </div>
              {status.printer.lastError ? (
                <Alert variant="destructive">
                  <AlertDescription>{status.printer.lastError}</AlertDescription>
                </Alert>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void onPrintTestTicket()}
              >
                Imprimir ticket de prueba
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="gap-2 pl-1.5 pr-2">
              <Avatar className="size-6">
                <AvatarFallback className="text-[11px] font-semibold">
                  {activeUser.initials}
                </AvatarFallback>
              </Avatar>
              <span className="hidden max-w-28 truncate text-xs font-medium sm:inline">
                {activeUser.name}
              </span>
              <Badge
                variant={activeUser.role === 'owner' ? 'default' : 'secondary'}
                className="text-[10px]"
              >
                {activeUser.role === 'owner' ? 'Dueño' : 'Cajero'}
              </Badge>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="flex flex-col">
              <span>{activeUser.name}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {activeUser.role === 'owner' ? 'Rol: Dueño' : 'Rol: Cajero'}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onLockSession}>
              <UserRoundCheck className="mr-2 size-4" aria-hidden="true" />
              Cambiar usuario (PIN)
              <DropdownMenuShortcut>Ctrl+L</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onLockSession}>
              <Lock className="mr-2 size-4" aria-hidden="true" />
              Bloquear pantalla
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
