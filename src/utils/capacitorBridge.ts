import { OrderAlertTone } from '../types/cafe';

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
          sound?: string;
          vibration?: boolean;
          lights?: boolean;
          lightColor?: string;
          visibility?: number;
        }) => Promise<void>;
        schedule?: (options: {
          notifications: Array<{
            id: number;
            title: string;
            body: string;
            largeBody?: string;
            channelId?: string;
            sound?: string;
            smallIcon?: string;
            iconColor?: string;
            schedule?: { at: Date; allowWhileIdle?: boolean };
            extra?: Record<string, unknown>;
          }>;
        }) => Promise<void>;
      };
      ForegroundService?: {
        startForegroundService?: (options: {
          id: number;
          title: string;
          body: string;
          smallIcon: string;
          silent?: boolean;
          notificationChannelId?: string;
          serviceType?: number;
        }) => Promise<void>;
        updateForegroundService?: (options: {
          id: number;
          title: string;
          body: string;
          smallIcon: string;
          silent?: boolean;
          notificationChannelId?: string;
          serviceType?: number;
        }) => Promise<void>;
        stopForegroundService?: () => Promise<void>;
        createNotificationChannel?: (options: {
          id: string;
          name: string;
          description?: string;
          importance?: number;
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

export const PRINTED_MENU_QR_URL = 'https://osama14492.github.io/FRESHLY-MENU-/';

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
  const base = import.meta.env.BASE_URL || '/';
  const trimmedBase = base === '/' ? '' : base.replace(/\/$/, '');
  return `${origin}${trimmedBase}`;
}

export function getCustomerMenuQrUrl(): string {
  return PRINTED_MENU_QR_URL;
}

export function getOrderTrackingBaseUrl(): string {
  if (typeof window === 'undefined') return PRINTED_MENU_QR_URL;
  const origin = window.location.origin;
  if (isCapacitorNative() || origin.includes('://localhost') || origin.startsWith('capacitor://')) {
    return PRINTED_MENU_QR_URL;
  }
  const base = import.meta.env.BASE_URL || '/';
  return `${origin}${base.endsWith('/') ? base : `${base}/`}`;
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

const createdToneChannels = new Set<string>();
const TONE_CHANNEL_LABELS: Record<OrderAlertTone, string> = {
  maritime_bell: 'Maritime Bell',
  classic_ding: 'Counter Bell',
  chime_triple: 'Triple Chime',
  urgent_alarm: 'Kitchen Urgent Ring',
  soft_chime: 'Calm Wave Chime',
};

export function getNativeChannelIdForTone(tone: OrderAlertTone = 'maritime_bell'): string {
  return `freshly_orders_${tone}`;
}

export async function ensureNativeNotificationChannel(
  tone: OrderAlertTone = 'maritime_bell'
): Promise<string> {
  const channelId = getNativeChannelIdForTone(tone);
  if (createdToneChannels.has(channelId)) return channelId;
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.createChannel) return channelId;
    await ln.createChannel({
      id: channelId,
      name: `FRESHLY Orders · ${TONE_CHANNEL_LABELS[tone]}`,
      description: 'Live incoming café orders and ready alerts',
      importance: 5,
      sound: `${tone}.wav`,
      vibration: true,
      lights: true,
      lightColor: '#0284C7',
      visibility: 1,
    });
    createdToneChannels.add(channelId);
  } catch {
    // Ignore on unsupported platforms
  }
  return channelId;
}

export async function checkNativeNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.checkPermissions) return 'prompt';
    const res = await ln.checkPermissions();
    if (res?.display === 'granted') {
      await ensureNativeNotificationChannel('maritime_bell');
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
      await ensureNativeNotificationChannel('maritime_bell');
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
  seedKey = '',
  tone: OrderAlertTone = 'maritime_bell'
): Promise<boolean> {
  try {
    const ln = getCap()?.Plugins?.LocalNotifications;
    if (!ln?.schedule) return false;
    const perm = await checkNativeNotificationPermission();
    if (perm !== 'granted') return false;
    const channelId = await ensureNativeNotificationChannel(tone);

    let hash = Date.now() & 0x7fffffff;
    for (let i = 0; i < seedKey.length; i++) {
      hash = ((hash * 31) + seedKey.charCodeAt(i)) & 0x7fffffff;
    }
    const id = Math.max(1000, hash);

    await ln.schedule({
      notifications: [
        {
          id,
          title,
          body,
          largeBody: body,
          channelId,
          sound: `${tone}.wav`,
          smallIcon: 'ic_stat_freshly',
          iconColor: '#05384C',
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

const BG_MONITOR_CHANNEL_ID = 'freshly_bg_monitor';
let bgMonitorRunning = false;

export function isNativeForegroundServiceAvailable(): boolean {
  return Boolean(getCap()?.Plugins?.ForegroundService?.startForegroundService);
}

export function isNativeBackgroundMonitorRunning(): boolean {
  return bgMonitorRunning;
}

export async function startNativeBackgroundMonitor(lang: string): Promise<boolean> {
  try {
    const fg = getCap()?.Plugins?.ForegroundService;
    if (!fg?.startForegroundService) return false;
    const perm = await checkNativeNotificationPermission();
    if (perm !== 'granted') return false;

    await fg
      .createNotificationChannel?.({
        id: BG_MONITOR_CHANNEL_ID,
        name: lang === 'ar' ? 'خدمة مراقبة الطلبات في الخلفية' : 'Background Order Monitor',
        description:
          lang === 'ar'
            ? 'تحافظ على اتصال الطلبات نشطاً عند تصغير التطبيق أو قفل الشاشة'
            : 'Keeps live order alerts active while minimized or screen locked',
        importance: 2,
      })
      .catch(() => {});

    const title =
      lang === 'ar' ? 'FRESHLY · مراقبة الطلبات المباشرة نشطة' : 'FRESHLY · Live Order Monitor Active';
    const body =
      lang === 'ar'
        ? 'سيصلك تنبيه فوري بالصوت المختار عند وصول أي طلب جديد حتى مع قفل الشاشة'
        : 'Real-time order sound & lock-screen alerts remain active in background';

    await fg.startForegroundService({
      id: 901,
      title,
      body,
      smallIcon: 'ic_stat_freshly',
      silent: true,
      notificationChannelId: BG_MONITOR_CHANNEL_ID,
      serviceType: 1, // ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
    });
    bgMonitorRunning = true;
    return true;
  } catch {
    bgMonitorRunning = false;
    return false;
  }
}

export async function stopNativeBackgroundMonitor(): Promise<void> {
  try {
    const fg = getCap()?.Plugins?.ForegroundService;
    if (!fg?.stopForegroundService) return;
    await fg.stopForegroundService();
  } catch {
    // Ignore
  } finally {
    bgMonitorRunning = false;
  }
}

