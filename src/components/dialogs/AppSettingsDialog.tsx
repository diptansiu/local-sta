import React from 'react';
import { X, Sun, Moon, Layers } from 'lucide-react';
import type { AppSettings, ThemeMode } from '../../types/cad';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface AppSettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onUpdate: (next: Partial<AppSettings>) => void;
}

export const AppSettingsDialog: React.FC<AppSettingsDialogProps> = ({
  open,
  settings,
  onClose,
  onUpdate,
}) => {
  if (!open) return null;

  const themes: { id: ThemeMode; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'amoled', label: 'AMOLED Dark', desc: 'Deep obsidian contrast', icon: <Moon className="w-4 h-4" /> },
    { id: 'graphite', label: 'Graphite Slate', desc: 'Low-glare studio gray', icon: <Layers className="w-4 h-4" /> },
    { id: 'light', label: 'Light Studio', desc: 'Bright drafting contrast', icon: <Sun className="w-4 h-4" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-settings-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="app-settings-title" className="text-lg font-semibold text-[var(--text-primary)]">
            Application Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close application settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm">
          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
              Workspace Theme
            </span>
            <div className="space-y-2">
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdate({ theme: t.id })}
                  className={`flex w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    settings.theme === t.id
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className={settings.theme === t.id ? 'text-[var(--accent-primary)]' : ''}>
                    {t.icon}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">{t.label}</p>
                    <p className="text-xs text-[var(--text-muted)]">{t.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Default Units
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['mm', 'in'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onUpdate({ defaultUnits: u })}
                    className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${
                      settings.defaultUnits === u
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="as-autosave" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Autosave Delay
              </label>
              <select
                id="as-autosave"
                value={settings.autosaveIntervalMs}
                onChange={(e) => onUpdate({ autosaveIntervalMs: Number(e.target.value) })}
                className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
              >
                <option value={600}>0.6 sec</option>
                <option value={1200}>1.2 sec</option>
                <option value={2500}>2.5 sec</option>
                <option value={5000}>5.0 sec</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border-hairline)]">
            <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">
              Offline App & iPad Installation
            </p>
            <p className="text-xs text-[var(--text-muted)] mb-3 leading-relaxed">
              Projects and STL models stay strictly on this device in IndexedDB. Install to your Home Screen to launch and edit offline.
            </p>
            <PWAInstallButton />
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
