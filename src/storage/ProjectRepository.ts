import { db } from './Database';
import type {
  AppSettings,
  ProjectRecord,
  ProjectSummary,
  SceneConfig,
  SceneObjectData,
} from '../types/cad';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_CAMERA_STATE,
  DEFAULT_SCENE_CONFIG,
} from '../types/cad';
import {
  cloneSerializedGeometry,
  createPrimitiveGeometry,
  getGeometryCenterYOffset,
  serializeGeometry,
} from '../engine/GeometryFactory';
import { executeBooleanOperation } from '../engine/BooleanOperations';
import { generateProjectThumbnail } from '../engine/ThumbnailGenerator';
import { PROJECT_FORMAT_VERSION } from '../engine/Serialization';
import { createId } from '../utils/ids';

export function computeProjectStats(objects: SceneObjectData[]): {
  objectCount: number;
  totalTriangles: number;
} {
  let totalTriangles = 0;
  for (const obj of objects) {
    const idxLen = obj.geometry.indices?.length;
    const vertLen = obj.geometry.positions.length / 3;
    totalTriangles += Math.floor((idxLen ? idxLen : vertLen) / 3);
  }
  return { objectCount: objects.length, totalTriangles };
}

function buildStarterBracketProject(): ProjectRecord {
  const now = Date.now();
  const baseGeo = createPrimitiveGeometry('cube', { width: 56, height: 10, depth: 36 });
  const baseObj: SceneObjectData = {
    id: createId('obj'),
    name: 'Mounting Plate',
    type: 'cube',
    params: { width: 56, height: 10, depth: 36 },
    geometry: serializeGeometry(baseGeo),
    position: { x: 0, y: 5, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    material: { color: '#22d3ee', metalness: 0.35, roughness: 0.38, opacity: 1 },
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  };
  baseGeo.dispose();

  const bossGeo = createPrimitiveGeometry('cylinder', {
    topRadius: 13,
    bottomRadius: 15,
    height: 22,
    radialSegments: 32,
  });
  const bossObj: SceneObjectData = {
    id: createId('obj'),
    name: 'Center Boss',
    type: 'cylinder',
    params: { topRadius: 13, bottomRadius: 15, height: 22, radialSegments: 32 },
    geometry: serializeGeometry(bossGeo),
    position: { x: 0, y: 21, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    material: { color: '#94a3b8', metalness: 0.65, roughness: 0.28, opacity: 1 },
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  };
  bossGeo.dispose();

  // Subtract center bore via real CSG
  let boreBoss = bossObj;
  try {
    const holeGeo = createPrimitiveGeometry('cylinder', {
      topRadius: 7,
      bottomRadius: 7,
      height: 34,
      radialSegments: 28,
    });
    const holeTool: SceneObjectData = {
      ...bossObj,
      id: '__seed_hole__',
      geometry: serializeGeometry(holeGeo),
    };
    holeGeo.dispose();
    const res = executeBooleanOperation(bossObj, holeTool, 'subtract');
    boreBoss = {
      ...bossObj,
      type: 'boolean-result',
      geometry: serializeGeometry(res.geometry),
      position: res.center,
    };
    res.geometry.dispose();
  } catch {
    // Fallback to solid cylinder if CSG unexpectedly fails
  }

  const boltGeo = createPrimitiveGeometry('prism', {
    topRadius: 4.5,
    bottomRadius: 4.5,
    height: 6,
    sides: 6,
  });
  const boltGeoData = serializeGeometry(boltGeo);
  boltGeo.dispose();

  const boltLeft: SceneObjectData = {
    id: createId('obj'),
    name: 'Hex Standoff L',
    type: 'prism',
    params: { topRadius: 4.5, bottomRadius: 4.5, height: 6, sides: 6 },
    geometry: cloneSerializedGeometry(boltGeoData),
    position: { x: -20, y: 13, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    material: { color: '#8b5cf6', metalness: 0.55, roughness: 0.35, opacity: 1 },
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  };

  const boltRight: SceneObjectData = {
    ...boltLeft,
    id: createId('obj'),
    name: 'Hex Standoff R',
    geometry: cloneSerializedGeometry(boltGeoData),
    position: { x: 20, y: 13, z: 0 },
  };

  const objects = [baseObj, boreBoss, boltLeft, boltRight];
  const stats = computeProjectStats(objects);
  return {
    id: createId('proj'),
    formatVersion: PROJECT_FORMAT_VERSION,
    name: 'Calibration Mount',
    description: 'Starter parametric mounting plate with CSG bored center boss and hex standoffs.',
    createdAt: now,
    updatedAt: now,
    objects,
    camera: { ...DEFAULT_CAMERA_STATE, position: { x: 76, y: 56, z: 82 }, target: { x: 0, y: 12, z: 0 } },
    sceneConfig: { ...DEFAULT_SCENE_CONFIG },
    thumbnail: generateProjectThumbnail(objects),
    ...stats,
  };
}

function buildStarterTorusFlangeProject(): ProjectRecord {
  const now = Date.now() - 1000 * 60 * 140;
  const ringGeo = createPrimitiveGeometry('torus', {
    radius: 20,
    tubeRadius: 5,
    radialSegments: 20,
    tubularSegments: 40,
  });
  const yOff = getGeometryCenterYOffset(ringGeo);
  const ringObj: SceneObjectData = {
    id: createId('obj'),
    name: 'Seal Ring',
    type: 'torus',
    params: { radius: 20, tubeRadius: 5, radialSegments: 20, tubularSegments: 40 },
    geometry: serializeGeometry(ringGeo),
    position: { x: 0, y: yOff, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    material: { color: '#38bdf8', metalness: 0.25, roughness: 0.45, opacity: 1 },
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  };
  ringGeo.dispose();

  const hexGeo = createPrimitiveGeometry('extruded-polygon', {
    polygonSides: 6,
    polygonRadius: 15,
    extrudeDepth: 14,
    bevelEnabled: true,
    bevelSize: 1.5,
  });
  const hexOff = getGeometryCenterYOffset(hexGeo);
  const hexObj: SceneObjectData = {
    id: createId('obj'),
    name: 'Beveled Core',
    type: 'extruded-polygon',
    params: { polygonSides: 6, polygonRadius: 15, extrudeDepth: 14, bevelEnabled: true, bevelSize: 1.5 },
    geometry: serializeGeometry(hexGeo),
    position: { x: 0, y: hexOff, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    material: { color: '#a78bfa', metalness: 0.5, roughness: 0.3, opacity: 1 },
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  };
  hexGeo.dispose();

  const objects = [ringObj, hexObj];
  const stats = computeProjectStats(objects);
  return {
    id: createId('proj'),
    formatVersion: PROJECT_FORMAT_VERSION,
    name: 'Hex Flange Coupling',
    description: 'Beveled hexagonal hub paired with a precision torus seal ring.',
    createdAt: now,
    updatedAt: now,
    objects,
    camera: { ...DEFAULT_CAMERA_STATE, position: { x: 64, y: 48, z: 68 }, target: { x: 0, y: 8, z: 0 } },
    sceneConfig: { ...DEFAULT_SCENE_CONFIG },
    thumbnail: generateProjectThumbnail(objects),
    ...stats,
  };
}

export class ProjectRepository {
  async ensureSeeded(): Promise<void> {
    const count = await db.projects.count();
    if (count > 0) return;
    const starter1 = buildStarterBracketProject();
    const starter2 = buildStarterTorusFlangeProject();
    await db.projects.bulkPut([starter1, starter2]);
  }

  async listSummaries(): Promise<ProjectSummary[]> {
    const rows = await db.projects.orderBy('updatedAt').reverse().toArray();
    return rows.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      objectCount: p.objectCount ?? p.objects.length,
      totalTriangles: p.totalTriangles ?? computeProjectStats(p.objects).totalTriangles,
      thumbnail: p.thumbnail,
      units: p.sceneConfig?.units ?? 'mm',
    }));
  }

  async getById(id: string): Promise<ProjectRecord | undefined> {
    return db.projects.get(id);
  }

  async getMostRecent(): Promise<ProjectRecord | undefined> {
    return db.projects.orderBy('updatedAt').reverse().first();
  }

  async create(options: {
    name: string;
    description?: string;
    units?: SceneConfig['units'];
    gridSize?: number;
    starterPrimitive?: 'empty' | 'cube' | 'cylinder';
  }): Promise<ProjectRecord> {
    const now = Date.now();
    const objects: SceneObjectData[] = [];

    if (options.starterPrimitive === 'cube' || options.starterPrimitive === 'cylinder') {
      const geo = createPrimitiveGeometry(options.starterPrimitive);
      const yOff = getGeometryCenterYOffset(geo);
      objects.push({
        id: createId('obj'),
        name: options.starterPrimitive === 'cube' ? 'Base Cube' : 'Base Cylinder',
        type: options.starterPrimitive,
        geometry: serializeGeometry(geo),
        position: { x: 0, y: yOff, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        material: { color: '#22d3ee', metalness: 0.3, roughness: 0.4, opacity: 1 },
        visible: true,
        locked: false,
        createdAt: now,
        updatedAt: now,
      });
      geo.dispose();
    }

    const sceneConfig: SceneConfig = {
      ...DEFAULT_SCENE_CONFIG,
      units: options.units ?? 'mm',
      gridSize: options.gridSize ?? 200,
    };
    const stats = computeProjectStats(objects);
    const project: ProjectRecord = {
      id: createId('proj'),
      formatVersion: PROJECT_FORMAT_VERSION,
      name: options.name.trim() || 'Untitled Project',
      description: options.description?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      objects,
      camera: { ...DEFAULT_CAMERA_STATE },
      sceneConfig,
      thumbnail: generateProjectThumbnail(objects),
      ...stats,
    };

    await db.projects.put(project);
    return project;
  }

  async save(project: ProjectRecord): Promise<ProjectRecord> {
    const stats = computeProjectStats(project.objects);
    const record: ProjectRecord = {
      ...project,
      formatVersion: PROJECT_FORMAT_VERSION,
      updatedAt: Date.now(),
      thumbnail: generateProjectThumbnail(project.objects),
      ...stats,
    };
    await db.projects.put(record);
    return record;
  }

  async rename(id: string, name: string): Promise<ProjectRecord | undefined> {
    const existing = await db.projects.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, name: name.trim() || existing.name, updatedAt: Date.now() };
    await db.projects.put(updated);
    return updated;
  }

  async duplicate(id: string, newName?: string): Promise<ProjectRecord | undefined> {
    const existing = await db.projects.get(id);
    if (!existing) return undefined;
    const now = Date.now();
    const copy: ProjectRecord = {
      ...existing,
      id: createId('proj'),
      name: newName?.trim() || `${existing.name} Copy`,
      createdAt: now,
      updatedAt: now,
      objects: existing.objects.map((o) => ({
        ...o,
        id: createId('obj'),
        geometry: cloneSerializedGeometry(o.geometry),
      })),
    };
    await db.projects.put(copy);
    return copy;
  }

  async delete(id: string): Promise<void> {
    await db.projects.delete(id);
  }

  async loadSettings(): Promise<AppSettings> {
    try {
      const entry = await db.settings.get('app_settings');
      if (entry?.value) return { ...DEFAULT_APP_SETTINGS, ...entry.value };
    } catch {
      // Fallback to defaults if IndexedDB unavailable
    }
    return { ...DEFAULT_APP_SETTINGS };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await db.settings.put({ key: 'app_settings', value: settings });
  }

  async getStorageDetails(): Promise<{
    totalBytes: number;
    projects: {
      id: string;
      name: string;
      objectCount: number;
      totalTriangles: number;
      bytes: number;
      updatedAt: number;
    }[];
  }> {
    const rows = await db.projects.orderBy('updatedAt').reverse().toArray();
    let totalBytes = 0;
    const projects = rows.map((p) => {
      let bytes = (p.thumbnail?.length ?? 0) + (p.name?.length ?? 0) + (p.description?.length ?? 0) + 256;
      for (const obj of p.objects) {
        bytes += obj.geometry.positions.byteLength;
        bytes += obj.geometry.normals?.byteLength ?? 0;
        bytes += obj.geometry.indices?.byteLength ?? 0;
        bytes += 256;
      }
      totalBytes += bytes;
      return {
        id: p.id,
        name: p.name,
        objectCount: p.objectCount ?? p.objects.length,
        totalTriangles: p.totalTriangles ?? computeProjectStats(p.objects).totalTriangles,
        bytes,
        updatedAt: p.updatedAt,
      };
    });
    return { totalBytes, projects };
  }
}

export const projectRepository = new ProjectRepository();
