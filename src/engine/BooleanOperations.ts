import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import type { BooleanOperationType, SceneObjectData } from '../types/cad';
import { deserializeGeometry } from './GeometryFactory';

/**
 * Prepares a BufferGeometry for three-bvh-csg by normalizing to non-indexed
 * position + normal + uv attributes (STL files often lack UVs, which causes CSG errors).
 */
function prepareBrushGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = source.index ? source.toNonIndexed() : source.clone();
  const clean = new THREE.BufferGeometry();
  const pos = nonIndexed.getAttribute('position');
  if (!pos || pos.count < 3) {
    nonIndexed.dispose();
    throw new Error('Boolean input geometry is empty or invalid.');
  }
  clean.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.array), 3));
  clean.computeVertexNormals();
  const uv = new Float32Array((pos.count) * 2);
  clean.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  nonIndexed.dispose();
  return clean;
}

function buildBrushFromObject(obj: SceneObjectData): Brush {
  const rawGeo = deserializeGeometry(obj.geometry);
  const prepared = prepareBrushGeometry(rawGeo);
  rawGeo.dispose();

  // Bake full world transform directly into the geometry so CSG always runs in world space
  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ')
  );
  mat.compose(
    new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z),
    quat,
    new THREE.Vector3(
      Math.max(1e-4, Math.abs(obj.scale.x)) * (obj.scale.x < 0 ? -1 : 1),
      Math.max(1e-4, Math.abs(obj.scale.y)) * (obj.scale.y < 0 ? -1 : 1),
      Math.max(1e-4, Math.abs(obj.scale.z)) * (obj.scale.z < 0 ? -1 : 1)
    )
  );
  prepared.applyMatrix4(mat);
  if (mat.determinant() < 0) {
    const pos = prepared.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
      pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, x1, y1, z1);
    }
    pos.needsUpdate = true;
  }
  prepared.computeVertexNormals();

  const brush = new Brush(prepared);
  brush.updateMatrixWorld(true);
  return brush;
}

/**
 * Executes a real CSG boolean operation (Union, Subtract, Intersect) between two scene objects.
 * Returns a BufferGeometry in world space centered at its own origin along with its center position.
 */
export function executeBooleanOperation(
  targetObj: SceneObjectData,
  toolObj: SceneObjectData,
  operation: BooleanOperationType
): { geometry: THREE.BufferGeometry; center: { x: number; y: number; z: number } } {
  const opMap = {
    union: ADDITION,
    subtract: SUBTRACTION,
    intersect: INTERSECTION,
  } as const;

  let brushA: Brush | null = null;
  let brushB: Brush | null = null;
  let resultBrush: Brush | null = null;

  try {
    brushA = buildBrushFromObject(targetObj);
    brushB = buildBrushFromObject(toolObj);

    const evaluator = new Evaluator();
    evaluator.attributes = ['position', 'normal'];
    evaluator.useGroups = false;

    resultBrush = evaluator.evaluate(brushA, brushB, opMap[operation]);
    const outGeo = resultBrush.geometry.clone();

    const posAttr = outGeo.getAttribute('position');
    const triCount = posAttr
      ? (outGeo.index ? outGeo.index.count : posAttr.count) / 3
      : 0;

    if (!posAttr || triCount < 1) {
      outGeo.dispose();
      throw new Error(
        operation === 'intersect'
          ? 'Objects do not overlap — intersection produced an empty mesh.'
          : 'Boolean operation produced an empty mesh. Check that both meshes are closed and overlapping.'
      );
    }

    // Remove unused UV attribute and recompute clean normals & bounds
    outGeo.deleteAttribute('uv');
    outGeo.computeBoundingBox();
    const center = new THREE.Vector3();
    outGeo.boundingBox!.getCenter(center);
    outGeo.translate(-center.x, -center.y, -center.z);
    outGeo.computeVertexNormals();
    outGeo.computeBoundingBox();
    outGeo.computeBoundingSphere();

    return {
      geometry: outGeo,
      center: { x: center.x, y: center.y, z: center.z },
    };
  } catch (err) {
    if (err instanceof Error) {
      throw new Error(`Boolean ${operation} failed: ${err.message}`);
    }
    throw new Error(`Boolean ${operation} failed due to an unexpected geometry error.`);
  } finally {
    brushA?.geometry.dispose();
    brushB?.geometry.dispose();
    resultBrush?.geometry.dispose();
  }
}

/**
 * Adds a cylindrical through-hole or blind hole to a target object via CSG subtraction.
 */
export function subtractCylinderHole(
  targetObj: SceneObjectData,
  diameter: number,
  axis: 'x' | 'y' | 'z' = 'y',
  offset: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }
): { geometry: THREE.BufferGeometry; center: { x: number; y: number; z: number } } {
  const geo = deserializeGeometry(targetObj.geometry);
  geo.computeBoundingBox();
  const size = new THREE.Vector3();
  geo.boundingBox?.getSize(size);
  geo.dispose();

  const maxSpan =
    Math.max(
      size.x * Math.abs(targetObj.scale.x),
      size.y * Math.abs(targetObj.scale.y),
      size.z * Math.abs(targetObj.scale.z),
      20
    ) * 2.2;

  const cyl = new THREE.CylinderGeometry(
    Math.max(0.25, diameter / 2),
    Math.max(0.25, diameter / 2),
    maxSpan,
    32
  );
  const rotation =
    axis === 'x'
      ? { x: 0, y: 0, z: Math.PI / 2 }
      : axis === 'z'
      ? { x: Math.PI / 2, y: 0, z: 0 }
      : { x: 0, y: 0, z: 0 };

  const toolObj: SceneObjectData = {
    id: '__hole_tool__',
    name: 'Hole Cutout',
    type: 'cylinder',
    geometry: {
      positions: new Float32Array(cyl.getAttribute('position').array),
      normals: new Float32Array(cyl.getAttribute('normal').array),
      indices: cyl.index ? new Uint32Array(cyl.index.array) : undefined,
    },
    position: {
      x: targetObj.position.x + offset.x,
      y: targetObj.position.y + offset.y,
      z: targetObj.position.z + offset.z,
    },
    rotation,
    scale: { x: 1, y: 1, z: 1 },
    material: targetObj.material,
    visible: true,
    locked: false,
    createdAt: 0,
    updatedAt: 0,
  };
  cyl.dispose();

  return executeBooleanOperation(targetObj, toolObj, 'subtract');
}

/**
 * Adds a rectangular cutout through a target object via CSG subtraction.
 */
export function subtractRectCutout(
  targetObj: SceneObjectData,
  width: number,
  height: number,
  depth: number,
  offset: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 }
): { geometry: THREE.BufferGeometry; center: { x: number; y: number; z: number } } {
  const box = new THREE.BoxGeometry(
    Math.max(0.5, width),
    Math.max(0.5, height),
    Math.max(0.5, depth)
  );
  const toolObj: SceneObjectData = {
    id: '__rect_cutout__',
    name: 'Rect Cutout',
    type: 'cube',
    geometry: {
      positions: new Float32Array(box.getAttribute('position').array),
      normals: new Float32Array(box.getAttribute('normal').array),
      indices: box.index ? new Uint32Array(box.index.array) : undefined,
    },
    position: {
      x: targetObj.position.x + offset.x,
      y: targetObj.position.y + offset.y,
      z: targetObj.position.z + offset.z,
    },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    material: targetObj.material,
    visible: true,
    locked: false,
    createdAt: 0,
    updatedAt: 0,
  };
  box.dispose();

  return executeBooleanOperation(targetObj, toolObj, 'subtract');
}
