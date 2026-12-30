import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SceneObjectData, UnitSystem } from '../types/cad';
import { deserializeGeometry } from './GeometryFactory';
import { UNIT_MM_FACTOR } from '../utils/units';

export interface STLImportOptions {
  centerModel: boolean;
  restOnGround: boolean;
  recalculateNormals: boolean;
  sourceUnits: UnitSystem;
}

export interface STLExportOptions {
  format: 'binary' | 'ascii';
  units: UnitSystem;
  includeTransforms: boolean;
  centerOnExport?: boolean;
}

const MAX_RECOMMENDED_BYTES = 120 * 1024 * 1024; // 120 MB safeguard for iPad memory

/**
 * Detects whether an STL ArrayBuffer is ASCII or Binary and performs structural sanity checks.
 */
export function inspectSTLFormat(buffer: ArrayBuffer): 'ascii' | 'binary' {
  if (buffer.byteLength < 15) {
    throw new Error('File is too small to be a valid STL model.');
  }
  if (buffer.byteLength > MAX_RECOMMENDED_BYTES) {
    throw new Error(
      `File size (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB) exceeds the 120 MB browser memory safeguard.`
    );
  }

  // Binary STL size check: 80-byte header + 4-byte uint32 triangle count + 50 bytes per triangle
  if (buffer.byteLength >= 84) {
    const view = new DataView(buffer);
    const triCount = view.getUint32(80, true);
    const expectedSize = 84 + triCount * 50;
    if (triCount > 0 && expectedSize === buffer.byteLength) {
      return 'binary';
    }
  }

  // Otherwise check for ASCII STL keywords
  const headerSlice = new Uint8Array(buffer, 0, Math.min(512, buffer.byteLength));
  let headerText = '';
  for (let i = 0; i < headerSlice.length; i++) {
    headerText += String.fromCharCode(headerSlice[i]);
  }
  if (/^\s*solid\b/i.test(headerText) && /\b(facet|vertex|endsolid)\b/i.test(headerText)) {
    return 'ascii';
  }

  // If neither matches, throw descriptive error
  if (buffer.byteLength >= 84) {
    const view = new DataView(buffer);
    const triCount = view.getUint32(80, true);
    const expected = 84 + triCount * 50;
    throw new Error(
      `Corrupted or unsupported STL file. Expected ${expected.toLocaleString()} bytes for ${triCount.toLocaleString()} binary triangles, received ${buffer.byteLength.toLocaleString()} bytes.`
    );
  }

  throw new Error('File does not appear to be a valid Binary or ASCII STL file.');
}

/**
 * Parses a Binary or ASCII STL ArrayBuffer into a Three.js BufferGeometry.
 */
export function parseSTLBuffer(
  buffer: ArrayBuffer,
  options: STLImportOptions
): {
  geometry: THREE.BufferGeometry;
  format: 'ascii' | 'binary';
  triangleCount: number;
  initialCenter: { x: number; y: number; z: number };
} {
  const format = inspectSTLFormat(buffer);

  // Additional ASCII syntax check for malformed files with zero facets
  if (format === 'ascii') {
    const text = new TextDecoder('utf-8').decode(buffer);
    if (!/\bfacet\s+normal\b/i.test(text) || !/\bvertex\b/i.test(text)) {
      throw new Error('ASCII STL file contains no valid facet/vertex definitions.');
    }
  }

  const loader = new STLLoader();
  let geometry: THREE.BufferGeometry;
  try {
    geometry = loader.parse(buffer);
  } catch (err) {
    throw new Error(
      `Failed to parse STL data: ${err instanceof Error ? err.message : 'malformed geometry'}`
    );
  }

  const posAttr = geometry.getAttribute('position');
  if (!posAttr || posAttr.count < 3) {
    geometry.dispose();
    throw new Error('STL file contains zero valid triangles.');
  }

  // Validate finite coordinates across the entire imported mesh
  for (let i = 0; i < posAttr.count; i++) {
    if (
      !Number.isFinite(posAttr.getX(i)) ||
      !Number.isFinite(posAttr.getY(i)) ||
      !Number.isFinite(posAttr.getZ(i))
    ) {
      geometry.dispose();
      throw new Error('STL file contains invalid NaN or infinite vertex coordinates.');
    }
  }

  // Convert source units -> internal millimeters
  const sourceScale = UNIT_MM_FACTOR[options.sourceUnits] ?? 1;
  if (sourceScale !== 1) {
    geometry.scale(sourceScale, sourceScale, sourceScale);
  }

  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const centerVec = new THREE.Vector3();
  box.getCenter(centerVec);

  if (options.centerModel) {
    const yShift = options.restOnGround ? -box.min.y : -centerVec.y;
    geometry.translate(-centerVec.x, yShift, -centerVec.z);
  } else {
    // Still center local origin for clean transform gizmo, returning initialCenter as object position
    geometry.translate(-centerVec.x, -centerVec.y, -centerVec.z);
  }

  if (options.recalculateNormals || !geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    format,
    triangleCount: Math.floor(posAttr.count / 3),
    initialCenter: options.centerModel
      ? { x: 0, y: options.restOnGround ? 0 : centerVec.y, z: 0 }
      : { x: centerVec.x, y: centerVec.y, z: centerVec.z },
  };
}

/**
 * Builds a single transformed BufferGeometry from one or more SceneObjectData items.
 */
function buildCombinedExportGeometry(
  objects: SceneObjectData[],
  options: STLExportOptions
): THREE.BufferGeometry {
  if (objects.length === 0) {
    throw new Error('No objects selected for STL export.');
  }

  const unitScale = 1 / (UNIT_MM_FACTOR[options.units] ?? 1);
  const parts: THREE.BufferGeometry[] = [];

  for (const obj of objects) {
    const raw = deserializeGeometry(obj.geometry);
    const nonIdx = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

    const pos = nonIdx.getAttribute('position');
    if (!pos || pos.count < 3) {
      nonIdx.dispose();
      continue;
    }

    if (options.includeTransforms) {
      const mat = new THREE.Matrix4();
      const quat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ')
      );
      mat.compose(
        new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z),
        quat,
        new THREE.Vector3(obj.scale.x, obj.scale.y, obj.scale.z)
      );
      nonIdx.applyMatrix4(mat);
      if (mat.determinant() < 0) {
        // Flip winding on mirrored objects
        const p = nonIdx.getAttribute('position');
        for (let i = 0; i < p.count; i += 3) {
          const x1 = p.getX(i + 1), y1 = p.getY(i + 1), z1 = p.getZ(i + 1);
          p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
          p.setXYZ(i + 2, x1, y1, z1);
        }
        p.needsUpdate = true;
      }
    }

    if (unitScale !== 1) {
      nonIdx.scale(unitScale, unitScale, unitScale);
    }

    // Keep strictly position + normal for clean merge
    const clean = new THREE.BufferGeometry();
    clean.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nonIdx.getAttribute('position').array), 3));
    clean.computeVertexNormals();
    nonIdx.dispose();
    parts.push(clean);
  }

  if (parts.length === 0) {
    throw new Error('Selected object(s) contain empty geometry and cannot be exported.');
  }

  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) {
    parts.forEach((p) => p.dispose());
  }
  if (!merged) {
    throw new Error('Failed to combine scene geometries for export.');
  }

  if (options.centerOnExport) {
    merged.computeBoundingBox();
    if (merged.boundingBox) {
      const center = new THREE.Vector3();
      merged.boundingBox.getCenter(center);
      merged.translate(-center.x, -merged.boundingBox.min.y, -center.z);
    }
  }

  merged.computeVertexNormals();
  return merged;
}

/**
 * Exports one or more objects as a Binary STL ArrayBuffer or ASCII STL string.
 */
export function exportToSTLData(
  objects: SceneObjectData[],
  options: STLExportOptions
): {
  binary?: ArrayBuffer;
  ascii?: string;
  triangleCount: number;
  byteLength: number;
} {
  const combined = buildCombinedExportGeometry(objects, options);
  const posAttr = combined.getAttribute('position');
  const triangleCount = Math.floor(posAttr.count / 3);
  if (triangleCount < 1) {
    combined.dispose();
    throw new Error('Export rejected: resulting mesh contains zero triangles.');
  }
  for (let i = 0; i < posAttr.count; i++) {
    if (
      !Number.isFinite(posAttr.getX(i)) ||
      !Number.isFinite(posAttr.getY(i)) ||
      !Number.isFinite(posAttr.getZ(i))
    ) {
      combined.dispose();
      throw new Error('Export rejected: geometry contains NaN or infinite coordinates.');
    }
  }

  const mesh = new THREE.Mesh(combined);
  const exporter = new STLExporter();

  try {
    if (options.format === 'binary') {
      const dataView = exporter.parse(mesh, { binary: true });
      const arrayBuf = dataView.buffer.slice(
        dataView.byteOffset,
        dataView.byteOffset + dataView.byteLength
      ) as ArrayBuffer;
      return {
        binary: arrayBuf,
        triangleCount,
        byteLength: arrayBuf.byteLength,
      };
    } else {
      const ascii = exporter.parse(mesh, { binary: false });
      return {
        ascii,
        triangleCount,
        byteLength: ascii.length,
      };
    }
  } finally {
    combined.dispose();
  }
}

export function createSTLBlob(
  objects: SceneObjectData[],
  options: STLExportOptions
): { blob: Blob; triangleCount: number; byteLength: number } {
  const result = exportToSTLData(objects, options);
  if (options.format === 'binary' && result.binary) {
    return {
      blob: new Blob([result.binary], { type: 'application/octet-stream' }),
      triangleCount: result.triangleCount,
      byteLength: result.byteLength,
    };
  }
  return {
    blob: new Blob([result.ascii ?? ''], { type: 'text/plain;charset=utf-8' }),
    triangleCount: result.triangleCount,
    byteLength: result.byteLength,
  };
}
