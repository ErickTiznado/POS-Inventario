import { useCallback, useEffect, useRef } from 'react';
import type { BarcodeScanEvent, BarcodeSource } from '@/domain/spec02';

interface UseBarcodeInputOptions {
  readonly enabled: boolean;
  readonly onScan: (event: BarcodeScanEvent) => void;
  readonly cameraCooldownMs?: number;
}

const HID_MAX_INTERVAL_MS = 50;
const HID_MIN_LENGTH = 4;

export function useBarcodeInput({
  enabled,
  onScan,
  cameraCooldownMs = 1200,
}: UseBarcodeInputOptions) {
  const onScanRef = useRef(onScan);
  const lastCameraCodeRef = useRef<{ code: string; atMs: number } | null>(null);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const emitScan = useCallback(
    (rawCode: string, source: BarcodeSource) => {
      const code = rawCode.trim();
      if (!code) {
        return;
      }
      const now = Date.now();
      if (source === 'camera') {
        const last = lastCameraCodeRef.current;
        if (last && last.code === code && now - last.atMs < cameraCooldownMs) {
          return;
        }
        lastCameraCodeRef.current = { code, atMs: now };
      }
      onScanRef.current({ code, source, scannedAtMs: now });
    },
    [cameraCooldownMs]
  );

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let buffer = '';
    let lastKeyTime = 0;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const now = Date.now();
      if (now - lastKeyTime > HID_MAX_INTERVAL_MS) {
        buffer = '';
      }
      lastKeyTime = now;

      if (event.key === 'Enter') {
        if (buffer.length >= HID_MIN_LENGTH) {
          event.preventDefault();
          const scanned = buffer;
          buffer = '';
          onScanRef.current({ code: scanned, source: 'hid', scannedAtMs: now });
        } else {
          buffer = '';
        }
        return;
      }

      if (event.key.length === 1) {
        buffer += event.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);

  return { emitScan };
}
