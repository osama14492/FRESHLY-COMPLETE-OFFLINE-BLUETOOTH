import type { CafeOrder } from '../types/cafe';

/**
 * Versioned, transport-neutral envelope for customer orders sent over BLE.
 * Native Android/iOS code is responsible for BLE advertising, GATT transfer,
 * fragmentation/reassembly, acknowledgements and retry. This module only
 * validates and serializes the application payload.
 */
export const FRESHLY_BLE_PROTOCOL_VERSION = 1;
export const FRESHLY_BLE_ORDER_TYPE = 'freshly.order' as const;
export const FRESHLY_BLE_MAX_ORDER_BYTES = 64 * 1024;

export interface BluetoothOrderEnvelope {
  type: typeof FRESHLY_BLE_ORDER_TYPE;
  protocolVersion: typeof FRESHLY_BLE_PROTOCOL_VERSION;
  transferId: string;
  sentAt: string;
  order: CafeOrder;
}

export type BluetoothEnvelopeResult =
  | { ok: true; envelope: BluetoothOrderEnvelope }
  | { ok: false; reason: 'invalid_json' | 'invalid_envelope' | 'unsupported_version' | 'payload_too_large' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidOrder(value: unknown): value is CafeOrder {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || value.id.length < 3 || value.id.length > 128) return false;
  if (typeof value.orderNumber !== 'string' || value.orderNumber.length > 32) return false;
  if (typeof value.tableNumber !== 'string' || value.tableNumber.length > 24) return false;
  if (typeof value.customerAlias !== 'string' || value.customerAlias.length > 60) return false;
  if (!Array.isArray(value.items) || value.items.length < 1 || value.items.length > 30) return false;
  for (const item of value.items) {
    if (!isRecord(item)) return false;
    if (typeof item.itemId !== 'string' || item.itemId.length > 64) return false;
    if (typeof item.name !== 'string' || item.name.length > 100) return false;
    if (!Number.isInteger(item.qty) || Number(item.qty) < 1 || Number(item.qty) > 99) return false;
    if (!Number.isFinite(item.unitPrice) || Number(item.unitPrice) < 0) return false;
    if (item.notes !== undefined && (typeof item.notes !== 'string' || item.notes.length > 120)) return false;
  }
  for (const key of ['subtotal', 'taxAmount', 'serviceAmount', 'totalAmount']) {
    if (!Number.isFinite(value[key]) || Number(value[key]) < 0) return false;
  }
  return (
    typeof value.currency === 'string' &&
    typeof value.paymentMethod === 'string' &&
    typeof value.paymentStatus === 'string' &&
    typeof value.paymentRef === 'string' &&
    typeof value.status === 'string' &&
    typeof value.language === 'string' &&
    typeof value.notes === 'string' &&
    value.notes.length <= 300
  );
}

/** Build a stable, versioned envelope. The order ID is also the idempotency key. */
export function createBluetoothOrderEnvelope(order: CafeOrder, sentAt = new Date().toISOString()): BluetoothOrderEnvelope {
  if (!isValidOrder(order)) throw new Error('Invalid FRESHLY order payload');
  return {
    type: FRESHLY_BLE_ORDER_TYPE,
    protocolVersion: FRESHLY_BLE_PROTOCOL_VERSION,
    transferId: order.id,
    sentAt,
    order,
  };
}

/** Serialize to UTF-8 bytes for the native BLE transport plugin. */
export function encodeBluetoothOrder(order: CafeOrder): Uint8Array {
  const json = JSON.stringify(createBluetoothOrderEnvelope(order));
  const bytes = new TextEncoder().encode(json);
  if (bytes.byteLength > FRESHLY_BLE_MAX_ORDER_BYTES) {
    throw new Error('FRESHLY Bluetooth order payload exceeds 64 KB');
  }
  return bytes;
}

/** Validate a fully reassembled UTF-8 payload received from the native BLE layer. */
export function decodeBluetoothOrder(bytes: Uint8Array): BluetoothEnvelopeResult {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > FRESHLY_BLE_MAX_ORDER_BYTES) {
    return { ok: false, reason: 'payload_too_large' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }

  if (!isRecord(parsed) || parsed.type !== FRESHLY_BLE_ORDER_TYPE) {
    return { ok: false, reason: 'invalid_envelope' };
  }
  if (parsed.protocolVersion !== FRESHLY_BLE_PROTOCOL_VERSION) {
    return { ok: false, reason: 'unsupported_version' };
  }
  if (
    typeof parsed.transferId !== 'string' ||
    typeof parsed.sentAt !== 'string' ||
    !isValidOrder(parsed.order) ||
    parsed.transferId !== parsed.order.id
  ) {
    return { ok: false, reason: 'invalid_envelope' };
  }

  return { ok: true, envelope: parsed as unknown as BluetoothOrderEnvelope };
}
