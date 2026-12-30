import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Maximize2, Ruler, AlertTriangle, Expand, Shrink, MapPin } from 'lucide-react';
import { SceneManager, type TransformUpdateItem } from '../../engine/SceneManager';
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
  ViewportQuality,
} from '../../types/cad';
import { formatLength } from '../../utils/units';

interface Viewport3DProps {
  objects: SceneObjectData[];
  selectedIds: string[];
  sceneConfig: SceneConfig;
  transformTool: TransformTool;
  projection: CameraProjection;
  theme: ThemeMode;
  viewportQuality?: ViewportQuality;
  measureMode: boolean;
  measurement: MeasurementResult | null;
  pendingMeasurePoint: Vec3 | null;
  initialCamera?: CameraState;
  sceneManagerRef: React.MutableRefObject<SceneManager | null>;
  onSelectObject: (id: string | null, additive: boolean) => void;
  onTransformEnd: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformDrag: (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => void;
  onTransformMultiEnd?: (updates: TransformUpdateItem[]) => void;
  onTransformMultiDrag?: (updates: TransformUpdateItem[]) => void;
  onMeasurePoint: (point: Vec3) => void;
  onCameraChange: (state: CameraState) => void;
  onToggleProjection: () => void;
  onClearMeasurement: () => void;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  objects,
  selectedIds,
  sceneConfig,
  transformTool,
  projection,
  theme,
  viewportQuality = 'auto',
  measureMode,
  measurement,
  pendingMeasurePoint,
  initialCamera,
  sceneManagerRef,
  onSelectObject,
  onTransformEnd,
  onTransformDrag,
  onTransformMultiEnd,
  onTransformMultiDrag,
  onMeasurePoint,
  onCameraChange,
  onToggleProjection,
  onClearMeasurement,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(document.fullscreenEnabled || (document as unknown as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as unknown as { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    if (!canFullscreen) return;
    try {
      const doc = document as unknown as {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void>;
      };
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        const el = document.documentElement as unknown as {
          requestFullscreen?: () => Promise<void>;
          webkitRequestFullscreen?: () => Promise<void>;
        };
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
    } catch {
      // Browser declined fullscreen; do not claim success
      setIsFullscreen(false);
    }
  };

  // Store latest callbacks in refs so WebGLRenderer never tears down on state changes
  const callbacksRef = useRef({
    onSelectObject,
    onTransformEnd,
    onTransformDrag,
    onTransformMultiEnd,
    onTransformMultiDrag,
    onMeasurePoint,
    onCameraChange,
  });
  callbacksRef.current = {
    onSelectObject,
    onTransformEnd,
    onTransformDrag,
    onTransformMultiEnd,
    onTransformMultiDrag,
    onMeasurePoint,
    onCameraChange,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let manager: SceneManager | null = null;
    try {
      manager = new SceneManager(
        container,
        {
          onSelectObject: (id, add) => callbacksRef.current.onSelectObject(id, add),
          onTransformEnd: (id, pos, rot, scale) =>
            callbacksRef.current.onTransformEnd(id, pos, rot, scale),
          onTransformDrag: (id, pos, rot, scale) =>
            callbacksRef.current.onTransformDrag(id, pos, rot, scale),
          onTransformMultiEnd: (updates) =>
            callbacksRef.current.onTransformMultiEnd?.(updates),
          onTransformMultiDrag: (updates) =>
            callbacksRef.current.onTransformMultiDrag?.(updates),
          onMeasurePoint: (pt) => callbacksRef.current.onMeasurePoint(pt),
          onCameraChange: (st) => callbacksRef.current.onCameraChange(st),
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        },
        theme
      );
      sceneManagerRef.current = manager;
      if (initialCamera) {
        manager.applyCameraState(initialCamera);
      }
      manager.setSceneConfig(sceneConfig);
      manager.setTransformTool(transformTool);
      manager.syncObjects(objects, selectedIds);
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Unable to initialize WebGL 3D viewport.');
    }

    return () => {
      sceneManagerRef.current = null;
      manager?.dispose();
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneManagerRef.current?.syncObjects(objects, selectedIds);
  }, [objects, selectedIds, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.setSceneConfig(sceneConfig);
  }, [sceneConfig, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.setTransformTool(transformTool);
  }, [transformTool, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.setProjection(projection);
  }, [projection, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.applyTheme(theme);
  }, [theme, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.setViewportQuality(viewportQuality);
  }, [viewportQuality, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.setMeasureMode(measureMode);
  }, [measureMode, sceneManagerRef]);

  useEffect(() => {
    sceneManagerRef.current?.setMeasurement(measurement);
  }, [measurement, sceneManagerRef]);

  const handlePreset = (preset: CameraPreset) => {
    sceneManagerRef.current?.setCameraPreset(preset);
  };

  return (
    <div className="relative flex-1 min-w-0 min-h-0 overflow-hidden bg-[var(--viewport-bg)]">
      {/* Isolated WebGL canvas host */}
      <div
        ref={mountRef}
        className="cad-viewport-surface absolute inset-0 w-full h-full"
        data-testid="viewport-host"
      />

      {/* Top-left compact camera preset controls (solid backing, zero backdrop-blur) */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-6rem)]">
        <div className="pointer-events-auto inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0.5 shadow-sm">
          {(['iso', 'front', 'top', 'right'] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handlePreset(preset)}
              aria-label={`${preset} camera view`}
              className="h-8 px-2.5 text-xs font-medium capitalize text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onToggleProjection}
          aria-label="Toggle perspective and orthographic camera"
          className="pointer-events-auto h-9 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {projection === 'perspective' ? 'Persp' : 'Ortho'}
        </button>
      </div>

      {/* Top-right quick fit & reset camera controls */}
      <div className="pointer-events-auto absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => sceneManagerRef.current?.fitToView(selectedIds.length > 0 ? selectedIds : undefined)}
          aria-label="Fit model to view"
          title="Fit to view (F)"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => sceneManagerRef.current?.resetCamera()}
          aria-label="Reset camera"
          title="Reset camera"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        {canFullscreen && (
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {isFullscreen ? <Shrink className="w-4 h-4" /> : <Expand className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Measurement readout overlay */}
      {(measureMode || measurement) && (
        <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs shadow-lg whitespace-nowrap">
          <Ruler className="w-4 h-4 text-[var(--status-warning)] shrink-0" />
          {measurement ? (
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              Distance: <strong>{formatLength(measurement.distanceMm, sceneConfig.units)}</strong>
              <span className="text-[var(--text-muted)] ml-2">
                Δ({formatLength(measurement.delta.x, sceneConfig.units, 1)},{' '}
                {formatLength(measurement.delta.y, sceneConfig.units, 1)},{' '}
                {formatLength(measurement.delta.z, sceneConfig.units, 1)})
              </span>
            </span>
          ) : (
            <span className="text-[var(--text-secondary)]">
              {pendingMeasurePoint
                ? 'Tap second point on model surface'
                : 'Tap first point on model surface'}
            </span>
          )}
          {measurement && (
            <button
              type="button"
              onClick={onClearMeasurement}
              className="text-[var(--accent-primary)] hover:underline cursor-pointer font-medium"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Place anywhere in sandbox hint overlay */}
      {!measureMode && transformTool === 'place' && (() => {
        const selectedObjects = objects.filter((o) => selectedIds.includes(o.id));
        const unlockedCount = selectedObjects.filter((o) => !o.locked).length;
        const lockedOnly = selectedObjects.length > 0 && unlockedCount === 0;
        return (
          <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs shadow-lg max-w-[calc(100%-2rem)]">
            <MapPin className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <span className="text-[var(--text-secondary)] truncate">
              {selectedObjects.length === 0
                ? 'Tap a model to select, then drag or tap anywhere to place'
                : lockedOnly
                ? 'Selected model is locked — unlock it to move or place'
                : `${unlockedCount > 1 ? `${unlockedCount} models · ` : ''}Drag model to move or tap anywhere in sandbox to place`}
            </span>
            {unlockedCount > 0 && (
              <button
                type="button"
                onClick={() => sceneManagerRef.current?.dropSelectedToBed()}
                className="text-[var(--accent-primary)] hover:underline cursor-pointer font-medium whitespace-nowrap shrink-0"
              >
                Drop Y=0
              </button>
            )}
          </div>
        );
      })()}

      {/* Empty scene helper */}
      {objects.length === 0 && !initError && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-5 py-4 text-center max-w-xs shadow-lg">
            <p className="text-sm font-semibold text-[var(--text-primary)]">Empty build plate</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Add a 3D primitive from the Create panel or import an STL file to start modeling.
            </p>
          </div>
        </div>
      )}

      {/* WebGL Context Lost / Error fallback */}
      {(contextLost || initError) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--viewport-bg)] p-6">
          <div className="max-w-sm rounded-xl border border-[var(--status-warning)] bg-[var(--bg-panel)] p-5 text-center">
            <AlertTriangle className="w-8 h-8 text-[var(--status-warning)] mx-auto" />
            <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
              {initError ? 'WebGL Unavailable' : '3D Context Paused'}
            </h3>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              {initError ||
                'Safari temporarily reclaimed the WebGL context. Your project data is safely stored locally.'}
            </p>
          </div>
        </div>
      )}

      {/* Compact bottom-left coordinate axes legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden sm:flex items-center gap-2 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
        <span className="text-red-400">X</span>
        <span className="text-emerald-400">Y</span>
        <span className="text-blue-400">Z</span>
        <span aria-hidden="true">·</span>
        <span>{sceneConfig.units}</span>
      </div>
    </div>
  );
};
