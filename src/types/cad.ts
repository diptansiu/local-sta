export type PrimitiveType =
  | 'cube'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'plane'
  | 'circle'
  | 'capsule'
  | 'tube'
  | 'prism'
  | 'triangular-prism'
  | 'tetrahedron'
  | 'octahedron'
  | 'icosahedron'
  | 'dodecahedron'
  | 'extruded-polygon'
  | 'imported-stl'
  | 'boolean-result'
  | 'custom-mesh';

export type UnitSystem = 'mm' | 'cm' | 'm' | 'in';

export type ViewMode =
  | 'solid'
  | 'solid-edges'
  | 'wireframe'
  | 'xray'
  | 'transparent'
  | 'normal';

export type ViewportQuality = 'auto' | 'high' | 'balanced';

export type CameraProjection = 'perspective' | 'orthographic';

export type CameraPreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export type TransformTool = 'select' | 'move' | 'place' | 'rotate' | 'scale';

export type ToolCategory = 'create' | 'edit' | 'transform' | 'mesh' | 'measure' | 'view';

export type ThemeMode = 'amoled' | 'graphite' | 'light';

export type AppView = 'home' | 'editor';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type BooleanOperationType = 'union' | 'subtract' | 'intersect';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MaterialConfig {
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
}

export interface PrimitiveParams {
  // Cube
  width?: number;
  height?: number;
  depth?: number;
  segments?: number;
  // Sphere / Circle / Tube / Torus / Capsule
  radius?: number;
  widthSegments?: number;
  heightSegments?: number;
  // Cylinder / Prism
  topRadius?: number;
  bottomRadius?: number;
  radialSegments?: number;
  sides?: number;
  // Torus / Tube
  tubeRadius?: number;
  tubularSegments?: number;
  arc?: number;
  // Capsule
  length?: number;
  capSegments?: number;
  // Polyhedra
  detail?: number;
  // Extruded Polygon
  polygonSides?: number;
  polygonRadius?: number;
  extrudeDepth?: number;
  bevelEnabled?: boolean;
  bevelSize?: number;
  // Imported / info
  sourceFileName?: string;
}

export interface SerializedGeometry {
  positions: Float32Array;
  normals?: Float32Array;
  indices?: Uint32Array;
}

export interface SceneObjectData {
  id: string;
  name: string;
  type: PrimitiveType;
  params?: PrimitiveParams;
  geometry: SerializedGeometry;
  position: Vec3;
  rotation: Vec3; // radians
  scale: Vec3;
  material: MaterialConfig;
  visible: boolean;
  locked: boolean;
  groupId?: string;
  groupName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CameraState {
  projection: CameraProjection;
  position: Vec3;
  target: Vec3;
  zoom?: number;
}

export interface SceneConfig {
  gridVisible: boolean;
  axesVisible: boolean;
  showBoundingBox: boolean;
  snapEnabled: boolean;
  snapStep: number; // in mm
  rotateSnapDeg: number;
  viewMode: ViewMode;
  units: UnitSystem;
  gridSize: number; // mm
  gridDivisions: number;
}

export interface ProjectRecord {
  id: string;
  formatVersion: string; // e.g. "1.0.0"
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  objects: SceneObjectData[];
  camera: CameraState;
  sceneConfig: SceneConfig;
  thumbnail?: string; // SVG data URL
  objectCount: number;
  totalTriangles: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  objectCount: number;
  totalTriangles: number;
  thumbnail?: string;
  units: UnitSystem;
}

export interface AppSettings {
  theme: ThemeMode;
  defaultUnits: UnitSystem;
  autosaveIntervalMs: number;
  defaultGridSize: number;
  defaultMaterialColor: string;
  showWelcomeTips: boolean;
  viewportQuality: ViewportQuality;
  defaultCamera: CameraPreset;
}

export interface MeshValidationReport {
  triangleCount: number;
  vertexCount: number;
  uniqueVertexCount: number;
  surfaceAreaMm2: number;
  signedVolumeMm3: number;
  boundingBox: {
    min: Vec3;
    max: Vec3;
    size: Vec3;
    center: Vec3;
  };
  estimatedMemoryBytes: number;
  isWatertight: boolean;
  openEdgeCount: number;
  nonManifoldEdgeCount: number;
  degenerateTriangleCount: number;
  inconsistentNormalEdgeCount: number;
  hasInvalidNumbers: boolean;
  warnings: string[];
}

export interface MeasurementResult {
  pointA: Vec3;
  pointB: Vec3;
  distanceMm: number;
  delta: Vec3;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

export const DEFAULT_SCENE_CONFIG: SceneConfig = {
  gridVisible: true,
  axesVisible: true,
  showBoundingBox: false,
  snapEnabled: false,
  snapStep: 1,
  rotateSnapDeg: 15,
  viewMode: 'solid-edges',
  units: 'mm',
  gridSize: 200,
  gridDivisions: 20,
};

export const DEFAULT_CAMERA_STATE: CameraState = {
  projection: 'perspective',
  position: { x: 85, y: 68, z: 95 },
  target: { x: 0, y: 12, z: 0 },
  zoom: 1,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'amoled',
  defaultUnits: 'mm',
  autosaveIntervalMs: 1200,
  defaultGridSize: 200,
  defaultMaterialColor: '#38bdf8',
  showWelcomeTips: true,
  viewportQuality: 'auto',
  defaultCamera: 'iso',
};
