import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Loader2 } from 'lucide-react';
import type {
  AppSettings,
  AppView,
  BooleanOperationType,
  CameraState,
  MeasurementResult,
  PrimitiveParams,
  PrimitiveType,
  ProjectRecord,
  ProjectSummary,
  SaveStatus,
  SceneConfig,
  SceneObjectData,
  ThemeMode,
  ToastMessage,
  ToolCategory,
  TransformTool,
  Vec3,
} from './types/cad';
import { DEFAULT_APP_SETTINGS, DEFAULT_SCENE_CONFIG } from './types/cad';
import { projectRepository } from './storage/ProjectRepository';
import { AutosaveManager } from './storage/AutosaveManager';
import { CommandManager } from './history/CommandManager';
import { SceneManager, type TransformUpdateItem } from './engine/SceneManager';
import {
  cloneSerializedGeometry,
  createPrimitiveGeometry,
  deserializeGeometry,
  getGeometryCenterYOffset,
  serializeGeometry,
} from './engine/GeometryFactory';
import {
  bakeTransform,
  centerGeometry,
  flipNormals,
  mergeCompatibleVertices,
  mirrorGeometry,
  recalculateFaceNormals,
  recalculateVertexNormals,
  removeDegenerateTriangles,
  resizeGeometryToDimensions,
  simplifyGeometry,
  subdivideGeometry,
} from './engine/GeometryEditor';
import {
  executeBooleanOperation,
  subtractCylinderHole,
  subtractRectCutout,
} from './engine/BooleanOperations';
import {
  createSTLBlob,
  parseSTLBuffer,
  type STLImportOptions,
} from './engine/STLManager';
import {
  deserializeProjectFromFile,
  PROJECT_FILE_EXTENSION,
  serializeProjectToFile,
} from './engine/Serialization';
import { useOnlineStatus } from './pwa/installManager';
import { createId, sanitizeFilename } from './utils/ids';
import { downloadBlob, downloadText } from './utils/download';

import { ProjectLibrary } from './components/pages/ProjectLibrary';
import { TopNavBar } from './components/layout/TopNavBar';
import { BottomToolbar } from './components/layout/BottomToolbar';
import { LeftToolsPanel } from './components/layout/LeftToolsPanel';
import { RightPropertiesPanel } from './components/layout/RightPropertiesPanel';
import { Viewport3D } from './components/viewport/Viewport3D';
import { NewProjectDialog } from './components/dialogs/NewProjectDialog';
import { ImportSTLDialog } from './components/dialogs/ImportSTLDialog';
import { ExportSTLDialog } from './components/dialogs/ExportSTLDialog';
import { ProjectSettingsDialog } from './components/dialogs/ProjectSettingsDialog';
import { AppSettingsDialog } from './components/dialogs/AppSettingsDialog';
import { HelpShortcutsDialog } from './components/dialogs/HelpShortcutsDialog';
import { ConfirmDialog } from './components/dialogs/ConfirmDialog';
import { StorageManagerDialog } from './components/dialogs/StorageManagerDialog';
import { ToastContainer } from './components/common/ToastContainer';
import { ErrorBoundary } from './components/common/ErrorBoundary';

function applyThemeClass(theme: ThemeMode): void {
  const root = document.documentElement;
  root.classList.remove('dark', 'theme-graphite', 'theme-light');
  if (theme === 'light') {
    root.classList.add('theme-light');
  } else if (theme === 'graphite') {
    root.classList.add('dark', 'theme-graphite');
  } else {
    root.classList.add('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      theme === 'light' ? '#F2F4F7' : theme === 'graphite' ? '#11151C' : '#07090D'
    );
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [view, setView] = useState<AppView>('home');
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectRecord | null>(null);
  const [objects, setObjects] = useState<SceneObjectData[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sceneConfig, setSceneConfig] = useState<SceneConfig>(DEFAULT_SCENE_CONFIG);
  const [cameraState, setCameraState] = useState<CameraState | undefined>(undefined);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [busyMessage, setBusyMessage] = useState<string | null>(null);

  // Tool & layout state
  const [activeCategory, setActiveCategory] = useState<ToolCategory>('create');
  const [transformTool, setTransformTool] = useState<TransformTool>('select');
  const [measureMode, setMeasureMode] = useState(false);
  const [pendingMeasurePoint, setPendingMeasurePoint] = useState<Vec3 | null>(null);
  const [measurement, setMeasurement] = useState<MeasurementResult | null>(null);
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    let prevNarrow = window.innerWidth < 1024;
    const onResize = () => {
      const narrow = window.innerWidth < 1024;
      if (narrow && !prevNarrow) {
        setLeftOpen(false);
        setRightOpen(false);
      } else if (!narrow && prevNarrow) {
        setLeftOpen(true);
        setRightOpen(true);
      }
      prevNarrow = narrow;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Dialogs
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [pendingImportToNewProject, setPendingImportToNewProject] = useState(false);

  // Undo/Redo tick
  const [historyVersion, setHistoryVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const sceneManagerRef = useRef<SceneManager | null>(null);
  const commandManagerRef = useRef<CommandManager>(new CommandManager(30));
  const autosaveRef = useRef<AutosaveManager | null>(null);
  const latestStateRef = useRef({
    activeProject,
    objects,
    selectedIds,
    sceneConfig,
    cameraState,
  });
  latestStateRef.current = {
    activeProject,
    objects,
    selectedIds,
    sceneConfig,
    cameraState,
  };

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, type === 'error' ? 6000 : 3500);
    },
    []
  );

  // Initialize autosave manager once
  useEffect(() => {
    autosaveRef.current = new AutosaveManager(settings.autosaveIntervalMs, (status, err) => {
      setSaveStatus(status);
      if (status === 'error' && err) {
        pushToast('error', 'Local save failed', err);
      }
    });
    return () => {
      autosaveRef.current?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    autosaveRef.current?.setIntervalMs(settings.autosaveIntervalMs);
  }, [settings.autosaveIntervalMs]);

  // Flush pending IndexedDB autosave when switching apps or locking screen on iPadOS
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const cur = latestStateRef.current.activeProject;
        if (cur) {
          void autosaveRef.current?.flush({
            ...cur,
            objects: latestStateRef.current.objects,
            sceneConfig: latestStateRef.current.sceneConfig,
            camera: latestStateRef.current.cameraState ?? cur.camera,
          });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    applyThemeClass(settings.theme);
  }, [settings.theme]);

  // Boot: load settings, seed starter projects, optionally autostart straight into Editor
  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        const loadedSettings = await projectRepository.loadSettings();
        if (mounted) setSettings(loadedSettings);
        await projectRepository.ensureSeeded();
        const summaries = await projectRepository.listSummaries();
        if (mounted) {
          setProjects(summaries);
          setLoadingProjects(false);
        }

        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1' && summaries.length > 0 && mounted) {
          const first = await projectRepository.getById(summaries[0].id);
          if (first && mounted) {
            commandManagerRef.current.clear();
            setHistoryVersion((v) => v + 1);
            setActiveProject(first);
            setObjects(first.objects);
            setSelectedIds(first.objects[0] ? [first.objects[0].id] : []);
            setSceneConfig(first.sceneConfig);
            setCameraState(first.camera);
            setSaveStatus('saved');
            setView('editor');
          }
        }
      } catch (err) {
        if (mounted) {
          setLoadingProjects(false);
          pushToast(
            'error',
            'Local storage unavailable',
            err instanceof Error ? err.message : 'IndexedDB failed to open.'
          );
        }
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, [pushToast]);

  const refreshLibrary = useCallback(async () => {
    const summaries = await projectRepository.listSummaries();
    setProjects(summaries);
  }, []);

  const scheduleSave = useCallback(
    (
      nextObjects?: SceneObjectData[],
      nextConfig?: SceneConfig,
      nextCam?: CameraState,
      overrideProject?: ProjectRecord
    ) => {
      const base = overrideProject ?? latestStateRef.current.activeProject;
      if (!base) return;
      const updated: ProjectRecord = {
        ...base,
        objects: nextObjects ?? latestStateRef.current.objects,
        sceneConfig: nextConfig ?? latestStateRef.current.sceneConfig,
        camera: nextCam ?? latestStateRef.current.cameraState ?? base.camera,
      };
      setActiveProject(updated);
      autosaveRef.current?.schedule(updated);
    },
    []
  );

  const commitObjects = useCallback(
    (label: string, nextObjects: SceneObjectData[], nextSelected?: string[]) => {
      commandManagerRef.current.push(
        label,
        latestStateRef.current.objects,
        latestStateRef.current.selectedIds
      );
      setHistoryVersion((v) => v + 1);
      setObjects(nextObjects);
      if (nextSelected) setSelectedIds(nextSelected);
      scheduleSave(nextObjects);
    },
    [scheduleSave]
  );

  const openProject = useCallback(
    async (id: string) => {
      try {
        const record = await projectRepository.getById(id);
        if (!record) {
          pushToast('error', 'Project not found');
          return;
        }
        commandManagerRef.current.clear();
        setHistoryVersion((v) => v + 1);
        setActiveProject(record);
        setObjects(record.objects);
        setSelectedIds(record.objects[0] ? [record.objects[0].id] : []);
        setSceneConfig(record.sceneConfig);
        setCameraState(record.camera);
        setMeasureMode(false);
        setMeasurement(null);
        setPendingMeasurePoint(null);
        setSaveStatus('saved');
        setView('editor');
      } catch (err) {
        pushToast('error', 'Failed to open project', err instanceof Error ? err.message : '');
      }
    },
    [pushToast]
  );

  const handleGoHome = useCallback(async () => {
    await autosaveRef.current?.flush();
    await refreshLibrary();
    setView('home');
  }, [refreshLibrary]);

  const handleCreateProject = useCallback(
    async (opts: {
      name: string;
      description: string;
      units: SceneConfig['units'];
      starterPrimitive: 'empty' | 'cube' | 'cylinder';
    }) => {
      try {
        const created = await projectRepository.create({
          ...opts,
          gridSize: settings.defaultGridSize,
        });
        setNewProjOpen(false);
        await refreshLibrary();
        await openProject(created.id);
        pushToast('success', 'Project created', created.name);
      } catch (err) {
        pushToast('error', 'Could not create project', err instanceof Error ? err.message : '');
      }
    },
    [openProject, pushToast, refreshLibrary, settings.defaultGridSize]
  );

  const handleForceSave = useCallback(async () => {
    const cur = latestStateRef.current.activeProject;
    if (!cur) return;
    const ok = await autosaveRef.current?.flush({
      ...cur,
      objects: latestStateRef.current.objects,
      sceneConfig: latestStateRef.current.sceneConfig,
      camera: latestStateRef.current.cameraState ?? cur.camera,
    });
    if (ok) {
      pushToast('success', 'Saved locally');
      void refreshLibrary();
    }
  }, [pushToast, refreshLibrary]);

  const handleUndo = useCallback(() => {
    const entry = commandManagerRef.current.undo(
      latestStateRef.current.objects,
      latestStateRef.current.selectedIds
    );
    if (!entry) return;
    setObjects(entry.objects);
    setSelectedIds(entry.selectedIds);
    setHistoryVersion((v) => v + 1);
    scheduleSave(entry.objects);
    pushToast('info', `Undid: ${entry.label}`);
  }, [pushToast, scheduleSave]);

  const handleRedo = useCallback(() => {
    const entry = commandManagerRef.current.redo(
      latestStateRef.current.objects,
      latestStateRef.current.selectedIds
    );
    if (!entry) return;
    setObjects(entry.objects);
    setSelectedIds(entry.selectedIds);
    setHistoryVersion((v) => v + 1);
    scheduleSave(entry.objects);
    pushToast('info', `Redid: ${entry.label}`);
  }, [pushToast, scheduleSave]);

  const handleAddPrimitive = useCallback(
    (type: PrimitiveType, params: PrimitiveParams) => {
      const geo = createPrimitiveGeometry(type, params);
      const yOffset = getGeometryCenterYOffset(geo);
      const count = latestStateRef.current.objects.length;
      const offsetX = count > 0 ? ((count % 4) - 1) * 18 : 0;
      const newObj: SceneObjectData = {
        id: createId('obj'),
        name: `${type.charAt(0).toUpperCase() + type.slice(1).replace('-', ' ')} ${count + 1}`,
        type,
        params: { ...params },
        geometry: serializeGeometry(geo),
        position: { x: offsetX, y: Math.max(0, yOffset), z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        material: {
          color: settings.defaultMaterialColor,
          metalness: 0.3,
          roughness: 0.42,
          opacity: 1,
        },
        visible: true,
        locked: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      geo.dispose();
      commitObjects(
        `Add ${newObj.name}`,
        [...latestStateRef.current.objects, newObj],
        [newObj.id]
      );
      pushToast('success', `Added ${newObj.name}`);
    },
    [commitObjects, pushToast, settings.defaultMaterialColor]
  );

  const handleUpdateObject = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          SceneObjectData,
          'name' | 'visible' | 'locked' | 'position' | 'rotation' | 'scale' | 'material'
        >
      >,
      recordHistory = true
    ) => {
      const prev = latestStateRef.current.objects;
      const next = prev.map((o) =>
        o.id === id ? { ...o, ...patch, updatedAt: Date.now() } : o
      );
      if (recordHistory) {
        commandManagerRef.current.push(
          'Edit object properties',
          prev,
          latestStateRef.current.selectedIds
        );
        setHistoryVersion((v) => v + 1);
      }
      setObjects(next);
      scheduleSave(next);
    },
    [scheduleSave]
  );

  const handleDuplicateSelected = useCallback(() => {
    const { objects: curObjs, selectedIds: curSel } = latestStateRef.current;
    if (curSel.length === 0) return;
    const copies: SceneObjectData[] = [];
    for (const id of curSel) {
      const src = curObjs.find((o) => o.id === id);
      if (!src) continue;
      copies.push({
        ...src,
        id: createId('obj'),
        name: `${src.name} Copy`,
        geometry: cloneSerializedGeometry(src.geometry),
        position: { x: src.position.x + 12, y: src.position.y, z: src.position.z + 12 },
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }
    if (copies.length === 0) return;
    commitObjects(
      'Duplicate selection',
      [...curObjs, ...copies],
      copies.map((c) => c.id)
    );
    pushToast('success', `Duplicated ${copies.length} object(s)`);
  }, [commitObjects, pushToast]);

  const handleDeleteSelected = useCallback(() => {
    const { objects: curObjs, selectedIds: curSel } = latestStateRef.current;
    if (curSel.length === 0) return;
    const remaining = curObjs.filter((o) => !curSel.includes(o.id));
    commitObjects('Delete selection', remaining, []);
    pushToast('info', `Removed ${curSel.length} object(s)`);
  }, [commitObjects, pushToast]);

  const handleSelectObject = useCallback((id: string | null, additive: boolean) => {
    if (!id) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
    });
  }, []);

  const handleSelectGroup = useCallback((groupId: string) => {
    const memberIds = latestStateRef.current.objects
      .filter((o) => o.groupId === groupId)
      .map((o) => o.id);
    if (memberIds.length > 0) {
      setSelectedIds(memberIds);
    }
  }, []);

  const handleGroupSelected = useCallback(() => {
    const { objects: curObjs, selectedIds: curSel } = latestStateRef.current;
    if (curSel.length < 2) {
      pushToast('warning', 'Select 2 or more objects to group');
      return;
    }
    const existingGroups = new Set(curObjs.map((o) => o.groupName).filter(Boolean));
    const groupId = createId('grp');
    const groupName = `Group ${existingGroups.size + 1}`;
    const next = curObjs.map((o) =>
      curSel.includes(o.id)
        ? { ...o, groupId, groupName, updatedAt: Date.now() }
        : o
    );
    commitObjects(`Group ${curSel.length} objects`, next, curSel);
    pushToast('success', `Created ${groupName}`, `${curSel.length} objects grouped`);
  }, [commitObjects, pushToast]);

  const handleUngroupSelected = useCallback(() => {
    const { objects: curObjs, selectedIds: curSel } = latestStateRef.current;
    const targetGroups = new Set(
      curObjs
        .filter((o) => curSel.includes(o.id) && o.groupId)
        .map((o) => o.groupId!)
    );
    if (targetGroups.size === 0) return;
    const next = curObjs.map((o) =>
      o.groupId && targetGroups.has(o.groupId)
        ? { ...o, groupId: undefined, groupName: undefined, updatedAt: Date.now() }
        : o
    );
    commitObjects('Ungroup objects', next, curSel);
    pushToast('info', 'Ungrouped selection');
  }, [commitObjects, pushToast]);

  const handleLinearArray = useCallback(
    (count: number, offset: Vec3) => {
      const { objects: curObjs, selectedIds: curSel } = latestStateRef.current;
      const src = curObjs.find((o) => o.id === curSel[curSel.length - 1]);
      if (!src) return;
      const total = Math.max(2, Math.min(24, Math.floor(count)));
      const copies: SceneObjectData[] = [];
      const groupId = src.groupId ?? createId('grp');
      const groupName = src.groupName ?? `${src.name} Array`;
      for (let i = 1; i < total; i++) {
        copies.push({
          ...src,
          id: createId('obj'),
          name: `${src.name} ${i + 1}`,
          groupId,
          groupName,
          geometry: cloneSerializedGeometry(src.geometry),
          position: {
            x: src.position.x + offset.x * i,
            y: src.position.y + offset.y * i,
            z: src.position.z + offset.z * i,
          },
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
      const next = [
        ...curObjs.map((o) =>
          o.id === src.id ? { ...o, groupId, groupName } : o
        ),
        ...copies,
      ];
      commitObjects('Linear array', next, [src.id, ...copies.map((c) => c.id)]);
      pushToast('success', `Created ${total}-copy linear array`);
    },
    [commitObjects, pushToast]
  );

  const handleRadialArray = useCallback(
    (count: number, radius: number, axis: 'x' | 'y' | 'z') => {
      const { objects: curObjs, selectedIds: curSel } = latestStateRef.current;
      const src = curObjs.find((o) => o.id === curSel[curSel.length - 1]);
      if (!src) return;
      const total = Math.max(2, Math.min(24, Math.floor(count)));
      const r = Math.max(0, Number.isFinite(radius) ? radius : 25);
      const groupId = createId('grp');
      const groupName = `${src.name} Radial`;
      const cx = src.position.x;
      const cy = src.position.y;
      const cz = src.position.z;

      const positioned = (index: number): { position: Vec3; rotation: Vec3 } => {
        const angle = (index / total) * Math.PI * 2;
        if (axis === 'x') {
          return {
            position: { x: cx, y: cy + Math.cos(angle) * r, z: cz + Math.sin(angle) * r },
            rotation: { x: src.rotation.x + angle, y: src.rotation.y, z: src.rotation.z },
          };
        }
        if (axis === 'z') {
          return {
            position: { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r, z: cz },
            rotation: { x: src.rotation.x, y: src.rotation.y, z: src.rotation.z + angle },
          };
        }
        return {
          position: { x: cx + Math.cos(angle) * r, y: cy, z: cz + Math.sin(angle) * r },
          rotation: { x: src.rotation.x, y: src.rotation.y - angle, z: src.rotation.z },
        };
      };

      const firstPose = positioned(0);
      const updatedSrc: SceneObjectData = {
        ...src,
        groupId,
        groupName,
        position: firstPose.position,
        rotation: firstPose.rotation,
        updatedAt: Date.now(),
      };
      const copies: SceneObjectData[] = [];
      for (let i = 1; i < total; i++) {
        const pose = positioned(i);
        copies.push({
          ...src,
          id: createId('obj'),
          name: `${src.name} ${i + 1}`,
          groupId,
          groupName,
          geometry: cloneSerializedGeometry(src.geometry),
          position: pose.position,
          rotation: pose.rotation,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
      const next = [
        ...curObjs.map((o) => (o.id === src.id ? updatedSrc : o)),
        ...copies,
      ];
      commitObjects('Radial array', next, [src.id, ...copies.map((c) => c.id)]);
      pushToast('success', `Created ${total}-copy radial array`);
    },
    [commitObjects, pushToast]
  );

  const handleTransformEnd = useCallback(
    (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => {
      handleUpdateObject(
        id,
        {
          position: { x: pos.x, y: pos.y, z: pos.z },
          rotation: { x: rot.x, y: rot.y, z: rot.z },
          scale: { x: scale.x, y: scale.y, z: scale.z },
        },
        true
      );
    },
    [handleUpdateObject]
  );

  const handleTransformDrag = useCallback(
    (id: string, pos: Vec3, rot: Vec3, scale: Vec3) => {
      setObjects((prev) =>
        prev.map((o) =>
          o.id === id ? { ...o, position: pos, rotation: rot, scale } : o
        )
      );
    },
    []
  );

  const handleTransformMultiEnd = useCallback(
    (updates: TransformUpdateItem[]) => {
      if (updates.length === 0) return;
      const byId = new Map(updates.map((u) => [u.id, u]));
      const now = Date.now();
      const next = latestStateRef.current.objects.map((o) => {
        const u = byId.get(o.id);
        if (!u) return o;
        return {
          ...o,
          position: { x: u.pos.x, y: u.pos.y, z: u.pos.z },
          rotation: { x: u.rot.x, y: u.rot.y, z: u.rot.z },
          scale: { x: u.scale.x, y: u.scale.y, z: u.scale.z },
          updatedAt: now,
        };
      });
      commitObjects(
        updates.length > 1 ? `Move ${updates.length} objects` : 'Place object',
        next,
        latestStateRef.current.selectedIds
      );
    },
    [commitObjects]
  );

  const handleTransformMultiDrag = useCallback(
    (updates: TransformUpdateItem[]) => {
      if (updates.length === 0) return;
      const byId = new Map(updates.map((u) => [u.id, u]));
      setObjects((prev) =>
        prev.map((o) => {
          const u = byId.get(o.id);
          if (!u) return o;
          return { ...o, position: u.pos, rotation: u.rot, scale: u.scale };
        })
      );
    },
    []
  );

  const handleMeasurePoint = useCallback(
    (pt: Vec3) => {
      if (!pendingMeasurePoint) {
        setPendingMeasurePoint(pt);
        setMeasurement(null);
      } else {
        const dx = pt.x - pendingMeasurePoint.x;
        const dy = pt.y - pendingMeasurePoint.y;
        const dz = pt.z - pendingMeasurePoint.z;
        const dist = Math.hypot(dx, dy, dz);
        setMeasurement({
          pointA: pendingMeasurePoint,
          pointB: pt,
          distanceMm: dist,
          delta: { x: Math.abs(dx), y: Math.abs(dy), z: Math.abs(dz) },
        });
        setPendingMeasurePoint(null);
      }
    },
    [pendingMeasurePoint]
  );

  const handleBooleanOp = useCallback(
    (op: BooleanOperationType, targetId: string, toolId: string) => {
      const target = latestStateRef.current.objects.find((o) => o.id === targetId);
      const tool = latestStateRef.current.objects.find((o) => o.id === toolId);
      if (!target || !tool) {
        pushToast('warning', 'Select two distinct objects for CSG boolean');
        return;
      }
      setBusyMessage(`Computing boolean ${op}...`);
      window.setTimeout(() => {
        try {
          const result = executeBooleanOperation(target, tool, op);
          const mergedObj: SceneObjectData = {
            ...target,
            id: createId('obj'),
            name: `${target.name} ${op}`,
            type: 'boolean-result',
            geometry: serializeGeometry(result.geometry),
            position: result.center,
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            updatedAt: Date.now(),
          };
          result.geometry.dispose();
          const remaining = latestStateRef.current.objects.filter(
            (o) => o.id !== targetId && o.id !== toolId
          );
          commitObjects(`Boolean ${op}`, [...remaining, mergedObj], [mergedObj.id]);
          pushToast('success', `Boolean ${op} complete`);
        } catch (err) {
          pushToast(
            'error',
            `Boolean ${op} failed`,
            err instanceof Error ? err.message : 'Check mesh topology.'
          );
        } finally {
          setBusyMessage(null);
        }
      }, 20);
    },
    [commitObjects, pushToast]
  );

  const handleAddHoleCutout = useCallback(
    (diameter: number, axis: 'x' | 'y' | 'z') => {
      const curSel = latestStateRef.current.selectedIds;
      const target = latestStateRef.current.objects.find(
        (o) => o.id === curSel[curSel.length - 1]
      );
      if (!target) return;
      setBusyMessage('Drilling cylinder hole...');
      window.setTimeout(() => {
        try {
          const res = subtractCylinderHole(target, diameter, axis);
          const nextObj: SceneObjectData = {
            ...target,
            type: 'boolean-result',
            geometry: serializeGeometry(res.geometry),
            position: res.center,
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            updatedAt: Date.now(),
          };
          res.geometry.dispose();
          const nextList = latestStateRef.current.objects.map((o) =>
            o.id === target.id ? nextObj : o
          );
          commitObjects('Drill cylinder hole', nextList, [target.id]);
          pushToast('success', `Cut ${diameter}mm hole along ${axis.toUpperCase()}`);
        } catch (err) {
          pushToast('error', 'Hole cutout failed', err instanceof Error ? err.message : '');
        } finally {
          setBusyMessage(null);
        }
      }, 20);
    },
    [commitObjects, pushToast]
  );

  const handleAddRectCutout = useCallback(
    (width: number, height: number, depth: number) => {
      const curSel = latestStateRef.current.selectedIds;
      const target = latestStateRef.current.objects.find(
        (o) => o.id === curSel[curSel.length - 1]
      );
      if (!target) return;
      setBusyMessage('Cutting rectangular slot...');
      window.setTimeout(() => {
        try {
          const res = subtractRectCutout(target, width, height, depth);
          const nextObj: SceneObjectData = {
            ...target,
            type: 'boolean-result',
            geometry: serializeGeometry(res.geometry),
            position: res.center,
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            updatedAt: Date.now(),
          };
          res.geometry.dispose();
          const nextList = latestStateRef.current.objects.map((o) =>
            o.id === target.id ? nextObj : o
          );
          commitObjects('Rectangular cutout', nextList, [target.id]);
          pushToast('success', 'Rectangular cutout complete');
        } catch (err) {
          pushToast('error', 'Cutout failed', err instanceof Error ? err.message : '');
        } finally {
          setBusyMessage(null);
        }
      }, 20);
    },
    [commitObjects, pushToast]
  );

  const getPrimarySelected = (): SceneObjectData | null => {
    const sel = latestStateRef.current.selectedIds;
    if (sel.length === 0) return null;
    return latestStateRef.current.objects.find((o) => o.id === sel[sel.length - 1]) ?? null;
  };

  const handleMirror = useCallback(
    (axis: 'x' | 'y' | 'z') => {
      const target = getPrimarySelected();
      if (!target) return;
      const geo = deserializeGeometry(target.geometry);
      const mirrored = mirrorGeometry(geo, axis);
      geo.dispose();
      const nextList = latestStateRef.current.objects.map((o) =>
        o.id === target.id
          ? { ...o, geometry: serializeGeometry(mirrored), updatedAt: Date.now() }
          : o
      );
      mirrored.dispose();
      commitObjects(`Mirror ${axis.toUpperCase()}`, nextList, [target.id]);
      pushToast('success', `Mirrored across ${axis.toUpperCase()} axis`);
    },
    [commitObjects, pushToast]
  );

  const handleCenterObject = useCallback(
    (restOnBed: boolean) => {
      const target = getPrimarySelected();
      if (!target) return;
      const geo = deserializeGeometry(target.geometry);
      const centered = centerGeometry(geo, restOnBed);
      geo.dispose();
      const nextList = latestStateRef.current.objects.map((o) =>
        o.id === target.id
          ? {
              ...o,
              geometry: serializeGeometry(centered),
              position: { x: 0, y: 0, z: 0 },
              updatedAt: Date.now(),
            }
          : o
      );
      centered.dispose();
      commitObjects(restOnBed ? 'Rest on bed' : 'Center object', nextList, [target.id]);
      pushToast('success', restOnBed ? 'Placed flush on Y = 0' : 'Centered at origin');
    },
    [commitObjects, pushToast]
  );

  const handleResetTransform = useCallback(() => {
    const target = getPrimarySelected();
    if (!target) return;
    handleUpdateObject(
      target.id,
      {
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
      true
    );
    pushToast('info', 'Transforms reset');
  }, [handleUpdateObject, pushToast]);

  const handleApplyTransform = useCallback(() => {
    const target = getPrimarySelected();
    if (!target) return;
    const geo = deserializeGeometry(target.geometry);
    const baked = bakeTransform(geo, target.position, target.rotation, target.scale);
    geo.dispose();
    const nextList = latestStateRef.current.objects.map((o) =>
      o.id === target.id
        ? {
            ...o,
            geometry: serializeGeometry(baked),
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            updatedAt: Date.now(),
          }
        : o
    );
    baked.dispose();
    commitObjects('Apply transforms', nextList, [target.id]);
    pushToast('success', 'Transforms baked into geometry');
  }, [commitObjects, pushToast]);

  const handleMeshOp = useCallback(
    (
      op:
        | 'subdivide'
        | 'vertex-normals'
        | 'face-normals'
        | 'flip-normals'
        | 'merge-vertices'
        | 'remove-degenerate'
        | 'simplify'
        | 'resize',
      payload?: { ratio?: number; size?: Vec3 }
    ) => {
      const target = getPrimarySelected();
      if (!target) return;
      setBusyMessage(`Running ${op.replace('-', ' ')}...`);
      window.setTimeout(() => {
        try {
          const geo = deserializeGeometry(target.geometry);
          let outGeo: THREE.BufferGeometry = geo;
          let message = '';

          switch (op) {
            case 'subdivide':
              outGeo = subdivideGeometry(geo);
              message = 'Subdivided triangles (1 → 4)';
              break;
            case 'vertex-normals':
              outGeo = recalculateVertexNormals(geo);
              message = 'Vertex normals recalculated';
              break;
            case 'face-normals':
              outGeo = recalculateFaceNormals(geo);
              message = 'Face normals recalculated';
              break;
            case 'flip-normals':
              outGeo = flipNormals(geo);
              message = 'Normals and winding reversed';
              break;
            case 'merge-vertices':
              outGeo = mergeCompatibleVertices(geo, 1e-4);
              message = 'Duplicate vertices merged';
              break;
            case 'remove-degenerate': {
              const res = removeDegenerateTriangles(geo);
              outGeo = res.geometry;
              message = `Removed ${res.removedCount} degenerate triangle(s)`;
              break;
            }
            case 'simplify': {
              const res = simplifyGeometry(geo, payload?.ratio ?? 0.5);
              outGeo = res.geometry;
              message = `Simplified: ${res.beforeTris.toLocaleString()} → ${res.afterTris.toLocaleString()} tris`;
              break;
            }
            case 'resize': {
              if (!payload?.size) return;
              outGeo = resizeGeometryToDimensions(geo, payload.size);
              message = `Resized to ${payload.size.x}×${payload.size.y}×${payload.size.z} mm`;
              break;
            }
          }

          const serialized = serializeGeometry(outGeo);
          geo.dispose();
          if (outGeo !== geo) outGeo.dispose();

          const nextList = latestStateRef.current.objects.map((o) =>
            o.id === target.id
              ? {
                  ...o,
                  geometry: serialized,
                  scale: op === 'resize' ? { x: 1, y: 1, z: 1 } : o.scale,
                  updatedAt: Date.now(),
                }
              : o
          );
          commitObjects(op.replace('-', ' '), nextList, [target.id]);
          pushToast('success', message);
        } catch (err) {
          pushToast('error', 'Mesh operation failed', err instanceof Error ? err.message : '');
        } finally {
          setBusyMessage(null);
        }
      }, 20);
    },
    [commitObjects, pushToast]
  );

  const handleImportSTL = useCallback(
    async (file: File, options: STLImportOptions, customName?: string) => {
      const buffer = await file.arrayBuffer();
      const parsed = parseSTLBuffer(buffer, options);
      const baseName = customName?.trim() || file.name.replace(/\.stl$/i, '') || 'Imported STL';

      const newObj: SceneObjectData = {
        id: createId('obj'),
        name: baseName,
        type: 'imported-stl',
        params: { sourceFileName: file.name },
        geometry: serializeGeometry(parsed.geometry),
        position: parsed.initialCenter,
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        material: {
          color: '#38bdf8',
          metalness: 0.25,
          roughness: 0.45,
          opacity: 1,
        },
        visible: true,
        locked: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      parsed.geometry.dispose();

      if (pendingImportToNewProject || view === 'home') {
        const created = await projectRepository.create({
          name: baseName,
          units: options.sourceUnits,
          starterPrimitive: 'empty',
        });
        created.objects = [newObj];
        await projectRepository.save(created);
        setPendingImportToNewProject(false);
        await refreshLibrary();
        await openProject(created.id);
      } else {
        commitObjects(
          `Import ${baseName}`,
          [...latestStateRef.current.objects, newObj],
          [newObj.id]
        );
      }

      window.setTimeout(() => sceneManagerRef.current?.fitToView([newObj.id]), 120);
      pushToast(
        'success',
        `Imported ${file.name}`,
        `${parsed.format.toUpperCase()} · ${parsed.triangleCount.toLocaleString()} triangles`
      );
    },
    [commitObjects, openProject, pendingImportToNewProject, pushToast, refreshLibrary, view]
  );

  const handleExportSTL = useCallback(
    (params: {
      scope: 'scene' | 'selected' | 'individual';
      format: 'binary' | 'ascii';
      units: SceneConfig['units'];
      includeTransforms: boolean;
      centerOnExport: boolean;
      filename: string;
    }) => {
      try {
        const curObjs = latestStateRef.current.objects;
        const curSel = latestStateRef.current.selectedIds;

        if (params.scope === 'individual') {
          const visible = curObjs.filter((o) => o.visible);
          for (const obj of visible) {
            const { blob } = createSTLBlob([obj], {
              format: params.format,
              units: params.units,
              includeTransforms: params.includeTransforms,
              centerOnExport: params.centerOnExport,
            });
            downloadBlob(blob, `${sanitizeFilename(obj.name, 'part')}.stl`);
          }
          pushToast('success', `Exported ${visible.length} STL file(s)`);
          return;
        }

        const targets =
          params.scope === 'selected'
            ? curObjs.filter((o) => curSel.includes(o.id))
            : curObjs.filter((o) => o.visible);

        const { blob, triangleCount } = createSTLBlob(targets, {
          format: params.format,
          units: params.units,
          includeTransforms: params.includeTransforms,
          centerOnExport: params.centerOnExport,
        });
        downloadBlob(blob, `${params.filename}.stl`);
        pushToast(
          'success',
          `Exported ${params.filename}.stl`,
          `${params.format.toUpperCase()} · ${params.units} · ${triangleCount.toLocaleString()} tris`
        );
      } catch (err) {
        pushToast('error', 'STL export failed', err instanceof Error ? err.message : '');
      }
    },
    [pushToast]
  );

  const handleImportProjectFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const project = deserializeProjectFromFile(text);
        project.id = createId('proj');
        project.updatedAt = Date.now();
        await projectRepository.save(project);
        await refreshLibrary();
        await openProject(project.id);
        pushToast('success', `Opened ${project.name}`);
      } catch (err) {
        pushToast(
          'error',
          'Could not open .localstl file',
          err instanceof Error ? err.message : 'Invalid file.'
        );
      }
    },
    [openProject, pushToast, refreshLibrary]
  );

  const handleDownloadProjectFile = useCallback(() => {
    const cur = latestStateRef.current.activeProject;
    if (!cur) return;
    const record: ProjectRecord = {
      ...cur,
      objects: latestStateRef.current.objects,
      sceneConfig: latestStateRef.current.sceneConfig,
      camera: latestStateRef.current.cameraState ?? cur.camera,
    };
    const json = serializeProjectToFile(record);
    downloadText(
      json,
      `${sanitizeFilename(record.name, 'project')}${PROJECT_FILE_EXTENSION}`,
      'application/json'
    );
    pushToast('success', 'Project file exported');
  }, [pushToast]);

  const handleSaveCopy = useCallback(async () => {
    const cur = latestStateRef.current.activeProject;
    if (!cur) return;
    await handleForceSave();
    const copy = await projectRepository.duplicate(cur.id, `${cur.name} Copy`);
    if (copy) {
      await refreshLibrary();
      pushToast('success', 'Saved a copy', copy.name);
    }
  }, [handleForceSave, pushToast, refreshLibrary]);

  const handleUpdateSceneConfig = useCallback(
    (patch: Partial<SceneConfig>) => {
      setSceneConfig((prev) => {
        const next = { ...prev, ...patch };
        scheduleSave(undefined, next);
        return next;
      });
    },
    [scheduleSave]
  );

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void projectRepository.saveSettings(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts (Editor only)
  useEffect(() => {
    if (view !== 'editor') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleForceSave();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === '1' || e.key.toLowerCase() === 'q') {
        setMeasureMode(false);
        setTransformTool('select');
      } else if (e.key === '2' || e.key.toLowerCase() === 'w') {
        setMeasureMode(false);
        setTransformTool('move');
      } else if (e.key === '3' || e.key.toLowerCase() === 'e') {
        setMeasureMode(false);
        setTransformTool('rotate');
      } else if (e.key === '4' || e.key.toLowerCase() === 'r') {
        setMeasureMode(false);
        setTransformTool('scale');
      } else if (e.key === '5' || e.key.toLowerCase() === 'p') {
        setMeasureMode(false);
        setTransformTool('place');
      } else if (e.key.toLowerCase() === 'f') {
        sceneManagerRef.current?.fitToView(
          latestStateRef.current.selectedIds.length > 0
            ? latestStateRef.current.selectedIds
            : undefined
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteSelected, handleDuplicateSelected, handleForceSave, handleRedo, handleUndo, view]);

  const selectedObjects = useMemo(
    () => objects.filter((o) => selectedIds.includes(o.id)),
    [objects, selectedIds]
  );

  // Re-evaluate undo/redo labels when historyVersion bumps
  const canUndo = historyVersion >= 0 && commandManagerRef.current.canUndo();
  const canRedo = historyVersion >= 0 && commandManagerRef.current.canRedo();
  const undoLabel = historyVersion >= 0 ? commandManagerRef.current.getUndoLabel() : undefined;
  const redoLabel = historyVersion >= 0 ? commandManagerRef.current.getRedoLabel() : undefined;

  return (
    <div
      className="h-screen h-[100dvh] w-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
      data-app-view={view}
    >
      {view === 'home' ? (
        <div className="h-full w-full overflow-y-auto">
          <ProjectLibrary
            projects={projects}
            loading={loadingProjects}
            onNewProject={() => setNewProjOpen(true)}
            onOpenProject={(id) => void openProject(id)}
            onRenameProject={async (id, name) => {
              await projectRepository.rename(id, name);
              await refreshLibrary();
              pushToast('success', 'Project renamed');
            }}
            onDuplicateProject={async (id) => {
              await projectRepository.duplicate(id);
              await refreshLibrary();
              pushToast('success', 'Project duplicated');
            }}
            onDeleteProject={(p) => setDeleteTarget(p)}
            onImportSTLStart={() => {
              setPendingImportToNewProject(true);
              setImportOpen(true);
            }}
            onImportProjectFile={(f) => void handleImportProjectFile(f)}
            onOpenSettings={() => setAppSettingsOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            onOpenStorage={() => setStorageOpen(true)}
          />
        </div>
      ) : (
        <div className="flex h-full w-full flex-col overflow-hidden">
          <TopNavBar
            projectName={activeProject?.name ?? 'Untitled Project'}
            saveStatus={saveStatus}
            canUndo={canUndo}
            canRedo={canRedo}
            undoLabel={undoLabel}
            redoLabel={redoLabel}
            isOnline={isOnline}
            leftOpen={leftOpen}
            rightOpen={rightOpen}
            onGoHome={() => void handleGoHome()}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onOpenImport={() => {
              setPendingImportToNewProject(false);
              setImportOpen(true);
            }}
            onOpenExport={() => setExportOpen(true)}
            onOpenProjectSettings={() => setProjectSettingsOpen(true)}
            onOpenAppSettings={() => setAppSettingsOpen(true)}
            onToggleLeft={() => {
              setLeftOpen((v) => {
                const next = !v;
                if (next && window.innerWidth < 1024) setRightOpen(false);
                return next;
              });
            }}
            onToggleRight={() => {
              setRightOpen((v) => {
                const next = !v;
                if (next && window.innerWidth < 1024) setLeftOpen(false);
                return next;
              });
            }}
            onForceSave={() => void handleForceSave()}
          />

          <main className="relative flex flex-1 min-h-0 overflow-hidden">
            {/* Left Tools Panel (docked on landscape/desktop, drawer overlay on narrow viewports) */}
            {leftOpen && (
              <div className="absolute inset-y-0 left-0 z-20 lg:static lg:z-auto shadow-2xl lg:shadow-none">
                <LeftToolsPanel
                  activeCategory={activeCategory}
                  onChangeCategory={setActiveCategory}
                  selectedObjects={selectedObjects}
                  allObjects={objects}
                  sceneConfig={sceneConfig}
                  transformTool={transformTool}
                  projection={cameraState?.projection ?? 'perspective'}
                  measureMode={measureMode}
                  measurement={measurement}
                  onAddPrimitive={handleAddPrimitive}
                  onDuplicateSelected={handleDuplicateSelected}
                  onDeleteSelected={handleDeleteSelected}
                  onGroupSelected={handleGroupSelected}
                  onUngroupSelected={handleUngroupSelected}
                  onLinearArray={handleLinearArray}
                  onRadialArray={handleRadialArray}
                  onBooleanOp={handleBooleanOp}
                  onAddHoleCutout={handleAddHoleCutout}
                  onAddRectCutout={handleAddRectCutout}
                  onMirror={handleMirror}
                  onCenterObject={handleCenterObject}
                  onResetTransform={handleResetTransform}
                  onApplyTransform={handleApplyTransform}
                  onSelectTransformTool={(t) => {
                    setMeasureMode(false);
                    setTransformTool(t);
                  }}
                  onMeshOp={handleMeshOp}
                  onToggleMeasure={() => {
                    setMeasureMode((m) => !m);
                    setPendingMeasurePoint(null);
                  }}
                  onClearMeasurement={() => {
                    setMeasurement(null);
                    setPendingMeasurePoint(null);
                  }}
                  onSetCameraPreset={(p) => sceneManagerRef.current?.setCameraPreset(p)}
                  onSetProjection={(proj) => {
                    setCameraState((prev) => {
                      const next: CameraState = {
                        ...(prev ?? activeProject?.camera ?? {
                          projection: proj,
                          position: { x: 85, y: 68, z: 95 },
                          target: { x: 0, y: 12, z: 0 },
                        }),
                        projection: proj,
                      };
                      scheduleSave(undefined, undefined, next);
                      return next;
                    });
                  }}
                  onFitView={() =>
                    sceneManagerRef.current?.fitToView(
                      selectedIds.length > 0 ? selectedIds : undefined
                    )
                  }
                  onResetCamera={() => sceneManagerRef.current?.resetCamera()}
                  onUpdateSceneConfig={handleUpdateSceneConfig}
                />
              </div>
            )}

            {/* Central 3D Viewport isolated in ErrorBoundary */}
            <ErrorBoundary
              compact
              title="3D Viewport Error"
              description="The rendering view encountered an error. Your project geometry remains safely stored locally."
            >
              <Viewport3D
                objects={objects}
                selectedIds={selectedIds}
                sceneConfig={sceneConfig}
                transformTool={transformTool}
                projection={cameraState?.projection ?? 'perspective'}
                theme={settings.theme}
                viewportQuality={settings.viewportQuality}
                measureMode={measureMode}
                measurement={measurement}
                pendingMeasurePoint={pendingMeasurePoint}
                initialCamera={activeProject?.camera}
                sceneManagerRef={sceneManagerRef}
                onSelectObject={handleSelectObject}
                onTransformEnd={handleTransformEnd}
                onTransformDrag={handleTransformDrag}
                onTransformMultiEnd={handleTransformMultiEnd}
                onTransformMultiDrag={handleTransformMultiDrag}
                onMeasurePoint={handleMeasurePoint}
                onCameraChange={(st) => {
                  setCameraState(st);
                  scheduleSave(undefined, undefined, st);
                }}
                onToggleProjection={() => {
                  const nextProj =
                    (cameraState?.projection ?? 'perspective') === 'perspective'
                      ? 'orthographic'
                      : 'perspective';
                  setCameraState((prev) => ({
                    ...(prev ?? {
                      projection: nextProj,
                      position: { x: 85, y: 68, z: 95 },
                      target: { x: 0, y: 12, z: 0 },
                    }),
                    projection: nextProj,
                  }));
                }}
                onClearMeasurement={() => {
                  setMeasurement(null);
                  setPendingMeasurePoint(null);
                }}
              />
            </ErrorBoundary>

            {/* Right Properties Panel */}
            {rightOpen && (
              <div className="absolute inset-y-0 right-0 z-20 lg:static lg:z-auto shadow-2xl lg:shadow-none">
                <RightPropertiesPanel
                  objects={objects}
                  selectedIds={selectedIds}
                  units={sceneConfig.units}
                  onSelectObject={handleSelectObject}
                  onSelectGroup={handleSelectGroup}
                  onUpdateObject={handleUpdateObject}
                />
              </div>
            )}
          </main>

          <BottomToolbar
            transformTool={transformTool}
            measureMode={measureMode}
            sceneConfig={sceneConfig}
            onSelectTool={(t) => {
              setMeasureMode(false);
              setTransformTool(t);
            }}
            onToggleMeasure={() => {
              setMeasureMode((m) => !m);
              setPendingMeasurePoint(null);
            }}
            onUpdateSceneConfig={handleUpdateSceneConfig}
          />
        </div>
      )}

      {/* Long operation progress overlay */}
      {busyMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex items-center gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-panel)] px-5 py-3.5 shadow-2xl text-sm font-medium text-[var(--text-primary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
            <span>{busyMessage}</span>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <NewProjectDialog
        open={newProjOpen}
        defaultUnits={settings.defaultUnits}
        onClose={() => setNewProjOpen(false)}
        onCreate={(opts) => void handleCreateProject(opts)}
      />

      <ImportSTLDialog
        open={importOpen}
        defaultUnits={sceneConfig.units}
        onClose={() => {
          setImportOpen(false);
          setPendingImportToNewProject(false);
        }}
        onImport={handleImportSTL}
      />

      <ExportSTLDialog
        open={exportOpen}
        projectName={activeProject?.name ?? 'model'}
        objects={objects}
        selectedIds={selectedIds}
        defaultUnits={sceneConfig.units}
        onClose={() => setExportOpen(false)}
        onExport={handleExportSTL}
      />

      <ProjectSettingsDialog
        open={projectSettingsOpen}
        project={activeProject}
        onClose={() => setProjectSettingsOpen(false)}
        onSave={(name, description, scPatch) => {
          if (!activeProject) return;
          const nextConfig = { ...sceneConfig, ...scPatch };
          setSceneConfig(nextConfig);
          const updated: ProjectRecord = {
            ...activeProject,
            name,
            description,
            sceneConfig: nextConfig,
          };
          setActiveProject(updated);
          void autosaveRef.current?.flush(updated).then(() => refreshLibrary());
          pushToast('success', 'Project settings updated');
        }}
        onSaveCopy={() => void handleSaveCopy()}
        onDownloadProjectFile={handleDownloadProjectFile}
      />

      <AppSettingsDialog
        open={appSettingsOpen}
        settings={settings}
        onClose={() => setAppSettingsOpen(false)}
        onUpdate={(patch) => void handleUpdateSettings(patch)}
      />

      <HelpShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} />

      <StorageManagerDialog
        open={storageOpen}
        onClose={() => setStorageOpen(false)}
        onExportProject={async (id) => {
          const rec = await projectRepository.getById(id);
          if (!rec) {
            pushToast('error', 'Project not found');
            return;
          }
          const json = serializeProjectToFile(rec);
          downloadText(
            json,
            `${sanitizeFilename(rec.name, 'project')}${PROJECT_FILE_EXTENSION}`,
            'application/json'
          );
          pushToast('success', 'Backup exported', rec.name);
        }}
        onDeleteProject={(id, name) => {
          const summary = projects.find((p) => p.id === id);
          setStorageOpen(false);
          setDeleteTarget(
            summary ?? {
              id,
              name,
              updatedAt: Date.now(),
              createdAt: Date.now(),
              objectCount: 0,
              totalTriangles: 0,
              units: settings.defaultUnits,
            }
          );
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete local project?"
        message={
          deleteTarget
            ? `"${deleteTarget.name}" and its saved 3D geometry will be permanently removed from this device.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await projectRepository.delete(deleteTarget.id);
          setDeleteTarget(null);
          await refreshLibrary();
          pushToast('info', 'Project deleted');
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
