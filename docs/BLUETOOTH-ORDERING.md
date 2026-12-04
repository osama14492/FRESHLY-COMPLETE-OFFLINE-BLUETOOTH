# FRESHLY Bluetooth customer ordering — implementation notes

## Current baseline

- The existing customer checkout is implemented in `src/components/CustomerMenuView.tsx` and calls `handlePlaceOrder` in `src/App.tsx`.
- Orders are already persisted through Firestore and the existing local offline queue (`src/utils/offlineQueue.ts`).
- The existing LAN hub in `server.ts` and `src/utils/lanSync.ts` requires an IP network. It is not Bluetooth.
- The existing ESC/POS Bluetooth code is for printers and must not be reused as customer-order transport.

## BLE design

1. The cashier phone runs the native BLE peripheral/GATT server and advertises a FRESHLY service.
2. Each customer phone runs a native BLE central/client, discovers the cashier service, and writes one versioned order envelope.
3. The cashier validates the complete reassembled envelope, acknowledges the transfer, and enqueues the order using its original order ID as the idempotency key.
4. The cashier UI then receives the new order through the same state/update path used by other locally received orders.
5. When internet returns, the existing offline queue syncs the order to Firestore. Bluetooth transport must never overwrite or reset Firebase data.

## Reliability requirements before release

- Native transfer must fragment according to the negotiated MTU and reassemble with strict length limits.
- Require an application-level ACK only after the cashier has durably accepted the order.
- Retry with the same order ID; duplicate IDs must be acknowledged without creating duplicate orders.
- Use bounded retries, transfer timeouts, and per-device connection limits.
- Pairing/trust and cashier authorization must be designed before accepting arbitrary nearby devices.
- Do not promise five simultaneous clients until tested on the target Android models and iPhones.
- BLE is not a replacement for power: the cashier phone still needs battery.

## Platform constraints

- A browser QR page cannot silently install a customer app.
- Android customer ordering needs a native BLE central client. A cashier native GATT server is also required.
- iPhone support needs a native CoreBluetooth implementation and an installed customer app; Safari Web Bluetooth is not a supported substitute.
- The repository currently builds Android through GitHub Actions and generates the Capacitor Android project during CI. Native plugin integration must therefore be added to the build workflow as well as the web TypeScript layer.

## Protocol foundation

`src/utils/bluetoothOrderProtocol.ts` defines the versioned JSON envelope and validates the order after native BLE reassembly. It is transport-neutral; it does not itself access Bluetooth hardware or claim that Bluetooth transfer is active.
