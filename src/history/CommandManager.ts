import type { SceneObjectData } from '../types/cad';
import { cloneSerializedGeometry } from '../engine/GeometryFactory';

export interface HistoryEntry {
  label: string;
  objects: SceneObjectData[];
  selectedIds: string[];
  timestamp: number;
}

function cloneObjects(objects: SceneObjectData[]): SceneObjectData[] {
  return objects.map((obj) => ({
    ...obj,
    position: { ...obj.position },
    rotation: { ...obj.rotation },
    scale: { ...obj.scale },
    material: { ...obj.material },
    params: obj.params ? { ...obj.params } : undefined,
    geometry: cloneSerializedGeometry(obj.geometry),
  }));
}

function estimateEntryBytes(entry: HistoryEntry): number {
  let bytes = 512;
  for (const obj of entry.objects) {
    bytes += obj.geometry.positions.byteLength;
    bytes += obj.geometry.normals?.byteLength ?? 0;
    bytes += obj.geometry.indices?.byteLength ?? 0;
  }
  return bytes;
}

/**
 * Memory-bounded undo/redo snapshot manager for scene editing operations.
 */
export class CommandManager {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private maxEntries: number;
  private maxMemoryBytes: number;

  constructor(maxEntries = 30, maxMemoryBytes = 80 * 1024 * 1024) {
    this.maxEntries = maxEntries;
    this.maxMemoryBytes = maxMemoryBytes;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  push(label: string, objects: SceneObjectData[], selectedIds: string[]): void {
    const entry: HistoryEntry = {
      label,
      objects: cloneObjects(objects),
      selectedIds: [...selectedIds],
      timestamp: Date.now(),
    };
    this.undoStack.push(entry);
    this.redoStack = [];
    this.trimMemory();
  }

  undo(currentObjects: SceneObjectData[], currentSelectedIds: string[]): HistoryEntry | null {
    const previous = this.undoStack.pop();
    if (!previous) return null;
    this.redoStack.push({
      label: previous.label,
      objects: cloneObjects(currentObjects),
      selectedIds: [...currentSelectedIds],
      timestamp: Date.now(),
    });
    return {
      ...previous,
      objects: cloneObjects(previous.objects),
      selectedIds: [...previous.selectedIds],
    };
  }

  redo(currentObjects: SceneObjectData[], currentSelectedIds: string[]): HistoryEntry | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push({
      label: next.label,
      objects: cloneObjects(currentObjects),
      selectedIds: [...currentSelectedIds],
      timestamp: Date.now(),
    });
    return {
      ...next,
      objects: cloneObjects(next.objects),
      selectedIds: [...next.selectedIds],
    };
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  getUndoLabel(): string | undefined {
    return this.undoStack[this.undoStack.length - 1]?.label;
  }

  getRedoLabel(): string | undefined {
    return this.redoStack[this.redoStack.length - 1]?.label;
  }

  private trimMemory(): void {
    while (this.undoStack.length > this.maxEntries) {
      this.undoStack.shift();
    }
    let totalBytes = 0;
    for (let i = this.undoStack.length - 1; i >= 0; i--) {
      totalBytes += estimateEntryBytes(this.undoStack[i]);
      if (totalBytes > this.maxMemoryBytes && i > 0) {
        this.undoStack.splice(0, i);
        break;
      }
    }
  }
}
