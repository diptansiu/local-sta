import type { ProjectRecord, SceneObjectData } from '../types/cad';
import { DEFAULT_CAMERA_STATE, DEFAULT_SCENE_CONFIG } from '../types/cad';

export const PROJECT_FORMAT_VERSION = '1.0.0';
export const PROJECT_FILE_EXTENSION = '.localstl';

function uint8ToBase64(bytes: Uint8Array): string {
  // Works in both Browser and Node.js
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).slice();
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface SerializedProjectObjectDTO extends Omit<SceneObjectData, 'geometry'> {
  geometry: {
    positionsB64: string;
    normalsB64?: string;
    indicesB64?: string;
  };
}

interface ProjectFileDTO {
  magic: 'LOCAL_STL_STUDIO_PROJECT';
  formatVersion: string;
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  camera: ProjectRecord['camera'];
  sceneConfig: ProjectRecord['sceneConfig'];
  thumbnail?: string;
  objects: SerializedProjectObjectDTO[];
}

export function serializeProjectToFile(project: ProjectRecord): string {
  const dto: ProjectFileDTO = {
    magic: 'LOCAL_STL_STUDIO_PROJECT',
    formatVersion: PROJECT_FORMAT_VERSION,
    id: project.id,
    name: project.name,
    description: project.description,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    camera: project.camera,
    sceneConfig: project.sceneConfig,
    thumbnail: project.thumbnail,
    objects: project.objects.map((obj) => ({
      ...obj,
      geometry: {
        positionsB64: uint8ToBase64(
          new Uint8Array(
            obj.geometry.positions.buffer,
            obj.geometry.positions.byteOffset,
            obj.geometry.positions.byteLength
          )
        ),
        normalsB64: obj.geometry.normals
          ? uint8ToBase64(
              new Uint8Array(
                obj.geometry.normals.buffer,
                obj.geometry.normals.byteOffset,
                obj.geometry.normals.byteLength
              )
            )
          : undefined,
        indicesB64: obj.geometry.indices
          ? uint8ToBase64(
              new Uint8Array(
                obj.geometry.indices.buffer,
                obj.geometry.indices.byteOffset,
                obj.geometry.indices.byteLength
              )
            )
          : undefined,
      },
    })),
  };

  return JSON.stringify(dto);
}

export function deserializeProjectFromFile(jsonText: string): ProjectRecord {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid .localstl project file: malformed JSON.');
  }

  const dto = parsed as Partial<ProjectFileDTO>;
  if (!dto || dto.magic !== 'LOCAL_STL_STUDIO_PROJECT' || !Array.isArray(dto.objects)) {
    throw new Error('Invalid .localstl project file: unrecognized format header.');
  }

  let totalTriangles = 0;
  const objects: SceneObjectData[] = dto.objects.map((raw) => {
    if (!raw || !raw.geometry || typeof raw.geometry.positionsB64 !== 'string') {
      throw new Error('Invalid .localstl project file: object missing geometry data.');
    }
    const posBytes = base64ToUint8(raw.geometry.positionsB64);
    if (posBytes.byteLength % 4 !== 0) {
      throw new Error('Invalid .localstl project file: vertex buffer byte length is not 32-bit aligned.');
    }
    const positions = new Float32Array(
      posBytes.buffer,
      posBytes.byteOffset,
      posBytes.byteLength / 4
    ).slice();

    if (positions.length % 3 !== 0) {
      throw new Error('Invalid .localstl project file: vertex buffer is not aligned to XYZ triplets.');
    }
    for (let i = 0; i < positions.length; i++) {
      if (!Number.isFinite(positions[i])) {
        throw new Error('Invalid .localstl project file: contains NaN or infinite coordinates.');
      }
    }

    let normals: Float32Array | undefined;
    if (raw.geometry.normalsB64) {
      const nBytes = base64ToUint8(raw.geometry.normalsB64);
      if (nBytes.byteLength % 4 !== 0) {
        throw new Error('Invalid .localstl project file: normals buffer byte length is not 32-bit aligned.');
      }
      normals = new Float32Array(
        nBytes.buffer,
        nBytes.byteOffset,
        nBytes.byteLength / 4
      ).slice();
      if (normals.length !== positions.length) {
        throw new Error('Invalid .localstl project file: normals buffer length does not match vertices.');
      }
    }

    let indices: Uint32Array | undefined;
    if (raw.geometry.indicesB64) {
      const iBytes = base64ToUint8(raw.geometry.indicesB64);
      if (iBytes.byteLength % 4 !== 0) {
        throw new Error('Invalid .localstl project file: index buffer byte length is not 32-bit aligned.');
      }
      indices = new Uint32Array(
        iBytes.buffer,
        iBytes.byteOffset,
        iBytes.byteLength / 4
      ).slice();
      const maxVert = positions.length / 3;
      for (let i = 0; i < indices.length; i++) {
        if (indices[i] >= maxVert) {
          throw new Error('Invalid .localstl project file: triangle index out of bounds.');
        }
      }
    }

    totalTriangles += Math.floor((indices ? indices.length : positions.length / 3) / 3);

    return {
      ...raw,
      geometry: { positions, normals, indices },
    };
  });

  return {
    id: dto.id || `proj_${Date.now()}`,
    formatVersion: dto.formatVersion || PROJECT_FORMAT_VERSION,
    name: dto.name || 'Imported Project',
    description: dto.description,
    createdAt: dto.createdAt || Date.now(),
    updatedAt: dto.updatedAt || Date.now(),
    camera: dto.camera || { ...DEFAULT_CAMERA_STATE },
    sceneConfig: { ...DEFAULT_SCENE_CONFIG, ...(dto.sceneConfig || {}) },
    thumbnail: dto.thumbnail,
    objects,
    objectCount: objects.length,
    totalTriangles,
  };
}
