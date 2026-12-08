import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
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
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ActiveUserDto, OwnerEscalationReason } from '@/domain/spec01';
import { authorizeOwnerPin } from '@/services/spec01-client';

interface OwnerPinEscalationDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly reasonLabel: OwnerEscalationReason;
  readonly summaryText: string;
  readonly owners: readonly ActiveUserDto[];
  readonly onAuthorized: (authorizedByUserId: string) => void;
}

export function OwnerPinEscalationDialog({
  open,
  onOpenChange,
  reasonLabel,
  summaryText,
  owners,
  onAuthorized,
}: OwnerPinEscalationDialogProps) {
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>(owners[0]?.id ?? '');
  const [pin, setPin] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setPin('');
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmitPin = async (candidatePin: string) => {
    if (candidatePin.length !== 4 || isVerifying) {
      return;
    }
    setIsVerifying(true);
    setErrorMessage(null);
    try {
      const targetOwnerId = owners.length > 1 ? selectedOwnerId : owners[0]?.id;
      const result = await authorizeOwnerPin(candidatePin, targetOwnerId);
      if (result.ok && result.authorizedByUserId) {
        const authorizedId = result.authorizedByUserId;
        setPin('');
        onOpenChange(false);
        onAuthorized(authorizedId);
        return;
      }
      setPin('');
      setErrorMessage(result.errorMessage ?? 'PIN de Dueño inválido.');
    } catch (err: unknown) {
      setPin('');
      setErrorMessage(err instanceof Error ? err.message : 'Error al autorizar.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="size-5 text-primary" aria-hidden="true" />
            Autorización de Dueño
          </DialogTitle>
          <DialogDescription>
            {reasonLabel} · {summaryText}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-2">
          {owners.length > 1 ? (
            <Select value={selectedOwnerId} onValueChange={setSelectedOwnerId}>
              <SelectTrigger aria-label="Seleccionar dueño">
                <SelectValue placeholder="Selecciona un dueño" />
              </SelectTrigger>
              <SelectContent>
                {owners.map((owner) => (
                  <SelectItem key={owner.id} value={owner.id}>
                    {owner.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Ingresa PIN de Dueño (uso único)
            </span>
            <InputOTP
              maxLength={4}
              value={pin}
              disabled={isVerifying}
              onChange={(nextValue) => {
                const digits = nextValue.replace(/\D/g, '').slice(0, 4);
                setPin(digits);
                if (digits.length === 4) {
                  void handleSubmitPin(digits);
                }
              }}
              aria-label="PIN de autorización de dueño"
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
              </InputOTPGroup>
            </InputOTP>
          </div>

          {errorMessage ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => handleClose(false)}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
