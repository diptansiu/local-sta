import * as THREE from 'three';
import type { MeshValidationReport, Vec3 } from '../types/cad';

/**
 * Quantizes a vertex coordinate to a spatial hash key for topological edge checks.
 */
function quantizeKey(x: number, y: number, z: number, invTol: number): string {
  return `${Math.round(x * invTol)},${Math.round(y * invTol)},${Math.round(z * invTol)}`;
}

/**
 * Performs comprehensive, honest mesh topology and geometric validation.
 * Watertightness is only reported true when every edge is shared by exactly two
 * triangles with opposite winding directions (2-manifold closed shell).
 */
export function validateMesh(
  geometry: THREE.BufferGeometry,
  scale: Vec3 = { x: 1, y: 1, z: 1 }
): MeshValidationReport {
  const posAttr = geometry.getAttribute('position');
  const indexAttr = geometry.getIndex();

  if (!posAttr || posAttr.count === 0) {
    return {
      triangleCount: 0,
      vertexCount: 0,
      uniqueVertexCount: 0,
      surfaceAreaMm2: 0,
      signedVolumeMm3: 0,
      boundingBox: {
        min: { x: 0, y: 0, z: 0 },
        max: { x: 0, y: 0, z: 0 },
        size: { x: 0, y: 0, z: 0 },
        center: { x: 0, y: 0, z: 0 },
      },
      estimatedMemoryBytes: 0,
      isWatertight: false,
      openEdgeCount: 0,
      nonManifoldEdgeCount: 0,
      degenerateTriangleCount: 0,
      inconsistentNormalEdgeCount: 0,
      hasInvalidNumbers: false,
      warnings: ['Geometry contains no vertices.'],
    };
  }

  const triCount = Math.floor((indexAttr ? indexAttr.count : posAttr.count) / 3);
  const vertexCount = posAttr.count;
  const normAttr = geometry.getAttribute('normal');
  const estimatedMemoryBytes =
    posAttr.array.byteLength +
    (normAttr ? normAttr.array.byteLength : 0) +
    (indexAttr ? indexAttr.array.byteLength : 0);

  const sx = scale.x;
  const sy = scale.y;
  const sz = scale.z;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let hasInvalidNumbers = false;

  const uniqueVerts = new Map<string, number>();
  let nextVertId = 0;
  const invTol = 1e4; // 0.0001 mm welding tolerance for topology inspection

  const getVertId = (idx: number): number => {
    const x = posAttr.getX(idx) * sx;
    const y = posAttr.getY(idx) * sy;
    const z = posAttr.getZ(idx) * sz;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      hasInvalidNumbers = true;
      return -1;
    }
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
    const key = quantizeKey(x, y, z, invTol);
    let id = uniqueVerts.get(key);
    if (id === undefined) {
      id = nextVertId++;
      uniqueVerts.set(key, id);
    }
    return id;
  };

  // Edge tracking: undirected edge key -> { fwd: count, bwd: count }
  // Skip full edge hash map only if mesh is extremely massive (> 250k tris) to avoid browser OOM
  const doTopologyCheck = triCount <= 250000;
  const edgeMap = doTopologyCheck ? new Map<string, { fwd: number; bwd: number }>() : null;

  let surfaceAreaMm2 = 0;
  let signedVolumeMm3 = 0;
  let degenerateTriangleCount = 0;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  const recordEdge = (u: number, v: number) => {
    if (!edgeMap || u < 0 || v < 0 || u === v) return;
    const forward = u < v;
    const lo = forward ? u : v;
    const hi = forward ? v : u;
    const key = `${lo}_${hi}`;
    let entry = edgeMap.get(key);
    if (!entry) {
      entry = { fwd: 0, bwd: 0 };
      edgeMap.set(key, entry);
    }
    if (forward) entry.fwd++;
    else entry.bwd++;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    a.set(posAttr.getX(i0) * sx, posAttr.getY(i0) * sy, posAttr.getZ(i0) * sz);
    b.set(posAttr.getX(i1) * sx, posAttr.getY(i1) * sy, posAttr.getZ(i1) * sz);
    c.set(posAttr.getX(i2) * sx, posAttr.getY(i2) * sy, posAttr.getZ(i2) * sz);

    if (
      !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z) ||
      !Number.isFinite(b.x) || !Number.isFinite(b.y) || !Number.isFinite(b.z) ||
      !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z)
    ) {
      hasInvalidNumbers = true;
      degenerateTriangleCount++;
      continue;
    }

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    cross.crossVectors(ab, ac);
    const area2 = cross.length();
    if (area2 <= 1e-8) {
      degenerateTriangleCount++;
    } else {
      surfaceAreaMm2 += 0.5 * area2;
    }

    signedVolumeMm3 += a.dot(cross.copy(b).cross(c)) / 6.0;

    if (doTopologyCheck) {
      const v0 = getVertId(i0);
      const v1 = getVertId(i1);
      const v2 = getVertId(i2);
      recordEdge(v0, v1);
      recordEdge(v1, v2);
      recordEdge(v2, v0);
    } else {
      // Still update bounds & unique verts cheaply
      getVertId(i0);
      getVertId(i1);
      getVertId(i2);
    }
  }

  let openEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  let inconsistentNormalEdgeCount = 0;

  if (edgeMap) {
    for (const edge of edgeMap.values()) {
      const total = edge.fwd + edge.bwd;
      if (total === 1) {
        openEdgeCount++;
      } else if (total > 2) {
        nonManifoldEdgeCount++;
      } else if (total === 2 && (edge.fwd === 2 || edge.bwd === 2)) {
        inconsistentNormalEdgeCount++;
      }
    }
  }

  const isWatertight =
    doTopologyCheck &&
    triCount > 0 &&
    !hasInvalidNumbers &&
    openEdgeCount === 0 &&
    nonManifoldEdgeCount === 0 &&
    inconsistentNormalEdgeCount === 0;

  const warnings: string[] = [];
  if (hasInvalidNumbers) warnings.push('Contains NaN or infinite vertex coordinates.');
  if (!doTopologyCheck) warnings.push('Mesh exceeds 250k triangles; topology check skipped for speed.');
  if (openEdgeCount > 0) warnings.push(`${openEdgeCount.toLocaleString()} open boundary edge(s) detected (not watertight).`);
  if (nonManifoldEdgeCount > 0) warnings.push(`${nonManifoldEdgeCount.toLocaleString()} non-manifold edge(s) shared by >2 faces.`);
  if (degenerateTriangleCount > 0) warnings.push(`${degenerateTriangleCount.toLocaleString()} degenerate (zero-area) triangle(s).`);
  if (inconsistentNormalEdgeCount > 0) warnings.push(`${inconsistentNormalEdgeCount.toLocaleString()} edge(s) with inconsistent face winding.`);
  if (isWatertight && signedVolumeMm3 < 0) warnings.push('Mesh appears inside-out (negative signed volume). Try Flip Normals.');

  const safeMin = Number.isFinite(minX)
    ? { x: minX, y: minY, z: minZ }
    : { x: 0, y: 0, z: 0 };
  const safeMax = Number.isFinite(maxX)
    ? { x: maxX, y: maxY, z: maxZ }
    : { x: 0, y: 0, z: 0 };

  return {
    triangleCount: triCount,
    vertexCount,
    uniqueVertexCount: uniqueVerts.size,
    surfaceAreaMm2,
    signedVolumeMm3,
    boundingBox: {
      min: safeMin,
      max: safeMax,
      size: {
        x: safeMax.x - safeMin.x,
        y: safeMax.y - safeMin.y,
        z: safeMax.z - safeMin.z,
      },
      center: {
        x: (safeMin.x + safeMax.x) * 0.5,
        y: (safeMin.y + safeMax.y) * 0.5,
        z: (safeMin.z + safeMax.z) * 0.5,
      },
    },
    estimatedMemoryBytes,
    isWatertight,
    openEdgeCount,
    nonManifoldEdgeCount,
    degenerateTriangleCount,
    inconsistentNormalEdgeCount,
    hasInvalidNumbers,
    warnings,
  };
}
