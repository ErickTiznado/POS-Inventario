import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CameraOff, ScanBarcode } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

interface CameraBarcodeScannerDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onDetected: (code: string) => void;
}

export function CameraBarcodeScannerDialog({
  open,
  onOpenChange,
  onDetected,
}: CameraBarcodeScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isContinuous, setIsContinuous] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }

    let stream: MediaStream | null = null;
    let rafId = 0;
    let isCancelled = false;

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Este dispositivo o navegador no expone cámara. Puedes ingresar el código manualmente abajo.'
        );
        return;
      }

      try {
        setCameraError(null);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (isCancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        const DetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;

        if (!DetectorCtor) {
          setCameraError(
            'Cámara activa, pero BarcodeDetector nativo no está disponible en este navegador. Usa el campo manual o la app Android.'
          );
          return;
        }

        const detector = new DetectorCtor({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
        });

        const scanFrame = async () => {
          if (isCancelled || !videoRef.current) {
            return;
          }
          try {
            const barcodes = await detector.detect(videoRef.current);
            const raw = barcodes[0]?.rawValue?.trim();
            if (raw) {
              onDetected(raw);
              if (!isContinuous) {
                onOpenChange(false);
                return;
              }
            }
          } catch {
            // Ignore transient frame decode errors
          }
          rafId = window.requestAnimationFrame(() => {
            void scanFrame();
          });
        };

        rafId = window.requestAnimationFrame(() => {
          void scanFrame();
        });
      } catch {
        setCameraError(
          'No se pudo acceder a la cámara. Verifica permisos o ingresa el código manualmente.'
        );
      }
    };

    void startCamera();

    return () => {
      isCancelled = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isContinuous, onDetected, onOpenChange, open]);

  const handleManualSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) {
      return;
    }
    onDetected(trimmed);
    setManualCode('');
    if (!isContinuous) {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-4" aria-hidden="true" />
            Escanear con cámara
          </DialogTitle>
          <DialogDescription>
            Apunta al código de barras del producto o cartón.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-md border bg-muted">
            <video
              ref={videoRef}
              playsInline
              muted
              className="size-full object-cover"
            />
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/90 p-4 text-center text-xs text-muted-foreground">
                <CameraOff className="size-6" aria-hidden="true" />
                <span>Vista de cámara no disponible</span>
              </div>
            ) : null}
          </div>

          {cameraError ? (
            <Alert>
              <AlertDescription className="text-xs">{cameraError}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex items-center justify-between rounded-md border px-3 py-2">
            <div className="flex flex-col">
              <label htmlFor="camera-continuous-switch" className="text-xs font-medium">
                Escaneo continuo
              </label>
              <span className="text-[11px] text-muted-foreground">
                Mantiene la cámara abierta entre productos (cooldown 1.2s).
              </span>
            </div>
            <Switch
              id="camera-continuous-switch"
              checked={isContinuous}
              onCheckedChange={setIsContinuous}
            />
          </div>

          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <Input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Simular / ingresar código de barras..."
              className="font-mono text-xs"
              aria-label="Código de barras manual"
            />
            <Button type="submit" size="sm" variant="secondary">
              <ScanBarcode className="mr-1.5 size-4" aria-hidden="true" />
              Escanear
            </Button>
          </form>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
