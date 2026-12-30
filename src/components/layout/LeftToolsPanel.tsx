import React, { useState } from 'react';
import {
  Box,
  Circle,
  Cylinder,
  Cone,
  Hexagon,
  Square,
  Plus,
  Copy,
  Trash2,
  Combine,
  Scissors,
  Layers,
  FlipHorizontal,
  Crosshair,
  ArrowDownToLine,
  RotateCcw,
  CheckCheck,
  Sparkles,
  Wrench,
  Ruler,
  Eye,
  Move,
  MapPin,
  Sliders,
} from 'lucide-react';
import type {
  BooleanOperationType,
  CameraPreset,
  CameraProjection,
  MeasurementResult,
  PrimitiveParams,
  PrimitiveType,
  SceneConfig,
  SceneObjectData,
  ToolCategory,
  TransformTool,
  Vec3,
  ViewMode,
} from '../../types/cad';
import { DEFAULT_PRIMITIVE_PARAMS } from '../../engine/GeometryFactory';
import { formatLength } from '../../utils/units';

interface LeftToolsPanelProps {
  activeCategory: ToolCategory;
  onChangeCategory: (cat: ToolCategory) => void;
  selectedObjects: SceneObjectData[];
  allObjects: SceneObjectData[];
  sceneConfig: SceneConfig;
  transformTool: TransformTool;
  projection: CameraProjection;
  measureMode: boolean;
  measurement: MeasurementResult | null;
  onAddPrimitive: (type: PrimitiveType, params: PrimitiveParams) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
  onLinearArray: (count: number, offset: Vec3) => void;
  onRadialArray: (count: number, radius: number, axis: 'x' | 'y' | 'z') => void;
  onBooleanOp: (op: BooleanOperationType, targetId: string, toolId: string) => void;
  onAddHoleCutout: (diameter: number, axis: 'x' | 'y' | 'z') => void;
  onAddRectCutout: (width: number, height: number, depth: number) => void;
  onMirror: (axis: 'x' | 'y' | 'z') => void;
  onCenterObject: (restOnBed: boolean) => void;
  onResetTransform: () => void;
  onApplyTransform: () => void;
  onSelectTransformTool: (tool: TransformTool) => void;
  onMeshOp: (
    op:
      | 'subdivide'
      | 'vertex-normals'
      | 'face-normals'
      | 'flip-normals'
      | 'merge-vertices'
      | 'remove-degenerate'
      | 'simplify'
      | 'resize',
    payload?: { ratio?: number; size?: Vec3 }
  ) => void;
  onToggleMeasure: () => void;
  onClearMeasurement: () => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onSetProjection: (p: CameraProjection) => void;
  onFitView: () => void;
  onResetCamera: () => void;
  onUpdateSceneConfig: (patch: Partial<SceneConfig>) => void;
}

const CATEGORIES: { id: ToolCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'create', label: 'Create', icon: <Plus className="w-4 h-4" /> },
  { id: 'edit', label: 'Edit', icon: <Scissors className="w-4 h-4" /> },
  { id: 'transform', label: 'Xform', icon: <Move className="w-4 h-4" /> },
  { id: 'mesh', label: 'Mesh', icon: <Wrench className="w-4 h-4" /> },
  { id: 'measure', label: 'Measure', icon: <Ruler className="w-4 h-4" /> },
  { id: 'view', label: 'View', icon: <Eye className="w-4 h-4" /> },
];

const PRIMITIVES: { type: PrimitiveType; label: string; icon: React.ReactNode }[] = [
  { type: 'cube', label: 'Cube', icon: <Box className="w-4 h-4" /> },
  { type: 'sphere', label: 'Sphere', icon: <Circle className="w-4 h-4" /> },
  { type: 'cylinder', label: 'Cylinder', icon: <Cylinder className="w-4 h-4" /> },
  { type: 'cone', label: 'Cone', icon: <Cone className="w-4 h-4" /> },
  { type: 'torus', label: 'Torus', icon: <Circle className="w-4 h-4" /> },
  { type: 'capsule', label: 'Capsule', icon: <Cylinder className="w-4 h-4" /> },
  { type: 'prism', label: 'Prism', icon: <Hexagon className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'triangular-prism', label: 'Tri-Prism', icon: <Cone className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'tetrahedron', label: 'Tetra', icon: <Cone className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'octahedron', label: 'Octa', icon: <Box className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'icosahedron', label: 'Icosa', icon: <Circle className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'dodecahedron', label: 'Dodeca', icon: <Hexagon className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'extruded-polygon', label: 'Extrude', icon: <Hexagon className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'tube', label: 'Tube', icon: <Sliders className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'plane', label: 'Plane', icon: <Square className="w-3.5 h-3.5 shrink-0" /> },
  { type: 'circle', label: 'Circle', icon: <Circle className="w-3.5 h-3.5 shrink-0" /> },
];

export const LeftToolsPanel: React.FC<LeftToolsPanelProps> = ({
  activeCategory,
  onChangeCategory,
  selectedObjects,
  allObjects,
  sceneConfig,
  transformTool,
  projection,
  measureMode,
  measurement,
  onAddPrimitive,
  onDuplicateSelected,
  onDeleteSelected,
  onGroupSelected,
  onUngroupSelected,
  onLinearArray,
  onRadialArray,
  onBooleanOp,
  onAddHoleCutout,
  onAddRectCutout,
  onMirror,
  onCenterObject,
  onResetTransform,
  onApplyTransform,
  onSelectTransformTool,
  onMeshOp,
  onToggleMeasure,
  onClearMeasurement,
  onSetCameraPreset,
  onSetProjection,
  onFitView,
  onResetCamera,
  onUpdateSceneConfig,
}) => {
  const [selectedPrim, setSelectedPrim] = useState<PrimitiveType>('cube');
  const [primParams, setPrimParams] = useState<PrimitiveParams>({
    ...DEFAULT_PRIMITIVE_PARAMS.cube,
  });

  // Boolean tool state
  const [boolTargetId, setBoolTargetId] = useState<string>('');
  const [boolToolId, setBoolToolId] = useState<string>('');

  // Hole & cutout state
  const [holeDiameter, setHoleDiameter] = useState(10);
  const [holeAxis, setHoleAxis] = useState<'x' | 'y' | 'z'>('y');
  const [cutW, setCutW] = useState(12);
  const [cutH, setCutH] = useState(40);
  const [cutD, setCutD] = useState(12);

  // Mesh simplify / resize state
  const [simplifyRatio, setSimplifyRatio] = useState(0.5);
  const [targetW, setTargetW] = useState(30);
  const [targetH, setTargetH] = useState(30);
  const [targetD, setTargetD] = useState(30);

  // Array duplication state
  const [linCount, setLinCount] = useState(3);
  const [linSpacingX, setLinSpacingX] = useState(25);
  const [linSpacingY, setLinSpacingY] = useState(0);
  const [linSpacingZ, setLinSpacingZ] = useState(0);
  const [radCount, setRadCount] = useState(6);
  const [radRadius, setRadRadius] = useState(32);
  const [radAxis, setRadAxis] = useState<'x' | 'y' | 'z'>('y');

  const hasSelection = selectedObjects.length > 0;
  const primary = selectedObjects[selectedObjects.length - 1] ?? null;

  const effectiveTargetId =
    boolTargetId && allObjects.some((o) => o.id === boolTargetId)
      ? boolTargetId
      : selectedObjects[0]?.id ?? allObjects[0]?.id ?? '';
  const effectiveToolId =
    boolToolId && allObjects.some((o) => o.id === boolToolId) && boolToolId !== effectiveTargetId
      ? boolToolId
      : selectedObjects[1]?.id ??
        allObjects.find((o) => o.id !== effectiveTargetId)?.id ??
        '';

  const pickPrimitive = (type: PrimitiveType) => {
    setSelectedPrim(type);
    setPrimParams({ ...(DEFAULT_PRIMITIVE_PARAMS[type] ?? {}) });
  };

  const renderParamInput = (label: string, key: keyof PrimitiveParams, min = 0.5, max = 200, step = 1) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(primParams[key] ?? 1)}
        onChange={(e) =>
          setPrimParams((prev) => ({ ...prev, [key]: Number(e.target.value) }))
        }
        className="h-8 w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 text-right font-mono text-xs tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
      />
    </label>
  );

  return (
    <aside className="flex h-full w-[294px] max-w-[85vw] shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] overflow-hidden">
      {/* Vertical Category Rail */}
      <nav
        aria-label="Tool categories"
        className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-2"
      >
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onChangeCategory(cat.id)}
              aria-label={`${cat.label} tools`}
              aria-pressed={active}
              className={`flex w-11 flex-col items-center justify-center gap-0.5 rounded-lg py-2 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat.icon}
              <span>{cat.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Category Body */}
      <div className="flex-1 min-w-0 overflow-y-auto p-3.5 space-y-4">
        {activeCategory === 'create' && (
          <>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              Primitives
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              {PRIMITIVES.map((prim) => (
                <button
                  key={prim.type}
                  type="button"
                  onClick={() => pickPrimitive(prim.type)}
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    selectedPrim === prim.type
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="shrink-0">{prim.icon}</span>
                  <span>{prim.label}</span>
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">Parameters (mm)</p>
              {selectedPrim === 'cube' && (
                <>
                  {renderParamInput('Width', 'width', 1, 300)}
                  {renderParamInput('Height', 'height', 1, 300)}
                  {renderParamInput('Depth', 'depth', 1, 300)}
                  {renderParamInput('Segments', 'segments', 1, 16)}
                </>
              )}
              {selectedPrim === 'sphere' && (
                <>
                  {renderParamInput('Radius', 'radius', 1, 200)}
                  {renderParamInput('Width Segs', 'widthSegments', 8, 64)}
                  {renderParamInput('Height Segs', 'heightSegments', 6, 48)}
                </>
              )}
              {selectedPrim === 'cylinder' && (
                <>
                  {renderParamInput('Top Radius', 'topRadius', 0, 150)}
                  {renderParamInput('Bot Radius', 'bottomRadius', 0, 150)}
                  {renderParamInput('Height', 'height', 1, 300)}
                  {renderParamInput('Segments', 'radialSegments', 3, 64)}
                </>
              )}
              {selectedPrim === 'cone' && (
                <>
                  {renderParamInput('Radius', 'radius', 1, 150)}
                  {renderParamInput('Height', 'height', 1, 300)}
                  {renderParamInput('Segments', 'radialSegments', 3, 64)}
                </>
              )}
              {selectedPrim === 'torus' && (
                <>
                  {renderParamInput('Radius', 'radius', 2, 150)}
                  {renderParamInput('Tube Rad', 'tubeRadius', 0.5, 50, 0.5)}
                  {renderParamInput('Tubular Segs', 'tubularSegments', 8, 80)}
                </>
              )}
              {selectedPrim === 'capsule' && (
                <>
                  {renderParamInput('Radius', 'radius', 1, 100)}
                  {renderParamInput('Length', 'length', 1, 200)}
                  {renderParamInput('Segments', 'radialSegments', 6, 48)}
                </>
              )}
              {selectedPrim === 'prism' && (
                <>
                  {renderParamInput('Sides', 'sides', 3, 24)}
                  {renderParamInput('Top Radius', 'topRadius', 1, 150)}
                  {renderParamInput('Bot Radius', 'bottomRadius', 1, 150)}
                  {renderParamInput('Height', 'height', 1, 300)}
                </>
              )}
              {selectedPrim === 'triangular-prism' && (
                <>
                  {renderParamInput('Top Radius', 'topRadius', 1, 150)}
                  {renderParamInput('Bot Radius', 'bottomRadius', 1, 150)}
                  {renderParamInput('Height', 'height', 1, 300)}
                </>
              )}
              {(selectedPrim === 'tetrahedron' ||
                selectedPrim === 'octahedron' ||
                selectedPrim === 'icosahedron' ||
                selectedPrim === 'dodecahedron') && (
                <>
                  {renderParamInput('Radius', 'radius', 1, 200)}
                  {renderParamInput('Detail', 'detail', 0, 4)}
                </>
              )}
              {selectedPrim === 'extruded-polygon' && (
                <>
                  {renderParamInput('Sides', 'polygonSides', 3, 24)}
                  {renderParamInput('Radius', 'polygonRadius', 2, 150)}
                  {renderParamInput('Depth', 'extrudeDepth', 1, 150)}
                  {renderParamInput('Bevel', 'bevelSize', 0, 10, 0.5)}
                </>
              )}
              {selectedPrim === 'tube' && (
                <>
                  {renderParamInput('Arch Rad', 'radius', 4, 150)}
                  {renderParamInput('Tube Rad', 'tubeRadius', 0.5, 40, 0.5)}
                  {renderParamInput('Segments', 'tubularSegments', 12, 80)}
                </>
              )}
              {selectedPrim === 'plane' && (
                <>
                  {renderParamInput('Width', 'width', 1, 300)}
                  {renderParamInput('Depth', 'depth', 1, 300)}
                </>
              )}
              {selectedPrim === 'circle' && (
                <>
                  {renderParamInput('Radius', 'radius', 1, 200)}
                  {renderParamInput('Segments', 'radialSegments', 3, 96)}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => onAddPrimitive(selectedPrim, primParams)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add {PRIMITIVES.find((p) => p.type === selectedPrim)?.label}
            </button>
          </>
        )}

        {activeCategory === 'edit' && (
          <>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Object Actions</h2>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!hasSelection}
                onClick={onDuplicateSelected}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={onDeleteSelected}
                className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--status-error)]/30 bg-[var(--status-error)]/10 text-xs font-medium text-[var(--status-error)] hover:bg-[var(--status-error)]/20 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
              <button
                type="button"
                disabled={selectedObjects.length < 2}
                onClick={onGroupSelected}
                className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Group
              </button>
              <button
                type="button"
                disabled={!selectedObjects.some((o) => Boolean(o.groupId))}
                onClick={onUngroupSelected}
                className="flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Ungroup
              </button>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2.5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">CSG Booleans</h3>
              <label className="block text-[11px] text-[var(--text-secondary)]">
                Target Base
                <select
                  value={effectiveTargetId}
                  onChange={(e) => setBoolTargetId(e.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
                >
                  {allObjects.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] text-[var(--text-secondary)]">
                Tool Object
                <select
                  value={effectiveToolId}
                  onChange={(e) => setBoolToolId(e.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
                >
                  {allObjects
                    .filter((o) => o.id !== effectiveTargetId)
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={!effectiveTargetId || !effectiveToolId}
                  onClick={() => onBooleanOp('union', effectiveTargetId, effectiveToolId)}
                  className="flex h-9 flex-col items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent-primary-soft)] hover:text-[var(--accent-primary)] disabled:opacity-35 cursor-pointer"
                >
                  <Combine className="w-3.5 h-3.5" />
                  Union
                </button>
                <button
                  type="button"
                  disabled={!effectiveTargetId || !effectiveToolId}
                  onClick={() => onBooleanOp('subtract', effectiveTargetId, effectiveToolId)}
                  className="flex h-9 flex-col items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent-primary-soft)] hover:text-[var(--accent-primary)] disabled:opacity-35 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Subtract
                </button>
                <button
                  type="button"
                  disabled={!effectiveTargetId || !effectiveToolId}
                  onClick={() => onBooleanOp('intersect', effectiveTargetId, effectiveToolId)}
                  className="flex h-9 flex-col items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent-primary-soft)] hover:text-[var(--accent-primary)] disabled:opacity-35 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Intersect
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Quick Hole Cutout</h3>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={holeDiameter}
                  onChange={(e) => setHoleDiameter(Number(e.target.value))}
                  aria-label="Hole diameter in mm"
                  className="h-8 w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                />
                <span className="text-[11px] text-[var(--text-muted)]">mm Ø</span>
                <select
                  value={holeAxis}
                  onChange={(e) => setHoleAxis(e.target.value as 'x' | 'y' | 'z')}
                  aria-label="Hole axis"
                  className="h-8 flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="y">Y axis</option>
                  <option value="x">X axis</option>
                  <option value="z">Z axis</option>
                </select>
              </div>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onAddHoleCutout(holeDiameter, holeAxis)}
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Drill Center Hole
              </button>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Rectangular Cutout</h3>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="text-[10px] text-[var(--text-muted)]">
                  W
                  <input
                    type="number"
                    min={1}
                    value={cutW}
                    onChange={(e) => setCutW(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  H
                  <input
                    type="number"
                    min={1}
                    value={cutH}
                    onChange={(e) => setCutH(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  D
                  <input
                    type="number"
                    min={1}
                    value={cutD}
                    onChange={(e) => setCutD(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onAddRectCutout(cutW, cutH, cutD)}
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Cut Center Slot
              </button>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Linear Array</h3>
              <div className="grid grid-cols-4 gap-1">
                <label className="text-[10px] text-[var(--text-muted)]">
                  Qty
                  <input
                    type="number"
                    min={2}
                    max={24}
                    value={linCount}
                    onChange={(e) => setLinCount(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  dX
                  <input
                    type="number"
                    value={linSpacingX}
                    onChange={(e) => setLinSpacingX(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  dY
                  <input
                    type="number"
                    value={linSpacingY}
                    onChange={(e) => setLinSpacingY(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  dZ
                  <input
                    type="number"
                    value={linSpacingZ}
                    onChange={(e) => setLinSpacingZ(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={!primary}
                onClick={() =>
                  onLinearArray(linCount, {
                    x: linSpacingX,
                    y: linSpacingY,
                    z: linSpacingZ,
                  })
                }
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Create Linear Array
              </button>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Radial Array</h3>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="text-[10px] text-[var(--text-muted)]">
                  Qty
                  <input
                    type="number"
                    min={2}
                    max={36}
                    value={radCount}
                    onChange={(e) => setRadCount(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  Rad (mm)
                  <input
                    type="number"
                    min={1}
                    value={radRadius}
                    onChange={(e) => setRadRadius(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  Axis
                  <select
                    value={radAxis}
                    onChange={(e) => setRadAxis(e.target.value as 'x' | 'y' | 'z')}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="y">Y</option>
                    <option value="x">X</option>
                    <option value="z">Z</option>
                  </select>
                </label>
              </div>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onRadialArray(radCount, radRadius, radAxis)}
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Create Radial Array
              </button>
            </div>
          </>
        )}

        {activeCategory === 'transform' && (
          <>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Gizmo Mode</h2>
            <div className="grid grid-cols-2 gap-1.5">
              {(['move', 'place', 'rotate', 'scale'] as TransformTool[]).map((tool) => (
                <button
                  key={tool}
                  type="button"
                  onClick={() => onSelectTransformTool(tool)}
                  className={`h-9 rounded-lg border text-xs font-medium capitalize cursor-pointer ${
                    transformTool === tool
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {tool === 'place' ? 'Place Free' : tool}
                </button>
              ))}
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Mirror Geometry</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {(['x', 'y', 'z'] as const).map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    disabled={!primary}
                    onClick={() => onMirror(axis)}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium uppercase text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <FlipHorizontal className="w-3.5 h-3.5" />
                    {axis}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-1.5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Placement</h3>
              <button
                type="button"
                onClick={() => onSelectTransformTool('place')}
                className={`flex h-9 w-full items-center gap-2 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                  transformTool === 'place'
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Place Anywhere in Sandbox
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onCenterObject(false)}
                className="flex h-9 w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Center at Origin
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onCenterObject(true)}
                className="flex h-9 w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Rest Flush on Bed (Y=0)
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={onApplyTransform}
                className="flex h-9 w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5 text-[var(--status-success)]" />
                Apply (Bake) Transforms
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={onResetTransform}
                className="flex h-9 w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Transforms
              </button>
            </div>
          </>
        )}

        {activeCategory === 'mesh' && (
          <>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Geometry Cleanup</h2>
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('subdivide')}
                className="flex h-9 w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Subdivide (1→4)
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('vertex-normals')}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Recalculate Vertex Normals
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('face-normals')}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Recalculate Face Normals
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('flip-normals')}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Flip Normals / Winding
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('merge-vertices')}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Merge Duplicate Vertices
              </button>
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('remove-degenerate')}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Remove Degenerate Tris
              </button>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">Simplify Mesh</span>
                <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                  {Math.round(simplifyRatio * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={simplifyRatio}
                onChange={(e) => setSimplifyRatio(Number(e.target.value))}
                className="cad-slider w-full"
              />
              <button
                type="button"
                disabled={!primary}
                onClick={() => onMeshOp('simplify', { ratio: simplifyRatio })}
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Run Simplification
              </button>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Set Exact Size (mm)
              </h3>
              <div className="grid grid-cols-3 gap-1.5">
                <label className="text-[10px] text-[var(--text-muted)]">
                  X
                  <input
                    type="number"
                    min={0.5}
                    value={targetW}
                    onChange={(e) => setTargetW(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  Y
                  <input
                    type="number"
                    min={0.5}
                    value={targetH}
                    onChange={(e) => setTargetH(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-[10px] text-[var(--text-muted)]">
                  Z
                  <input
                    type="number"
                    min={0.5}
                    value={targetD}
                    onChange={(e) => setTargetD(Number(e.target.value))}
                    className="mt-0.5 h-8 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={!primary}
                onClick={() =>
                  onMeshOp('resize', { size: { x: targetW, y: targetH, z: targetD } })
                }
                className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                Resize Selected
              </button>
            </div>
          </>
        )}

        {activeCategory === 'measure' && (
          <>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Distance Tool</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Activate the caliper, then tap two points anywhere on your 3D models to measure exact Euclidean distance and axis deltas.
            </p>
            <button
              type="button"
              onClick={onToggleMeasure}
              className={`flex h-10 w-full items-center justify-center gap-2 rounded-lg text-xs font-semibold cursor-pointer ${
                measureMode
                  ? 'bg-[var(--status-warning)] text-black'
                  : 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
              }`}
            >
              <Ruler className="w-4 h-4" />
              {measureMode ? 'Stop Measuring' : 'Start Measuring'}
            </button>

            {measurement && (
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-2 text-xs font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Distance</span>
                  <span className="font-semibold text-[var(--status-warning)]">
                    {formatLength(measurement.distanceMm, sceneConfig.units)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Δ X</span>
                  <span>{formatLength(measurement.delta.x, sceneConfig.units)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Δ Y</span>
                  <span>{formatLength(measurement.delta.y, sceneConfig.units)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Δ Z</span>
                  <span>{formatLength(measurement.delta.z, sceneConfig.units)}</span>
                </div>
                <button
                  type="button"
                  onClick={onClearMeasurement}
                  className="mt-1 h-8 w-full rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer font-sans"
                >
                  Clear Reading
                </button>
              </div>
            )}
          </>
        )}

        {activeCategory === 'view' && (
          <>
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Shading Mode</h2>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                ['solid-edges', 'Solid + Edges'],
                ['solid', 'Solid'],
                ['wireframe', 'Wireframe'],
                ['xray', 'X-Ray'],
                ['transparent', 'Transparent'],
                ['normal', 'Normals'],
              ] as [ViewMode, string][]).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSceneConfig({ viewMode: mode })}
                  className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${
                    sceneConfig.viewMode === mode
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Projection</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(['perspective', 'orthographic'] as CameraProjection[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onSetProjection(p)}
                    className={`h-9 rounded-lg border text-xs font-medium capitalize cursor-pointer ${
                      projection === p
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {p === 'perspective' ? 'Perspective' : 'Ortho'}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Camera Views</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {(['iso', 'front', 'back', 'left', 'right', 'top', 'bottom'] as CameraPreset[]).map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onSetCameraPreset(preset)}
                      className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium capitalize text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onFitView}
                  className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Fit Model
                </button>
                <button
                  type="button"
                  onClick={onResetCamera}
                  className="h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  Reset View
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer py-0.5">
                <span className="text-[var(--text-secondary)]">Show Build Grid</span>
                <input
                  type="checkbox"
                  checked={sceneConfig.gridVisible}
                  onChange={(e) => onUpdateSceneConfig({ gridVisible: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer py-0.5">
                <span className="text-[var(--text-secondary)]">Show World Axes</span>
                <input
                  type="checkbox"
                  checked={sceneConfig.axesVisible}
                  onChange={(e) => onUpdateSceneConfig({ axesVisible: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer py-0.5">
                <span className="text-[var(--text-secondary)]">Show Bounding Boxes</span>
                <input
                  type="checkbox"
                  checked={sceneConfig.showBoundingBox}
                  onChange={(e) => onUpdateSceneConfig({ showBoundingBox: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
