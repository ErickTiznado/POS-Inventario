import { describe, expect, it, beforeEach } from 'vitest';
import {
  applyThemeSnapshotToDocument,
  computeContrastRatio,
  DEFAULT_THEME_SNAPSHOT,
  evaluateCustomPrimaryContrast,
  isValidHexColor,
  persistThemeSnapshot,
  PRIMARY_PRESETS,
  readStoredThemeSnapshot,
} from '@/domain/theme';
import {
  formatCurrencyUsd,
  formatPercentage,
  formatStockQuantity,
  formatUnitCostUsd,
} from '@/domain/format';

describe('BDD: Personalización de tema plano y contraste WCAG (Spec 01 / design.md §2)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-primary');
    document.documentElement.removeAttribute('data-reduced-motion');
    document.documentElement.removeAttribute('style');
  });

  it('Dado los 6 colores primarios predefinidos, Cuando se evalúa su contraste, Entonces todos cumplen WCAG AA >= 4.5:1', () => {
    for (const preset of PRIMARY_PRESETS) {
      const lightResult = evaluateCustomPrimaryContrast(preset.lightHex, false);
      const darkResult = evaluateCustomPrimaryContrast(preset.darkHex, true);
      expect(lightResult.buttonContrast).toBeGreaterThanOrEqual(4.5);
      expect(darkResult.buttonContrast).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('Dado un color personalizado claro (#38BDF8), Cuando se evalúa en modo claro, Entonces elige texto oscuro y advierte bajo contraste sobre tarjeta blanca', () => {
    const evaluation = evaluateCustomPrimaryContrast('#38BDF8', false);
    expect(evaluation.foregroundHex).toBe('#111315');
    expect(evaluation.hasLowContrastWarning).toBe(true);
    expect(computeContrastRatio('#FFFFFF', '#111315')).toBeGreaterThan(15);
  });

  it('Dado un formato hexadecimal inválido, Cuando se valida, Entonces se rechaza y lanza error al calcular luminancia', () => {
    expect(isValidHexColor('teal')).toBe(false);
    expect(isValidHexColor('#12345')).toBe(false);
    expect(isValidHexColor('#0F766E')).toBe(true);
    expect(() => computeContrastRatio('invalid', '#FFFFFF')).toThrow('Invalid hex color');
  });

  it('Dado una configuración con color primario custom y reduceMotion, Cuando se aplica y persiste, Entonces muta los tokens del documento y sobrevive recarga local', () => {
    const snapshot = {
      primaryPreset: 'custom' as const,
      primaryCustomHex: '#0F766E',
      themeMode: 'system' as const,
      reduceMotion: true,
    };

    applyThemeSnapshotToDocument(snapshot, true);
    persistThemeSnapshot(snapshot);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-primary')).toBe('custom');
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBe('true');
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe('#0F766E');
    expect(readStoredThemeSnapshot()).toEqual(snapshot);
  });

  it('Dado un snapshot predefinido después de custom, Cuando se restablece al tema plano neutro, Entonces limpia overrides inline y atributos', () => {
    applyThemeSnapshotToDocument(
      { primaryPreset: 'custom', primaryCustomHex: '#0F766E', themeMode: 'dark', reduceMotion: true },
      false
    );
    applyThemeSnapshotToDocument(DEFAULT_THEME_SNAPSHOT, false);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.getAttribute('data-primary')).toBe('neutral');
    expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--primary')).toBe('');
  });

  it('Dado localStorage vacío o corrupto, Cuando se lee el snapshot, Entonces retorna el tema plano neutro por defecto', () => {
    expect(readStoredThemeSnapshot()).toEqual(DEFAULT_THEME_SNAPSHOT);
    localStorage.setItem('tb.theme.snapshot', '{corrupt-json');
    expect(readStoredThemeSnapshot()).toEqual(DEFAULT_THEME_SNAPSHOT);
  });
});

describe('BDD: Formateo monetario USD y cantidades fraccionarias del Excel (specs/README)', () => {
  it('Dado montos USD, costos unitarios y cantidades fraccionarias (#165), Cuando se formatean, Entonces cumplen la precisión especificada', () => {
    expect(formatCurrencyUsd(139.34)).toBe('$139.34');
    expect(formatCurrencyUsd(0.18)).toBe('$0.18');
    expect(formatUnitCostUsd(0.6273)).toBe('$0.6273');
    expect(formatUnitCostUsd(0.5)).toBe('$0.50');
    expect(formatPercentage(0.22767)).toBe('22.8%');
    expect(formatStockQuantity(44)).toBe('44');
    expect(formatStockQuantity(2.6667)).toBe('2.6667');
  });
});
