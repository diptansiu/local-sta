import type { Vec3 } from '../types/cad';

export const MAX_SANDBOX_COORD = 2000;

/**
 * Clamps a sandbox coordinate to prevent horizon-parallel rays from moving objects to infinity.
 */
export function clampSandboxCoord(value: number, limit = MAX_SANDBOX_COORD): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-limit, Math.min(limit, value));
}

/**
 * Snaps a scalar value to the nearest increment when step > 0.
 */
export function snapValue(value: number, step: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return value;
  return Math.round(value / step) * step;
}

/**
 * Computes the translation delta needed to move a single object or multi-object selection
 * so its bounding-box XZ center lands on targetPoint.x/z (snapped if enabled) and its
 * lowest Y point rests flush on targetPoint.y.
 */
export function computePlacementDelta(
  targetPoint: Vec3,
  boundsCenterXZ: { x: number; z: number },
  boundsMinY: number,
  snapEnabled: boolean,
  snapStep: number,
  limit = MAX_SANDBOX_COORD
): Vec3 {
  const safeStep = snapStep > 0 ? snapStep : 1;
  const rawX = snapEnabled ? snapValue(targetPoint.x, safeStep) : targetPoint.x;
  const rawZ = snapEnabled ? snapValue(targetPoint.z, safeStep) : targetPoint.z;
  const clampedX = clampSandboxCoord(rawX, limit);
  const clampedZ = clampSandboxCoord(rawZ, limit);
  const clampedY = clampSandboxCoord(targetPoint.y, limit);

  return {
    x: clampedX - boundsCenterXZ.x,
    y: clampedY - boundsMinY,
    z: clampedZ - boundsCenterXZ.z,
  };
}

/**
 * Applies a uniform translation delta to a list of object starting positions.
 */
export function applyTranslationDelta<T extends { id: string; position: Vec3 }>(
  items: readonly T[],
  delta: Vec3
): Array<{ id: string; position: Vec3 }> {
  return items.map((item) => ({
    id: item.id,
    position: {
      x: item.position.x + delta.x,
      y: item.position.y + delta.y,
      z: item.position.z + delta.z,
    },
  }));
}
