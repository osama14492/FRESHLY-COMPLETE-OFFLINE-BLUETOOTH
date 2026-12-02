type CapacitorListenerHandle = {
  remove?: () => Promise<void> | void;
};

interface CapacitorWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      App?: {
        addListener?: (
          eventName: 'backButton' | 'appUrlOpen',
          listener: (data: { canGoBack?: boolean; url?: string }) => void
        ) => Promise<CapacitorListenerHandle> | CapacitorListenerHandle;
        getLaunchUrl?: () => Promise<{ url?: string } | undefined>;
        minimizeApp?: () => Promise<void>;
        exitApp?: () => Promise<void>;
      };
      Browser?: {
        open?: (opts: { url: string; presentationStyle?: 'fullscreen' | 'popover' }) => Promise<void>;
        close?: () => Promise<void>;
      };
      StatusBar?: {
        setOverlaysWebView?: (opts: { overlay: boolean }) => Promise<void>;
        setBackgroundColor?: (opts: { color: string }) => Promise<void>;
        setStyle?: (opts: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
      };
      LocalNotifications?: {
        checkPermissions?: () => Promise<{ display?: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }>;
        requestPermissions?: () => Promise<{ display?: 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied' }>;
        createChannel?: (channel: {
          id: string;
          name: string;
          description?: string;
          importance?: number;
          vibration?: boolean;
          visibility?: number;
        }) => Promise<void>;
        schedule?: (options: {
          notifications: Array<{
            id: number;
            title: string;
            body: string;
            channelId?: string;
            schedule?: { at: Date };
            extra?: Record<string, unknown>;
          }>;
        }) => Promise<void>;
      };
    };
  };
}

function getCap(): CapacitorWindow['Capacitor'] | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as CapacitorWindow).Capacitor;
}

export const PUBLIC_STOREFRONT_ORIGIN =
  'https://ais-pre-j5zq7w5wz27pohzctxhsfr-549757089254.europe-west2.run.app';

export function isCapacitorNative(): boolean {
  try {
    const cap = getCap();
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getPublicAppOrigin(): string {
  if (typeof window === 'undefined') return PUBLIC_STOREFRONT_ORIGIN;
  const origin = window.location.origin;
  if (isCapacitorNative() || origin.includes('://localhost') || origin.startsWith('capacitor://')) {
    return PUBLIC_STOREFRONT_ORIGIN;
  }
  return origin;
}

export function syncNativeStatusBar(primaryHex: string): void {
  try {
    const statusBar = getCap()?.Plugins?.StatusBar;
    if (!statusBar) return;
    statusBar.setOverlaysWebView?.({ overlay: false }).catch(() => {});
    statusBar.setBackgroundColor?.({ color: primaryHex }).catch(() => {});
    statusBar.setStyle?.({ style: 'DARK' }).catch(() => {});
  } catch {
    // Ignore when running in web browser
  }
}

export async function openSystemBrowser(url: string): Promise<void> {
  const browser = getCap()?.Plugins?.Browser;
  if (browser?.open) {
    try {
      await browser.open({ url, presentationStyle: 'popover' });
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function closeSystemBrowser(): Promise<void> {
  try {
    await getCap()?.Plugins?.Browser?.close?.();
  } catch {
    // Ignore
  }
}

export function registerNativeBackButton(onBack: () => boolean): () => void {
  const appPlugin = getCap()?.Plugins?.App;
  if (!appPlugin?.addListener) {
    return () => {};
  }

  let removed = false;
  let handle: CapacitorListenerHandle | null = null;

  Promise.resolve(
    appPlugin.addListener('backButton', () => {
      const handled = onBack();
      if (!handled) {
        if (appPlugin.minimizeApp) {
          appPlugin.minimizeApp().catch(() => {});
        } else {
          appPlugin.exitApp?.().catch(() => {});
        }
      }
    })
  )
    .then((h) => {
      if (removed) {
        h?.remove?.();
      } else {
        handle = h;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    handle?.remove?.();
  };
}

export function registerNativeDeepLink(onUrl: (url: string) => void): () => void {
  const appPlugin = getCap()?.Plugins?.App;
  if (!appPlugin) return () => {};

  let removed = false;
  let handle: CapacitorListenerHandle | null = null;

  if (appPlugin.getLaunchUrl) {
    appPlugin
      .getLaunchUrl()
      .then((res) => {
        if (!removed && res?.url) {
          onUrl(res.url);
        }
      })
      .catch(() => {});
  }

  if (appPlugin.addListener) {
    Promise.resolve(
      appPlugin.addListener('appUrlOpen', (data) => {
        if (!removed && data?.url) {
          onUrl(data.url);
        }
      })
    )
      .then((h) => {
        if (removed) {
          h?.remove?.();
        } else {
          handle = h;
        }
      })
      .catch(() => {});
  }

  return () => {
    removed = true;
    handle?.remove?.();
  };
}

let channelCreated = false;
const NATIVE_ALERT_CHANNEL_ID = 'freshly-alerts';

export async function ensureNativeNotificationChannel(): Promise<void> {
  if (channelCreated) return;
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.createChannel) return;
    await ln.createChannel({
      id: NATIVE_ALERT_CHANNEL_ID,
      name: 'FRESHLY Alerts',
      description: 'Order updates, kitchen bells, and special café offers',
      importance: 4,
      vibration: true,
      visibility: 1,
    });
    channelCreated = true;
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function checkNativeNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.checkPermissions) return 'prompt';
    const res = await ln.checkPermissions();
    if (res?.display === 'granted') {
      await ensureNativeNotificationChannel();
      return 'granted';
    }
    if (res?.display === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function requestNativeNotificationPermission(): Promise<'granted' | 'denied'> {
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.requestPermissions) return 'denied';
    const res = await ln.requestPermissions();
    if (res?.display === 'granted') {
      await ensureNativeNotificationChannel();
      return 'granted';
    }
    return 'denied';
  } catch {
    return 'denied';
  }
}

export async function scheduleNativeNotification(
  title: string,
  body: string,
  seedKey = ''
): Promise<boolean> {
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.schedule) return false;
    const perm = await checkNativeNotificationPermission();
    if (perm !== 'granted') return false;
    await ensureNativeNotificationChannel();

    let hash = Date.now() & 0x7fffffff;
    for (let i = 0; i < seedKey.length; i++) {
      hash = ((hash * 31) + seedKey.charCodeAt(i)) & 0x7fffffff;
    }
    const id = Math.max(1, hash);

    await ln.schedule({
      notifications: [
        {
          id,
          title,
          body,
          channelId: NATIVE_ALERT_CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 250) },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
