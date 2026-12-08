import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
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
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { PersonalizationConfigDto } from '@/domain/spec01';
import {
  DEFAULT_THEME_SNAPSHOT,
  evaluateCustomPrimaryContrast,
  isValidHexColor,
  PRIMARY_PRESETS,
  type ThemeMode,
} from '@/domain/theme';

interface PersonalizacionTabProps {
  readonly savedConfig: PersonalizationConfigDto;
  readonly onPreview: (config: PersonalizationConfigDto) => void;
  readonly onSave: (config: PersonalizationConfigDto) => Promise<void>;
  readonly onReset: () => Promise<void>;
}

export function PersonalizacionTab({
  savedConfig,
  onPreview,
  onSave,
  onReset,
}: PersonalizacionTabProps) {
  const [draft, setDraft] = useState<PersonalizationConfigDto>(savedConfig);
  const [customHexInput, setCustomHexInput] = useState<string>(
    savedConfig.primaryCustomHex ?? '#1E40AF'
  );
  const [isSaving, setIsSaving] = useState(false);
  const latestSavedConfigRef = useRef(savedConfig);

  useEffect(() => {
    latestSavedConfigRef.current = savedConfig;
    setDraft(savedConfig);
    if (savedConfig.primaryCustomHex) {
      setCustomHexInput(savedConfig.primaryCustomHex);
    }
  }, [savedConfig]);

  useEffect(() => {
    return () => {
      onPreview(latestSavedConfigRef.current);
    };
  }, [onPreview]);

  const updateDraft = (nextDraft: PersonalizationConfigDto) => {
    setDraft(nextDraft);
    onPreview(nextDraft);
  };

  const isDarkSurface = draft.themeMode === 'dark';
  const contrastReport =
    draft.primaryPreset === 'custom' && isValidHexColor(customHexInput)
      ? evaluateCustomPrimaryContrast(customHexInput, isDarkSurface)
      : null;

  const handleSaveClick = async () => {
    setIsSaving(true);
    try {
      await onSave(draft);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetClick = async () => {
    setIsSaving(true);
    try {
      setDraft(DEFAULT_THEME_SNAPSHOT);
      await onReset();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Personalización</h1>
        <p className="text-sm text-muted-foreground">
          Configura la identidad visual compartida de la tienda y la ergonomía local de este
          dispositivo.
        </p>
      </div>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Identidad de Tienda (Sincronizado)</CardTitle>
          <CardDescription>
            El color primario se sincroniza entre la PC y la Tablet vía{' '}
            <code className="font-mono text-xs">store_settings</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {PRIMARY_PRESETS.map((preset) => {
              const isSelected = draft.primaryPreset === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() =>
                    updateDraft({
                      ...draft,
                      primaryPreset: preset.key,
                      primaryCustomHex: null,
                    })
                  }
                  className={`flex items-center justify-between rounded-md border px-3 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? 'border-primary bg-accent font-medium'
                      : 'border-border hover:bg-accent/50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="size-4 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: isDarkSurface ? preset.darkHex : preset.lightHex,
                      }}
                    />
                    <span>{preset.label}</span>
                  </span>
                  {isSelected ? <Check className="size-4 text-primary" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>

          <Separator />

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="custom-primary-hex">Color personalizado (#RRGGBB)</FieldLabel>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Selector de color primario"
                  value={isValidHexColor(customHexInput) ? customHexInput : '#1E40AF'}
                  onChange={(e) => {
                    const hex = e.target.value.toUpperCase();
                    setCustomHexInput(hex);
                    updateDraft({
                      ...draft,
                      primaryPreset: 'custom',
                      primaryCustomHex: hex,
                    });
                  }}
                  className="h-9 w-11 cursor-pointer rounded-md border bg-transparent p-0.5"
                />
                <Input
                  id="custom-primary-hex"
                  value={customHexInput}
                  onChange={(e) => {
                    const value = e.target.value.toUpperCase();
                    setCustomHexInput(value);
                    if (isValidHexColor(value)) {
                      updateDraft({
                        ...draft,
                        primaryPreset: 'custom',
                        primaryCustomHex: value,
                      });
                    }
                  }}
                  className="max-w-36 font-mono uppercase"
                  placeholder="#1E40AF"
                />
              </div>
              <FieldDescription>
                Se valida automáticamente el contraste WCAG AA (mínimo 4.5:1).
              </FieldDescription>
            </Field>
          </FieldGroup>

          {contrastReport?.hasLowContrastWarning ? (
            <Alert variant="destructive" role="alert">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertTitle>Bajo contraste en mostrador</AlertTitle>
              <AlertDescription>
                Este color tiene bajo contraste en mostrador (
                {Math.min(contrastReport.buttonContrast, contrastReport.surfaceContrast).toFixed(
                  1
                )}
                :1). Se recomienda un tono más oscuro/claro.
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Ergonomía de Este Dispositivo (Local)</CardTitle>
          <CardDescription>
            Estas preferencias se guardan únicamente en este terminal sin afectar otros
            dispositivos.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Modo de apariencia</span>
            <ToggleGroup
              type="single"
              value={draft.themeMode}
              onValueChange={(value) => {
                if (!value) {
                  return;
                }
                updateDraft({ ...draft, themeMode: value as ThemeMode });
              }}
              className="justify-start"
              aria-label="Modo de apariencia"
            >
              <ToggleGroupItem value="light" variant="outline" className="gap-1.5 px-3">
                <Sun className="size-4" aria-hidden="true" />
                Claro
              </ToggleGroupItem>
              <ToggleGroupItem value="dark" variant="outline" className="gap-1.5 px-3">
                <Moon className="size-4" aria-hidden="true" />
                Oscuro
              </ToggleGroupItem>
              <ToggleGroupItem value="system" variant="outline" className="gap-1.5 px-3">
                <Monitor className="size-4" aria-hidden="true" />
                Sistema
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <label htmlFor="reduce-motion-switch" className="text-sm font-medium">
                Reducir animaciones
              </label>
              <span className="text-xs text-muted-foreground">
                Desactiva transiciones de escala y desplazamiento en este terminal.
              </span>
            </div>
            <Switch
              id="reduce-motion-switch"
              checked={draft.reduceMotion}
              onCheckedChange={(checked) => updateDraft({ ...draft, reduceMotion: checked })}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={isSaving}
          onClick={() => void handleResetClick()}
        >
          <RotateCcw className="mr-2 size-4" aria-hidden="true" />
          Restablecer tema plano neutro
        </Button>
        <Button type="button" disabled={isSaving} onClick={() => void handleSaveClick()}>
          Guardar Personalización
        </Button>
      </div>
    </div>
  );
}
