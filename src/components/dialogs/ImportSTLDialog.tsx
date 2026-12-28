import React, { useRef, useState } from 'react';
import { Upload, X, FileBox, AlertCircle } from 'lucide-react';
import type { UnitSystem } from '../../types/cad';
import type { STLImportOptions } from '../../engine/STLManager';
import { formatBytes, UNIT_OPTIONS } from '../../utils/units';

interface ImportSTLDialogProps {
  open: boolean;
  defaultUnits: UnitSystem;
  onClose: () => void;
  onImport: (file: File, options: STLImportOptions, customName?: string) => Promise<void>;
}

export const ImportSTLDialog: React.FC<ImportSTLDialogProps> = ({
  open,
  defaultUnits,
  onClose,
  onImport,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [centerModel, setCenterModel] = useState(true);
  const [restOnGround, setRestOnGround] = useState(true);
  const [recalculateNormals, setRecalculateNormals] = useState(true);
  const [sourceUnits, setSourceUnits] = useState<UnitSystem>(defaultUnits);
  const [customName, setCustomName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFilePick = (file: File | null) => {
    setError(null);
    if (!file) return;
    if (!/\.stl$/i.test(file.name) && file.type !== 'model/stl' && file.type !== 'application/sla') {
      // Still allow iPad Files app entries that strip MIME types if user explicitly selected it
      if (!file.name.toLowerCase().includes('stl')) {
        setError('Please select a Binary or ASCII .stl file.');
        return;
      }
    }
    setSelectedFile(file);
    setCustomName(file.name.replace(/\.stl$/i, ''));
  };

  const handleSubmit = async () => {
    if (!selectedFile) {
      setError('Select an STL file first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onImport(
        selectedFile,
        {
          centerModel,
          restOnGround,
          recalculateNormals,
          sourceUnits,
        },
        customName.trim() || undefined
      );
      setSelectedFile(null);
      setCustomName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import STL file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-stl-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="import-stl-title" className="text-lg font-semibold text-[var(--text-primary)]">
            Import STL File
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Supports Binary and ASCII STL files from iPad Files or local storage. Processed entirely in your browser.
        </p>

        {/* File Picker Zone */}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0] ?? null;
            handleFilePick(f);
          }}
          className="mt-4 flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-input)] px-4 py-7 text-center hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
        >
          {selectedFile ? (
            <>
              <FileBox className="w-8 h-8 text-[var(--accent-primary)]" />
              <p className="mt-2 text-sm font-medium text-[var(--text-primary)] break-all">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                {formatBytes(selectedFile.size)} · Tap to change
              </p>
            </>
          ) : (
            <>
              <Upload className="w-8 h-8 text-[var(--text-muted)]" />
              <p className="mt-2 text-sm font-medium text-[var(--text-primary)]">
                Tap to choose STL file
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Or drop a .stl file here
              </p>
            </>
          )}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept=".stl,model/stl,application/sla,application/octet-stream"
          className="hidden"
          onChange={(e) => {
            handleFilePick(e.target.files?.[0] ?? null);
            e.target.value = '';
          }}
        />

        {/* Options */}
        <div className="mt-5 space-y-3 text-sm">
          {selectedFile && (
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Object Name
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Imported model name"
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </label>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Source file units</span>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-0.5">
              {UNIT_OPTIONS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setSourceUnits(u)}
                  className={`h-8 px-2.5 text-xs font-medium rounded-md cursor-pointer ${
                    sourceUnits === u
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
            <span className="text-[var(--text-secondary)]">Center on build plate</span>
            <input
              type="checkbox"
              checked={centerModel}
              onChange={(e) => setCenterModel(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
            <span className="text-[var(--text-secondary)]">Rest bottom flush on Y = 0</span>
            <input
              type="checkbox"
              checked={restOnGround}
              disabled={!centerModel}
              onChange={(e) => setRestOnGround(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)] disabled:opacity-40"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
            <span className="text-[var(--text-secondary)]">Recalculate vertex normals</span>
            <input
              type="checkbox"
              checked={recalculateNormals}
              onChange={(e) => setRecalculateNormals(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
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
            disabled={!selectedFile || busy}
            className="h-10 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-45 cursor-pointer"
          >
            {busy ? 'Importing...' : 'Import Model'}
          </button>
        </div>
      </div>
    </div>
  );
};
