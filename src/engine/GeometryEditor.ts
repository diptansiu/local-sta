import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../types/cad';

/**
 * Ensures geometry is non-indexed with position + normal attributes for safe triangle-level edits.
 */
export function ensureNonIndexed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Applies a full SRT transform directly to vertex positions and recomputes normals/bounds.
 */
export function bakeTransform(
  geometry: THREE.BufferGeometry,
  position: Vec3,
  rotation: Vec3,
  scale: Vec3
): THREE.BufferGeometry {
  const g = geometry.clone();
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rotation.x, rotation.y, rotation.z, 'XYZ')
  );
  mat.compose(
    new THREE.Vector3(position.x, position.y, position.z),
    quat,
    new THREE.Vector3(scale.x, scale.y, scale.z)
  );
  g.applyMatrix4(mat);

  // If negative determinant (mirrored scale), fix triangle winding
  if (mat.determinant() < 0) {
    return reverseWindingInPlace(g);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Mirrors geometry across X, Y, or Z plane and flips triangle winding so normals stay outward.
 */
export function mirrorGeometry(
  geometry: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z'
): THREE.BufferGeometry {
  const g = geometry.clone();
  const sx = axis === 'x' ? -1 : 1;
  const sy = axis === 'y' ? -1 : 1;
  const sz = axis === 'z' ? -1 : 1;
  g.scale(sx, sy, sz);
  reverseWindingInPlace(g);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Centers geometry at the origin; optionally rests its bottom flush on Y=0.
 */
export function centerGeometry(
  geometry: THREE.BufferGeometry,
  restOnGround = false
): THREE.BufferGeometry {
  const g = geometry.clone();
  g.computeBoundingBox();
  if (!g.boundingBox) return g;
  const center = new THREE.Vector3();
  g.boundingBox.getCenter(center);
  const yOffset = restOnGround ? -g.boundingBox.min.y : -center.y;
  g.translate(-center.x, yOffset, -center.z);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Reverses triangle winding order in place (swaps vertex 1 and 2 of each triangle).
 */
export function reverseWindingInPlace(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.index) {
    const idx = g.index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < idx.length; i += 3) {
      const tmp = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = tmp;
    }
    g.index.needsUpdate = true;
  } else {
    const pos = g.getAttribute('position');
    if (pos) {
      for (let i = 0; i < pos.count; i += 3) {
        const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, x1, y1, z1);
      }
      pos.needsUpdate = true;
    }
  }
  g.computeVertexNormals();
  return g;
}

export function flipNormals(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.clone();
  reverseWindingInPlace(g);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function recalculateVertexNormals(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = mergeCompatibleVertices(geometry, 1e-4);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function recalculateFaceNormals(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = ensureNonIndexed(geometry);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Merges duplicate / compatible vertices within the given tolerance.
 */
export function mergeCompatibleVertices(
  geometry: THREE.BufferGeometry,
  tolerance = 1e-4
): THREE.BufferGeometry {
  const clean = new THREE.BufferGeometry();
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) throw new Error('Geometry is missing position attribute.');
  clean.setAttribute('position', posAttr.clone());
  if (geometry.index) {
    clean.setIndex(geometry.index.clone());
  }
  const merged = mergeVertices(clean, tolerance);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  clean.dispose();
  return merged;
}

/**
 * Removes degenerate (zero-area or NaN) triangles from a geometry.
 */
export function removeDegenerateTriangles(
  geometry: THREE.BufferGeometry,
  epsilon = 1e-6
): { geometry: THREE.BufferGeometry; removedCount: number } {
  const nonIdx = ensureNonIndexed(geometry);
  const pos = nonIdx.getAttribute('position');
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  const kept: number[] = [];
  let removedCount = 0;

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);

    if (
      !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z) ||
      !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z) ||
      !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z)
    ) {
      removedCount++;
      continue;
    }

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    if (cross.lengthSq() <= epsilon * epsilon) {
      removedCount++;
      continue;
    }

    kept.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }

  nonIdx.dispose();

  if (kept.length === 0) {
    throw new Error('Operation removed all triangles; original geometry was preserved.');
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(kept), 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return { geometry: out, removedCount };
}

/**
 * 1-to-4 midpoint triangle subdivision for increasing mesh resolution.
 */
export function subdivideGeometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = ensureNonIndexed(geometry);
  const pos = nonIdx.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  if (triCount > 120000) {
    nonIdx.dispose();
    throw new Error(
      `Mesh already has ${triCount.toLocaleString()} triangles. Subdivision is capped at 120,000 input triangles for iPad memory safety.`
    );
  }

  const outArr = new Float32Array(triCount * 4 * 9);
  let w = 0;

  for (let i = 0; i < pos.count; i += 3) {
    const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
    const bx = pos.getX(i + 1), by = pos.getY(i + 1), bz = pos.getZ(i + 1);
    const cx = pos.getX(i + 2), cy = pos.getY(i + 2), cz = pos.getZ(i + 2);

    const abx = (ax + bx) * 0.5, aby = (ay + by) * 0.5, abz = (az + bz) * 0.5;
    const bcx = (bx + cx) * 0.5, bcy = (by + cy) * 0.5, bcz = (bz + cz) * 0.5;
    const cax = (cx + ax) * 0.5, cay = (cy + ay) * 0.5, caz = (cz + az) * 0.5;

    // Tri 1: a, ab, ca
    outArr[w++] = ax; outArr[w++] = ay; outArr[w++] = az;
    outArr[w++] = abx; outArr[w++] = aby; outArr[w++] = abz;
    outArr[w++] = cax; outArr[w++] = cay; outArr[w++] = caz;
    // Tri 2: ab, b, bc
    outArr[w++] = abx; outArr[w++] = aby; outArr[w++] = abz;
    outArr[w++] = bx; outArr[w++] = by; outArr[w++] = bz;
    outArr[w++] = bcx; outArr[w++] = bcy; outArr[w++] = bcz;
    // Tri 3: ca, bc, c
    outArr[w++] = cax; outArr[w++] = cay; outArr[w++] = caz;
    outArr[w++] = bcx; outArr[w++] = bcy; outArr[w++] = bcz;
    outArr[w++] = cx; outArr[w++] = cy; outArr[w++] = cz;
    // Tri 4: ab, bc, ca
    outArr[w++] = abx; outArr[w++] = aby; outArr[w++] = abz;
    outArr[w++] = bcx; outArr[w++] = bcy; outArr[w++] = bcz;
    outArr[w++] = cax; outArr[w++] = cay; outArr[w++] = caz;
  }

  nonIdx.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(outArr, 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Spatial vertex-clustering mesh simplification (fast, robust, predictable on iPad).
 * targetRatio in (0.05, 0.95) determines cell coarseness relative to bounding size.
 */
export function simplifyGeometry(
  geometry: THREE.BufferGeometry,
  targetRatio = 0.5
): { geometry: THREE.BufferGeometry; beforeTris: number; afterTris: number } {
  const ratio = Math.max(0.05, Math.min(0.95, targetRatio));
  const nonIdx = ensureNonIndexed(geometry);
  const pos = nonIdx.getAttribute('position');
  const beforeTris = Math.floor(pos.count / 3);
  if (beforeTris < 12) {
    return { geometry: nonIdx, beforeTris, afterTris: beforeTris };
  }

  nonIdx.computeBoundingBox();
  const box = nonIdx.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);

  // Heuristic grid resolution derived from target ratio and vertex count
  const estClustersPerAxis = Math.max(
    4,
    Math.round(Math.cbrt(Math.max(8, beforeTris * ratio)) * 1.45)
  );
  const cellSize = maxDim / estClustersPerAxis;

  interface Cluster {
    sx: number; sy: number; sz: number; count: number; id: number;
  }
  const clusters = new Map<string, Cluster>();
  let nextId = 0;

  const getClusterId = (x: number, y: number, z: number): number => {
    const gx = Math.floor((x - box.min.x) / cellSize);
    const gy = Math.floor((y - box.min.y) / cellSize);
    const gz = Math.floor((z - box.min.z) / cellSize);
    const key = `${gx},${gy},${gz}`;
    let cl = clusters.get(key);
    if (!cl) {
      cl = { sx: 0, sy: 0, sz: 0, count: 0, id: nextId++ };
      clusters.set(key, cl);
    }
    cl.sx += x;
    cl.sy += y;
    cl.sz += z;
    cl.count++;
    return cl.id;
  };

  const triIds: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const i0 = getClusterId(pos.getX(i), pos.getY(i), pos.getZ(i));
    const i1 = getClusterId(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1));
    const i2 = getClusterId(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    if (i0 !== i1 && i1 !== i2 && i2 !== i0) {
      triIds.push(i0, i1, i2);
    }
  }

  nonIdx.dispose();

  if (triIds.length < 3) {
    throw new Error('Simplification ratio too aggressive for this mesh. Try a higher retention value.');
  }

  const avgVerts = new Float32Array(nextId * 3);
  for (const cl of clusters.values()) {
    avgVerts[cl.id * 3] = cl.sx / cl.count;
    avgVerts[cl.id * 3 + 1] = cl.sy / cl.count;
    avgVerts[cl.id * 3 + 2] = cl.sz / cl.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(avgVerts, 3));
  out.setIndex(triIds);
  const { geometry: cleaned } = removeDegenerateTriangles(out, 1e-6);
  out.dispose();
  const afterTris = Math.floor(cleaned.getAttribute('position').count / 3);
  return { geometry: cleaned, beforeTris, afterTris };
}

/**
 * Scales a geometry so its bounding box matches the specified target dimensions (mm).
 */
export function resizeGeometryToDimensions(
  geometry: THREE.BufferGeometry,
  targetSize: Vec3
): THREE.BufferGeometry {
  const g = geometry.clone();
  g.computeBoundingBox();
  if (!g.boundingBox) return g;
  const size = new THREE.Vector3();
  g.boundingBox.getSize(size);
  const sx = size.x > 1e-5 ? Math.max(0.1, targetSize.x) / size.x : 1;
  const sy = size.y > 1e-5 ? Math.max(0.1, targetSize.y) / size.y : 1;
  const sz = size.z > 1e-5 ? Math.max(0.1, targetSize.z) / size.z : 1;
  g.scale(sx, sy, sz);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
