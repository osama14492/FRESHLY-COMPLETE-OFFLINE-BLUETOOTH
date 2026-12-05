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
} from '../types/cafe';
import { isCapacitorNative } from './capacitorBridge';

export type NetworkMode = 'hybrid' | 'lan' | 'cloud';

export interface LanUrlEntry {
  interfaceName: string;
  ip: string;
  url: string;
}

export interface LanHubInfo {
  ok: boolean;
  service: string;
  port: number;
  requestOrigin: string;
  lanUrls: LanUrlEntry[];
  primaryLanUrl: string;
  updatedAt: string;
  counts: {
    orders: number;
    items: number;
    categories: number;
    expenses: number;
    custody: number;
    unsyncedOrders: number;
    unsyncedExpenses: number;
    unsyncedCustody: number;
  };
  sseClients: number;
}

export interface LanDatabaseState {
  updatedAt: string;
  settings: CafeSettings | null;
  categories: MenuCategory[];
  items: MenuItem[];
  deals: ExclusiveDeal[];
  reviews: ItemReview[];
  inventory: InventoryItem[];
  orders: Array<CafeOrder & { cloudSynced?: boolean }>;
  expenses: Array<ExpenseItem & { cloudSynced?: boolean }>;
  custodyRecords: Array<CustodyRecord & { cloudSynced?: boolean }>;
  shifts: Array<ShiftReport & { cloudSynced?: boolean }>;
  staffMembers: StaffMember[];
  staffInvites: StaffInvite[];
  deletedOrderIds: string[];
  deletedExpenseIds: string[];
  deletedCustodyIds: string[];
  deletedMenuItemIds: string[];
  deletedInventoryIds: string[];
}

const MODE_KEY = 'freshly_bluetooth_network_mode_v1';
const LAN_URL_KEY = 'freshly_bluetooth_lan_server_url_v1';

export function getNetworkMode(): NetworkMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'hybrid';
    const raw = window.localStorage.getItem(MODE_KEY);
    if (raw === 'lan' || raw === 'cloud' || raw === 'hybrid') return raw;
    return 'hybrid';
  } catch {
    return 'hybrid';
  }
}

export function setNetworkMode(mode: NetworkMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MODE_KEY, mode);
    }
  } catch {
    // Ignore
  }
}

export function normalizeLanBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function getSavedLanServerUrl(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return '';
    return normalizeLanBaseUrl(window.localStorage.getItem(LAN_URL_KEY) || '');
  } catch {
    return '';
  }
}

export function setSavedLanServerUrl(url: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const normalized = normalizeLanBaseUrl(url);
    if (normalized) {
      window.localStorage.setItem(LAN_URL_KEY, normalized);
    } else {
      window.localStorage.removeItem(LAN_URL_KEY);
    }
  } catch {
    // Ignore
  }
}

export function resolveActiveLanBaseUrl(): string {
  const saved = getSavedLanServerUrl();
  if (saved) return saved;
  if (typeof window === 'undefined') return '';
  if (isCapacitorNative()) return '';
  const origin = window.location.origin;
  if (origin.startsWith('http://') || origin.startsWith('https://')) {
    return origin.replace(/\/+$/, '');
  }
  return '';
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 3500
): Promise<T | null> {
  if (!url) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Freshly-Client': 'web-pos',
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.trim().startsWith('<')) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLanInfo(overrideUrl?: string): Promise<LanHubInfo | null> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return null;
  const data = await fetchJsonWithTimeout<LanHubInfo>(`${base}/api/lan/info`, { method: 'GET' }, 2500);
  if (data && data.ok && data.service === 'FRESHLY-LAN-HUB') return data;
  return null;
}

export async function fetchLanState(overrideUrl?: string): Promise<LanDatabaseState | null> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return null;
  const res = await fetchJsonWithTimeout<{ ok: boolean; data?: LanDatabaseState }>(
    `${base}/api/lan/state`,
    { method: 'GET' },
    4000
  );
  return res?.ok && res.data ? res.data : null;
}

export async function bootstrapLanState(
  snapshot: Partial<LanDatabaseState>,
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/bootstrap`,
    {
      method: 'POST',
      body: JSON.stringify(snapshot),
    },
    5000
  );
  return Boolean(res?.ok);
}

export async function postLanOrder(
  order: CafeOrder & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/orders`,
    { method: 'POST', body: JSON.stringify(order) },
    3500
  );
  return Boolean(res?.ok);
}

export async function patchLanOrder(
  order: Partial<CafeOrder> & { id: string; cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/orders/${encodeURIComponent(order.id)}`,
    { method: 'PATCH', body: JSON.stringify(order) },
    3500
  );
  return Boolean(res?.ok);
}

export async function lookupLanOrder(
  idOrNumber: string,
  overrideUrl?: string
): Promise<CafeOrder | null> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return null;
  const res = await fetchJsonWithTimeout<{ ok: boolean; order?: CafeOrder }>(
    `${base}/api/lan/orders/${encodeURIComponent(idOrNumber.trim())}`,
    { method: 'GET' },
    3000
  );
  return res?.ok && res.order ? res.order : null;
}

export async function deleteLanOrder(id: string, overrideUrl?: string): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/orders/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    3000
  );
  return Boolean(res?.ok);
}

export async function postLanExpense(
  expense: ExpenseItem & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/expenses`,
    { method: 'POST', body: JSON.stringify(expense) },
    3500
  );
  return Boolean(res?.ok);
}

export async function deleteLanExpense(id: string, overrideUrl?: string): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/expenses/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    3000
  );
  return Boolean(res?.ok);
}

export async function postLanCustody(
  custody: CustodyRecord & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/custody`,
    { method: 'POST', body: JSON.stringify(custody) },
    3500
  );
  return Boolean(res?.ok);
}

export async function deleteLanCustody(id: string, overrideUrl?: string): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/custody/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    3000
  );
  return Boolean(res?.ok);
}

export async function postLanMenuItem(
  item: MenuItem & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/menu-items`,
    { method: 'POST', body: JSON.stringify(item) },
    3500
  );
  return Boolean(res?.ok);
}

export async function deleteLanMenuItem(id: string, overrideUrl?: string): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/menu-items/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    3000
  );
  return Boolean(res?.ok);
}

export async function postLanCategory(
  category: MenuCategory & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/menu-categories`,
    { method: 'POST', body: JSON.stringify(category) },
    3500
  );
  return Boolean(res?.ok);
}

export async function postLanInventory(
  inv: InventoryItem & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/inventory`,
    { method: 'POST', body: JSON.stringify(inv) },
    3500
  );
  return Boolean(res?.ok);
}

export async function deleteLanInventory(id: string, overrideUrl?: string): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/inventory/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    3000
  );
  return Boolean(res?.ok);
}

export async function postLanSettings(
  settings: CafeSettings & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/settings`,
    { method: 'POST', body: JSON.stringify(settings) },
    3500
  );
  return Boolean(res?.ok);
}

export async function postLanDeal(
  deal: ExclusiveDeal & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/deals`,
    { method: 'POST', body: JSON.stringify(deal) },
    3500
  );
  return Boolean(res?.ok);
}

export async function postLanShift(
  shift: ShiftReport & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/shifts`,
    { method: 'POST', body: JSON.stringify(shift) },
    3500
  );
  return Boolean(res?.ok);
}

export async function postLanReview(
  review: ItemReview & { cloudSynced?: boolean },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/reviews`,
    { method: 'POST', body: JSON.stringify(review) },
    3500
  );
  return Boolean(res?.ok);
}

export async function markLanRecordsSynced(
  payload: {
    orderIds?: string[];
    expenseIds?: string[];
    custodyIds?: string[];
    shiftIds?: string[];
    itemIds?: string[];
    inventoryIds?: string[];
    deletedOrderIds?: string[];
    deletedExpenseIds?: string[];
    deletedCustodyIds?: string[];
  },
  overrideUrl?: string
): Promise<boolean> {
  const base = normalizeLanBaseUrl(overrideUrl || '') || resolveActiveLanBaseUrl();
  if (!base) return false;
  const res = await fetchJsonWithTimeout<{ ok: boolean }>(
    `${base}/api/lan/mark-synced`,
    { method: 'POST', body: JSON.stringify(payload) },
    3500
  );
  return Boolean(res?.ok);
}

export function subscribeLanEvents(
  baseUrl: string,
  onEvent: (eventType: string, payload: unknown) => void,
  onConnectionChange?: (connected: boolean) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined' || !baseUrl) {
    return () => {};
  }
  const cleanBase = normalizeLanBaseUrl(baseUrl);
  let es: EventSource | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const eventNames = [
    'connected',
    'state_synced',
    'order_created',
    'order_updated',
    'order_deleted',
    'expense_saved',
    'expense_deleted',
    'custody_saved',
    'custody_deleted',
    'menu_updated',
    'inventory_updated',
    'settings_updated',
    'deals_updated',
    'shifts_updated',
    'review_created',
  ];

  const connect = () => {
    if (closed) return;
    try {
      es = new EventSource(`${cleanBase}/api/lan/events`);
      es.onopen = () => {
        onConnectionChange?.(true);
      };
      es.onerror = () => {
        onConnectionChange?.(false);
        es?.close();
        es = null;
        if (!closed && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 4000);
        }
      };
      for (const name of eventNames) {
        es.addEventListener(name, (ev) => {
          try {
            const parsed = JSON.parse((ev as MessageEvent).data || '{}') as { payload?: unknown };
            onEvent(name, parsed.payload ?? parsed);
          } catch {
            onEvent(name, null);
          }
        });
      }
    } catch {
      onConnectionChange?.(false);
    }
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    es?.close();
  };
}
