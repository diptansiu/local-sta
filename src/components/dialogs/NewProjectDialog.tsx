import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { UnitSystem } from '../../types/cad';
import { UNIT_OPTIONS, UNIT_LABELS } from '../../utils/units';

interface NewProjectDialogProps {
  open: boolean;
  defaultUnits: UnitSystem;
  onClose: () => void;
  onCreate: (opts: {
    name: string;
    description: string;
    units: UnitSystem;
    starterPrimitive: 'empty' | 'cube' | 'cylinder';
  }) => void;
}

export const NewProjectDialog: React.FC<NewProjectDialogProps> = ({
  open,
  defaultUnits,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('Untitled Model');
  const [description, setDescription] = useState('');
  const [units, setUnits] = useState<UnitSystem>(defaultUnits);
  const [starter, setStarter] = useState<'empty' | 'cube' | 'cylinder'>('cube');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a project name.');
      return;
    }
    setError('');
    onCreate({
      name: name.trim(),
      description: description.trim(),
      units,
      starterPrimitive: starter,
    });
    setName('Untitled Model');
    setDescription('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-proj-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 id="new-proj-title" className="text-lg font-semibold text-[var(--text-primary)]">
            New Project
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new project dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="new-proj-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Project Name
            </label>
            <input
              id="new-proj-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Enclosure Base"
              className="h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            {error && <p className="mt-1 text-xs text-[var(--status-error)]">{error}</p>}
          </div>

          <div>
            <label htmlFor="new-proj-desc" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Notes (optional)
            </label>
            <input
              id="new-proj-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Dimensions, tolerances, or print notes"
              className="h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Display Units
            </span>
            <div className="grid grid-cols-4 gap-2">
              {UNIT_OPTIONS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnits(u)}
                  title={UNIT_LABELS[u]}
                  className={`h-10 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    units === u
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Starting Scene
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['empty', 'Empty Plate'],
                ['cube', 'Base Cube'],
                ['cylinder', 'Cylinder'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStarter(val)}
                  className={`h-10 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    starter === val
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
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
            Create Project
          </button>
        </div>
      </form>
    </div>
  );
};
