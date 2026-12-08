import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCentsUsd, formatStockX10k } from '@/domain/spec02';
import type { InventoryKpiSummaryDto } from '@/domain/spec03';

interface InventoryKpiStripProps {
  readonly summary: InventoryKpiSummaryDto;
  readonly isOwner: boolean;
}

export function InventoryKpiStrip({ summary, isOwner }: InventoryKpiStripProps) {
  return (
    <div
      className={`grid grid-cols-2 gap-3 ${
        isOwner ? 'lg:grid-cols-5' : 'lg:grid-cols-3'
      }`}
    >
      <Card className="shadow-none">
        <CardHeader className="pb-1 pt-3">
          <CardTitle className="text-xs font-medium text-muted-foreground">
            Productos activos
          </CardTitle>
        </CardHeader>
        <CardContent className="pb-3">
          <span className="font-mono text-xl font-bold tabular-nums">
            {summary.activeProductsCount}
          </span>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-1 pt-3">
          <CardTitle className="text-xs font-medium text-muted-foreground">
            Unidades en stock
          </CardTitle>
        </CardHeader>
        <CardContent className="pb-3">
          <span className="font-mono text-xl font-bold tabular-nums">
            {formatStockX10k(summary.totalUnitsX10k)}
          </span>
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-1 pt-3">
          <CardTitle className="text-xs font-medium text-muted-foreground">
            Bajo stock mínimo
          </CardTitle>
        </CardHeader>
        <CardContent className="pb-3">
          <span className="font-mono text-xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {summary.lowStockCount}
          </span>
        </CardContent>
      </Card>

      {isOwner && summary.inventoryValueCents !== null ? (
        <Card className="shadow-none">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Valor inventario
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-3">
            <span className="font-mono text-xl font-bold tabular-nums">
              {formatCentsUsd(summary.inventoryValueCents)}
            </span>
          </CardContent>
        </Card>
      ) : null}

      {isOwner && summary.potentialProfitCents !== null ? (
        <Card className="shadow-none">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Ganancia potencial
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-3">
            <span className="font-mono text-xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {formatCentsUsd(summary.potentialProfitCents)}
            </span>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
