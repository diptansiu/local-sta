import React, { useMemo } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  Box,
  Folder,
} from 'lucide-react';
import type { SceneObjectData, UnitSystem, Vec3 } from '../../types/cad';
import { deserializeGeometry } from '../../engine/GeometryFactory';
import { validateMesh } from '../../engine/MeshValidator';
import {
  degToRad,
  displayToMm,
  formatArea,
  formatBytes,
  formatLength,
  formatNumber,
  formatVolume,
  mmToDisplay,
  radToDeg,
  roundTo,
} from '../../utils/units';

interface RightPropertiesPanelProps {
  objects: SceneObjectData[];
  selectedIds: string[];
  units: UnitSystem;
  onSelectObject: (id: string, additive: boolean) => void;
  onSelectGroup?: (groupId: string) => void;
  onUpdateObject: (
    id: string,
    patch: Partial<Pick<SceneObjectData, 'name' | 'visible' | 'locked' | 'position' | 'rotation' | 'scale' | 'material'>>,
    recordHistory?: boolean
  ) => void;
}

const SWATCH_COLORS = [
  '#22d3ee',
  '#38bdf8',
  '#8b5cf6',
  '#94a3b8',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#e2e8f0',
];

export const RightPropertiesPanel: React.FC<RightPropertiesPanelProps> = ({
  objects,
  selectedIds,
  units,
  onSelectObject,
  onSelectGroup,
  onUpdateObject,
}) => {
  const selectedObject = useMemo(() => {
    const id = selectedIds[selectedIds.length - 1];
    return objects.find((o) => o.id === id) ?? null;
  }, [objects, selectedIds]);

  const report = useMemo(() => {
    if (!selectedObject) return null;
    const geo = deserializeGeometry(selectedObject.geometry);
    const r = validateMesh(geo, selectedObject.scale);
    geo.dispose();
    return r;
  }, [selectedObject]);

  const renderVec3Inputs = (
    label: string,
    value: Vec3,
    mode: 'position' | 'rotation' | 'scale',
    step: number
  ) => {
    const axes: (keyof Vec3)[] = ['x', 'y', 'z'];
    const colors = { x: 'text-red-400', y: 'text-emerald-400', z: 'text-blue-400' };

    const getDisplay = (v: number) => {
      if (mode === 'position') return roundTo(mmToDisplay(v, units), units === 'in' ? 3 : 2);
      if (mode === 'rotation') return roundTo(radToDeg(v), 1);
      return roundTo(v, 3);
    };

    const setAxis = (axis: keyof Vec3, rawNum: number) => {
      if (!selectedObject || Number.isNaN(rawNum)) return;
      const converted =
        mode === 'position'
          ? displayToMm(rawNum, units)
          : mode === 'rotation'
          ? degToRad(rawNum)
          : Math.max(0.01, rawNum);
      onUpdateObject(
        selectedObject.id,
        { [mode]: { ...value, [axis]: converted } },
        true
      );
    };

    return (
      <div>
        <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
          {label} {mode === 'position' ? `(${units})` : mode === 'rotation' ? '(°)' : ''}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {axes.map((axis) => (
            <label
              key={axis}
              className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 focus-within:border-[var(--accent-primary)]"
            >
              <span className={`text-[10px] font-mono font-semibold uppercase mr-1 ${colors[axis]}`}>
                {axis}
              </span>
              <input
                type="number"
                step={step}
                disabled={selectedObject?.locked}
                value={getDisplay(value[axis])}
                onChange={(e) => setAxis(axis, Number(e.target.value))}
                className="h-8 w-full min-w-0 bg-transparent text-right font-mono text-xs tabular-nums text-[var(--text-primary)] focus:outline-none disabled:opacity-45"
              />
            </label>
          ))}
        </div>
      </div>
    );
  };

  return (
    <aside className="flex h-full w-[280px] max-w-[84vw] shrink-0 flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-panel)] overflow-hidden">
      {/* Scene Hierarchy */}
      <div className="shrink-0 max-h-[34%] flex flex-col border-b border-[var(--border-hairline)]">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-hairline)]">
          <h2 className="text-xs font-semibold text-[var(--text-primary)]">Scene Objects</h2>
          <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {objects.length}
          </span>
        </div>

        <div className="overflow-y-auto p-1.5 space-y-0.5">
          {objects.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-[var(--text-muted)]">
              No objects in scene
            </p>
          ) : (
            objects.map((obj) => {
              const selected = selectedIds.includes(obj.id);
              return (
                <div
                  key={obj.id}
                  className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                    selected
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) =>
                      onSelectObject(obj.id, e.shiftKey || e.metaKey || e.ctrlKey)
                    }
                    className="flex flex-1 items-center gap-2 min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/20"
                      style={{ backgroundColor: obj.material.color }}
                    />
                    <span className="truncate font-medium">{obj.name}</span>
                  </button>

                  {obj.groupId && (
                    <button
                      type="button"
                      onClick={() => onSelectGroup?.(obj.groupId!)}
                      title={`Select group: ${obj.groupName || 'Group'}`}
                      className="p-0.5 rounded text-[var(--accent-secondary)] hover:bg-[var(--accent-secondary-soft)] cursor-pointer shrink-0"
                    >
                      <Folder className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateObject(obj.id, { visible: !obj.visible }, true)
                    }
                    aria-label={obj.visible ? `Hide ${obj.name}` : `Show ${obj.name}`}
                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    {obj.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateObject(obj.id, { locked: !obj.locked }, true)
                    }
                    aria-label={obj.locked ? `Unlock ${obj.name}` : `Lock ${obj.name}`}
                    className={`p-1 rounded cursor-pointer shrink-0 ${
                      obj.locked
                        ? 'text-[var(--status-warning)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {obj.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Inspector Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
        {!selectedObject ? (
          <div className="py-10 text-center">
            <Box className="w-7 h-7 text-[var(--text-muted)] mx-auto" />
            <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">
              No object selected
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Tap a model in the viewport or object list to inspect transforms and mesh health.
            </p>
          </div>
        ) : (
          <>
            {/* Name & Type */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="prop-obj-name" className="text-[11px] font-medium text-[var(--text-muted)]">
                  Object Name
                </label>
                <span className="font-mono text-[10px] text-[var(--accent-secondary)] capitalize">
                  {selectedObject.type.replace('-', ' ')}
                </span>
              </div>
              <input
                id="prop-obj-name"
                type="text"
                value={selectedObject.name}
                onChange={(e) =>
                  onUpdateObject(selectedObject.id, { name: e.target.value }, false)
                }
                onBlur={(e) =>
                  onUpdateObject(selectedObject.id, { name: e.target.value.trim() || 'Object' }, true)
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {/* Transform Inputs */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
              {renderVec3Inputs('Position', selectedObject.position, 'position', units === 'in' ? 0.1 : 1)}
              {renderVec3Inputs('Rotation', selectedObject.rotation, 'rotation', 5)}
              {renderVec3Inputs('Scale', selectedObject.scale, 'scale', 0.1)}
            </div>

            {/* Material Controls */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Material</h3>
              <div className="flex items-center justify-between gap-1">
                {SWATCH_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set color ${hex}`}
                    onClick={() =>
                      onUpdateObject(
                        selectedObject.id,
                        { material: { ...selectedObject.material, color: hex } },
                        true
                      )
                    }
                    className={`w-5 h-5 rounded-md border cursor-pointer shrink-0 transition-transform ${
                      selectedObject.material.color.toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom material color"
                  value={selectedObject.material.color}
                  onChange={(e) =>
                    onUpdateObject(
                      selectedObject.id,
                      { material: { ...selectedObject.material, color: e.target.value } },
                      false
                    )
                  }
                  className="h-5 w-6 cursor-pointer rounded border border-[var(--border-hairline)] bg-transparent p-0 shrink-0"
                />
              </div>

              <label className="block text-[11px] text-[var(--text-secondary)]">
                <div className="flex justify-between mb-1">
                  <span>Roughness</span>
                  <span className="font-mono tabular-nums">
                    {selectedObject.material.roughness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={selectedObject.material.roughness}
                  onChange={(e) =>
                    onUpdateObject(
                      selectedObject.id,
                      { material: { ...selectedObject.material, roughness: Number(e.target.value) } },
                      false
                    )
                  }
                  className="cad-slider w-full"
                />
              </label>

              <label className="block text-[11px] text-[var(--text-secondary)]">
                <div className="flex justify-between mb-1">
                  <span>Metalness</span>
                  <span className="font-mono tabular-nums">
                    {selectedObject.material.metalness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedObject.material.metalness}
                  onChange={(e) =>
                    onUpdateObject(
                      selectedObject.id,
                      { material: { ...selectedObject.material, metalness: Number(e.target.value) } },
                      false
                    )
                  }
                  className="cad-slider w-full"
                />
              </label>
            </div>

            {/* Mesh Info & Honest Topology Validation */}
            {report && (
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Mesh Inspection
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                      report.isWatertight
                        ? 'text-[var(--status-success)]'
                        : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {report.isWatertight ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Watertight
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Open / Check
                      </>
                    )}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-mono tabular-nums rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5">
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Dimensions</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5 leading-tight">
                      {formatLength(report.boundingBox.size.x, units, 1)} ×{' '}
                      {formatLength(report.boundingBox.size.y, units, 1)} ×{' '}
                      {formatLength(report.boundingBox.size.z, units, 1)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Triangles</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5">
                      {formatNumber(report.triangleCount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Vertices</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5">
                      {formatNumber(report.uniqueVertexCount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Memory</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5">
                      {formatBytes(report.estimatedMemoryBytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Surface Area</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5">
                      {formatArea(report.surfaceAreaMm2, units)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Volume</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5">
                      {report.isWatertight ? formatVolume(report.signedVolumeMm3, units) : 'N/A (open)'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Duplicate Verts</dt>
                    <dd className="text-[var(--text-primary)] mt-0.5">
                      {formatNumber(Math.max(0, report.vertexCount - report.uniqueVertexCount))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Open Edges</dt>
                    <dd className={`mt-0.5 ${report.openEdgeCount > 0 ? 'text-[var(--status-warning)]' : 'text-[var(--text-primary)]'}`}>
                      {formatNumber(report.openEdgeCount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Non-Manifold</dt>
                    <dd className={`mt-0.5 ${report.nonManifoldEdgeCount > 0 ? 'text-[var(--status-warning)]' : 'text-[var(--text-primary)]'}`}>
                      {formatNumber(report.nonManifoldEdgeCount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)] font-sans text-[10px]">Degenerate Tris</dt>
                    <dd className={`mt-0.5 ${report.degenerateTriangleCount > 0 ? 'text-[var(--status-warning)]' : 'text-[var(--text-primary)]'}`}>
                      {formatNumber(report.degenerateTriangleCount)}
                    </dd>
                  </div>
                </dl>

                {report.warnings.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-[var(--status-warning)] bg-[var(--status-warning)]/10 border border-[var(--status-warning)]/25 rounded-lg p-2.5">
                    {report.warnings.map((w, i) => (
                      <li key={i} className="leading-snug">
                        • {w}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
