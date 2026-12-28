import React, { useEffect, useState } from 'react';
import { X, Copy, Download } from 'lucide-react';
import type { ProjectRecord, SceneConfig } from '../../types/cad';

interface ProjectSettingsDialogProps {
  open: boolean;
  project: ProjectRecord | null;
  onClose: () => void;
  onSave: (name: string, description: string, sceneConfig: Partial<SceneConfig>) => void;
  onSaveCopy: () => void;
  onDownloadProjectFile: () => void;
}

export const ProjectSettingsDialog: React.FC<ProjectSettingsDialogProps> = ({
  open,
  project,
  onClose,
  onSave,
  onSaveCopy,
  onDownloadProjectFile,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [snapStep, setSnapStep] = useState(1);
  const [rotateSnapDeg, setRotateSnapDeg] = useState(15);
  const [units, setUnits] = useState<SceneConfig['units']>('mm');

  useEffect(() => {
    if (open && project) {
      setName(project.name);
      setDescription(project.description || '');
      setSnapStep(project.sceneConfig.snapStep);
      setRotateSnapDeg(project.sceneConfig.rotateSnapDeg);
      setUnits(project.sceneConfig.units);
    }
  }, [open, project]);

  if (!open || !project) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(name.trim() || project.name, description.trim(), {
      snapStep: Math.max(0.1, Number(snapStep) || 1),
      rotateSnapDeg: Math.max(1, Math.min(90, Number(rotateSnapDeg) || 15)),
      units,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proj-settings-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="proj-settings-title" className="text-lg font-semibold text-[var(--text-primary)]">
            Project Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm">
          <div>
            <label htmlFor="ps-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Project Name
            </label>
            <input
              id="ps-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label htmlFor="ps-desc" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Notes
            </label>
            <input
              id="ps-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description"
              className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ps-snap" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Grid Snap (mm)
              </label>
              <input
                id="ps-snap"
                type="number"
                step="0.5"
                min="0.1"
                value={snapStep}
                onChange={(e) => setSnapStep(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div>
              <label htmlFor="ps-rsnap" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Rotate Snap (°)
              </label>
              <input
                id="ps-rsnap"
                type="number"
                step="1"
                min="1"
                max="90"
                value={rotateSnapDeg}
                onChange={(e) => setRotateSnapDeg(Number(e.target.value))}
                className="h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Units
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['mm', 'in'] as const).map((u) => (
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
                  {u === 'mm' ? 'Millimeters (mm)' : 'Inches (in)'}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)] grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveCopy();
                onClose();
              }}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Save a Copy
            </button>
            <button
              type="button"
              onClick={onDownloadProjectFile}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export .localstl
            </button>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-10 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            Apply Changes
          </button>
        </div>
      </form>
    </div>
  );
};
