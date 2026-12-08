import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  ShoppingBag,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type {
  ActiveUserDto,
  AppRouteKey,
  InputModality,
  TopBarStatusDto,
} from '@/domain/spec01';
import { TopStatusBar } from '@/components/layout/top-status-bar';

const SIDEBAR_STORAGE_KEY = 'tb.desktop.sidebar.collapsed';

interface NavItem {
  readonly key: AppRouteKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: LucideIcon;
  readonly ownerOnly?: boolean;
  readonly requiresPhysicalCountAccess?: boolean;
}

const ALL_NAV_ITEMS: readonly NavItem[] = [
  { key: 'caja', label: 'Caja', shortLabel: 'Caja', icon: ShoppingCart },
  {
    key: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Inicio',
    icon: BarChart3,
    ownerOnly: true,
  },
  { key: 'inventario', label: 'Inventario', shortLabel: 'Stock', icon: Package },
  {
    key: 'compras',
    label: 'Compras',
    shortLabel: 'Compras',
    icon: ShoppingBag,
    ownerOnly: true,
  },
  { key: 'cierres', label: 'Cierres', shortLabel: 'Cierres', icon: ReceiptText },
  {
    key: 'conteo-fisico',
    label: 'Conteo Físico',
    shortLabel: 'Conteo',
    icon: ClipboardCheck,
    requiresPhysicalCountAccess: true,
  },
  {
    key: 'ajustes',
    label: 'Ajustes',
    shortLabel: 'Ajustes',
    icon: Settings,
    ownerOnly: true,
  },
];

interface AppShellProps {
  readonly activeUser: ActiveUserDto;
  readonly activeRoute: AppRouteKey;
  readonly topBarStatus: TopBarStatusDto;
  readonly modality: InputModality;
  readonly isCompactViewport: boolean;
  readonly isSyncing: boolean;
  readonly onNavigate: (route: AppRouteKey) => void;
  readonly onManualSync: () => Promise<void>;
  readonly onPrintTestTicket: () => Promise<void>;
  readonly onLockSession: () => void;
  readonly children: ReactNode;
}

export function AppShell({
  activeUser,
  activeRoute,
  topBarStatus,
  modality,
  isCompactViewport,
  isSyncing,
  onNavigate,
  onManualSync,
  onPrintTestTicket,
  onLockSession,
  children,
}: AppShellProps) {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') {
      return false;
    }
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  });
  const [isMoreSheetOpen, setIsMoreSheetOpen] = useState(false);

  const visibleItems = ALL_NAV_ITEMS.filter((item) => {
    if (item.ownerOnly && activeUser.role !== 'owner') {
      return false;
    }
    if (item.requiresPhysicalCountAccess && !activeUser.canAccessPhysicalCount) {
      return false;
    }
    return true;
  });

  const handleToggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      return next;
    });
  };

  const bottomPrimaryKeys: readonly AppRouteKey[] =
    activeUser.role === 'owner'
      ? ['caja', 'dashboard', 'inventario', 'cierres']
      : visibleItems.map((item) => item.key);

  const bottomPrimaryItems = visibleItems.filter((item) =>
    bottomPrimaryKeys.includes(item.key)
  );
  const moreSheetItems = visibleItems.filter(
    (item) => !bottomPrimaryKeys.includes(item.key)
  );

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <TopStatusBar
        status={topBarStatus}
        activeUser={activeUser}
        modality={modality}
        isSyncing={isSyncing}
        onNavigate={onNavigate}
        onManualSync={onManualSync}
        onPrintTestTicket={onPrintTestTicket}
        onLockSession={onLockSession}
      />

      <div className="flex min-h-0 flex-1">
        {!isCompactViewport && modality === 'pointer' ? (
          <aside
            aria-label="Navegación principal"
            className={`flex shrink-0 flex-col border-r bg-sidebar transition-[width] ${
              isCollapsed ? 'w-14' : 'w-56'
            }`}
          >
            <nav className="flex flex-1 flex-col gap-1 p-2">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.key;
                const button = (
                  <Button
                    key={item.key}
                    type="button"
                    variant={isActive ? 'secondary' : 'ghost'}
                    className={`w-full ${
                      isCollapsed ? 'justify-center px-0' : 'justify-start gap-2.5 px-3'
                    }`}
                    onClick={() => onNavigate(item.key)}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
                  </Button>
                );

                if (!isCollapsed) {
                  return button;
                }

                return (
                  <Tooltip key={item.key}>
                    <TooltipTrigger asChild>{button}</TooltipTrigger>
                    <TooltipContent side="right">{item.label}</TooltipContent>
                  </Tooltip>
                );
              })}
            </nav>

            <Separator />
            <div className="p-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={`w-full ${isCollapsed ? 'justify-center px-0' : 'justify-start gap-2'}`}
                onClick={handleToggleCollapse}
                aria-label={isCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
              >
                {isCollapsed ? (
                  <PanelLeftOpen className="size-4" aria-hidden="true" />
                ) : (
                  <>
                    <PanelLeftClose className="size-4" aria-hidden="true" />
                    <span>Colapsar</span>
                  </>
                )}
              </Button>
            </div>
          </aside>
        ) : null}

        {!isCompactViewport && modality === 'touch' ? (
          <aside
            aria-label="Navegación Tablet"
            className="flex w-16 shrink-0 flex-col items-center gap-1 border-r bg-sidebar py-2"
          >
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.key;
              return (
                <Button
                  key={item.key}
                  type="button"
                  variant={isActive ? 'secondary' : 'ghost'}
                  className="flex h-14 w-14 flex-col gap-1 px-1 py-1.5"
                  onClick={() => onNavigate(item.key)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span className="text-[10px] leading-none">{item.shortLabel}</span>
                </Button>
              );
            })}
          </aside>
        ) : null}

        <main className="min-w-0 flex-1 overflow-y-auto p-4 pb-20 md:p-6 md:pb-6">
          {children}
        </main>
      </div>

      {isCompactViewport ? (
        <nav
          aria-label="Navegación inferior"
          className="fixed inset-x-0 bottom-0 z-20 flex h-[60px] items-center justify-around border-t bg-card px-2"
        >
          {bottomPrimaryItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.key;
            return (
              <Button
                key={item.key}
                type="button"
                variant={isActive ? 'secondary' : 'ghost'}
                className="flex h-12 flex-1 flex-col gap-0.5 px-1"
                onClick={() => onNavigate(item.key)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="text-[11px] leading-none">{item.shortLabel}</span>
              </Button>
            );
          })}

          {moreSheetItems.length > 0 ? (
            <Sheet open={isMoreSheetOpen} onOpenChange={setIsMoreSheetOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="flex h-12 flex-1 flex-col gap-0.5 px-1"
                >
                  <Menu className="size-4" aria-hidden="true" />
                  <span className="text-[11px] leading-none">Más</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom">
                <SheetHeader>
                  <SheetTitle>Más módulos</SheetTitle>
                  <SheetDescription>Accede a los módulos administrativos.</SheetDescription>
                </SheetHeader>
                <div className="mt-2 flex flex-col gap-2 px-4 pb-6">
                  {moreSheetItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.key}
                        type="button"
                        variant={activeRoute === item.key ? 'secondary' : 'outline'}
                        className="h-12 justify-start gap-3"
                        onClick={() => {
                          onNavigate(item.key);
                          setIsMoreSheetOpen(false);
                        }}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </SheetContent>
            </Sheet>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
