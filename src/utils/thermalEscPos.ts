import { CafeOrder, CafeSettings } from '../types/cafe';
import { getAllCurrencyEquivalents } from './currency';

const ESC = 0x1b;
const GS = 0x1d;

function encodeAsciiLine(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Basic printable ASCII fallback for universal ESC/POS thermal receipt printers
    bytes.push(code >= 32 && code <= 126 ? code : 0x3f);
  }
  bytes.push(0x0a);
  return bytes;
}

function padTwoCol(left: string, right: string, width: number): string {
  const cleanLeft = left.slice(0, Math.max(8, width - right.length - 1));
  const spaces = Math.max(1, width - cleanLeft.length - right.length);
  return `${cleanLeft}${' '.repeat(spaces)}${right}`;
}

export function buildEscPosReceiptBytes(order: CafeOrder, settings: CafeSettings): Uint8Array {
  const cols = settings.thermalWidth === '58mm' ? 32 : 48;
  const sep = '-'.repeat(cols);
  const eq = getAllCurrencyEquivalents(order.totalAmount, order.currency, settings);

  const bytes: number[] = [];
  // Initialize printer
  bytes.push(ESC, 0x40);
  // Center align + Bold Header
  bytes.push(ESC, 0x61, 0x01);
  bytes.push(ESC, 0x45, 0x01);
  bytes.push(GS, 0x21, 0x11);
  bytes.push(...encodeAsciiLine(settings.cafeName || 'FRESHLY · Premier Beveridge Co'));
  bytes.push(GS, 0x21, 0x00);
  bytes.push(ESC, 0x45, 0x00);
  if (settings.tagline) {
    bytes.push(...encodeAsciiLine(settings.tagline));
  }
  bytes.push(...encodeAsciiLine(`#${order.orderNumber} | Room ${order.tableNumber}`));
  bytes.push(...encodeAsciiLine(`${order.paymentMethod.toUpperCase()} (${order.paymentStatus})`));
  bytes.push(ESC, 0x61, 0x00); // Left align
  bytes.push(...encodeAsciiLine(sep));

  for (const item of order.items) {
    const lineLeft = `${item.qty}x ${item.name}`;
    const lineRight = `${(item.unitPrice * item.qty).toFixed(2)} ${order.currency}`;
    bytes.push(...encodeAsciiLine(padTwoCol(lineLeft, lineRight, cols)));
  }

  bytes.push(...encodeAsciiLine(sep));
  bytes.push(
    ...encodeAsciiLine(padTwoCol('Subtotal', `${order.subtotal.toFixed(2)} ${order.currency}`, cols))
  );
  bytes.push(
    ...encodeAsciiLine(padTwoCol(`Tax (${settings.taxPercent}%)`, `${order.taxAmount.toFixed(2)} ${order.currency}`, cols))
  );
  bytes.push(
    ...encodeAsciiLine(
      padTwoCol(`Service (${settings.serviceFeePercent}%)`, `${order.serviceAmount.toFixed(2)} ${order.currency}`, cols)
    )
  );
  bytes.push(ESC, 0x45, 0x01);
  bytes.push(
    ...encodeAsciiLine(padTwoCol('TOTAL', `${order.totalAmount.toFixed(2)} ${order.currency}`, cols))
  );
  bytes.push(ESC, 0x45, 0x00);
  bytes.push(...encodeAsciiLine(sep));
  bytes.push(...encodeAsciiLine(`EGP ${eq.EGP} | EUR ${eq.EUR.toFixed(2)} | USD ${eq.USD.toFixed(2)}`));
  if (order.notes) {
    bytes.push(...encodeAsciiLine(`Notes: ${order.notes}`));
  }
  bytes.push(ESC, 0x61, 0x01);
  bytes.push(...encodeAsciiLine(settings.receiptFooter || 'Thank you!'));
  bytes.push(0x0a, 0x0a, 0x0a);
  // Partial paper cut
  bytes.push(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

interface BluetoothNavigator extends Navigator {
  bluetooth?: {
    requestDevice: (opts: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<{
      gatt?: {
        connect: () => Promise<{
          getPrimaryServices: () => Promise<
            Array<{
              getCharacteristics: () => Promise<
                Array<{
                  properties: { write?: boolean; writeWithoutResponse?: boolean };
                  writeValue: (val: BufferSource) => Promise<void>;
                }>
              >;
            }>
          >;
        }>;
      };
    }>;
  };
  serial?: {
    requestPort: () => Promise<{
      open: (opts: { baudRate: number }) => Promise<void>;
      writable?: WritableStream<Uint8Array>;
      close: () => Promise<void>;
    }>;
  };
}

export async function printEscPosBluetooth(
  order: CafeOrder,
  settings: CafeSettings
): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as BluetoothNavigator;
  if (!nav.bluetooth) {
    return {
      ok: false,
      message: 'Web Bluetooth is not available in this browser; use Chrome on Android/Desktop or Thermal Print.',
    };
  }
  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [
        '000018f0-0000-1000-8000-00805f9b34fb',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
      ],
    });
    const server = await device.gatt?.connect();
    if (!server) {
      return { ok: false, message: 'Could not connect to Bluetooth GATT printer.' };
    }
    const services = await server.getPrimaryServices();
    const data = buildEscPosReceiptBytes(order, settings);
    for (const svc of services) {
      const chars = await svc.getCharacteristics();
      const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writable) {
        const chunkSize = 180;
        for (let i = 0; i < data.length; i += chunkSize) {
          await writable.writeValue(data.slice(i, i + chunkSize));
        }
        return { ok: true, message: 'Printed via Bluetooth ESC/POS' };
      }
    }
    return { ok: false, message: 'No writable print characteristic found on Bluetooth device.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Bluetooth print cancelled.',
    };
  }
}

export async function printEscPosUsbSerial(
  order: CafeOrder,
  settings: CafeSettings
): Promise<{ ok: boolean; message: string }> {
  const nav = navigator as BluetoothNavigator;
  if (!nav.serial) {
    return {
      ok: false,
      message: 'Web Serial USB is not available in this browser; use Chrome/Edge or Thermal Print.',
    };
  }
  try {
    const port = await nav.serial.requestPort();
    await port.open({ baudRate: 9600 });
    const writer = port.writable?.getWriter();
    if (!writer) {
      await port.close();
      return { ok: false, message: 'USB Serial port is not writable.' };
    }
    const data = buildEscPosReceiptBytes(order, settings);
    await writer.write(data);
    writer.releaseLock();
    await port.close();
    return { ok: true, message: 'Printed via USB Serial ESC/POS' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'USB print cancelled.',
    };
  }
}
