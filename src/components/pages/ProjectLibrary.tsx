import React, { useRef, useState } from 'react';
import {
  Plus,
  Upload,
  FolderOpen,
  Copy,
  Trash2,
  Pencil,
  Settings,
  HelpCircle,
  Box,
  Check,
  X,
  FileUp,
  Database,
} from 'lucide-react';
import type { ProjectSummary } from '../../types/cad';
import { formatNumber, formatRelativeDate } from '../../utils/units';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface ProjectLibraryProps {
  projects: ProjectSummary[];
  loading: boolean;
  onNewProject: () => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (project: ProjectSummary) => void;
  onImportSTLStart: () => void;
  onImportProjectFile: (file: File) => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenStorage: () => void;
}

export const ProjectLibrary: React.FC<ProjectLibraryProps> = ({
  projects,
  loading,
  onNewProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportSTLStart,
  onImportProjectFile,
  onOpenSettings,
  onOpenHelp,
  onOpenStorage,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const startRename = (p: ProjectSummary) => {
    setEditingId(p.id);
    setEditingName(p.name);
  };

  const commitRename = () => {
    if (editingId && editingName.trim()) {
      onRenameProject(editingId, editingName.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="min-h-full w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Header — clean 3-zone layout */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 sm:px-6 h-16 pt-[var(--safe-top)]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icons/icon.svg"
            alt="Local STL Studio logo"
            className="w-8 h-8 rounded-lg shrink-0"
          />
          <span className="text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
            Local STL Studio
          </span>
        </div>

        <nav className="flex items-center gap-2 sm:gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenStorage}
            aria-label="Storage manager"
            title="Storage manager"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Database className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            aria-label="Help and shortcuts"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Application settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-8 sm:py-10">
        {/* Hero Workspace Action Row */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--border-hairline)]">
          <div className="max-w-xl">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
              Local 3D Workspace
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
              Create parametric geometry, edit STL meshes with real CSG booleans, and store every project privately on this device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Project
            </button>
            <button
              type="button"
              onClick={onImportSTLStart}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[var(--accent-primary)]" />
              Import STL
            </button>
            <button
              type="button"
              onClick={() => projectFileInputRef.current?.click()}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              Open .localstl
            </button>
            <input
              ref={projectFileInputRef}
              type="file"
              accept=".localstl,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportProjectFile(file);
                e.target.value = '';
              }}
            />
          </div>
        </section>

        {/* Project Library Toolbar */}
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Projects</h2>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-xs">
              {projects.length} stored locally
            </span>
          </div>
          {projects.length > 0 && (
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter projects..."
              aria-label="Filter projects by name"
              className="h-10 w-full sm:w-64 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          )}
        </div>

        {/* Project Grid */}
        {loading ? (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-64 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-6 py-14 text-center">
            <Box className="w-10 h-10 text-[var(--text-muted)] mx-auto" />
            <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
              {searchQuery ? 'No matching projects' : 'No local projects yet'}
            </h3>
            <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-sm mx-auto">
              {searchQuery
                ? 'Try clearing your search filter.'
                : 'Create a new parametric design or import an STL file from your device.'}
            </p>
            {!searchQuery && (
              <button
                type="button"
                onClick={onNewProject}
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Project
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((project) => (
              <article
                key={project.id}
                className="group flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] overflow-hidden transition-colors hover:border-[var(--border-strong)]"
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(project.id)}
                  aria-label={`Open ${project.name}`}
                  className="relative aspect-[16/10] w-full bg-[#090d14] overflow-hidden cursor-pointer border-b border-[var(--border-hairline)]"
                >
                  {project.thumbnail ? (
                    <img
                      src={project.thumbnail}
                      alt={`3D preview of ${project.name}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Box className="w-10 h-10 text-[var(--text-muted)]" />
                    </div>
                  )}
                </button>

                <div className="flex flex-1 flex-col p-4">
                  {editingId === project.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingName}
                        autoFocus
                        aria-label="Rename project input"
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename();
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="h-9 flex-1 min-w-0 rounded-md border border-[var(--accent-primary)] bg-[var(--bg-input)] px-2.5 text-sm text-[var(--text-primary)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={commitRename}
                        aria-label="Save project name"
                        className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--accent-primary)] text-[var(--accent-contrast)] cursor-pointer shrink-0"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <h3 className="text-base font-semibold text-[var(--text-primary)] truncate">
                      {project.name}
                    </h3>
                  )}

                  <div className="mt-1.5 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                    <span>{project.objectCount} {project.objectCount === 1 ? 'object' : 'objects'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatNumber(project.totalTriangles)} tris</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeDate(project.updatedAt)}</span>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenProject(project.id)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--accent-primary-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Open
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startRename(project)}
                        aria-label={`Rename ${project.name}`}
                        title="Rename"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(project.id)}
                        aria-label={`Duplicate ${project.name}`}
                        title="Duplicate"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(project)}
                        aria-label={`Delete ${project.name}`}
                        title="Delete"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-[var(--status-error)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
