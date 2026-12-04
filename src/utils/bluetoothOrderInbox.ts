import type { CafeOrder } from '../types/cafe';
import { decodeBluetoothOrder } from './bluetoothOrderProtocol';

const PROCESSED_KEY = 'freshly.bluetooth.processed-order-ids';
const MAX_REMEMBERED_IDS = 5000;

export interface BluetoothOrderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type BluetoothReceiveResult =
  | { ok: true; status: 'saved'; order: CafeOrder }
  | { ok: true; status: 'duplicate'; orderId: string }
  | { ok: false; status: 'invalid'; reason: string }
  | { ok: false; status: 'save_failed'; orderId: string; error: unknown };

/**
 * Validates an order received from a native BLE transport and persists it once.
 * The ID is recorded only after persistOrder resolves, so a failed save can retry.
 * The caller must persist through the app's existing order/offline-queue path.
 */
export async function receiveBluetoothOrder(
  bytes: Uint8Array,
  storage: BluetoothOrderStorage,
  persistOrder: (order: CafeOrder) => Promise<void>,
): Promise<BluetoothReceiveResult> {
  const decoded = decodeBluetoothOrder(bytes);
  if (!decoded.ok) return { ok: false, status: 'invalid', reason: decoded.reason };

  const order = decoded.envelope.order;
  let processed: string[];
  try {
    const raw = storage.getItem(PROCESSED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    processed = Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string').slice(-MAX_REMEMBERED_IDS)
      : [];
  } catch {
    processed = [];
  }

  if (processed.includes(order.id)) {
    return { ok: true, status: 'duplicate', orderId: order.id };
  }

  try {
    await persistOrder(order);
  } catch (error) {
    return { ok: false, status: 'save_failed', orderId: order.id, error };
  }

  const next = [...processed.filter((id) => id !== order.id), order.id].slice(-MAX_REMEMBERED_IDS);
  try {
    storage.setItem(PROCESSED_KEY, JSON.stringify(next));
  } catch {
    // Persistence succeeded; report success. The caller's durable store should
    // still enforce uniqueness by order.id if local storage is unavailable.
  }
  return { ok: true, status: 'saved', order };
}
