import { Language, OrderAlertTone } from '../types/cafe';
import {
  checkNativeNotificationPermission,
  isCapacitorNative,
  requestNativeNotificationPermission,
  scheduleNativeNotification,
} from './capacitorBridge';

export interface OrderAlertToneMeta {
  id: OrderAlertTone;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  notes: number[];
  stepSec: number;
  durationSec: number;
  wave: OscillatorType;
  peakGain: number;
}

export const ORDER_ALERT_TONES: OrderAlertToneMeta[] = [
  {
    id: 'maritime_bell',
    labelAr: 'جرس الموج البحري (الافتراضي)',
    labelEn: 'Maritime Wave Bell (Default)',
    descAr: 'نغمة بحرية ثلاثية صافية ومتوازنة',
    descEn: 'Clear three-note coastal bell chime',
    notes: [587.33, 783.99, 1046.5],
    stepSec: 0.14,
    durationSec: 0.48,
    wave: 'sine',
    peakGain: 0.24,
  },
  {
    id: 'classic_ding',
    labelAr: 'رنّة كاشير كلاسيكية حادة',
    labelEn: 'Classic Counter Service Bell',
    descAr: 'دقّة كاونتر واضحة ومسموعة فوراً',
    descEn: 'Crisp high-register counter service ding',
    notes: [1174.66, 1567.98, 1174.66],
    stepSec: 0.16,
    durationSec: 0.44,
    wave: 'triangle',
    peakGain: 0.26,
  },
  {
    id: 'chime_triple',
    labelAr: 'نغمة كريستال رباعية دافئة',
    labelEn: 'Crystal Cafe Quartet',
    descAr: 'تدرّج موسيقي أنيق للطلبات الجديدة',
    descEn: 'Warm four-note ascending cafe chime',
    notes: [523.25, 659.25, 783.99, 1046.5],
    stepSec: 0.11,
    durationSec: 0.42,
    wave: 'sine',
    peakGain: 0.22,
  },
  {
    id: 'urgent_alarm',
    labelAr: 'تنبيه مطبخ قوي (للمكان المزدحم)',
    labelEn: 'High-Priority Kitchen Ring',
    descAr: 'رنّة متكررة قوية تلفت الانتباه فوراً',
    descEn: 'Bold repeating high-priority buzzer',
    notes: [880, 1174.66, 880, 1174.66, 1318.51],
    stepSec: 0.12,
    durationSec: 0.3,
    wave: 'square',
    peakGain: 0.15,
  },
  {
    id: 'soft_chime',
    labelAr: 'نغمة هادئة مريحة للأذن',
    labelEn: 'Calm Breeze Chime',
    descAr: 'تنبيه لطيف ومنخفض الحدة',
    descEn: 'Gentle soothing ambient chime',
    notes: [440, 554.37, 659.25, 880],
    stepSec: 0.15,
    durationSec: 0.5,
    wave: 'sine',
    peakGain: 0.18,
  },
];

const VALID_TONES = new Set<OrderAlertTone>(ORDER_ALERT_TONES.map((t) => t.id));
const TONE_STORAGE_KEY = 'freshly_order_alert_tone';

let activeOrderTone: OrderAlertTone = (() => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(TONE_STORAGE_KEY) as OrderAlertTone | null;
      if (saved && VALID_TONES.has(saved)) return saved;
    }
  } catch {
    // Ignore storage denial
  }
  return 'maritime_bell';
})();

export function getActiveOrderAlertTone(): OrderAlertTone {
  return activeOrderTone;
}

export function setActiveOrderAlertTone(tone?: OrderAlertTone): void {
  const next: OrderAlertTone = tone && VALID_TONES.has(tone) ? tone : 'maritime_bell';
  activeOrderTone = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TONE_STORAGE_KEY, next);
    }
  } catch {
    // Ignore storage denial
  }
}

export function getToneDisplayName(tone: OrderAlertTone, lang: Language): string {
  const found = ORDER_ALERT_TONES.find((t) => t.id === tone) || ORDER_ALERT_TONES[0];
  return lang === 'ar' ? found.labelAr : found.labelEn;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playSynthSequence(meta: OrderAlertToneMeta, notesOverride?: number[]): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const seq = notesOverride || meta.notes;

  seq.forEach((freq, idx) => {
    const startAt = now + idx * meta.stepSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = meta.wave;
    osc.frequency.setValueAtTime(freq, startAt);

    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.exponentialRampToValueAtTime(meta.peakGain, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + meta.durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + meta.durationSec + 0.03);
  });
}

export function previewOrderAlertTone(tone: OrderAlertTone): void {
  const meta = ORDER_ALERT_TONES.find((t) => t.id === tone) || ORDER_ALERT_TONES[0];
  playSynthSequence(meta);
}

export function playOrderAlertChime(
  type: 'new_order' | 'deal' | 'ready' = 'new_order',
  toneOverride?: OrderAlertTone
): void {
  const resolvedTone = toneOverride && VALID_TONES.has(toneOverride) ? toneOverride : activeOrderTone;
  const meta = ORDER_ALERT_TONES.find((t) => t.id === resolvedTone) || ORDER_ALERT_TONES[0];
  if (type === 'new_order') {
    playSynthSequence(meta);
    return;
  }
  const notes =
    type === 'ready' ? [523.25, 659.25, 783.99] : [440, 554.37, 659.25];
  playSynthSequence(meta, notes);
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
  url = import.meta.env.BASE_URL || '/',
  toneOverride?: OrderAlertTone
): Promise<void> {
  const resolvedTone =
    toneOverride && VALID_TONES.has(toneOverride) ? toneOverride : activeOrderTone;

  if (isCapacitorNative()) {
    await scheduleNativeNotification(title, body, tag, resolvedTone);
    return;
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const base = import.meta.env.BASE_URL || '/';
  const iconUrl = `${base}pwa-192x192.png`;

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
          icon: iconUrl,
          badge: iconUrl,
          tag,
        });
        return;
      }
    }
    new Notification(title, { body, icon: iconUrl, tag });
  } catch {
    // Silent fallback when sandbox restricts Notifications
  }
}

