import React, { useState, useEffect } from 'react';
import { Download, X, AlertCircle } from 'lucide-react';
import type { SceneObjectData, UnitSystem } from '../../types/cad';
import { sanitizeFilename } from '../../utils/ids';
import { UNIT_OPTIONS } from '../../utils/units';

interface ExportSTLDialogProps {
  open: boolean;
  projectName: string;
  objects: SceneObjectData[];
  selectedIds: string[];
  defaultUnits: UnitSystem;
  onClose: () => void;
  onExport: (params: {
    scope: 'scene' | 'selected' | 'individual';
    format: 'binary' | 'ascii';
    units: UnitSystem;
    includeTransforms: boolean;
    centerOnExport: boolean;
    filename: string;
  }) => void;
}

export const ExportSTLDialog: React.FC<ExportSTLDialogProps> = ({
  open,
  projectName,
  objects,
  selectedIds,
  defaultUnits,
  onClose,
  onExport,
}) => {
  const [scope, setScope] = useState<'scene' | 'selected' | 'individual'>('scene');
  const [format, setFormat] = useState<'binary' | 'ascii'>('binary');
  const [units, setUnits] = useState<UnitSystem>(defaultUnits);
  const [includeTransforms, setIncludeTransforms] = useState(true);
  const [centerOnExport, setCenterOnExport] = useState(false);
  const [filename, setFilename] = useState(sanitizeFilename(projectName, 'model'));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFilename(sanitizeFilename(projectName, 'model'));
      setUnits(defaultUnits);
      setScope(selectedIds.length > 0 ? 'selected' : 'scene');
      setError(null);
    }
  }, [open, projectName, defaultUnits, selectedIds.length]);

  if (!open) return null;

  const targetObjects =
    scope === 'selected'
      ? objects.filter((o) => selectedIds.includes(o.id))
      : objects.filter((o) => o.visible);

  const totalTriangles = targetObjects.reduce((sum, obj) => {
    const idx = obj.geometry.indices?.length;
    const v = obj.geometry.positions.length / 3;
    return sum + Math.floor((idx ? idx : v) / 3);
  }, 0);

  const handleSubmit = () => {
    if (targetObjects.length === 0 || totalTriangles === 0) {
      setError('No valid triangles available for export.');
      return;
    }
    setError(null);
    onExport({
      scope,
      format,
      units,
      includeTransforms,
      centerOnExport,
      filename: sanitizeFilename(filename, 'model'),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-stl-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="export-stl-title" className="text-lg font-semibold text-[var(--text-primary)]">
            Export STL
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm">
          <div>
            <label htmlFor="export-filename" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Filename
            </label>
            <div className="flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] overflow-hidden focus-within:border-[var(--accent-primary)]">
              <input
                id="export-filename"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="h-10 flex-1 bg-transparent px-3 text-sm text-[var(--text-primary)] focus:outline-none"
              />
              <span className="pr-3 font-mono text-xs text-[var(--text-muted)]">.stl</span>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Export Scope
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['selected', `Selected (${selectedIds.length})`],
                ['scene', 'Whole Scene'],
                ['individual', 'Each File'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  disabled={val === 'selected' && selectedIds.length === 0}
                  onClick={() => setScope(val)}
                  className={`h-10 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    scope === val
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Format
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['binary', 'ascii'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`h-9 rounded-lg border text-xs font-medium uppercase cursor-pointer ${
                      format === fmt
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Export Units
              </span>
              <div className="grid grid-cols-4 gap-1">
                {UNIT_OPTIONS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnits(u)}
                    className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${
                      units === u
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 cursor-pointer py-0.5">
            <span className="text-[var(--text-secondary)]">Bake object transforms</span>
            <input
              type="checkbox"
              checked={includeTransforms}
              onChange={(e) => setIncludeTransforms(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer py-0.5">
            <span className="text-[var(--text-secondary)]">Center on build plate (Y = 0)</span>
            <input
              type="checkbox"
              checked={centerOnExport}
              onChange={(e) => setCenterOnExport(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-secondary)] tabular-nums space-y-1">
            <div>
              {targetObjects.length} {targetObjects.length === 1 ? 'object' : 'objects'} ·{' '}
              {totalTriangles.toLocaleString()} triangles · {format.toUpperCase()} STL ({units})
            </div>
            <div className="font-sans text-[11px] text-[var(--text-muted)]">
              STL does not embed unit metadata; match {units} when importing into your slicer.
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--status-error)]/40 bg-[var(--status-error)]/10 p-3 text-xs text-[var(--status-error)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export STL
          </button>
        </div>
      </div>
    </div>
  );
};
