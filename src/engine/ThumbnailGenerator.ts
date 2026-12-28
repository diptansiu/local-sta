import * as THREE from 'three';
import type { SceneObjectData } from '../types/cad';

/**
 * Generates a crisp isometric shaded SVG preview thumbnail from actual scene object geometry
 * without creating extra WebGL contexts (fast and reliable on iPad Safari & headless browsers).
 */
export function generateProjectThumbnail(objects: SceneObjectData[]): string {
  const width = 320;
  const height = 200;

  if (objects.length === 0) {
    const emptySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
      <rect width="${width}" height="${height}" fill="#090D14"/>
      <g stroke="rgba(148,163,184,0.14)" stroke-width="1">
        <line x1="60" y1="125" x2="160" y2="175"/>
        <line x1="160" y1="175" x2="260" y2="125"/>
        <line x1="260" y1="125" x2="160" y2="75"/>
        <line x1="160" y1="75" x2="60" y2="125"/>
      </g>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(emptySvg)}`;
  }

  // Sample triangles across objects (capped to keep SVG lightweight)
  interface ProjTri {
    x1: number; y1: number; x2: number; y2: number; x3: number; y3: number;
    depth: number; shade: number; color: string;
  }

  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const lightDir = new THREE.Vector3(0.55, 0.78, 0.65).normalize();

  // Isometric camera basis
  const camRight = new THREE.Vector3(0.707, 0, -0.707).normalize();
  const camUp = new THREE.Vector3(-0.354, 0.866, -0.354).normalize();
  const camFwd = new THREE.Vector3(0.577, 0.5, 0.577).normalize();

  const rawTris: ProjTri[] = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  const visibleObjs = objects.filter((o) => o.visible);

  for (const obj of visibleObjs) {
    euler.set(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ');
    quat.setFromEuler(euler);
    mat.compose(
      new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z),
      quat,
      new THREE.Vector3(obj.scale.x, obj.scale.y, obj.scale.z)
    );

    const pos = obj.geometry.positions;
    const idx = obj.geometry.indices;
    const triCount = Math.floor((idx ? idx.length : pos.length / 3) / 3);
    if (triCount === 0) continue;

    // Only stride for genuinely huge meshes (> 4000 triangles per object)
    const step = triCount > 4000 ? Math.ceil(triCount / 2500) : 1;
    for (let t = 0; t < triCount; t += step) {
      const i0 = (idx ? idx[t * 3] : t * 3) * 3;
      const i1 = (idx ? idx[t * 3 + 1] : t * 3 + 1) * 3;
      const i2 = (idx ? idx[t * 3 + 2] : t * 3 + 2) * 3;

      vA.set(pos[i0], pos[i0 + 1], pos[i0 + 2]).applyMatrix4(mat);
      vB.set(pos[i1], pos[i1 + 1], pos[i1 + 2]).applyMatrix4(mat);
      vC.set(pos[i2], pos[i2 + 1], pos[i2 + 2]).applyMatrix4(mat);

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      n.crossVectors(e1, e2);
      const len = n.length();
      if (len < 1e-6) continue;
      n.divideScalar(len);

      // Update bounds across all geometry
      const x1 = vA.dot(camRight), y1 = -vA.dot(camUp), d1 = vA.dot(camFwd);
      const x2 = vB.dot(camRight), y2 = -vB.dot(camUp), d2 = vB.dot(camFwd);
      const x3 = vC.dot(camRight), y3 = -vC.dot(camUp), d3 = vC.dot(camFwd);

      if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1;
      if (x2 < minX) minX = x2; if (x2 > maxX) maxX = x2;
      if (x3 < minX) minX = x3; if (x3 > maxX) maxX = x3;
      if (y1 < minY) minY = y1; if (y1 > maxY) maxY = y1;
      if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2;
      if (y3 < minY) minY = y3; if (y3 > maxY) maxY = y3;

      // Backface cull triangles facing away from the isometric camera
      if (n.dot(camFwd) < -0.05) continue;

      const shade = Math.max(0.26, Math.min(0.96, n.dot(lightDir) * 0.6 + 0.36));

      rawTris.push({
        x1, y1, x2, y2, x3, y3,
        depth: (d1 + d2 + d3) / 3,
        shade,
        color: obj.material.color || '#22d3ee',
      });
    }
  }

  rawTris.sort((a, b) => a.depth - b.depth);

  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const pad = 28;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const shadeColor = (hex: string, factor: number): string => {
    const clean = hex.replace('#', '');
    const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
    if (Number.isNaN(num)) return '#22d3ee';
    const r = Math.min(255, Math.round(((num >> 16) & 255) * factor));
    const g = Math.min(255, Math.round(((num >> 8) & 255) * factor));
    const b = Math.min(255, Math.round((num & 255) * factor));
    return `rgb(${r},${g},${b})`;
  };

  const paths = rawTris
    .map((tri) => {
      const p1x = (width * 0.5 + (tri.x1 - cx) * scale).toFixed(1);
      const p1y = (height * 0.5 + (tri.y1 - cy) * scale).toFixed(1);
      const p2x = (width * 0.5 + (tri.x2 - cx) * scale).toFixed(1);
      const p2y = (height * 0.5 + (tri.y2 - cy) * scale).toFixed(1);
      const p3x = (width * 0.5 + (tri.x3 - cx) * scale).toFixed(1);
      const p3y = (height * 0.5 + (tri.y3 - cy) * scale).toFixed(1);
      const fill = shadeColor(tri.color, tri.shade);
      return `<polygon points="${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}" fill="${fill}" stroke="rgba(255,255,255,0.12)" stroke-width="0.4"/>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
    <defs>
      <radialGradient id="g" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="#131B29"/>
        <stop offset="100%" stop-color="#070A0F"/>
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#g)"/>
    ${paths}
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
