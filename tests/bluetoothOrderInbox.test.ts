import test from 'node:test';
import assert from 'node:assert/strict';
import type { CafeOrder } from '../src/types/cafe';
import { encodeBluetoothOrder } from '../src/utils/bluetoothOrderProtocol';
import { receiveBluetoothOrder } from '../src/utils/bluetoothOrderInbox';

const order = {
  id: 'ord_ble_once_1',
  orderNumber: 'FR-4567',
  tableNumber: 'Room 4',
  customerAlias: 'Guest',
  items: [{ itemId: 'latte', name: 'Latte', qty: 1, unitPrice: 85 }],
  currency: 'EGP',
  subtotal: 85,
  taxAmount: 0,
  serviceAmount: 0,
  totalAmount: 85,
  paymentMethod: 'cash',
  paymentStatus: 'pending_cash',
  paymentRef: 'CASH-ROOM',
  status: 'pending',
  language: 'en',
  notes: '',
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
} as unknown as CafeOrder;

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

test('saves a received order once and acknowledges repeated transfers as duplicates', async () => {
  const storage = memoryStorage();
  const saved: string[] = [];
  const persist = async (incoming: CafeOrder) => { saved.push(incoming.id); };
  const bytes = encodeBluetoothOrder(order);

  const first = await receiveBluetoothOrder(bytes, storage, persist);
  const second = await receiveBluetoothOrder(bytes, storage, persist);

  assert.equal(first.ok && first.status, 'saved');
  assert.equal(second.ok && second.status, 'duplicate');
  assert.deepEqual(saved, [order.id]);
});

test('does not mark an order as processed when persistence fails, allowing retry', async () => {
  const storage = memoryStorage();
  const bytes = encodeBluetoothOrder(order);
  const failed = await receiveBluetoothOrder(bytes, storage, async () => { throw new Error('offline'); });
  const retried = await receiveBluetoothOrder(bytes, storage, async () => undefined);

  assert.equal(failed.ok, false);
  assert.equal(failed.status, 'save_failed');
  assert.equal(retried.ok && retried.status, 'saved');
});
