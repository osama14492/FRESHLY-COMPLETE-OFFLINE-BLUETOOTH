import {
  CafeOrder,
  CafeSettings,
  CustodyRecord,
  ExclusiveDeal,
  ExpenseItem,
  InventoryItem,
  ItemReview,
  MenuCategory,
  MenuItem,
  ShiftReport,
  StaffInvite,
  StaffMember,
  StaffPermissions,
  StaffRole,
} from '../types/cafe';

export type OfflineQueuedAction =
  | {
      id: string;
      type: 'order';
      createdAtMs: number;
      payload: CafeOrder;
    }
  | {
      id: string;
      type: 'order_update';
      createdAtMs: number;
      payload: CafeOrder;
    }
  | {
      id: string;
      type: 'order_delete';
      createdAtMs: number;
      payload: { id: string };
    }
  | {
      id: string;
      type: 'expense';
      createdAtMs: number;
      payload: ExpenseItem;
    }
  | {
      id: string;
      type: 'expense_delete';
      createdAtMs: number;
      payload: { id: string };
    }
  | {
      id: string;
      type: 'custody';
      createdAtMs: number;
      payload: CustodyRecord;
    }
  | {
      id: string;
      type: 'custody_delete';
      createdAtMs: number;
      payload: { id: string };
    }
  | {
      id: string;
      type: 'menu_item';
      createdAtMs: number;
      payload: MenuItem;
    }
  | {
      id: string;
      type: 'menu_item_delete';
      createdAtMs: number;
      payload: { id: string };
    }
  | {
      id: string;
      type: 'menu_category';
      createdAtMs: number;
      payload: MenuCategory;
    }
  | {
      id: string;
      type: 'inventory';
      createdAtMs: number;
      payload: InventoryItem;
    }
  | {
      id: string;
      type: 'inventory_delete';
      createdAtMs: number;
      payload: { id: string };
    }
  | {
      id: string;
      type: 'settings';
      createdAtMs: number;
      payload: CafeSettings;
    }
  | {
      id: string;
      type: 'deal';
      createdAtMs: number;
      payload: ExclusiveDeal;
    }
  | {
      id: string;
      type: 'shift';
      createdAtMs: number;
      payload: ShiftReport;
    }
  | {
      id: string;
      type: 'review';
      createdAtMs: number;
      payload: ItemReview;
    };

const QUEUE_KEY = 'freshly_bluetooth_offline_sync_queue_v1';
const SNAPSHOT_KEY = 'freshly_bluetooth_offline_snapshot_v1';
const STAFF_SESSION_KEY = 'freshly_bluetooth_offline_staff_v1';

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
  const dedupeKey = `${action.type}:${action.id}`;
  const next = [
    ...current.filter((x) => `${x.type}:${x.id}` !== dedupeKey),
    action,
  ];
  saveOfflineQueue(next);
  return next;
}

export function removeOfflineAction(id: string, type?: OfflineQueuedAction['type']): OfflineQueuedAction[] {
  const next = getOfflineQueue().filter((x) =>
    type ? !(x.id === id && x.type === type) : x.id !== id
  );
  saveOfflineQueue(next);
  return next;
}

export interface OfflineDomainSnapshot {
  savedAt: string;
  settings?: CafeSettings;
  categories?: MenuCategory[];
  items?: MenuItem[];
  deals?: ExclusiveDeal[];
  reviews?: ItemReview[];
  inventory?: InventoryItem[];
  orders?: CafeOrder[];
  expenses?: ExpenseItem[];
  custodyRecords?: CustodyRecord[];
  shifts?: ShiftReport[];
  staffMembers?: StaffMember[];
  staffInvites?: StaffInvite[];
}

export function saveOfflineSnapshot(snapshot: OfflineDomainSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function loadOfflineSnapshot(): OfflineDomainSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineDomainSnapshot;
  } catch {
    return null;
  }
}

export interface RememberedStaffSession {
  uid: string;
  email: string;
  displayName?: string;
  role: StaffRole;
  permissions: StaffPermissions;
  savedAt: string;
}

export function saveRememberedStaff(session: RememberedStaffSession): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }
}

export function loadRememberedStaff(): RememberedStaffSession | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(STAFF_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RememberedStaffSession;
    if (!parsed?.uid || !parsed?.email || !parsed?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearRememberedStaff(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(STAFF_SESSION_KEY);
  } catch {
    // Ignore
  }
}
