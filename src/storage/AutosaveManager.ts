import type { ProjectRecord, SaveStatus } from '../types/cad';
import { projectRepository } from './ProjectRepository';

export class AutosaveManager {
  private timer: number | null = null;
  private pendingProject: ProjectRecord | null = null;
  private isSaving = false;
  private intervalMs: number;
  private onStatus: (status: SaveStatus, error?: string) => void;

  constructor(
    intervalMs: number,
    onStatus: (status: SaveStatus, error?: string) => void
  ) {
    this.intervalMs = Math.max(400, intervalMs);
    this.onStatus = onStatus;
  }

  setIntervalMs(ms: number): void {
    this.intervalMs = Math.max(400, ms);
  }

  schedule(project: ProjectRecord): void {
    this.pendingProject = project;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    this.onStatus('saving');
    this.timer = window.setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.intervalMs);
  }

  async flush(explicitProject?: ProjectRecord): Promise<boolean> {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    const target = explicitProject ?? this.pendingProject;
    if (!target) return true;
    this.pendingProject = null;

    if (this.isSaving) {
      // Queue another pass once the current transaction resolves
      this.pendingProject = target;
      return false;
    }

    this.isSaving = true;
    this.onStatus('saving');
    try {
      await projectRepository.save(target);
      this.isSaving = false;
      if (this.pendingProject) {
        void this.flush();
      } else {
        this.onStatus('saved');
      }
      return true;
    } catch (err) {
      this.isSaving = false;
      const msg = err instanceof Error ? err.message : 'IndexedDB transaction failed.';
      this.onStatus('error', msg);
      return false;
    }
  }

  cancel(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingProject = null;
  }
}
