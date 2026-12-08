import { useState, type FormEvent } from 'react';
import { WifiOff } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import type { LinkDevicePayload } from '@/domain/spec01';

interface DeviceOnboardingScreenProps {
  readonly onLinkDevice: (payload: LinkDevicePayload) => Promise<void>;
}

export function DeviceOnboardingScreen({ onLinkDevice }: DeviceOnboardingScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deviceName, setDeviceName] = useState('Caja PC');
  const [codePrefix, setCodePrefix] = useState('PC');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [progressValue, setProgressValue] = useState(0);

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isOffline || isSubmitting) {
      return;
    }
    setErrorMessage(null);
    setIsSubmitting(true);
    setProgressValue(35);
    try {
      await onLinkDevice({
        email: email.trim(),
        password,
        deviceName: deviceName.trim(),
        codePrefix: codePrefix.trim().toUpperCase(),
      });
      setProgressValue(100);
    } catch (err: unknown) {
      setProgressValue(0);
      setErrorMessage(err instanceof Error ? err.message : 'No se pudo vincular el dispositivo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <Card className="w-full max-w-md shadow-none">
        <CardHeader>
          <CardTitle className="text-xl font-semibold">Vincular Dispositivo</CardTitle>
          <CardDescription>
            Configuración única para enlazar esta terminal con Tiendas Bros.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {isOffline ? (
            <Alert variant="destructive">
              <WifiOff className="size-4" aria-hidden="true" />
              <AlertTitle>Sin conexión a internet</AlertTitle>
              <AlertDescription>
                Conecta este dispositivo a internet una sola vez para vincularlo con la tienda.
              </AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="onboarding-email">Correo de la tienda</FieldLabel>
                <Input
                  id="onboarding-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tienda@tiendasbros.com"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="onboarding-password">Contraseña</FieldLabel>
                <Input
                  id="onboarding-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="onboarding-device">Nombre del dispositivo</FieldLabel>
                <Input
                  id="onboarding-device"
                  required
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  placeholder="Caja PC"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="onboarding-prefix">Prefijo de tickets</FieldLabel>
                <Input
                  id="onboarding-prefix"
                  required
                  maxLength={4}
                  value={codePrefix}
                  onChange={(e) => setCodePrefix(e.target.value.toUpperCase())}
                  className="font-mono uppercase"
                  placeholder="PC"
                />
                <FieldDescription>2 a 4 letras mayúsculas (ej. PC, TB).</FieldDescription>
              </Field>
            </FieldGroup>

            {isSubmitting ? (
              <div className="flex flex-col gap-2">
                <Progress value={progressValue} />
                <p className="text-xs text-muted-foreground">
                  Descargando catálogo y usuarios iniciales…
                </p>
              </div>
            ) : null}

            {errorMessage ? (
              <Alert variant="destructive">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}

            <Button type="submit" disabled={isOffline || isSubmitting} className="w-full">
              {isSubmitting ? <Spinner className="mr-2" /> : null}
              Vincular dispositivo
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
