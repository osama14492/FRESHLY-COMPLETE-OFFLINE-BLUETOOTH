import { CafeOrder, CustodyRecord, ExpenseItem } from '../types/cafe';

export type OfflineQueuedAction =
  | {
      id: string;
      type: 'order';
      createdAtMs: number;
      payload: CafeOrder;
    }
  | {
      id: string;
      type: 'expense';
      createdAtMs: number;
      payload: ExpenseItem;
    }
  | {
      id: string;
      type: 'custody';
      createdAtMs: number;
      payload: CustodyRecord;
    };

const QUEUE_KEY = 'freshly_offline_sync_queue_v1';

export function getOfflineQueue(): OfflineQueuedAction[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedAction[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueuedAction[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage denial inside restricted third-party iframes
  }
}

export function enqueueOfflineAction(action: OfflineQueuedAction): OfflineQueuedAction[] {
  const current = getOfflineQueue();
  const next = [...current.filter((x) => x.id !== action.id), action];
  saveOfflineQueue(next);
  return next;
}

export function removeOfflineAction(id: string): OfflineQueuedAction[] {
  const next = getOfflineQueue().filter((x) => x.id !== id);
  saveOfflineQueue(next);
  return next;
}
