import type { UnitSystem } from '../types/cad';

export const MM_PER_INCH = 25.4;

export function mmToDisplay(valueMm: number, units: UnitSystem): number {
  return units === 'in' ? valueMm / MM_PER_INCH : valueMm;
}

export function displayToMm(valueDisplay: number, units: UnitSystem): number {
  return units === 'in' ? valueDisplay * MM_PER_INCH : valueDisplay;
}

export function formatLength(valueMm: number, units: UnitSystem, decimals?: number): string {
  const converted = mmToDisplay(valueMm, units);
  const d = decimals ?? (units === 'in' ? 3 : 2);
  return `${converted.toFixed(d)} ${units}`;
}

export function formatArea(areaMm2: number, units: UnitSystem): string {
  if (units === 'in') {
    return `${(areaMm2 / (MM_PER_INCH * MM_PER_INCH)).toFixed(3)} in²`;
  }
  return `${areaMm2.toFixed(1)} mm²`;
}

export function formatVolume(volMm3: number, units: UnitSystem): string {
  const absVol = Math.abs(volMm3);
  if (units === 'in') {
    return `${(absVol / Math.pow(MM_PER_INCH, 3)).toFixed(3)} in³`;
  }
  if (absVol >= 1000) {
    return `${(absVol / 1000).toFixed(2)} cm³`;
  }
  return `${absVol.toFixed(1)} mm³`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
