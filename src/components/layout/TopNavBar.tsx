import React from 'react';
import {
  ChevronLeft,
  Undo2,
  Redo2,
  Upload,
  Download,
  Settings,
  SlidersHorizontal,
  Palette,
  PanelLeft,
  PanelRight,
  WifiOff,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { SaveStatus } from '../../types/cad';

interface TopNavBarProps {
  projectName: string;
  saveStatus: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel?: string;
  redoLabel?: string;
  isOnline: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  onGoHome: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenImport: () => void;
  onOpenExport: () => void;
  onOpenProjectSettings: () => void;
  onOpenAppSettings: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onForceSave: () => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  projectName,
  saveStatus,
  canUndo,
  canRedo,
  undoLabel,
  redoLabel,
  isOnline,
  leftOpen,
  rightOpen,
  onGoHome,
  onUndo,
  onRedo,
  onOpenImport,
  onOpenExport,
  onOpenProjectSettings,
  onOpenAppSettings,
  onToggleLeft,
  onToggleRight,
  onForceSave,
}) => {
  return (
    <header className="shrink-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 sm:px-4 h-14 pt-[var(--safe-top)]">
      {/* Left: Back to Library + Panel Toggle + Project Name */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Back to project library"
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden md:inline whitespace-nowrap">Projects</span>
        </button>

        <button
          type="button"
          onClick={onToggleLeft}
          aria-label={leftOpen ? 'Hide tools panel' : 'Show tools panel'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
            leftOpen
              ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
              : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="hidden sm:flex items-center gap-2 min-w-0 pl-1">
          <img src="/icons/icon.svg" alt="" className="w-5 h-5 rounded shrink-0" />
          <button
            type="button"
            onClick={onOpenProjectSettings}
            className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] truncate max-w-[140px] md:max-w-[220px] cursor-pointer text-left"
            title="Click to edit project settings"
          >
            {projectName}
          </button>
        </div>

        {/* Save status (honest IndexedDB state) */}
        <button
          type="button"
          onClick={onForceSave}
          aria-label="Save project locally"
          title={
            saveStatus === 'saving'
              ? 'Saving locally…'
              : saveStatus === 'error'
                ? 'Local save failed — click to retry'
                : 'Saved locally on this device'
          }
          className="hidden md:inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] pl-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saveStatus === 'saving' && (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-primary)]" />
              <span className="hidden lg:inline">Saving…</span>
            </>
          )}
          {saveStatus === 'saved' && (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--status-success)]" />
              <span className="hidden lg:inline">Saved locally</span>
            </>
          )}
          {saveStatus === 'error' && (
            <>
              <AlertCircle className="w-3.5 h-3.5 text-[var(--status-error)]" />
              <span className="hidden lg:inline text-[var(--status-error)]">Save failed</span>
            </>
          )}
        </button>

        {!isOnline && (
          <span className="inline-flex items-center gap-1 text-xs text-[var(--status-warning)] pl-1 whitespace-nowrap shrink-0">
            <WifiOff className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Offline</span>
          </span>
        )}
      </div>

      {/* Center: Undo / Redo */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo"
          title={undoLabel ? `Undo: ${undoLabel}` : 'Undo'}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo"
          title={redoLabel ? `Redo: ${redoLabel}` : 'Redo'}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      {/* Right: Import / Export / Settings / Properties Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenImport}
          aria-label="Import STL file"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 sm:px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span className="hidden sm:inline">Import</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          aria-label="Export STL file"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-2.5 sm:px-3.5 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <button
          type="button"
          onClick={onOpenProjectSettings}
          aria-label="Project settings"
          title="Project settings"
          className="hidden md:flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenAppSettings}
          aria-label="Theme and app settings"
          title="Theme and settings"
          className="hidden md:flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <Palette className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleRight}
          aria-label={rightOpen ? 'Hide properties panel' : 'Show properties panel'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
            rightOpen
              ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
              : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenAppSettings}
          aria-label="Settings"
          className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
