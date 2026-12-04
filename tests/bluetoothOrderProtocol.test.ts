import test from 'node:test';
import assert from 'node:assert/strict';
import type { CafeOrder } from '../src/types/cafe';
import {
  decodeBluetoothOrder,
  encodeBluetoothOrder,
  FRESHLY_BLE_MAX_ORDER_BYTES,
} from '../src/utils/bluetoothOrderProtocol';

const sampleOrder = {
  id: 'ord_test_123',
  orderNumber: 'FR-1234',
  tableNumber: 'Room 12',
  customerAlias: 'Guest',
  items: [{ itemId: 'coffee-1', name: 'Latte', qty: 2, unitPrice: 85, notes: 'Oat milk' }],
  currency: 'EGP',
  subtotal: 170,
  taxAmount: 0,
  serviceAmount: 0,
  totalAmount: 170,
  paymentMethod: 'cash',
  paymentStatus: 'pending_cash',
  paymentRef: 'CASH-ROOM',
  status: 'pending',
  language: 'en',
  notes: 'No sugar',
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:00:00.000Z',
} as unknown as CafeOrder;

test('encodes and decodes a valid order without changing its id or line items', () => {
  const bytes = encodeBluetoothOrder(sampleOrder);
  const decoded = decodeBluetoothOrder(bytes);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.envelope.transferId, sampleOrder.id);
  assert.deepEqual(decoded.envelope.order.items, sampleOrder.items);
  assert.equal(decoded.envelope.order.totalAmount, sampleOrder.totalAmount);
});

test('rejects malformed JSON', () => {
  const decoded = decodeBluetoothOrder(new TextEncoder().encode('{not-json'));
  assert.deepEqual(decoded, { ok: false, reason: 'invalid_json' });
});

test('rejects an unsupported protocol version', () => {
  const payload = {
    type: 'freshly.order',
    protocolVersion: 999,
    transferId: sampleOrder.id,
    sentAt: new Date().toISOString(),
    order: sampleOrder,
  };
  const decoded = decodeBluetoothOrder(new TextEncoder().encode(JSON.stringify(payload)));
  assert.deepEqual(decoded, { ok: false, reason: 'unsupported_version' });
});

test('rejects payloads above the 64 KB transport limit', () => {
  const decoded = decodeBluetoothOrder(new Uint8Array(FRESHLY_BLE_MAX_ORDER_BYTES + 1));
  assert.deepEqual(decoded, { ok: false, reason: 'payload_too_large' });
});

test('rejects transfer IDs that do not match the order ID', () => {
  const payload = {
    type: 'freshly.order',
    protocolVersion: 1,
    transferId: 'different-id',
    sentAt: new Date().toISOString(),
    order: sampleOrder,
  };
  const decoded = decodeBluetoothOrder(new TextEncoder().encode(JSON.stringify(payload)));
  assert.deepEqual(decoded, { ok: false, reason: 'invalid_envelope' });
});
