import { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck, UserRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ActiveUserDto, InputModality } from '@/domain/spec01';
import { verifyUserPin } from '@/services/spec01-client';

interface PinLockScreenProps {
  readonly storeName: string;
  readonly users: readonly ActiveUserDto[];
  readonly modality: InputModality;
  readonly onAuthenticated: (user: ActiveUserDto) => void;
}

const TOUCH_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function PinLockScreen({
  storeName,
  users,
  modality,
  onAuthenticated,
}: PinLockScreenProps) {
  const [selectedUserId, setSelectedUserId] = useState<string>(() => users[0]?.id ?? '');
  const [pinValue, setPinValue] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    if (!selectedUserId && users[0]) {
      setSelectedUserId(users[0].id);
    }
  }, [selectedUserId, users]);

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
      if (!selectedUserId || candidatePin.length !== 4 || lockoutSeconds > 0 || isVerifying) {
        return;
      }
      setIsVerifying(true);
      setErrorMessage(null);
      try {
        const result = await verifyUserPin(selectedUserId, candidatePin);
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
    [isVerifying, lockoutSeconds, onAuthenticated, selectedUserId]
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
      <Card className="w-full max-w-md shadow-none">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex size-10 items-center justify-center rounded-md border bg-muted">
            <Lock className="size-5 text-foreground" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-semibold tracking-tight">
            {storeName}
          </CardTitle>
          <CardDescription>
            Selecciona tu usuario e ingresa tu PIN de 4 dígitos (acceso 100% offline).
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">Usuario</span>
            <ToggleGroup
              type="single"
              value={selectedUserId}
              onValueChange={(nextId) => {
                if (!nextId) {
                  return;
                }
                setSelectedUserId(nextId);
                setPinValue('');
                setErrorMessage(null);
              }}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              aria-label="Seleccionar usuario"
            >
              {users.map((user) => (
                <ToggleGroupItem
                  key={user.id}
                  value={user.id}
                  variant="outline"
                  className="flex h-auto items-center justify-between gap-2 px-3 py-2.5"
                >
                  <span className="flex items-center gap-2 truncate text-sm font-medium">
                    {user.role === 'owner' ? (
                      <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <UserRound className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{user.name}</span>
                  </span>
                  <Badge variant={user.role === 'owner' ? 'default' : 'secondary'}>
                    {user.role === 'owner' ? 'Dueño' : 'Cajero'}
                  </Badge>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex flex-col items-center gap-3">
            <span className="text-xs font-medium text-muted-foreground">PIN de acceso</span>
            <InputOTP
              maxLength={4}
              value={pinValue}
              onChange={handlePinChange}
              disabled={isLocked || isVerifying}
              inputMode={modality === 'touch' ? 'none' : 'numeric'}
              aria-label="PIN de 4 dígitos"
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
