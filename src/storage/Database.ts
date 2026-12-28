import Dexie, { type Table } from 'dexie';
import type { AppSettings, ProjectRecord } from '../types/cad';

export interface SettingsEntry {
  key: string;
  value: AppSettings;
}

export class LocalSTLDatabase extends Dexie {
  projects!: Table<ProjectRecord, string>;
  settings!: Table<SettingsEntry, string>;

  constructor() {
    super('LocalSTLStudioDB');
    this.version(1).stores({
      projects: 'id, name, updatedAt, createdAt',
      settings: 'key',
    });
  }
}

export const db = new LocalSTLDatabase();
