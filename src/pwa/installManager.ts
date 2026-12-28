import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface LocalCacheStatus {
  supported: boolean;
  ready: boolean;
  version: string;
  cachedCount: number;
  expectedCount: number;
  totalBytes: number;
  persistent: boolean | null;
  updateAvailable: boolean;
  refreshing: boolean;
}

interface SWStatusMessage {
  type?: string;
  version?: string;
  cachedCount?: number;
  expectedCount?: number;
  totalBytes?: number;
}

const DEFAULT_CACHE_STATUS: LocalCacheStatus = {
  supported: typeof window !== 'undefined' && 'serviceWorker' in navigator && 'caches' in window,
  ready: false,
  version: '',
  cachedCount: 0,
  expectedCount: 0,
  totalBytes: 0,
  persistent: null,
  updateAvailable: false,
  refreshing: false,
};

let swRegistration: ServiceWorkerRegistration | null = null;
let currentStatus: LocalCacheStatus = { ...DEFAULT_CACHE_STATUS };
const listeners = new Set<(status: LocalCacheStatus) => void>();
let messageListenerAttached = false;

function emitStatus(patch: Partial<LocalCacheStatus>): void {
  currentStatus = { ...currentStatus, ...patch };
  for (const listener of listeners) {
    listener(currentStatus);
  }
}

function collectLoadedSameOriginUrls(): string[] {
  if (typeof window === 'undefined' || typeof performance === 'undefined') return [];
  const origin = window.location.origin;
  const urls = new Set<string>(['/', '/index.html', '/manifest.webmanifest']);
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  for (const entry of entries) {
    try {
      const parsed = new URL(entry.name);
      if (
        parsed.origin === origin &&
        parsed.pathname !== '/sw.js' &&
        parsed.pathname !== '/precache-manifest.json' &&
        !parsed.searchParams.has('token')
      ) {
        urls.add(parsed.pathname + parsed.search);
      }
    } catch {
      // Ignore invalid URLs
    }
  }
  return Array.from(urls);
}

function sendSWMessage<T = SWStatusMessage>(
  message: Record<string, unknown>,
  timeoutMs = 5000
): Promise<T | null> {
  return new Promise((resolve) => {
    const target =
      navigator.serviceWorker?.controller ||
      swRegistration?.active ||
      swRegistration?.installing ||
      swRegistration?.waiting;
    if (!target) {
      resolve(null);
      return;
    }
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      resolve(event.data as T);
    };
    try {
      target.postMessage(message, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve(null);
    }
  });
}

function applySWStatusMessage(data: SWStatusMessage | null | undefined): void {
  if (!data) return;
  if (
    typeof data.cachedCount === 'number' &&
    typeof data.totalBytes === 'number'
  ) {
    emitStatus({
      ready: data.cachedCount > 0,
      version: data.version ?? currentStatus.version,
      cachedCount: data.cachedCount,
      expectedCount: data.expectedCount ?? currentStatus.expectedCount,
      totalBytes: data.totalBytes,
    });
  }
}

async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persisted && navigator.storage?.persist) {
      let isPersisted = await navigator.storage.persisted();
      if (!isPersisted) {
        isPersisted = await navigator.storage.persist();
      }
      emitStatus({ persistent: isPersisted });
    }
  } catch {
    // Storage persistence API optional across browsers
  }
}

export async function warmLocalCache(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const urls = collectLoadedSameOriginUrls();
  const res = await sendSWMessage({ type: 'WARM_CACHE', urls }, 12000);
  applySWStatusMessage(res);
}

export async function rebuildLocalCache(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
  emitStatus({ refreshing: true });
  try {
    const urls = collectLoadedSameOriginUrls();
    const res = await sendSWMessage({ type: 'REBUILD_CACHE', urls }, 20000);
    applySWStatusMessage(res);
    return Boolean(res && res.cachedCount && res.cachedCount > 0);
  } finally {
    emitStatus({ refreshing: false });
  }
}

export async function refreshCacheStatus(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const res = await sendSWMessage({ type: 'GET_CACHE_STATUS' }, 4000);
  applySWStatusMessage(res);
}

export function registerServiceWorker(onUpdateAvailable?: () => void): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  if (!messageListenerAttached) {
    messageListenerAttached = true;
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data as SWStatusMessage | undefined;
      if (!data?.type) return;
      if (
        data.type === 'CACHE_READY' ||
        data.type === 'CACHE_STATUS' ||
        data.type === 'CACHE_WARMED' ||
        data.type === 'CACHE_REBUILT'
      ) {
        applySWStatusMessage(data);
      }
    });
  }

  void requestPersistentStorage();

  navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then(async (reg) => {
      swRegistration = reg;

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            emitStatus({ updateAvailable: true });
            onUpdateAvailable?.();
          }
        });
      });

      // Wait until the service worker is active, then automatically cache every loaded component
      await navigator.serviceWorker.ready;
      const warmNow = () => {
        void warmLocalCache();
      };
      if (document.readyState === 'complete') {
        window.setTimeout(warmNow, 150);
      } else {
        window.addEventListener('load', () => window.setTimeout(warmNow, 150), { once: true });
      }
    })
    .catch(() => {
      // Ignore service worker registration errors inside restricted preview sandboxes
    });
}

export function applyServiceWorkerUpdate(): void {
  emitStatus({ updateAvailable: false });
  swRegistration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
  window.location.reload();
}

export function useLocalCacheStatus() {
  const [status, setStatus] = useState<LocalCacheStatus>(currentStatus);

  useEffect(() => {
    listeners.add(setStatus);
    void refreshCacheStatus();
    return () => {
      listeners.delete(setStatus);
    };
  }, []);

  const refreshCache = useCallback(() => rebuildLocalCache(), []);

  return {
    ...status,
    refreshCache,
    applyUpdate: applyServiceWorkerUpdate,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isAppleTouch =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(isAppleTouch);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  return isOnline;
}
