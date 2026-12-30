import React from 'react';
import { X } from 'lucide-react';

interface HelpShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  ['1 / Q', 'Selection Tool'],
  ['2 / W', 'Move Gizmo'],
  ['3 / E', 'Rotate Gizmo'],
  ['4 / R', 'Scale Gizmo'],
  ['5 / P', 'Place Anywhere in Sandbox'],
  ['F', 'Fit selected or scene to view'],
  ['Cmd/Ctrl + Z', 'Undo last edit'],
  ['Cmd/Ctrl + Shift + Z', 'Redo edit'],
  ['Cmd/Ctrl + D', 'Duplicate selected object'],
  ['Cmd/Ctrl + S', 'Force save locally'],
  ['Delete / Backspace', 'Delete selected object'],
  ['Shift + Click', 'Multi-select objects for booleans'],
];

export const HelpShortcutsDialog: React.FC<HelpShortcutsDialogProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-dialog-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 id="help-dialog-title" className="text-lg font-semibold text-[var(--text-primary)]">
            Help & Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5">
          <h3 className="text-xs font-semibold text-[var(--accent-primary)] mb-2">
            iPad Touch & Apple Pencil Controls
          </h3>
          <ul className="space-y-1.5 text-sm text-[var(--text-secondary)]">
            <li>One finger drag on viewport: Orbit camera around model.</li>
            <li>Two finger pinch / drag: Zoom and pan the workspace.</li>
            <li>Tap an object: Select it (drag gizmo arrows to move, rotate, or scale).</li>
            <li>Place mode: Drag a selected model to slide it freely, or tap anywhere in the sandbox (or atop another model) to place it.</li>
          </ul>
        </div>

        <div className="mt-6">
          <h3 className="text-xs font-semibold text-[var(--accent-primary)] mb-2">
            Keyboard Shortcuts
          </h3>
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-lg overflow-hidden">
            {SHORTCUTS.map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between gap-4 px-3 py-2 text-xs bg-[var(--bg-elevated)]"
              >
                <span className="text-[var(--text-secondary)]">{desc}</span>
                <kbd className="font-mono text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <h3 className="text-xs font-semibold text-[var(--accent-primary)] mb-2">
            Install Offline PWA on iPad Safari
          </h3>
          <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--text-secondary)]">
            <li>Open Local STL Studio in Safari on iPadOS.</li>
            <li>Tap Share in the browser bar.</li>
            <li>Select Add to Home Screen.</li>
            <li>Confirm Add to launch fullscreen without an internet connection.</li>
          </ol>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
