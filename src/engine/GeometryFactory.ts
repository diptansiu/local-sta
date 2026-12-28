import * as THREE from 'three';
import type { PrimitiveParams, PrimitiveType, SerializedGeometry } from '../types/cad';

export const DEFAULT_PRIMITIVE_PARAMS: Record<string, PrimitiveParams> = {
  cube: { width: 28, height: 28, depth: 28, segments: 1 },
  sphere: { radius: 16, widthSegments: 32, heightSegments: 24 },
  cylinder: { topRadius: 14, bottomRadius: 14, height: 32, radialSegments: 32 },
  cone: { radius: 16, height: 32, radialSegments: 32 },
  torus: { radius: 18, tubeRadius: 6, radialSegments: 20, tubularSegments: 40, arc: Math.PI * 2 },
  plane: { width: 48, depth: 48, widthSegments: 1, heightSegments: 1 },
  circle: { radius: 22, radialSegments: 36 },
  capsule: { radius: 10, length: 20, capSegments: 8, radialSegments: 24 },
  tube: { radius: 18, tubeRadius: 4.5, tubularSegments: 48, radialSegments: 16 },
  prism: { topRadius: 16, bottomRadius: 16, height: 26, sides: 6 },
  'triangular-prism': { topRadius: 16, bottomRadius: 16, height: 26, sides: 3 },
  tetrahedron: { radius: 18, detail: 0 },
  octahedron: { radius: 18, detail: 0 },
  icosahedron: { radius: 18, detail: 0 },
  dodecahedron: { radius: 18, detail: 0 },
  'extruded-polygon': {
    polygonSides: 6,
    polygonRadius: 18,
    extrudeDepth: 12,
    bevelEnabled: true,
    bevelSize: 1.5,
  },
};

export function createPrimitiveGeometry(
  type: PrimitiveType,
  params: PrimitiveParams = {}
): THREE.BufferGeometry {
  const defaults = DEFAULT_PRIMITIVE_PARAMS[type] ?? {};
  const p = { ...defaults, ...params };
  let geometry: THREE.BufferGeometry;

  switch (type) {
    case 'cube': {
      const seg = Math.max(1, Math.min(32, Math.round(p.segments ?? 1)));
      geometry = new THREE.BoxGeometry(
        Math.max(0.1, p.width ?? 28),
        Math.max(0.1, p.height ?? 28),
        Math.max(0.1, p.depth ?? 28),
        seg,
        seg,
        seg
      );
      break;
    }
    case 'sphere': {
      const wSeg = Math.max(6, Math.min(96, Math.round(p.widthSegments ?? 32)));
      const hSeg = Math.max(4, Math.min(64, Math.round(p.heightSegments ?? 24)));
      geometry = new THREE.SphereGeometry(Math.max(0.1, p.radius ?? 16), wSeg, hSeg);
      break;
    }
    case 'cylinder': {
      const rSeg = Math.max(3, Math.min(96, Math.round(p.radialSegments ?? 32)));
      geometry = new THREE.CylinderGeometry(
        Math.max(0, p.topRadius ?? 14),
        Math.max(0, p.bottomRadius ?? 14),
        Math.max(0.1, p.height ?? 32),
        rSeg,
        1,
        false
      );
      break;
    }
    case 'cone': {
      const rSeg = Math.max(3, Math.min(96, Math.round(p.radialSegments ?? 32)));
      geometry = new THREE.ConeGeometry(
        Math.max(0.1, p.radius ?? 16),
        Math.max(0.1, p.height ?? 32),
        rSeg,
        1,
        false
      );
      break;
    }
    case 'torus': {
      const rSeg = Math.max(4, Math.min(64, Math.round(p.radialSegments ?? 20)));
      const tSeg = Math.max(8, Math.min(128, Math.round(p.tubularSegments ?? 40)));
      const arc = Math.max(0.2, Math.min(Math.PI * 2, p.arc ?? Math.PI * 2));
      geometry = new THREE.TorusGeometry(
        Math.max(0.5, p.radius ?? 18),
        Math.max(0.1, p.tubeRadius ?? 6),
        rSeg,
        tSeg,
        arc
      );
      geometry.rotateX(Math.PI / 2);
      break;
    }
    case 'plane': {
      const wSeg = Math.max(1, Math.min(64, Math.round(p.widthSegments ?? 1)));
      const hSeg = Math.max(1, Math.min(64, Math.round(p.heightSegments ?? 1)));
      geometry = new THREE.PlaneGeometry(
        Math.max(0.5, p.width ?? 48),
        Math.max(0.5, p.depth ?? 48),
        wSeg,
        hSeg
      );
      geometry.rotateX(-Math.PI / 2);
      break;
    }
    case 'circle': {
      const seg = Math.max(3, Math.min(96, Math.round(p.radialSegments ?? 36)));
      geometry = new THREE.CircleGeometry(Math.max(0.1, p.radius ?? 22), seg);
      geometry.rotateX(-Math.PI / 2);
      break;
    }
    case 'capsule': {
      const cSeg = Math.max(2, Math.min(32, Math.round(p.capSegments ?? 8)));
      const rSeg = Math.max(6, Math.min(64, Math.round(p.radialSegments ?? 24)));
      geometry = new THREE.CapsuleGeometry(
        Math.max(0.1, p.radius ?? 10),
        Math.max(0.1, p.length ?? 20),
        cSeg,
        rSeg
      );
      break;
    }
    case 'tube': {
      const r = Math.max(2, p.radius ?? 18);
      const tr = Math.max(0.2, p.tubeRadius ?? 4.5);
      const tSeg = Math.max(8, Math.min(128, Math.round(p.tubularSegments ?? 48)));
      const rSeg = Math.max(4, Math.min(48, Math.round(p.radialSegments ?? 16)));
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-r, 0, 0),
        new THREE.Vector3(-r * 0.72, r * 0.72, 0),
        new THREE.Vector3(0, r, 0),
        new THREE.Vector3(r * 0.72, r * 0.72, 0),
        new THREE.Vector3(r, 0, 0),
      ]);
      geometry = new THREE.TubeGeometry(curve, tSeg, tr, rSeg, false);
      break;
    }
    case 'prism': {
      const sides = Math.max(3, Math.min(32, Math.round(p.sides ?? 6)));
      geometry = new THREE.CylinderGeometry(
        Math.max(0.1, p.topRadius ?? 16),
        Math.max(0.1, p.bottomRadius ?? 16),
        Math.max(0.1, p.height ?? 26),
        sides,
        1,
        false
      );
      break;
    }
    case 'triangular-prism': {
      geometry = new THREE.CylinderGeometry(
        Math.max(0.1, p.topRadius ?? 16),
        Math.max(0.1, p.bottomRadius ?? 16),
        Math.max(0.1, p.height ?? 26),
        3,
        1,
        false
      );
      break;
    }
    case 'tetrahedron': {
      const detail = Math.max(0, Math.min(4, Math.round(p.detail ?? 0)));
      geometry = new THREE.TetrahedronGeometry(Math.max(0.5, p.radius ?? 18), detail);
      break;
    }
    case 'octahedron': {
      const detail = Math.max(0, Math.min(4, Math.round(p.detail ?? 0)));
      geometry = new THREE.OctahedronGeometry(Math.max(0.5, p.radius ?? 18), detail);
      break;
    }
    case 'icosahedron': {
      const detail = Math.max(0, Math.min(4, Math.round(p.detail ?? 0)));
      geometry = new THREE.IcosahedronGeometry(Math.max(0.5, p.radius ?? 18), detail);
      break;
    }
    case 'dodecahedron': {
      const detail = Math.max(0, Math.min(4, Math.round(p.detail ?? 0)));
      geometry = new THREE.DodecahedronGeometry(Math.max(0.5, p.radius ?? 18), detail);
      break;
    }
    case 'extruded-polygon': {
      const sides = Math.max(3, Math.min(24, Math.round(p.polygonSides ?? 6)));
      const radius = Math.max(1, p.polygonRadius ?? 18);
      const depth = Math.max(0.5, p.extrudeDepth ?? 12);
      const bevelEnabled = p.bevelEnabled ?? true;
      const bevelSize = bevelEnabled ? Math.max(0.1, Math.min(radius * 0.25, p.bevelSize ?? 1.5)) : 0;

      const shape = new THREE.Shape();
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();

      geometry = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled,
        bevelSegments: bevelEnabled ? 2 : 0,
        steps: 1,
        bevelSize,
        bevelThickness: bevelEnabled ? bevelSize : 0,
      });
      geometry.rotateX(-Math.PI / 2);
      geometry.center();
      break;
    }
    default: {
      geometry = new THREE.BoxGeometry(20, 20, 20);
      break;
    }
  }

  // Ensure valid normals and bounding info
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function serializeGeometry(geometry: THREE.BufferGeometry): SerializedGeometry {
  const posAttr = geometry.getAttribute('position');
  if (!posAttr) {
    throw new Error('Geometry has no position attribute to serialize.');
  }
  const positions = new Float32Array(posAttr.array);

  const normAttr = geometry.getAttribute('normal');
  const normals = normAttr ? new Float32Array(normAttr.array) : undefined;

  const indexAttr = geometry.getIndex();
  let indices: Uint32Array | undefined;
  if (indexAttr) {
    indices = new Uint32Array(indexAttr.array.length);
    for (let i = 0; i < indexAttr.array.length; i++) {
      indices[i] = indexAttr.array[i];
    }
  }

  return { positions, normals, indices };
}

export function deserializeGeometry(data: SerializedGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const pos = data.positions instanceof Float32Array
    ? new Float32Array(data.positions)
    : new Float32Array(data.positions);
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));

  if (data.indices && data.indices.length > 0) {
    const idx = data.indices instanceof Uint32Array
      ? new Uint32Array(data.indices)
      : new Uint32Array(data.indices);
    geometry.setIndex(new THREE.BufferAttribute(idx, 1));
  }

  if (data.normals && data.normals.length === pos.length) {
    const norm = data.normals instanceof Float32Array
      ? new Float32Array(data.normals)
      : new Float32Array(data.normals);
    geometry.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  } else {
    geometry.computeVertexNormals();
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function getGeometryCenterYOffset(geometry: THREE.BufferGeometry): number {
  geometry.computeBoundingBox();
  if (!geometry.boundingBox) return 0;
  return -geometry.boundingBox.min.y;
}

export function cloneSerializedGeometry(data: SerializedGeometry): SerializedGeometry {
  return {
    positions: new Float32Array(data.positions),
    normals: data.normals ? new Float32Array(data.normals) : undefined,
    indices: data.indices ? new Uint32Array(data.indices) : undefined,
  };
}
