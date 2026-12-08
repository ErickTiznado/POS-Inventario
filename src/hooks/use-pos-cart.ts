import { useCallback, useMemo, useState } from 'react';
import {
  UNIT_X10K,
  type CartLineState,
  type PosPresentationDto,
  type PosProductDto,
} from '@/domain/spec02';

function computeIsStockInsufficient(
  theoreticalStockX10k: number | null,
  lineQuantity: number,
  unitsPerPresentationX10k: number
): boolean {
  if (theoreticalStockX10k === null) {
    return false;
  }
  return theoreticalStockX10k - lineQuantity * unitsPerPresentationX10k < 0;
}

export function usePosCart() {
  const [lines, setLines] = useState<readonly CartLineState[]>([]);
  const [pausedLines, setPausedLines] = useState<readonly CartLineState[] | null>(null);

  const addProduct = useCallback(
    (product: PosProductDto, matchedPresentationId?: string | null) => {
      const presentation: PosPresentationDto | null = matchedPresentationId
        ? (product.presentations.find((p) => p.id === matchedPresentationId) ?? null)
        : null;

      const unitPriceCents = presentation
        ? presentation.salePriceCents
        : product.salePriceCents;

      if (unitPriceCents === null) {
        return { added: false as const, reason: 'missing_price' as const };
      }

      const unitsPerPresentationX10k = presentation
        ? presentation.unitsQuantityX10k
        : UNIT_X10K;
      const now = Date.now();

      setLines((prev) => {
        const existingIndex = prev.findIndex(
          (line) =>
            !line.isManualItem &&
            !line.isManualPrice &&
            line.productId === product.id &&
            line.presentationId === (presentation?.id ?? null)
        );

        const target = existingIndex >= 0 ? prev[existingIndex] : undefined;
        if (target) {
          const nextQty = target.lineQuantity + 1;
          const updated: CartLineState = {
            ...target,
            lineQuantity: nextQty,
            lineTotalCents: nextQty * target.unitPriceCents,
            isStockInsufficient: computeIsStockInsufficient(
              target.theoreticalStockX10k,
              nextQty,
              target.unitsPerPresentationX10k
            ),
            justScannedAt: now,
          };
          return prev.map((item, idx) => (idx === existingIndex ? updated : item));
        }

        const newLine: CartLineState = {
          lineKey: `${product.id}-${presentation?.id ?? 'unit'}-${now}`,
          productId: product.id,
          internalCode: product.internalCode,
          productName: product.name,
          presentationId: presentation?.id ?? null,
          presentationName: presentation?.name ?? null,
          unitsPerPresentationX10k,
          lineQuantity: 1,
          unitPriceCents,
          lineTotalCents: unitPriceCents,
          theoreticalStockX10k: product.currentStockX10k,
          isStockInsufficient: computeIsStockInsufficient(
            product.currentStockX10k,
            1,
            unitsPerPresentationX10k
          ),
          isManualPrice: false,
          isManualItem: false,
          manualUnitCostMicroUsd: null,
          authorizedByUserId: null,
          justScannedAt: now,
          availablePresentations: product.presentations,
          baseUnitPriceCents: product.salePriceCents,
        };
        return [...prev, newLine];
      });

      return { added: true as const };
    },
    []
  );

  const updateLineQuantity = useCallback((lineKey: string, delta: number) => {
    setLines((prev) =>
      prev
        .map((line) => {
          if (line.lineKey !== lineKey) {
            return line;
          }
          const nextQty = line.lineQuantity + delta;
          if (nextQty <= 0) {
            return null;
          }
          return {
            ...line,
            lineQuantity: nextQty,
            lineTotalCents: nextQty * line.unitPriceCents,
            isStockInsufficient: computeIsStockInsufficient(
              line.theoreticalStockX10k,
              nextQty,
              line.unitsPerPresentationX10k
            ),
          };
        })
        .filter((line): line is CartLineState => line !== null)
    );
  }, []);

  const changeLinePresentation = useCallback(
    (lineKey: string, presentationId: string | null) => {
      setLines((prev) =>
        prev.map((line) => {
          if (line.lineKey !== lineKey) {
            return line;
          }
          const presentation = presentationId
            ? (line.availablePresentations.find((p) => p.id === presentationId) ?? null)
            : null;
          const nextPriceCents = presentation
            ? presentation.salePriceCents
            : (line.baseUnitPriceCents ?? line.unitPriceCents);
          const nextUnitsX10k = presentation ? presentation.unitsQuantityX10k : UNIT_X10K;
          return {
            ...line,
            presentationId: presentation?.id ?? null,
            presentationName: presentation?.name ?? null,
            unitsPerPresentationX10k: nextUnitsX10k,
            unitPriceCents: nextPriceCents,
            lineTotalCents: line.lineQuantity * nextPriceCents,
            isManualPrice: false,
            isStockInsufficient: computeIsStockInsufficient(
              line.theoreticalStockX10k,
              line.lineQuantity,
              nextUnitsX10k
            ),
          };
        })
      );
    },
    []
  );

  const setManualPrice = useCallback(
    (lineKey: string, newUnitPriceCents: number, authorizedByUserId: string | null) => {
      setLines((prev) =>
        prev.map((line) => {
          if (line.lineKey !== lineKey) {
            return line;
          }
          return {
            ...line,
            unitPriceCents: newUnitPriceCents,
            lineTotalCents: line.lineQuantity * newUnitPriceCents,
            isManualPrice: true,
            authorizedByUserId,
          };
        })
      );
    },
    []
  );

  const addManualItem = useCallback(
    (params: {
      productName: string;
      unitPriceCents: number;
      quantity: number;
      estimatedUnitCostMicroUsd: number | null;
      authorizedByUserId: string | null;
    }) => {
      const now = Date.now();
      const newLine: CartLineState = {
        lineKey: `manual-${now}`,
        productId: null,
        internalCode: null,
        productName: params.productName,
        presentationId: null,
        presentationName: null,
        unitsPerPresentationX10k: UNIT_X10K,
        lineQuantity: params.quantity,
        unitPriceCents: params.unitPriceCents,
        lineTotalCents: params.quantity * params.unitPriceCents,
        theoreticalStockX10k: null,
        isStockInsufficient: false,
        isManualPrice: false,
        isManualItem: true,
        manualUnitCostMicroUsd: params.estimatedUnitCostMicroUsd,
        authorizedByUserId: params.authorizedByUserId,
        justScannedAt: now,
        availablePresentations: [],
        baseUnitPriceCents: null,
      };
      setLines((prev) => [...prev, newLine]);
    },
    []
  );

  const clearCart = useCallback(() => {
    setLines([]);
  }, []);

  const pauseCurrentTicket = useCallback(() => {
    if (lines.length === 0) {
      return;
    }
    setPausedLines(lines);
    setLines([]);
  }, [lines]);

  const resumePausedTicket = useCallback(() => {
    if (!pausedLines) {
      return;
    }
    setLines(pausedLines);
    setPausedLines(null);
  }, [pausedLines]);

  const totalCents = useMemo(
    () => lines.reduce((acc, line) => acc + line.lineTotalCents, 0),
    [lines]
  );

  const itemCount = useMemo(
    () => lines.reduce((acc, line) => acc + line.lineQuantity, 0),
    [lines]
  );

  const pausedTotalCents = useMemo(
    () => (pausedLines ? pausedLines.reduce((acc, line) => acc + line.lineTotalCents, 0) : 0),
    [pausedLines]
  );

  return {
    lines,
    pausedLines,
    totalCents,
    itemCount,
    pausedTotalCents,
    addProduct,
    updateLineQuantity,
    changeLinePresentation,
    setManualPrice,
    addManualItem,
    clearCart,
    pauseCurrentTicket,
    resumePausedTicket,
  };
}
