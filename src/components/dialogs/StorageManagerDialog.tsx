import React, { useEffect, useState } from 'react';
import { X, Database, Download, Trash2, HardDrive } from 'lucide-react';
import { projectRepository } from '../../storage/ProjectRepository';
import { formatBytes, formatNumber, formatRelativeDate } from '../../utils/units';
import { useLocalCacheStatus } from '../../pwa/installManager';

interface StorageManagerDialogProps {
  open: boolean;
  onClose: () => void;
  onExportProject: (id: string) => void;
  onDeleteProject: (id: string, name: string) => void;
}

interface StorageItem {
  id: string;
  name: string;
  objectCount: number;
  totalTriangles: number;
  bytes: number;
  updatedAt: number;
}

export const StorageManagerDialog: React.FC<StorageManagerDialogProps> = ({
  open,
  onClose,
  onExportProject,
  onDeleteProject,
}) => {
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<StorageItem[]>([]);
  const [dbBytes, setDbBytes] = useState(0);
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);
  const cache = useLocalCacheStatus();

  const loadStats = async () => {
    setLoading(true);
    try {
      const details = await projectRepository.getStorageDetails();
      setProjects(details.projects);
      setDbBytes(details.totalBytes);
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        setQuota({
          usage: est.usage ?? 0,
          quota: est.quota ?? 0,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void loadStats();
  }, [open]);

  if (!open) return null;

  const pct =
    quota && quota.quota > 0
      ? Math.min(100, Math.max(0.5, (quota.usage / quota.quota) * 100))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storage-mgr-title"
    >
      <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-[var(--accent-primary)]" />
            <h2 id="storage-mgr-title" className="text-base font-semibold text-[var(--text-primary)]">
              Local Storage Manager
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close storage manager"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {/* Quota Overview */}
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Project Database (IndexedDB)</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {projects.length} {projects.length === 1 ? 'project' : 'projects'} · {formatBytes(dbBytes)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <HardDrive className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Offline App Cache
              </span>
              <span className="font-mono tabular-nums text-[var(--text-primary)]">
                {cache.cachedCount} files · {formatBytes(cache.totalBytes)}
              </span>
            </div>
            {quota && quota.quota > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                  <span>Browser origin usage</span>
                  <span>
                    {formatBytes(quota.usage)} / {formatBytes(quota.quota)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Per-Project Breakdown */}
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Stored Projects
            </h3>
            {loading ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">Measuring storage…</p>
            ) : projects.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                No projects stored locally.
              </p>
            ) : (
              <div className="space-y-2">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {p.name}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                        {p.objectCount} obj · {formatNumber(p.totalTriangles)} tris · {formatBytes(p.bytes)} · {formatRelativeDate(p.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onExportProject(p.id)}
                        title="Backup .localstl"
                        aria-label={`Export ${p.name} backup`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(p.id, p.name);
                          void loadStats();
                        }}
                        title="Delete project"
                        aria-label={`Delete ${p.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-red-500/15 hover:text-[var(--status-error)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end px-6 py-4 border-t border-[var(--border-hairline)] shrink-0">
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
