export type PrimaryPresetKey =
  | 'neutral'
  | 'cobalt'
  | 'teal'
  | 'indigo'
  | 'plum'
  | 'charcoal-warm'
  | 'custom';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeSnapshot {
  readonly primaryPreset: PrimaryPresetKey;
  readonly primaryCustomHex: string | null;
  readonly themeMode: ThemeMode;
  readonly reduceMotion: boolean;
}

export interface PrimaryPresetOption {
  readonly key: Exclude<PrimaryPresetKey, 'custom'>;
  readonly label: string;
  readonly lightHex: string;
  readonly darkHex: string;
}

export const THEME_SNAPSHOT_STORAGE_KEY = 'tb.theme.snapshot';
export const WCAG_AA_MIN_CONTRAST = 4.5;

export const PRIMARY_PRESETS: readonly PrimaryPresetOption[] = [
  { key: 'neutral', label: 'Plano Neutro', lightHex: '#18181B', darkHex: '#F4F5F7' },
  { key: 'cobalt', label: 'Azul Cobalto', lightHex: '#1E40AF', darkHex: '#60A5FA' },
  { key: 'teal', label: 'Verde Petróleo', lightHex: '#0F766E', darkHex: '#2DD4BF' },
  { key: 'indigo', label: 'Índigo', lightHex: '#4338CA', darkHex: '#818CF8' },
  { key: 'plum', label: 'Ciruela Sobria', lightHex: '#7E22CE', darkHex: '#C084FC' },
  { key: 'charcoal-warm', label: 'Café Grafito', lightHex: '#44403C', darkHex: '#D6D3D1' },
];

export const DEFAULT_THEME_SNAPSHOT: ThemeSnapshot = {
  primaryPreset: 'neutral',
  primaryCustomHex: null,
  themeMode: 'light',
  reduceMotion: false,
};

const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function isValidHexColor(hexColor: string): boolean {
  return HEX_COLOR_PATTERN.test(hexColor);
}

function linearizeChannel(channelByte: number): number {
  const normalized = channelByte / 255;
  if (normalized <= 0.03928) {
    return normalized / 12.92;
  }
  return Math.pow((normalized + 0.055) / 1.055, 2.4);
}

export function computeRelativeLuminance(hexColor: string): number {
  if (!isValidHexColor(hexColor)) {
    throw new Error(`Invalid hex color: ${hexColor}`);
  }
  const red = linearizeChannel(parseInt(hexColor.slice(1, 3), 16));
  const green = linearizeChannel(parseInt(hexColor.slice(3, 5), 16));
  const blue = linearizeChannel(parseInt(hexColor.slice(5, 7), 16));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function computeContrastRatio(firstHex: string, secondHex: string): number {
  const lumA = computeRelativeLuminance(firstHex);
  const lumB = computeRelativeLuminance(secondHex);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function pickAccessibleForegroundHex(backgroundHex: string): '#FFFFFF' | '#111315' {
  const whiteContrast = computeContrastRatio(backgroundHex, '#FFFFFF');
  const darkContrast = computeContrastRatio(backgroundHex, '#111315');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#111315';
}

export function evaluateCustomPrimaryContrast(
  customHex: string,
  isDarkSurface: boolean
): {
  readonly foregroundHex: '#FFFFFF' | '#111315';
  readonly buttonContrast: number;
  readonly surfaceContrast: number;
  readonly hasLowContrastWarning: boolean;
} {
  const foregroundHex = pickAccessibleForegroundHex(customHex);
  const cardHex = isDarkSurface ? '#16191D' : '#FFFFFF';
  const buttonContrast = computeContrastRatio(customHex, foregroundHex);
  const surfaceContrast = computeContrastRatio(customHex, cardHex);
  const hasLowContrastWarning =
    buttonContrast < WCAG_AA_MIN_CONTRAST || surfaceContrast < WCAG_AA_MIN_CONTRAST;

  return {
    foregroundHex,
    buttonContrast,
    surfaceContrast,
    hasLowContrastWarning,
  };
}

export function applyThemeSnapshotToDocument(
  snapshot: ThemeSnapshot,
  prefersDarkSystem: boolean
): void {
  const root = document.documentElement;
  const isDark =
    snapshot.themeMode === 'dark' ||
    (snapshot.themeMode === 'system' && prefersDarkSystem);

  root.classList.toggle('dark', isDark);
  root.setAttribute('data-primary', snapshot.primaryPreset);

  if (snapshot.primaryPreset === 'custom' && snapshot.primaryCustomHex && isValidHexColor(snapshot.primaryCustomHex)) {
    const foreground = pickAccessibleForegroundHex(snapshot.primaryCustomHex);
    root.style.setProperty('--primary', snapshot.primaryCustomHex);
    root.style.setProperty('--primary-active', snapshot.primaryCustomHex);
    root.style.setProperty('--primary-foreground', foreground);
    root.style.setProperty('--ring', snapshot.primaryCustomHex);
    root.style.setProperty('--sidebar-primary', snapshot.primaryCustomHex);
    root.style.setProperty('--sidebar-primary-foreground', foreground);
    root.style.setProperty('--chart-1', snapshot.primaryCustomHex);
  } else {
    root.style.removeProperty('--primary');
    root.style.removeProperty('--primary-active');
    root.style.removeProperty('--primary-foreground');
    root.style.removeProperty('--ring');
    root.style.removeProperty('--sidebar-primary');
    root.style.removeProperty('--sidebar-primary-foreground');
    root.style.removeProperty('--chart-1');
  }

  if (snapshot.reduceMotion) {
    root.setAttribute('data-reduced-motion', 'true');
  } else {
    root.removeAttribute('data-reduced-motion');
  }
}

export function persistThemeSnapshot(snapshot: ThemeSnapshot): void {
  localStorage.setItem(THEME_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
}

export function readStoredThemeSnapshot(): ThemeSnapshot {
  const raw = localStorage.getItem(THEME_SNAPSHOT_STORAGE_KEY);
  if (!raw) {
    return DEFAULT_THEME_SNAPSHOT;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ThemeSnapshot>;
    return {
      primaryPreset: parsed.primaryPreset ?? DEFAULT_THEME_SNAPSHOT.primaryPreset,
      primaryCustomHex: parsed.primaryCustomHex ?? null,
      themeMode: parsed.themeMode ?? DEFAULT_THEME_SNAPSHOT.themeMode,
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return DEFAULT_THEME_SNAPSHOT;
  }
}
