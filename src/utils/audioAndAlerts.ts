import {
  checkNativeNotificationPermission,
  isCapacitorNative,
  requestNativeNotificationPermission,
  scheduleNativeNotification,
} from './capacitorBridge';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playOrderAlertChime(type: 'new_order' | 'deal' | 'ready' = 'new_order'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    type === 'new_order'
      ? [587.33, 783.99, 1046.5] // D5 -> G5 -> C6 bright maritime bell
      : type === 'ready'
        ? [523.25, 659.25, 783.99]
        : [440, 554.37, 659.25];

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.13);

    gain.gain.setValueAtTime(0.001, now + idx * 0.13);
    gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.13 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.13);
    osc.stop(now + idx * 0.13 + 0.48);
  });
}

export async function getNotificationPermissionState(): Promise<NotificationPermission> {
  if (isCapacitorNative()) {
    const status = await checkNativeNotificationPermission();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'default';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

export async function requestBackgroundNotificationPermission(): Promise<NotificationPermission> {
  if (isCapacitorNative()) {
    return requestNativeNotificationPermission();
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function showBackgroundNotification(
  title: string,
  body: string,
  tag = 'bluewave-order',
  url = '/'
): Promise<void> {
  if (isCapacitorNative()) {
    await scheduleNativeNotification(title, body, tag);
    return;
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.active) {
        reg.active.postMessage({
          type: 'SHOW_CAFE_NOTIFICATION',
          payload: { title, body, tag, url },
        });
        return;
      }
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return;
      }
    }
    new Notification(title, { body, icon: '/pwa-192x192.png', tag });
  } catch {
    // Silent fallback when sandbox restricts Notifications
  }
}
