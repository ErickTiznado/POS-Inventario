import { useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { applyThemeSnapshotToDocument, readStoredThemeSnapshot } from '@/domain/theme';

export function App() {
  useEffect(() => {
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyThemeSnapshotToDocument(readStoredThemeSnapshot(), prefersDark);
  }, []);

  return (
    <TooltipProvider delayDuration={250}>
      <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <Card className="w-full max-w-md shadow-none">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>
                <h1 className="text-xl font-semibold tracking-tight">Tiendas Bros POS</h1>
              </CardTitle>
              <Badge variant="secondary">Base v0.1</Badge>
            </div>
            <CardDescription>
              Plataforma offline-first lista para construir los módulos SDD + BDD.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p>Stack activo: Tauri v2 · React · Tailwind v4 · shadcn/ui (Radix UI)</p>
          </CardContent>
        </Card>
      </main>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  );
}
