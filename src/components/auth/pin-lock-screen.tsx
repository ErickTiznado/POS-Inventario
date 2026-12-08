import { useCallback, useEffect, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import type { ActiveUserDto, InputModality } from '@/domain/spec01';
import { verifyUserPin } from '@/services/spec01-client';

interface PinLockScreenProps {
  readonly storeName: string;
  readonly modality: InputModality;
  readonly onAuthenticated: (user: ActiveUserDto) => void;
}

const TOUCH_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function PinLockScreen({
  storeName,
  modality,
  onAuthenticated,
}: PinLockScreenProps) {
  const [pinValue, setPinValue] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (lockoutSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const submitPin = useCallback(
    async (candidatePin: string) => {
      if (candidatePin.length !== 4 || lockoutSeconds > 0 || isVerifying) {
        return;
      }
      setIsVerifying(true);
      setErrorMessage(null);
      try {
        const result = await verifyUserPin(candidatePin);
        if (result.ok && result.user) {
          setPinValue('');
          onAuthenticated(result.user);
          return;
        }
        setPinValue('');
        setErrorMessage(result.errorMessage ?? 'PIN incorrecto.');
        if (result.lockoutSeconds > 0) {
          setLockoutSeconds(result.lockoutSeconds);
        }
      } catch (err: unknown) {
        setPinValue('');
        setErrorMessage(err instanceof Error ? err.message : 'Error al validar el PIN.');
      } finally {
        setIsVerifying(false);
      }
    },
    [isVerifying, lockoutSeconds, onAuthenticated]
  );

  const handlePinChange = (nextValue: string) => {
    const digitsOnly = nextValue.replace(/\D/g, '').slice(0, 4);
    setPinValue(digitsOnly);
    if (digitsOnly.length === 4) {
      void submitPin(digitsOnly);
    }
  };

  const handleTouchDigit = (digit: string) => {
    if (lockoutSeconds > 0 || isVerifying || pinValue.length >= 4) {
      return;
    }
    handlePinChange(`${pinValue}${digit}`);
  };

  const handleTouchBackspace = () => {
    if (lockoutSeconds > 0 || isVerifying || pinValue.length === 0) {
      return;
    }
    setPinValue(pinValue.slice(0, -1));
  };

  const isLocked = lockoutSeconds > 0;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-sm shadow-none">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex size-10 items-center justify-center rounded-md border bg-muted">
            <Lock className="size-5 text-foreground" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-semibold tracking-tight">
            {storeName}
          </CardTitle>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground">PIN de acceso</span>
            <InputOTP
              maxLength={4}
              value={pinValue}
              onChange={handlePinChange}
              disabled={isLocked || isVerifying}
              inputMode={modality === 'touch' ? 'none' : 'numeric'}
              aria-label="PIN de 4 dígitos"
              autoFocus
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
              </InputOTPGroup>
            </InputOTP>
          </div>

          {isLocked ? (
            <Alert variant="destructive" role="alert">
              <AlertTitle>Acceso bloqueado temporalmente</AlertTitle>
              <AlertDescription>
                Demasiados intentos fallidos. Espera{' '}
                <span className="font-mono font-semibold tabular-nums">{lockoutSeconds}</span>{' '}
                segundos antes de reintentar.
              </AlertDescription>
            </Alert>
          ) : errorMessage ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          ) : null}

          {modality === 'touch' ? (
            <div className="grid grid-cols-3 gap-2" aria-label="Teclado numérico táctil">
              {TOUCH_DIGITS.map((digit) => (
                <Button
                  key={digit}
                  type="button"
                  variant="outline"
                  className="h-14 text-lg font-semibold tabular-nums"
                  disabled={isLocked || isVerifying}
                  onClick={() => handleTouchDigit(digit)}
                >
                  {digit}
                </Button>
              ))}
              <div />
              <Button
                type="button"
                variant="outline"
                className="h-14 text-lg font-semibold tabular-nums"
                disabled={isLocked || isVerifying}
                onClick={() => handleTouchDigit('0')}
              >
                0
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-14"
                disabled={isLocked || isVerifying}
                onClick={handleTouchBackspace}
                aria-label="Borrar dígito"
              >
                <Delete className="size-5" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
