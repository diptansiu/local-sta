import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  CameraProjection,
  CameraState,
  MeasurementResult,
  SceneConfig,
  SceneObjectData,
  ThemeMode,
  TransformTool,
  Vec3,
  ViewMode,
  ViewportQuality,
} from '../types/cad';
import { deserializeGeometry } from './GeometryFactory';
import { computePlacementDelta } from './Placement';

export interface TransformUpdateItem {
  id: string;
  pos: Vec3;
  rot: Vec3;
  scale: Vec3;
}

export interface SceneManagerCallbacks {
  onSelectObject: (id: string | null, additive: boolean) => void;
  onTransformEnd: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformDrag?: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformMultiEnd?: (updates: TransformUpdateItem[]) => void;
  onTransformMultiDrag?: (updates: TransformUpdateItem[]) => void;
  onMeasurePoint?: (point: Vec3) => void;
  onCameraChange?: (state: CameraState) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Manages the Three.js WebGL scene, cameras, lighting, controls, picking, and object lifecycle.
 * Uses on-demand rendering and software-WebGL pacing so headless browsers and iPads stay responsive.
 */
export class SceneManager {
  private container: HTMLElement;
  private callbacks: SceneManagerCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private activeProjection: CameraProjection = 'perspective';
  private orbitControls: OrbitControls;
  private transformControls: TransformControls;
  private isSoftwareGl: boolean;

  private gridHelper: THREE.GridHelper;
  private bedPlane: THREE.Mesh;
  private axesGroup: THREE.Group;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private objectMeshes = new Map<string, THREE.Mesh>();
  private standardMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private normalMaterial: THREE.MeshNormalMaterial;
  private edgeLines = new Map<string, THREE.LineSegments>();
  private selectionBoxes = new Map<string, THREE.BoxHelper>();
  private allBoundsBoxes = new Map<string, THREE.BoxHelper>();
  private measurementGroup = new THREE.Group();
  private placeMarker: THREE.Group;
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private selectedIds = new Set<string>();
  private primarySelectedId: string | null = null;
  private activeTool: TransformTool = 'select';
  private measureMode = false;
  private showBoundingBox = false;
  private snapEnabled = false;
  private snapStep = 1;
  private viewMode: ViewMode = 'solid-edges';
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingGizmo = false;
  private isDraggingPlace = false;
  private activePlacePointerId: number | null = null;
  private activePointerIds = new Set<number>();
  private gizmoDragStartPrimaryPos = new THREE.Vector3();
  private gizmoDragSiblings = new Map<string, THREE.Vector3>();
  private resizeObserver: ResizeObserver;

  // On-demand render & transition state
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private disposed = false;

  // Smooth camera transition target
  private camTransition: {
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
    lastTime: number;
  } = {
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
    lastTime: 0,
  };

  // Scratch vectors to avoid per-frame allocations
  private readonly _box = new THREE.Box3();
  private readonly _size = new THREE.Vector3();
  private readonly _center = new THREE.Vector3();
  private readonly _camDir = new THREE.Vector3();
  private readonly _tmpVec = new THREE.Vector3();
  private readonly _planeHit = new THREE.Vector3();

  private cameraSaveTimer: number | null = null;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onPointerCancelBound: (e: PointerEvent) => void;
  private onPointerLeaveBound: () => void;

  constructor(container: HTMLElement, callbacks: SceneManagerCallbacks, theme: ThemeMode = 'amoled') {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'stl-viewport-canvas');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });

    // Procedural studio reflection environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    // Cameras
    this.perspCamera = new THREE.PerspectiveCamera(42, width / height, 0.1, 4000);
    this.perspCamera.position.set(85, 68, 95);

    const frustum = 90;
    const aspect = width / height;
    this.orthoCamera = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      -2000,
      4000
    );
    this.orthoCamera.position.copy(this.perspCamera.position);

    // 3-point warm/cool studio lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4e6, 1.45);
    this.keyLight.position.set(110, 160, 90);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 450;
    const d = 120;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.04;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x67e8f9, 0.65);
    this.rimLight.position.set(-100, 70, -110);
    this.scene.add(this.rimLight);

    // Build plate grid + subtle shadow receiver plane
    this.gridHelper = new THREE.GridHelper(200, 20, 0x22d3ee, 0x1f2937);
    this.gridHelper.position.y = 0.02;
    this.scene.add(this.gridHelper);

    const bedGeo = new THREE.PlaneGeometry(200, 200);
    bedGeo.rotateX(-Math.PI / 2);
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0x0c1118,
      roughness: 0.9,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    this.bedPlane = new THREE.Mesh(bedGeo, bedMat);
    this.bedPlane.receiveShadow = true;
    this.bedPlane.position.y = -0.02;
    this.scene.add(this.bedPlane);

    // World Axes
    this.axesGroup = this.createAxesGroup(45);
    this.scene.add(this.axesGroup);

    // Measurement visuals
    this.scene.add(this.measurementGroup);

    // Sandbox placement target reticle (ring + dot)
    this.placeMarker = this.createPlaceMarker();
    this.placeMarker.visible = false;
    this.scene.add(this.placeMarker);

    // Controls
    this.orbitControls = new OrbitControls(this.getActiveCamera(), this.renderer.domElement);
    this.orbitControls.enableDamping = !this.isSoftwareGl;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.screenSpacePanning = true;
    this.orbitControls.minDistance = 5;
    this.orbitControls.maxDistance = 1200;
    this.orbitControls.target.set(0, 12, 0);
    this.orbitControls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    this.orbitControls.addEventListener('start', () => {
      this.camTransition.active = false;
    });
    this.orbitControls.addEventListener('change', () => {
      this.requestRender();
      this.scheduleCameraReport();
    });

    this.transformControls = new TransformControls(
      this.getActiveCamera(),
      this.renderer.domElement
    );
    this.transformControls.setSize(0.85);
    this.scene.add(this.transformControls.getHelper());

    this.transformControls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean(ev.value);
      this.isDraggingGizmo = dragging;
      this.orbitControls.enabled = !dragging;
      if (dragging && this.primarySelectedId) {
        const primaryMesh = this.objectMeshes.get(this.primarySelectedId);
        if (primaryMesh) {
          this.gizmoDragStartPrimaryPos.copy(primaryMesh.position);
          this.gizmoDragSiblings.clear();
          if (this.activeTool === 'move') {
            for (const id of this.selectedIds) {
              if (id === this.primarySelectedId) continue;
              const sibling = this.objectMeshes.get(id);
              if (sibling && sibling.visible && !sibling.userData.locked) {
                this.gizmoDragSiblings.set(id, sibling.position.clone());
              }
            }
          }
        }
      } else if (!dragging && this.primarySelectedId) {
        if (this.gizmoDragSiblings.size > 0 && this.callbacks.onTransformMultiEnd) {
          const updates = this.collectTransformUpdates(this.getUnlockedSelectedIds());
          if (updates.length > 0) this.callbacks.onTransformMultiEnd(updates);
        } else {
          const mesh = this.objectMeshes.get(this.primarySelectedId);
          if (mesh) {
            this.callbacks.onTransformEnd(
              this.primarySelectedId,
              { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
              { x: mesh.rotation.x, y: mesh.rotation.y, z: mesh.rotation.z },
              { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z }
            );
          }
        }
        this.gizmoDragSiblings.clear();
      }
      this.requestRender();
    });

    this.transformControls.addEventListener('objectChange', () => {
      if (this.primarySelectedId) {
        const mesh = this.objectMeshes.get(this.primarySelectedId);
        if (mesh) {
          this.syncHelpersForObject(this.primarySelectedId, mesh);

          if (this.isDraggingGizmo && this.gizmoDragSiblings.size > 0) {
            const dx = mesh.position.x - this.gizmoDragStartPrimaryPos.x;
            const dy = mesh.position.y - this.gizmoDragStartPrimaryPos.y;
            const dz = mesh.position.z - this.gizmoDragStartPrimaryPos.z;
            for (const [id, startPos] of this.gizmoDragSiblings.entries()) {
              const sib = this.objectMeshes.get(id);
              if (!sib) continue;
              sib.position.set(startPos.x + dx, startPos.y + dy, startPos.z + dz);
              this.syncHelpersForObject(id, sib);
            }
            if (this.callbacks.onTransformMultiDrag) {
              this.callbacks.onTransformMultiDrag(
                this.collectTransformUpdates(this.getUnlockedSelectedIds())
              );
            }
          } else if (this.isDraggingGizmo) {
            this.callbacks.onTransformDrag?.(
              this.primarySelectedId,
              { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
              { x: mesh.rotation.x, y: mesh.rotation.y, z: mesh.rotation.z },
              { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z }
            );
          }
        }
      }
      this.requestRender();
    });

    this.applyTheme(theme);

    // Events
    this.onPointerDownBound = (e) => {
      this.activePointerIds.add(e.pointerId);
      this.pointerDownPos = { x: e.clientX, y: e.clientY };

      // If a second finger touches during a Place drag (pinch/zoom on iPad), yield to OrbitControls
      if (this.activePointerIds.size > 1 && this.isDraggingPlace) {
        this.finishPlaceDrag(true);
        return;
      }

      if (
        this.activeTool === 'place' &&
        !this.measureMode &&
        this.activePointerIds.size === 1 &&
        e.button === 0 &&
        !(e.shiftKey || e.metaKey || e.ctrlKey)
      ) {
        const unlockedIds = this.getUnlockedSelectedIds();
        if (unlockedIds.length > 0 && this.hitsAnyObject(e, unlockedIds)) {
          this.isDraggingPlace = true;
          this.activePlacePointerId = e.pointerId;
          this.orbitControls.enabled = false;
          this.renderer.domElement.style.cursor = 'grabbing';
          try {
            this.renderer.domElement.setPointerCapture(e.pointerId);
          } catch {
            // Optional pointer capture
          }
          const hit = this.raycastSandboxTarget(e, new Set(unlockedIds));
          if (hit) {
            this.updatePlaceMarker(hit);
          }
          this.requestRender();
        }
      }
    };

    this.onPointerMoveBound = (e) => {
      if (this.activeTool !== 'place' || this.measureMode) {
        if (this.placeMarker.visible) {
          this.placeMarker.visible = false;
          this.requestRender();
        }
        return;
      }

      const unlockedIds = this.getUnlockedSelectedIds();
      const exclude = new Set(unlockedIds);

      if (this.isDraggingPlace && e.pointerId === this.activePlacePointerId) {
        const hit = this.raycastSandboxTarget(e, exclude);
        if (hit) {
          this.updatePlaceMarker(hit);
          this.moveSelectedToSandboxPoint(hit, unlockedIds, false);
        }
        return;
      }

      if (e.pointerType === 'mouse' && unlockedIds.length > 0) {
        const hit = this.raycastSandboxTarget(e, exclude);
        if (hit) {
          this.updatePlaceMarker(hit);
          const hoveringSelected = this.hitsAnyObject(e, unlockedIds);
          this.renderer.domElement.style.cursor = hoveringSelected ? 'grab' : 'crosshair';
        } else {
          this.placeMarker.visible = false;
          this.renderer.domElement.style.cursor = 'crosshair';
        }
        this.requestRender();
      }
    };

    this.onPointerUpBound = (e) => {
      this.activePointerIds.delete(e.pointerId);

      if (this.isDraggingPlace && e.pointerId === this.activePlacePointerId) {
        this.finishPlaceDrag(false);
        return;
      }

      if (this.isDraggingGizmo) return;
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (dist > 6) return; // Ignore orbit drags
      this.handleCanvasTap(e);
    };

    this.onPointerCancelBound = (e) => {
      this.activePointerIds.delete(e.pointerId);
      if (this.isDraggingPlace && e.pointerId === this.activePlacePointerId) {
        this.finishPlaceDrag(true);
      }
    };

    this.onPointerLeaveBound = () => {
      if (!this.isDraggingPlace && this.placeMarker.visible) {
        this.placeMarker.visible = false;
        this.requestRender();
      }
    };

    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };
    this.onContextRestoredBound = () => {
      this.callbacks.onContextRestored?.();
      this.requestRender();
    };

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerCancelBound);
    this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeaveBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.getActiveCamera());
    }
    this.requestRender();
  }

  private createAxesGroup(length: number): THREE.Group {
    const group = new THREE.Group();
    const mkLine = (end: THREE.Vector3, color: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.05, 0), end]);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
      return new THREE.Line(geo, mat);
    };
    group.add(mkLine(new THREE.Vector3(length, 0.05, 0), 0xef4444)); // X red
    group.add(mkLine(new THREE.Vector3(0, length, 0), 0x10b981));      // Y green
    group.add(mkLine(new THREE.Vector3(0, 0.05, length), 0x3b82f6)); // Z blue
    return group;
  }

  private createPlaceMarker(): THREE.Group {
    const group = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(4.2, 5.4, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.renderOrder = 95;

    const dotGeo = new THREE.CircleGeometry(1.1, 16);
    dotGeo.rotateX(-Math.PI / 2);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.renderOrder = 96;

    group.add(ring, dot);
    return group;
  }

  private syncHelpersForObject(id: string, mesh: THREE.Mesh): void {
    this.selectionBoxes.get(id)?.update();
    this.allBoundsBoxes.get(id)?.update();
    const edges = this.edgeLines.get(id);
    if (edges) {
      edges.position.copy(mesh.position);
      edges.rotation.copy(mesh.rotation);
      edges.scale.copy(mesh.scale);
    }
  }

  private getUnlockedSelectedIds(): string[] {
    const out: string[] = [];
    for (const id of this.selectedIds) {
      const mesh = this.objectMeshes.get(id);
      if (mesh && mesh.visible && !mesh.userData.locked) {
        out.push(id);
      }
    }
    return out;
  }

  private collectTransformUpdates(ids: string[]): TransformUpdateItem[] {
    const updates: TransformUpdateItem[] = [];
    for (const id of ids) {
      const mesh = this.objectMeshes.get(id);
      if (!mesh) continue;
      updates.push({
        id,
        pos: { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
        rot: { x: mesh.rotation.x, y: mesh.rotation.y, z: mesh.rotation.z },
        scale: { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z },
      });
    }
    return updates;
  }

  private updatePointerFromEvent(event: PointerEvent): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.getActiveCamera());
    return true;
  }

  private hitsAnyObject(event: PointerEvent, ids: string[]): boolean {
    if (!this.updatePointerFromEvent(event)) return false;
    const targets: THREE.Mesh[] = [];
    for (const id of ids) {
      const m = this.objectMeshes.get(id);
      if (m && m.visible) targets.push(m);
    }
    if (targets.length === 0) return false;
    return this.raycaster.intersectObjects(targets, false).length > 0;
  }

  private raycastSandboxTarget(event: PointerEvent, excludeIds: Set<string>): Vec3 | null {
    if (!this.updatePointerFromEvent(event)) return null;

    // 1. Prefer placing on top of / against other visible models in the sandbox
    const otherMeshes: THREE.Mesh[] = [];
    this.objectMeshes.forEach((mesh, id) => {
      if (mesh.visible && !excludeIds.has(id)) otherMeshes.push(mesh);
    });
    if (otherMeshes.length > 0) {
      const hits = this.raycaster.intersectObjects(otherMeshes, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        return { x: p.x, y: p.y, z: p.z };
      }
    }

    // 2. Otherwise intersect the infinite horizontal ground plane (y = 0) anywhere in the sandbox
    const hitPoint = this.raycaster.ray.intersectPlane(this.groundPlane, this._planeHit);
    if (!hitPoint) return null;
    return { x: hitPoint.x, y: 0, z: hitPoint.z };
  }

  private updatePlaceMarker(point: Vec3): void {
    const safeStep = this.snapStep > 0 ? this.snapStep : 1;
    const x = this.snapEnabled ? Math.round(point.x / safeStep) * safeStep : point.x;
    const z = this.snapEnabled ? Math.round(point.z / safeStep) * safeStep : point.z;
    this.placeMarker.position.set(x, point.y + 0.08, z);
    this.placeMarker.visible = true;
  }

  private moveSelectedToSandboxPoint(target: Vec3, ids: string[], commit: boolean): void {
    if (ids.length === 0) return;

    this._box.makeEmpty();
    for (const id of ids) {
      const m = this.objectMeshes.get(id);
      if (m) {
        m.updateMatrixWorld(true);
        this._box.expandByObject(m);
      }
    }
    if (this._box.isEmpty()) return;

    this._box.getCenter(this._center);
    const delta = computePlacementDelta(
      target,
      { x: this._center.x, z: this._center.z },
      this._box.min.y,
      this.snapEnabled,
      this.snapStep
    );

    for (const id of ids) {
      const m = this.objectMeshes.get(id);
      if (!m) continue;
      m.position.set(m.position.x + delta.x, m.position.y + delta.y, m.position.z + delta.z);
      this.syncHelpersForObject(id, m);
    }

    const updates = this.collectTransformUpdates(ids);
    if (commit) {
      if (updates.length > 1 && this.callbacks.onTransformMultiEnd) {
        this.callbacks.onTransformMultiEnd(updates);
      } else if (updates.length === 1) {
        const u = updates[0];
        this.callbacks.onTransformEnd(u.id, u.pos, u.rot, u.scale);
      }
    } else if (updates.length > 1 && this.callbacks.onTransformMultiDrag) {
      this.callbacks.onTransformMultiDrag(updates);
    } else if (updates.length === 1) {
      const u = updates[0];
      this.callbacks.onTransformDrag?.(u.id, u.pos, u.rot, u.scale);
    }
    this.requestRender();
  }

  private finishPlaceDrag(cancelled: boolean): void {
    const pointerId = this.activePlacePointerId;
    this.isDraggingPlace = false;
    this.activePlacePointerId = null;
    this.orbitControls.enabled = true;
    this.renderer.domElement.style.cursor =
      this.activeTool === 'place' ? 'crosshair' : 'default';

    if (pointerId !== null) {
      try {
        this.renderer.domElement.releasePointerCapture(pointerId);
      } catch {
        // Ignore if capture already released
      }
    }

    if (!cancelled) {
      const unlockedIds = this.getUnlockedSelectedIds();
      const updates = this.collectTransformUpdates(unlockedIds);
      if (updates.length > 1 && this.callbacks.onTransformMultiEnd) {
        this.callbacks.onTransformMultiEnd(updates);
      } else if (updates.length === 1) {
        const u = updates[0];
        this.callbacks.onTransformEnd(u.id, u.pos, u.rot, u.scale);
      }
    }
    this.requestRender();
  }

  dropSelectedToBed(): boolean {
    const unlockedIds = this.getUnlockedSelectedIds();
    if (unlockedIds.length === 0) return false;
    this._box.makeEmpty();
    for (const id of unlockedIds) {
      const m = this.objectMeshes.get(id);
      if (m) {
        m.updateMatrixWorld(true);
        this._box.expandByObject(m);
      }
    }
    if (this._box.isEmpty()) return false;
    this._box.getCenter(this._center);
    this.moveSelectedToSandboxPoint(
      { x: this._center.x, y: 0, z: this._center.z },
      unlockedIds,
      true
    );
    return true;
  }

  private getActiveCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this.activeProjection === 'orthographic' ? this.orthoCamera : this.perspCamera;
  }

  applyTheme(theme: ThemeMode): void {
    const isLight = theme === 'light';
    const bgHex = theme === 'amoled' ? 0x080b10 : theme === 'graphite' ? 0x141923 : 0xe6ebf1;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.0014);

    const bedMat = this.bedPlane.material as THREE.MeshStandardMaterial;
    bedMat.color.setHex(theme === 'amoled' ? 0x0c1118 : theme === 'graphite' ? 0x19202d : 0xdbe3ec);

    const rawGridMat = this.gridHelper.material as THREE.LineBasicMaterial | THREE.LineBasicMaterial[];
    if (Array.isArray(rawGridMat)) {
      rawGridMat[0]?.color.setHex(isLight ? 0x0891b2 : 0x22d3ee);
      rawGridMat[1]?.color.setHex(isLight ? 0xb8c4d4 : 0x1f2937);
    } else if (rawGridMat && 'color' in rawGridMat) {
      rawGridMat.color.setHex(isLight ? 0x94a3b8 : 0x22d3ee);
    }

    this.hemiLight.intensity = isLight ? 1.15 : 0.95;
    this.requestRender();
  }

  updateCallbacks(cb: SceneManagerCallbacks): void {
    this.callbacks = cb;
  }

  setMeasureMode(enabled: boolean): void {
    this.measureMode = enabled;
    this.renderer.domElement.style.cursor = enabled ? 'crosshair' : 'default';
    this.updateGizmoAttachment();
  }

  setMeasurement(measurement: MeasurementResult | null): void {
    while (this.measurementGroup.children.length > 0) {
      const child = this.measurementGroup.children.pop()!;
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    }
    if (!measurement) {
      this.requestRender();
      return;
    }

    const a = new THREE.Vector3(measurement.pointA.x, measurement.pointA.y, measurement.pointA.z);
    const b = new THREE.Vector3(measurement.pointB.x, measurement.pointB.y, measurement.pointB.z);

    const dotGeo = new THREE.SphereGeometry(0.9, 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false });
    const mA = new THREE.Mesh(dotGeo, dotMat);
    mA.position.copy(a);
    mA.renderOrder = 100;
    const mB = new THREE.Mesh(dotGeo.clone(), dotMat.clone());
    mB.position.copy(b);
    mB.renderOrder = 100;

    const lineGeo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false });
    const line = new THREE.Line(lineGeo, lineMat);
    line.renderOrder = 99;

    this.measurementGroup.add(mA, mB, line);
    this.requestRender();
  }

  setSceneConfig(config: SceneConfig): void {
    this.gridHelper.visible = config.gridVisible;
    this.bedPlane.visible = config.gridVisible;
    this.axesGroup.visible = config.axesVisible;

    this.snapEnabled = config.snapEnabled;
    this.snapStep = Math.max(0.1, config.snapStep);
    if (config.snapEnabled) {
      this.transformControls.setTranslationSnap(this.snapStep);
      this.transformControls.setRotationSnap(THREE.MathUtils.degToRad(Math.max(1, config.rotateSnapDeg)));
      this.transformControls.setScaleSnap(0.05);
    } else {
      this.transformControls.setTranslationSnap(null);
      this.transformControls.setRotationSnap(null);
      this.transformControls.setScaleSnap(null);
    }

    if (this.viewMode !== config.viewMode) {
      this.viewMode = config.viewMode;
      this.refreshAllMaterials();
    }

    if (this.showBoundingBox !== config.showBoundingBox) {
      this.showBoundingBox = config.showBoundingBox;
      this.syncAllBoundsHelpers();
    }

    this.requestRender();
  }

  setViewportQuality(quality: ViewportQuality): void {
    const useLow = quality === 'balanced' || this.isSoftwareGl;
    this.renderer.setPixelRatio(
      useLow ? 1 : quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2.5) : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !useLow;
    this.keyLight.castShadow = !useLow;
    this.objectMeshes.forEach((m) => {
      m.castShadow = !useLow;
      m.receiveShadow = !useLow;
    });
    this.resize();
    this.requestRender();
  }

  private syncAllBoundsHelpers(): void {
    for (const box of this.allBoundsBoxes.values()) {
      this.scene.remove(box);
      box.dispose();
    }
    this.allBoundsBoxes.clear();

    if (!this.showBoundingBox) return;
    this.objectMeshes.forEach((mesh, id) => {
      if (!mesh.visible) return;
      const box = new THREE.BoxHelper(mesh, 0x64748b);
      this.scene.add(box);
      this.allBoundsBoxes.set(id, box);
    });
  }

  setTransformTool(tool: TransformTool): void {
    this.activeTool = tool;
    if (tool !== 'place') {
      if (this.isDraggingPlace) this.finishPlaceDrag(true);
      this.placeMarker.visible = false;
      this.renderer.domElement.style.cursor = this.measureMode ? 'crosshair' : 'default';
    } else if (!this.measureMode) {
      this.renderer.domElement.style.cursor = 'crosshair';
    }
    if (tool === 'move') this.transformControls.setMode('translate');
    else if (tool === 'rotate') this.transformControls.setMode('rotate');
    else if (tool === 'scale') this.transformControls.setMode('scale');
    this.updateGizmoAttachment();
    this.requestRender();
  }

  setProjection(projection: CameraProjection): void {
    if (projection === this.activeProjection) return;
    const prev = this.getActiveCamera();
    const target = this.orbitControls.target.clone();
    const dist = prev.position.distanceTo(target);

    this.activeProjection = projection;
    const next = this.getActiveCamera();
    next.position.copy(prev.position);
    next.lookAt(target);

    if (next instanceof THREE.OrthographicCamera) {
      const aspect = Math.max(this.container.clientWidth, 1) / Math.max(this.container.clientHeight, 1);
      const halfH = Math.max(10, dist * Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov / 2)));
      next.left = -halfH * aspect;
      next.right = halfH * aspect;
      next.top = halfH;
      next.bottom = -halfH;
      next.zoom = 1;
      next.updateProjectionMatrix();
    }

    this.orbitControls.object = next;
    this.transformControls.camera = next;
    this.orbitControls.update();
    this.requestRender();
    this.scheduleCameraReport();
  }

  applyCameraState(state: CameraState): void {
    this.setProjection(state.projection);
    const cam = this.getActiveCamera();
    cam.position.set(state.position.x, state.position.y, state.position.z);
    this.orbitControls.target.set(state.target.x, state.target.y, state.target.z);
    if (cam instanceof THREE.OrthographicCamera && state.zoom) {
      cam.zoom = state.zoom;
      cam.updateProjectionMatrix();
    }
    this.orbitControls.update();
    this.requestRender();
  }

  getCameraState(): CameraState {
    const cam = this.getActiveCamera();
    return {
      projection: this.activeProjection,
      position: { x: cam.position.x, y: cam.position.y, z: cam.position.z },
      target: {
        x: this.orbitControls.target.x,
        y: this.orbitControls.target.y,
        z: this.orbitControls.target.z,
      },
      zoom: cam instanceof THREE.OrthographicCamera ? cam.zoom : 1,
    };
  }

  setCameraPreset(preset: CameraPreset): void {
    const target = this.orbitControls.target.clone();
    const dist = Math.max(60, this.getActiveCamera().position.distanceTo(target));
    const dir = new THREE.Vector3();
    switch (preset) {
      case 'front': dir.set(0, 0, 1); break;
      case 'back': dir.set(0, 0, -1); break;
      case 'right': dir.set(1, 0, 0); break;
      case 'left': dir.set(-1, 0, 0); break;
      case 'top': dir.set(0, 1, 0.001); break;
      case 'bottom': dir.set(0, -1, 0.001); break;
      case 'iso':
      default: dir.set(0.66, 0.52, 0.72); break;
    }
    dir.normalize();
    const destPos = target.clone().addScaledVector(dir, dist);
    this.animateCameraTo(destPos, target);
  }

  resetCamera(): void {
    this.animateCameraTo(new THREE.Vector3(85, 68, 95), new THREE.Vector3(0, 12, 0));
  }

  fitToView(targetIds?: string[]): void {
    this._box.makeEmpty();
    let count = 0;
    this.objectMeshes.forEach((mesh, id) => {
      if (!mesh.visible) return;
      if (targetIds && targetIds.length > 0 && !targetIds.includes(id)) return;
      this._box.expandByObject(mesh);
      count++;
    });

    if (count === 0 || this._box.isEmpty()) {
      this.resetCamera();
      return;
    }

    this._box.getSize(this._size);
    this._box.getCenter(this._center);
    const maxDim = Math.max(this._size.x, this._size.y, this._size.z, 10);
    const cam = this.getActiveCamera();
    this._camDir.subVectors(cam.position, this.orbitControls.target).normalize();
    if (this._camDir.lengthSq() < 0.001) this._camDir.set(0.66, 0.52, 0.72).normalize();

    let dist = maxDim * 1.9;
    if (cam instanceof THREE.PerspectiveCamera) {
      const fov = THREE.MathUtils.degToRad(cam.fov);
      dist = (maxDim / 2) / Math.tan(fov / 2) * 2.1;
    } else {
      const aspect = Math.max(this.container.clientWidth, 1) / Math.max(this.container.clientHeight, 1);
      const halfH = Math.max(maxDim * 0.85, 10);
      cam.left = -halfH * aspect;
      cam.right = halfH * aspect;
      cam.top = halfH;
      cam.bottom = -halfH;
      cam.zoom = 1;
      cam.updateProjectionMatrix();
    }

    const destPos = this._center.clone().addScaledVector(this._camDir, Math.max(dist, 28));
    this.animateCameraTo(destPos, this._center.clone());
  }

  private animateCameraTo(destPos: THREE.Vector3, destLook: THREE.Vector3): void {
    if (this.isSoftwareGl) {
      this.getActiveCamera().position.copy(destPos);
      this.orbitControls.target.copy(destLook);
      this.orbitControls.update();
      this.requestRender();
      this.scheduleCameraReport();
      return;
    }
    this.camTransition = {
      active: true,
      targetPos: destPos.clone(),
      targetLook: destLook.clone(),
      lastTime: performance.now(),
    };
    this.requestRender();
  }

  syncObjects(objects: SceneObjectData[], selectedIds: string[]): void {
    const incomingIds = new Set(objects.map((o) => o.id));

    // Remove deleted meshes
    for (const [id, mesh] of this.objectMeshes.entries()) {
      if (!incomingIds.has(id)) {
        this.transformControls.detach();
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.standardMaterials.get(id)?.dispose();
        this.standardMaterials.delete(id);
        this.objectMeshes.delete(id);

        const edge = this.edgeLines.get(id);
        if (edge) {
          this.scene.remove(edge);
          edge.geometry.dispose();
          (edge.material as THREE.Material).dispose();
          this.edgeLines.delete(id);
        }

        const box = this.selectionBoxes.get(id);
        if (box) {
          this.scene.remove(box);
          box.dispose();
          this.selectionBoxes.delete(id);
        }

        const abox = this.allBoundsBoxes.get(id);
        if (abox) {
          this.scene.remove(abox);
          abox.dispose();
          this.allBoundsBoxes.delete(id);
        }
      }
    }

    // Add or update meshes
    for (const obj of objects) {
      let mesh = this.objectMeshes.get(obj.id);
      const prevGeoRef = mesh?.userData.__geoRef;

      if (!mesh || prevGeoRef !== obj.geometry) {
        if (mesh) {
          this.scene.remove(mesh);
          mesh.geometry.dispose();
          this.standardMaterials.get(obj.id)?.dispose();
          this.standardMaterials.delete(obj.id);
          const oldEdge = this.edgeLines.get(obj.id);
          if (oldEdge) {
            this.scene.remove(oldEdge);
            oldEdge.geometry.dispose();
            (oldEdge.material as THREE.Material).dispose();
            this.edgeLines.delete(obj.id);
          }
          const oldBox = this.selectionBoxes.get(obj.id);
          if (oldBox) {
            this.scene.remove(oldBox);
            oldBox.dispose();
            this.selectionBoxes.delete(obj.id);
          }
          const oldAbox = this.allBoundsBoxes.get(obj.id);
          if (oldAbox) {
            this.scene.remove(oldAbox);
            oldAbox.dispose();
            this.allBoundsBoxes.delete(obj.id);
          }
        }

        const geo = deserializeGeometry(obj.geometry);
        const stdMat = this.createMaterial(obj, selectedIds.includes(obj.id));
        this.standardMaterials.set(obj.id, stdMat);
        mesh = new THREE.Mesh(geo, this.viewMode === 'normal' ? this.normalMaterial : stdMat);
        mesh.castShadow = !this.isSoftwareGl;
        mesh.receiveShadow = !this.isSoftwareGl;
        mesh.userData = { id: obj.id, locked: obj.locked, __geoRef: obj.geometry, __opacity: obj.material.opacity };
        this.scene.add(mesh);
        this.objectMeshes.set(obj.id, mesh);

        // Edge overlay (capped for huge meshes to maintain iPad smoothness)
        const triCount = (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3;
        if (triCount <= 35000) {
          const edgesGeo = new THREE.EdgesGeometry(geo, 24);
          const edgesMat = new THREE.LineBasicMaterial({
            color: 0xe2f3ff,
            transparent: true,
            opacity: selectedIds.includes(obj.id) ? 0.55 : 0.24,
          });
          const lines = new THREE.LineSegments(edgesGeo, edgesMat);
          this.scene.add(lines);
          this.edgeLines.set(obj.id, lines);
        }
      } else {
        mesh.userData.locked = obj.locked;
        mesh.userData.__opacity = obj.material.opacity;
        this.updateMaterial(mesh, obj, selectedIds.includes(obj.id));
      }

      mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
      mesh.rotation.set(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ');
      mesh.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
      mesh.visible = obj.visible;

      const edge = this.edgeLines.get(obj.id);
      if (edge) {
        edge.position.copy(mesh.position);
        edge.rotation.copy(mesh.rotation);
        edge.scale.copy(mesh.scale);
        edge.visible = obj.visible && (this.viewMode === 'solid-edges' || this.viewMode === 'transparent');
        const eMat = edge.material as THREE.LineBasicMaterial;
        eMat.color.setHex(selectedIds.includes(obj.id) ? 0x67e8f9 : 0x94a3b8);
        eMat.opacity = selectedIds.includes(obj.id) ? 0.65 : 0.22;
      }
    }

    this.setSelection(selectedIds);
    this.syncAllBoundsHelpers();
    this.requestRender();
  }

  private createMaterial(obj: SceneObjectData, isSelected: boolean): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(obj.material.color),
      metalness: obj.material.metalness,
      roughness: obj.material.roughness,
      side: THREE.DoubleSide,
    });
    this.applyViewModeToMaterial(mat, obj, isSelected);
    return mat;
  }

  private updateMaterial(mesh: THREE.Mesh, obj: SceneObjectData, isSelected: boolean): void {
    const stdMat = this.standardMaterials.get(obj.id);
    if (stdMat) {
      stdMat.color.set(obj.material.color);
      stdMat.metalness = obj.material.metalness;
      stdMat.roughness = obj.material.roughness;
      this.applyViewModeToMaterial(stdMat, obj, isSelected);
      mesh.material = this.viewMode === 'normal' ? this.normalMaterial : stdMat;
    }
  }

  private applyViewModeToMaterial(
    mat: THREE.MeshStandardMaterial,
    obj: SceneObjectData,
    isSelected: boolean
  ): void {
    mat.wireframe = this.viewMode === 'wireframe';
    if (this.viewMode === 'xray') {
      mat.transparent = true;
      mat.opacity = 0.25;
      mat.depthWrite = false;
    } else if (this.viewMode === 'transparent') {
      mat.transparent = true;
      mat.opacity = 0.58;
      mat.depthWrite = false;
    } else {
      const op = Math.max(0.1, Math.min(1, obj.material.opacity));
      mat.transparent = op < 0.99;
      mat.opacity = op;
      mat.depthWrite = op >= 0.99;
    }
    mat.emissive.setHex(isSelected ? 0x062936 : 0x000000);
    mat.emissiveIntensity = isSelected ? 0.22 : 0;
    mat.needsUpdate = true;
  }

  private refreshAllMaterials(): void {
    this.objectMeshes.forEach((mesh, id) => {
      const isSelected = this.selectedIds.has(id);
      const stdMat = this.standardMaterials.get(id);
      if (this.viewMode === 'normal') {
        mesh.material = this.normalMaterial;
      } else if (stdMat) {
        mesh.material = stdMat;
        stdMat.wireframe = this.viewMode === 'wireframe';
        if (this.viewMode === 'xray') {
          stdMat.transparent = true;
          stdMat.opacity = 0.25;
          stdMat.depthWrite = false;
        } else if (this.viewMode === 'transparent') {
          stdMat.transparent = true;
          stdMat.opacity = 0.58;
          stdMat.depthWrite = false;
        } else {
          const rawOp = typeof mesh.userData.__opacity === 'number' ? mesh.userData.__opacity : 1;
          const op = Math.max(0.1, Math.min(1, rawOp));
          stdMat.transparent = op < 0.99;
          stdMat.opacity = op;
          stdMat.depthWrite = op >= 0.99;
        }
        stdMat.emissive.setHex(isSelected ? 0x062936 : 0x000000);
        stdMat.emissiveIntensity = isSelected ? 0.22 : 0;
        stdMat.needsUpdate = true;
      }
      const edge = this.edgeLines.get(id);
      if (edge) {
        edge.visible = mesh.visible && (this.viewMode === 'solid-edges' || this.viewMode === 'transparent');
      }
    });
  }

  private setSelection(selectedIds: string[]): void {
    this.selectedIds = new Set(selectedIds);
    this.primarySelectedId = selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null;

    // Remove outdated selection boxes
    for (const [id, box] of this.selectionBoxes.entries()) {
      if (!this.selectedIds.has(id)) {
        this.scene.remove(box);
        box.dispose();
        this.selectionBoxes.delete(id);
      }
    }

    // Add or update selection boxes
    for (const id of this.selectedIds) {
      const mesh = this.objectMeshes.get(id);
      if (!mesh || !mesh.visible) continue;
      let box = this.selectionBoxes.get(id);
      if (!box) {
        box = new THREE.BoxHelper(mesh, id === this.primarySelectedId ? 0x22d3ee : 0x8b5cf6);
        this.scene.add(box);
        this.selectionBoxes.set(id, box);
      } else {
        (box.material as THREE.LineBasicMaterial).color.setHex(
          id === this.primarySelectedId ? 0x22d3ee : 0x8b5cf6
        );
        box.setFromObject(mesh);
      }
    }

    this.updateGizmoAttachment();
  }

  private updateGizmoAttachment(): void {
    if (
      this.measureMode ||
      this.activeTool === 'select' ||
      this.activeTool === 'place' ||
      !this.primarySelectedId
    ) {
      this.transformControls.detach();
      return;
    }
    const mesh = this.objectMeshes.get(this.primarySelectedId);
    if (mesh && mesh.visible && !mesh.userData.locked) {
      this.transformControls.attach(mesh);
    } else {
      this.transformControls.detach();
    }
  }

  private handleCanvasTap(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.getActiveCamera());
    const targets = Array.from(this.objectMeshes.values()).filter((m) => m.visible);
    const hits = this.raycaster.intersectObjects(targets, false);

    if (this.measureMode) {
      if (hits.length > 0) {
        const p = hits[0].point;
        this.callbacks.onMeasurePoint?.({ x: p.x, y: p.y, z: p.z });
      }
      return;
    }

    if (this.activeTool === 'place') {
      const unlockedIds = this.getUnlockedSelectedIds();
      const additive = event.shiftKey || event.metaKey || event.ctrlKey;

      if (additive && hits.length > 0) {
        const id = String(hits[0].object.userData.id);
        this.callbacks.onSelectObject(id, true);
        return;
      }

      // If nothing unlocked is selected, allow tapping a model to pick it up
      if (unlockedIds.length === 0) {
        if (hits.length > 0) {
          const id = String(hits[0].object.userData.id);
          this.callbacks.onSelectObject(id, false);
        } else {
          this.callbacks.onSelectObject(null, false);
        }
        return;
      }

      // Tap anywhere in the sandbox (ground plane or another object) to place selected object(s)
      const target = this.raycastSandboxTarget(event, new Set(unlockedIds));
      if (target) {
        this.updatePlaceMarker(target);
        this.moveSelectedToSandboxPoint(target, unlockedIds, true);
      }
      return;
    }

    if (hits.length > 0) {
      const id = String(hits[0].object.userData.id);
      this.callbacks.onSelectObject(id, event.shiftKey || event.metaKey || event.ctrlKey);
    } else {
      this.callbacks.onSelectObject(null, false);
    }
  }

  private scheduleCameraReport(): void {
    if (!this.callbacks.onCameraChange) return;
    if (this.cameraSaveTimer !== null) window.clearTimeout(this.cameraSaveTimer);
    this.cameraSaveTimer = window.setTimeout(() => {
      this.cameraSaveTimer = null;
      this.callbacks.onCameraChange?.(this.getCameraState());
    }, 500);
  }

  resize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const halfH = Math.abs(this.orthoCamera.top - this.orthoCamera.bottom) * 0.5 || 45;
    this.orthoCamera.left = -halfH * aspect;
    this.orthoCamera.right = halfH * aspect;
    this.orthoCamera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = window.requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;

      if (this.camTransition.active) {
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - this.camTransition.lastTime) / 1000));
        this.camTransition.lastTime = now;
        const alpha = 1 - Math.exp(-10 * dt);
        const cam = this.getActiveCamera();
        cam.position.lerp(this.camTransition.targetPos, alpha);
        this.orbitControls.target.lerp(this.camTransition.targetLook, alpha);
        if (
          cam.position.distanceTo(this.camTransition.targetPos) < 0.08 &&
          this.orbitControls.target.distanceTo(this.camTransition.targetLook) < 0.08
        ) {
          cam.position.copy(this.camTransition.targetPos);
          this.orbitControls.target.copy(this.camTransition.targetLook);
          this.camTransition.active = false;
          this.scheduleCameraReport();
        } else {
          this.renderDirty = true;
        }
      }

      this.orbitControls.update();
      this.renderer.render(this.scene, this.getActiveCamera());

      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.disposed) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) this.afterDraw(done);
      else done();
    });
  }

  getObjectCount(): number {
    return this.objectMeshes.size;
  }

  getSceneBounds(): Vec3 {
    this._box.makeEmpty();
    this.objectMeshes.forEach((m) => {
      if (m.visible) this._box.expandByObject(m);
    });
    if (this._box.isEmpty()) return { x: 0, y: 0, z: 0 };
    this._box.getSize(this._tmpVec);
    return { x: this._tmpVec.x, y: this._tmpVec.y, z: this._tmpVec.z };
  }

  dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.cameraSaveTimer !== null) window.clearTimeout(this.cameraSaveTimer);

    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerCancelBound);
    this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeaveBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.transformControls.detach();
    this.transformControls.dispose();
    this.orbitControls.dispose();

    this.objectMeshes.forEach((m) => {
      m.geometry.dispose();
    });
    this.standardMaterials.forEach((m) => m.dispose());
    this.normalMaterial.dispose();
    this.edgeLines.forEach((l) => {
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
    });
    this.selectionBoxes.forEach((b) => b.dispose());
    this.allBoundsBoxes.forEach((b) => b.dispose());
    this.bedPlane.geometry.dispose();
    (this.bedPlane.material as THREE.Material).dispose();
    this.gridHelper.geometry.dispose();
    const gm = this.gridHelper.material;
    if (Array.isArray(gm)) gm.forEach((m) => m.dispose());
    else gm.dispose();
    this.axesGroup.traverse((child) => {
      if (child instanceof THREE.Line) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    this.measurementGroup.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    this.placeMarker.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
    this.envTarget?.dispose();
    this.scene.environment = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
