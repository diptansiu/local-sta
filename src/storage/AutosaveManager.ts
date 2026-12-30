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

  private activeFlush: Promise<boolean> | null = null;

  async flush(explicitProject?: ProjectRecord): Promise<boolean> {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (explicitProject) {
      this.pendingProject = explicitProject;
    }
    if (!this.pendingProject && !this.activeFlush) {
      return true;
    }
    if (this.activeFlush) {
      return this.activeFlush;
    }

    const run = async (): Promise<boolean> => {
      this.isSaving = true;
      let ok = true;
      try {
        while (this.pendingProject) {
          const target = this.pendingProject;
          this.pendingProject = null;
          this.onStatus('saving');
          await projectRepository.save(target);
        }
        this.onStatus('saved');
      } catch (err) {
        ok = false;
        const msg = err instanceof Error ? err.message : 'IndexedDB transaction failed.';
        this.onStatus('error', msg);
      } finally {
        this.isSaving = false;
        this.activeFlush = null;
      }
      return ok;
    };

    this.activeFlush = run();
    return this.activeFlush;
  }

  cancel(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    this.pendingProject = null;
  }
}
