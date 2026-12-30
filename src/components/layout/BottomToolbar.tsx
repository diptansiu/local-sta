import React from 'react';
import {
  MousePointer2,
  Move,
  RotateCw,
  Maximize,
  Grid3x3,
  Magnet,
  Ruler,
  Eye,
  MapPin,
} from 'lucide-react';
import type { SceneConfig, TransformTool, ViewMode } from '../../types/cad';
import { UNIT_OPTIONS } from '../../utils/units';

interface BottomToolbarProps {
  transformTool: TransformTool;
  measureMode: boolean;
  sceneConfig: SceneConfig;
  onSelectTool: (tool: TransformTool) => void;
  onToggleMeasure: () => void;
  onUpdateSceneConfig: (patch: Partial<SceneConfig>) => void;
}

const VIEW_MODES: { id: ViewMode; label: string }[] = [
  { id: 'solid-edges', label: 'Edges' },
  { id: 'solid', label: 'Solid' },
  { id: 'wireframe', label: 'Wire' },
  { id: 'xray', label: 'X-Ray' },
  { id: 'transparent', label: 'Transp' },
  { id: 'normal', label: 'Normals' },
];

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  transformTool,
  measureMode,
  sceneConfig,
  onSelectTool,
  onToggleMeasure,
  onUpdateSceneConfig,
}) => {
  const cycleViewMode = () => {
    const idx = VIEW_MODES.findIndex((m) => m.id === sceneConfig.viewMode);
    const next = VIEW_MODES[(idx + 1) % VIEW_MODES.length];
    onUpdateSceneConfig({ viewMode: next.id });
  };

  const currentViewLabel =
    VIEW_MODES.find((m) => m.id === sceneConfig.viewMode)?.label ?? 'Edges';

  const tools: { id: TransformTool; label: string; icon: React.ReactNode }[] = [
    { id: 'select', label: 'Select', icon: <MousePointer2 className="w-4 h-4" /> },
    { id: 'move', label: 'Move', icon: <Move className="w-4 h-4" /> },
    { id: 'place', label: 'Place', icon: <MapPin className="w-4 h-4" /> },
    { id: 'rotate', label: 'Rotate', icon: <RotateCw className="w-4 h-4" /> },
    { id: 'scale', label: 'Scale', icon: <Maximize className="w-4 h-4" /> },
  ];

  return (
    <footer className="shrink-0 z-20 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2 sm:px-4 h-13 pb-[var(--safe-bottom)] overflow-x-auto">
      {/* Transform Tools */}
      <div className="flex items-center gap-1 shrink-0" role="toolbar" aria-label="Transform tools">
        {tools.map((t) => {
          const active = !measureMode && transformTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTool(t.id)}
              aria-label={`${t.label} tool`}
              aria-pressed={active}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.icon}
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleMeasure}
          aria-label="Measure distance tool"
          aria-pressed={measureMode}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            measureMode
              ? 'bg-[var(--status-warning)]/15 text-[var(--status-warning)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Ruler className="w-4 h-4" />
          <span className="hidden sm:inline">Measure</span>
        </button>
      </div>

      {/* View Mode, Grid, Snap, Units */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={cycleViewMode}
          aria-label={`View mode: ${currentViewLabel}. Click to cycle.`}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>{currentViewLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => onUpdateSceneConfig({ gridVisible: !sceneConfig.gridVisible })}
          aria-label="Toggle build plate grid"
          aria-pressed={sceneConfig.gridVisible}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            sceneConfig.gridVisible
              ? 'text-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Grid3x3 className="w-4 h-4" />
          <span className="hidden md:inline">Grid</span>
        </button>

        <button
          type="button"
          onClick={() => onUpdateSceneConfig({ snapEnabled: !sceneConfig.snapEnabled })}
          aria-label="Toggle snap to grid"
          aria-pressed={sceneConfig.snapEnabled}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            sceneConfig.snapEnabled
              ? 'text-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Magnet className="w-4 h-4" />
          <span className="hidden md:inline">Snap</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const idx = UNIT_OPTIONS.indexOf(sceneConfig.units);
            const next = UNIT_OPTIONS[(idx + 1) % UNIT_OPTIONS.length];
            onUpdateSceneConfig({ units: next });
          }}
          aria-label={`Units: ${sceneConfig.units}. Click to cycle mm, cm, m, in.`}
          className="inline-flex h-9 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 font-mono text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {sceneConfig.units}
        </button>
      </div>
    </footer>
  );
};
