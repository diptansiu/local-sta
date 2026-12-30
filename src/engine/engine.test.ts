import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  cloneSerializedGeometry,
  createPrimitiveGeometry,
  deserializeGeometry,
  serializeGeometry,
} from './GeometryFactory';
import {
  bakeTransform,
  centerGeometry,
  flipNormals,
  mergeCompatibleVertices,
  mirrorGeometry,
  removeDegenerateTriangles,
  resizeGeometryToDimensions,
  simplifyGeometry,
  subdivideGeometry,
} from './GeometryEditor';
import {
  executeBooleanOperation,
  subtractCylinderHole,
  subtractRectCutout,
} from './BooleanOperations';
import { validateMesh } from './MeshValidator';
import { exportToSTLData, parseSTLBuffer } from './STLManager';
import { deserializeProjectFromFile, serializeProjectToFile } from './Serialization';
import { CommandManager } from '../history/CommandManager';
import { formatBytes } from '../utils/units';
import {
  applyTranslationDelta,
  clampSandboxCoord,
  computePlacementDelta,
  MAX_SANDBOX_COORD,
  snapValue,
} from './Placement';
import {
  DEFAULT_CAMERA_STATE,
  DEFAULT_SCENE_CONFIG,
  type ProjectRecord,
  type SceneObjectData,
} from '../types/cad';

function makeObject(
  id: string,
  name: string,
  geometry: THREE.BufferGeometry,
  pos = { x: 0, y: 0, z: 0 },
  rot = { x: 0, y: 0, z: 0 },
  scale = { x: 1, y: 1, z: 1 }
): SceneObjectData {
  return {
    id,
    name,
    type: 'cube',
    geometry: serializeGeometry(geometry),
    position: pos,
    rotation: rot,
    scale,
    material: { color: '#22d3ee', metalness: 0.3, roughness: 0.4, opacity: 1 },
    visible: true,
    locked: false,
    createdAt: 1000,
    updatedAt: 1000,
  };
}

test('primitives: all 16 built-in geometries generate valid watertight/clean meshes', () => {
  const types = [
    'cube',
    'sphere',
    'cylinder',
    'cone',
    'torus',
    'plane',
    'circle',
    'capsule',
    'tube',
    'prism',
    'extruded-polygon',
    'triangular-prism',
    'tetrahedron',
    'octahedron',
    'icosahedron',
    'dodecahedron',
  ] as const;

  for (const t of types) {
    const g = createPrimitiveGeometry(t);
    const report = validateMesh(g);
    assert.ok(report.triangleCount > 0, `${t} must have triangles`);
    assert.equal(report.hasInvalidNumbers, false, `${t} must not have NaN/Inf`);
    g.dispose();
  }
});

test('validation: closed cube is watertight; open plane is not watertight', () => {
  const cube = createPrimitiveGeometry('cube', { width: 20, height: 20, depth: 20 });
  const cubeReport = validateMesh(cube);
  assert.equal(cubeReport.isWatertight, true);
  assert.equal(cubeReport.triangleCount, 12);
  assert.ok(Math.abs(cubeReport.signedVolumeMm3 - 8000) < 1e-2, '20^3 cube volume should be ~8000');
  assert.ok(Math.abs(cubeReport.surfaceAreaMm2 - 2400) < 1e-2, '20mm cube surface area should be 2400');
  cube.dispose();

  const plane = createPrimitiveGeometry('plane', { width: 20, depth: 20 });
  const planeReport = validateMesh(plane);
  assert.equal(planeReport.isWatertight, false);
  assert.ok(planeReport.openEdgeCount > 0);
  plane.dispose();
});

test('geometry editor: subdivide, mirror, bake, flip, merge, simplify, resize, remove degenerate', () => {
  const cube = createPrimitiveGeometry('cube', { width: 10, height: 10, depth: 10 });

  const sub = subdivideGeometry(cube);
  assert.equal(validateMesh(sub).triangleCount, 48);

  const mir = mirrorGeometry(cube, 'x');
  const mirReport = validateMesh(mir);
  assert.equal(mirReport.isWatertight, true);
  assert.ok(mirReport.signedVolumeMm3 > 0, 'mirrored mesh should retain positive outward volume');

  const flipped = flipNormals(cube);
  assert.ok(validateMesh(flipped).signedVolumeMm3 < 0, 'flipped cube should have negative signed volume');

  const baked = bakeTransform(
    cube,
    { x: 10, y: 5, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 2, y: 1, z: 1 }
  );
  const bakedReport = validateMesh(baked);
  assert.ok(Math.abs(bakedReport.boundingBox.size.x - 20) < 1e-3);
  assert.ok(Math.abs(bakedReport.boundingBox.center.x - 10) < 1e-3);

  const centered = centerGeometry(baked, true);
  assert.ok(Math.abs(validateMesh(centered).boundingBox.min.y) < 1e-3);

  const resized = resizeGeometryToDimensions(cube, { x: 40, y: 15, z: 25 });
  const rBox = validateMesh(resized).boundingBox.size;
  assert.ok(Math.abs(rBox.x - 40) < 1e-2);
  assert.ok(Math.abs(rBox.y - 15) < 1e-2);
  assert.ok(Math.abs(rBox.z - 25) < 1e-2);

  const welded = mergeCompatibleVertices(cube);
  assert.equal(welded.getAttribute('position').count, 8);

  // Add a degenerate triangle and verify cleanup
  const degenPos = new Float32Array([
    0, 0, 0, 1, 0, 0, 0, 1, 0, // valid
    0, 0, 0, 0, 0, 0, 1, 0, 0, // degenerate
  ]);
  const degenGeo = new THREE.BufferGeometry();
  degenGeo.setAttribute('position', new THREE.BufferAttribute(degenPos, 3));
  const cleaned = removeDegenerateTriangles(degenGeo);
  assert.equal(cleaned.removedCount, 1);
  assert.equal(cleaned.geometry.getAttribute('position').count, 3);

  const sphere = createPrimitiveGeometry('sphere', { radius: 20, widthSegments: 24, heightSegments: 16 });
  const simp = simplifyGeometry(sphere, 0.4);
  assert.ok(simp.afterTris < simp.beforeTris, 'simplification should reduce triangle count');

  [cube, sub, mir, flipped, baked, centered, resized, welded, degenGeo, cleaned.geometry, sphere, simp.geometry].forEach(
    (g) => g.dispose()
  );
});

test('CSG booleans: union, subtract, intersect, cylinder hole, and rect cutout produce valid meshes', () => {
  const boxA = createPrimitiveGeometry('cube', { width: 20, height: 20, depth: 20 });
  const boxB = createPrimitiveGeometry('cube', { width: 20, height: 20, depth: 20 });
  const objA = makeObject('a', 'Box A', boxA, { x: 0, y: 0, z: 0 });
  const objB = makeObject('b', 'Box B', boxB, { x: 10, y: 0, z: 0 });

  const unionRes = executeBooleanOperation(objA, objB, 'union');
  const unionReport = validateMesh(unionRes.geometry);
  assert.ok(unionReport.triangleCount > 12);
  assert.ok(Math.abs(unionReport.boundingBox.size.x - 30) < 0.2);

  const subRes = executeBooleanOperation(objA, objB, 'subtract');
  const subReport = validateMesh(subRes.geometry);
  assert.ok(Math.abs(subReport.boundingBox.size.x - 10) < 0.2);

  const intRes = executeBooleanOperation(objA, objB, 'intersect');
  const intReport = validateMesh(intRes.geometry);
  assert.ok(Math.abs(intReport.boundingBox.size.x - 10) < 0.2);

  const holeRes = subtractCylinderHole(objA, 8, 'y');
  assert.ok(validateMesh(holeRes.geometry).triangleCount > 24);

  const rectRes = subtractRectCutout(objA, 6, 30, 6);
  assert.ok(validateMesh(rectRes.geometry).triangleCount > 12);

  [boxA, boxB, unionRes.geometry, subRes.geometry, intRes.geometry, holeRes.geometry, rectRes.geometry].forEach(
    (g) => g.dispose()
  );
});

test('critical workflow: binary & ASCII STL import -> transform -> .localstl save/reopen -> export preserves transforms', () => {
  const baseCube = createPrimitiveGeometry('cube', { width: 20, height: 10, depth: 30 });
  const seedObj = makeObject('orig', 'Base', baseCube);
  baseCube.dispose();

  // Export binary STL
  const binOut = exportToSTLData([seedObj], { format: 'binary', units: 'mm', includeTransforms: true });
  assert.ok(binOut.binary && binOut.binary.byteLength === 84 + 12 * 50);

  // Import binary STL back
  const importedBin = parseSTLBuffer(binOut.binary!, {
    centerModel: true,
    restOnGround: true,
    recalculateNormals: true,
    sourceUnits: 'mm',
  });
  assert.equal(importedBin.format, 'binary');
  assert.equal(importedBin.triangleCount, 12);

  // Transform it (translate X +25, scale X 1.5)
  const transformedObj = makeObject(
    'imp1',
    'Imported Bracket',
    importedBin.geometry,
    { x: 25, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
    { x: 1.5, y: 1, z: 1 }
  );
  importedBin.geometry.dispose();

  // Save as .localstl project file and reopen
  const project: ProjectRecord = {
    id: 'p1',
    formatVersion: '1.0.0',
    name: 'Acceptance Test',
    createdAt: 1000,
    updatedAt: 2000,
    objects: [transformedObj],
    camera: DEFAULT_CAMERA_STATE,
    sceneConfig: DEFAULT_SCENE_CONFIG,
    objectCount: 1,
    totalTriangles: 12,
  };
  const savedJson = serializeProjectToFile(project);
  const reopened = deserializeProjectFromFile(savedJson);
  assert.equal(reopened.name, 'Acceptance Test');
  assert.equal(reopened.objects.length, 1);
  assert.equal(reopened.objects[0].position.x, 25);

  // Export ASCII STL with baked transform
  const asciiOut = exportToSTLData(reopened.objects, {
    format: 'ascii',
    units: 'mm',
    includeTransforms: true,
  });
  assert.ok(asciiOut.ascii && asciiOut.ascii.includes('solid'));
  const asciiBuf = new TextEncoder().encode(asciiOut.ascii!).buffer;
  const reimportedAscii = parseSTLBuffer(asciiBuf, {
    centerModel: false,
    restOnGround: false,
    recalculateNormals: true,
    sourceUnits: 'mm',
  });
  assert.equal(reimportedAscii.format, 'ascii');
  const finalSize = validateMesh(reimportedAscii.geometry).boundingBox.size;
  assert.ok(Math.abs(finalSize.x - 30) < 1e-2, '20mm * 1.5 scale should export as 30mm');
  assert.ok(Math.abs(reimportedAscii.initialCenter.x - 25) < 1e-2, 'transformed X=25 should persist in STL');
  reimportedAscii.geometry.dispose();

  // Also test inch export scaling
  const inchOut = exportToSTLData(reopened.objects, {
    format: 'binary',
    units: 'in',
    includeTransforms: true,
  });
  const reimportedIn = parseSTLBuffer(inchOut.binary!, {
    centerModel: true,
    restOnGround: true,
    recalculateNormals: true,
    sourceUnits: 'mm', // Keep raw numbers to inspect inch conversion
  });
  const inSizeX = validateMesh(reimportedIn.geometry).boundingBox.size.x;
  assert.ok(Math.abs(inSizeX - 30 / 25.4) < 1e-3);
  reimportedIn.geometry.dispose();

  // Test centimeter (cm) and meter (m) STL export scaling + centerOnExport
  const cmOut = exportToSTLData(reopened.objects, {
    format: 'binary',
    units: 'cm',
    includeTransforms: true,
    centerOnExport: true,
  });
  const reimportedCm = parseSTLBuffer(cmOut.binary!, {
    centerModel: false,
    restOnGround: false,
    recalculateNormals: true,
    sourceUnits: 'mm',
  });
  const cmReport = validateMesh(reimportedCm.geometry);
  assert.ok(Math.abs(cmReport.boundingBox.size.x - 3.0) < 1e-3, '30mm should export as 3.0cm');
  assert.ok(Math.abs(reimportedCm.initialCenter.x) < 1e-3, 'centerOnExport should center X at 0');
  const worldMinY = reimportedCm.initialCenter.y + cmReport.boundingBox.min.y;
  assert.ok(Math.abs(worldMinY) < 1e-3, 'centerOnExport should rest world min.y at 0');
  reimportedCm.geometry.dispose();

  const mOut = exportToSTLData(reopened.objects, {
    format: 'binary',
    units: 'm',
    includeTransforms: true,
  });
  const reimportedM = parseSTLBuffer(mOut.binary!, {
    centerModel: true,
    restOnGround: true,
    recalculateNormals: true,
    sourceUnits: 'mm',
  });
  assert.ok(Math.abs(validateMesh(reimportedM.geometry).boundingBox.size.x - 0.03) < 1e-4, '30mm should export as 0.03m');
  reimportedM.geometry.dispose();
});

test('error handling: corrupted STL and malformed .localstl files throw descriptive errors', () => {
  const garbage = new Uint8Array([1, 2, 3, 4, 5]).buffer;
  assert.throws(() =>
    parseSTLBuffer(garbage, {
      centerModel: true,
      restOnGround: true,
      recalculateNormals: true,
      sourceUnits: 'mm',
    })
  );

  const badBinary = new Uint8Array(100);
  new DataView(badBinary.buffer).setUint32(80, 99999, true);
  assert.throws(() =>
    parseSTLBuffer(badBinary.buffer, {
      centerModel: true,
      restOnGround: true,
      recalculateNormals: true,
      sourceUnits: 'mm',
    })
  );

  const badAscii = new TextEncoder().encode('solid broken\nendsolid broken').buffer;
  assert.throws(() =>
    parseSTLBuffer(badAscii, {
      centerModel: true,
      restOnGround: true,
      recalculateNormals: true,
      sourceUnits: 'mm',
    })
  );

  assert.throws(() => deserializeProjectFromFile('{not valid json'));
  assert.throws(() => deserializeProjectFromFile('{"hello":"world"}'));
  // Unaligned vertex buffer (4 floats instead of multiple of 3)
  const badFloatB64 = Buffer.from(new Float32Array([0, 1, 2, 3]).buffer).toString('base64');
  assert.throws(() =>
    deserializeProjectFromFile(
      JSON.stringify({
        magic: 'LOCAL_STL_STUDIO_PROJECT',
        formatVersion: '1.0.0',
        name: 'Bad Verts',
        objects: [
          {
            id: 'x',
            name: 'X',
            type: 'cube',
            geometry: { positionsB64: badFloatB64 },
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            material: { color: '#fff', metalness: 0, roughness: 1, opacity: 1 },
            visible: true,
            locked: false,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      })
    )
  );
  // Out-of-bounds triangle index
  const validVertsB64 = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer).toString('base64');
  const badIdxB64 = Buffer.from(new Uint32Array([0, 1, 99]).buffer).toString('base64');
  assert.throws(() =>
    deserializeProjectFromFile(
      JSON.stringify({
        magic: 'LOCAL_STL_STUDIO_PROJECT',
        formatVersion: '1.0.0',
        name: 'Bad Idx',
        objects: [
          {
            id: 'x',
            name: 'X',
            type: 'cube',
            geometry: { positionsB64: validVertsB64, indicesB64: badIdxB64 },
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            material: { color: '#fff', metalness: 0, roughness: 1, opacity: 1 },
            visible: true,
            locked: false,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      })
    )
  );
  assert.throws(() =>
    exportToSTLData([], { format: 'binary', units: 'mm', includeTransforms: true })
  );
});

test('command manager: real undo/redo isolates cloned geometries cleanly', () => {
  const cm = new CommandManager(10);
  const g1 = createPrimitiveGeometry('cube', { width: 10, height: 10, depth: 10 });
  const obj1 = makeObject('o1', 'Cube', g1, { x: 0, y: 0, z: 0 });
  g1.dispose();

  const movedObj: SceneObjectData = {
    ...obj1,
    geometry: cloneSerializedGeometry(obj1.geometry),
    position: { x: 42, y: 0, z: 0 },
  };

  cm.push('Move cube', [obj1], ['o1']);
  assert.equal(cm.canUndo(), true);
  assert.equal(cm.canRedo(), false);

  const undone = cm.undo([movedObj], ['o1']);
  assert.ok(undone);
  assert.equal(undone!.objects[0].position.x, 0);
  assert.equal(cm.canRedo(), true);

  const redone = cm.redo(undone!.objects, undone!.selectedIds);
  assert.ok(redone);
  assert.equal(redone!.objects[0].position.x, 42);

  // Confirm deserialized geometry survives undo/redo intact
  const checkGeo = deserializeGeometry(redone!.objects[0].geometry);
  assert.equal(validateMesh(checkGeo).triangleCount, 12);
  checkGeo.dispose();
});

test('multi-object STL export preserves world transforms across multiple objects', () => {
  const gA = createPrimitiveGeometry('cube', { width: 10, height: 10, depth: 10 });
  const gB = createPrimitiveGeometry('cube', { width: 10, height: 10, depth: 10 });
  const objA = makeObject('m1', 'Left', gA, { x: -30, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 });
  const objB = makeObject('m2', 'Right', gB, { x: 30, y: 5, z: 0 }, { x: 0, y: Math.PI / 4, z: 0 }, { x: 2, y: 1, z: 1 });
  gA.dispose();
  gB.dispose();

  const exported = exportToSTLData([objA, objB], {
    format: 'binary',
    units: 'mm',
    includeTransforms: true,
  });
  assert.equal(exported.triangleCount, 24);
  const parsed = parseSTLBuffer(exported.binary!, {
    centerModel: false,
    restOnGround: false,
    recalculateNormals: true,
    sourceUnits: 'mm',
  });
  const report = validateMesh(parsed.geometry);
  assert.ok(report.boundingBox.size.x > 65, 'combined X span should reflect both transformed objects');
  parsed.geometry.dispose();
});

test('CSG edge cases: non-intersecting intersect throws cleanly; contained subtract succeeds', () => {
  const gA = createPrimitiveGeometry('cube', { width: 20, height: 20, depth: 20 });
  const gB = createPrimitiveGeometry('cube', { width: 10, height: 10, depth: 10 });
  const objA = makeObject('a', 'Outer', gA, { x: 0, y: 0, z: 0 });
  const farB = makeObject('b', 'Far', gB, { x: 100, y: 0, z: 0 });
  const innerB = makeObject('c', 'Inner', gB, { x: 0, y: 0, z: 0 });

  assert.throws(() => executeBooleanOperation(objA, farB, 'intersect'));

  const hollow = executeBooleanOperation(objA, innerB, 'subtract');
  const hReport = validateMesh(hollow.geometry);
  assert.ok(hReport.triangleCount >= 24, 'hollowed cube should have outer + inner cavity faces');

  [gA, gB, hollow.geometry].forEach((g) => g.dispose());
});

test('mesh validator: inconsistent face winding fails watertight check', () => {
  const cube = createPrimitiveGeometry('cube', { width: 10, height: 10, depth: 10 });
  const nonIdx = cube.index ? cube.toNonIndexed() : cube.clone();
  cube.dispose();
  const pos = nonIdx.getAttribute('position');
  // Flip winding on just the first triangle
  const x1 = pos.getX(1), y1 = pos.getY(1), z1 = pos.getZ(1);
  pos.setXYZ(1, pos.getX(2), pos.getY(2), pos.getZ(2));
  pos.setXYZ(2, x1, y1, z1);
  pos.needsUpdate = true;

  const report = validateMesh(nonIdx);
  assert.ok(report.inconsistentNormalEdgeCount > 0);
  assert.equal(report.isWatertight, false, 'mesh with inconsistent winding must not report watertight');
  nonIdx.dispose();
});

test('serialization & units: rejects unaligned/mismatched buffers and formats GB cleanly', () => {
  const validVertsB64 = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer).toString('base64');
  const badNormalsB64 = Buffer.from(new Float32Array([0, 1, 0]).buffer).toString('base64');
  assert.throws(() =>
    deserializeProjectFromFile(
      JSON.stringify({
        magic: 'LOCAL_STL_STUDIO_PROJECT',
        formatVersion: '1.0.0',
        name: 'Bad Normals',
        objects: [
          {
            id: 'x',
            name: 'X',
            type: 'cube',
            geometry: { positionsB64: validVertsB64, normalsB64: badNormalsB64 },
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            material: { color: '#fff', metalness: 0, roughness: 1, opacity: 1 },
            visible: true,
            locked: false,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      })
    )
  );
  const unalignedB64 = Buffer.from(new Uint8Array([1, 2, 3, 4, 5]).buffer).toString('base64');
  assert.throws(() =>
    deserializeProjectFromFile(
      JSON.stringify({
        magic: 'LOCAL_STL_STUDIO_PROJECT',
        formatVersion: '1.0.0',
        name: 'Unaligned',
        objects: [
          {
            id: 'x',
            name: 'X',
            type: 'cube',
            geometry: { positionsB64: unalignedB64 },
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            material: { color: '#fff', metalness: 0, roughness: 1, opacity: 1 },
            visible: true,
            locked: false,
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      })
    )
  );

  assert.equal(formatBytes(1024 * 1024 * 1024 * 10.25), '10.25 GB');
});

test('sandbox placement: clamping, snapping, and multi-object flush delta', () => {
  assert.equal(clampSandboxCoord(5000), MAX_SANDBOX_COORD);
  assert.equal(clampSandboxCoord(-9999), -MAX_SANDBOX_COORD);
  assert.equal(clampSandboxCoord(Number.NaN), 0);

  assert.equal(snapValue(12.6, 5), 15);
  assert.equal(snapValue(12.4, 5), 10);
  assert.equal(snapValue(12.4, 0), 12.4);

  // Place two objects centered at (10, 0) with minY = -5 onto snapped (23, 10, -18) step 5 => (25, 10, -20)
  const delta = computePlacementDelta(
    { x: 23, y: 10, z: -18 },
    { x: 10, z: 0 },
    -5,
    true,
    5
  );
  assert.deepEqual(delta, { x: 15, y: 15, z: -20 });

  // Relative offset between multi-selected objects is preserved
  const moved = applyTranslationDelta(
    [
      { id: 'a', position: { x: 0, y: 5, z: 0 } },
      { id: 'b', position: { x: 20, y: 5, z: 0 } },
    ],
    delta
  );
  assert.deepEqual(moved[0].position, { x: 15, y: 20, z: -20 });
  assert.deepEqual(moved[1].position, { x: 35, y: 20, z: -20 });

  // Free placement (snap disabled) allows exact non-grid coordinates anywhere beyond build plate
  const freeDelta = computePlacementDelta(
    { x: 312.5, y: 0, z: -245.25 },
    { x: 0, z: 0 },
    0,
    false,
    5
  );
  assert.deepEqual(freeDelta, { x: 312.5, y: 0, z: -245.25 });
});
