import type { UnitSystem } from '../types/cad';

export const MM_PER_INCH = 25.4;

export const UNIT_MM_FACTOR: Record<UnitSystem, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: MM_PER_INCH,
};

export const UNIT_OPTIONS: UnitSystem[] = ['mm', 'cm', 'm', 'in'];

export const UNIT_LABELS: Record<UnitSystem, string> = {
  mm: 'Millimeters (mm)',
  cm: 'Centimeters (cm)',
  m: 'Meters (m)',
  in: 'Inches (in)',
};

export function mmToDisplay(valueMm: number, units: UnitSystem): number {
  return valueMm / UNIT_MM_FACTOR[units];
}

export function displayToMm(valueDisplay: number, units: UnitSystem): number {
  return valueDisplay * UNIT_MM_FACTOR[units];
}

export function formatLength(valueMm: number, units: UnitSystem, decimals?: number): string {
  const converted = mmToDisplay(valueMm, units);
  const d = decimals ?? (units === 'm' ? 4 : units === 'in' ? 3 : 2);
  return `${converted.toFixed(d)} ${units}`;
}

export function formatArea(areaMm2: number, units: UnitSystem): string {
  const f = UNIT_MM_FACTOR[units];
  const converted = areaMm2 / (f * f);
  const d = units === 'm' ? 5 : units === 'in' ? 3 : units === 'cm' ? 2 : 1;
  return `${converted.toFixed(d)} ${units}²`;
}

export function formatVolume(volMm3: number, units: UnitSystem): string {
  const absVol = Math.abs(volMm3);
  if (units === 'mm') {
    if (absVol >= 1000) {
      return `${(absVol / 1000).toFixed(2)} cm³`;
    }
    return `${absVol.toFixed(1)} mm³`;
  }
  const f = UNIT_MM_FACTOR[units];
  const converted = absVol / (f * f * f);
  const d = units === 'm' ? 6 : 3;
  return `${converted.toFixed(d)} ${units}³`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function roundTo(n: number, decimals = 3): number {
  const p = Math.pow(10, decimals);
  return Math.round(n * p) / p;
}

export function formatRelativeDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
