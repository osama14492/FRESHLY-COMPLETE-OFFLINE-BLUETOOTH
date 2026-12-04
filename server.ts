import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DB_FILE = path.resolve(__dirname, '.local-lan-db.json');

interface LanRecordBase {
  id: string;
  cloudSynced?: boolean;
  updatedAt?: string;
  createdAt?: string;
  [key: string]: unknown;
}

interface LanDatabase {
  version: number;
  updatedAt: string;
  settings: Record<string, unknown> | null;
  categories: LanRecordBase[];
  items: LanRecordBase[];
  deals: LanRecordBase[];
  reviews: LanRecordBase[];
  inventory: LanRecordBase[];
  orders: LanRecordBase[];
  expenses: LanRecordBase[];
  custodyRecords: LanRecordBase[];
  shifts: LanRecordBase[];
  auditLogs: LanRecordBase[];
  staffMembers: LanRecordBase[];
  staffInvites: LanRecordBase[];
  deletedOrderIds: string[];
  deletedExpenseIds: string[];
  deletedCustodyIds: string[];
  deletedMenuItemIds: string[];
  deletedInventoryIds: string[];
}

function createEmptyDb(): LanDatabase {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    settings: null,
    categories: [],
    items: [],
    deals: [],
    reviews: [],
    inventory: [],
    orders: [],
    expenses: [],
    custodyRecords: [],
    shifts: [],
    auditLogs: [],
    staffMembers: [],
    staffInvites: [],
    deletedOrderIds: [],
    deletedExpenseIds: [],
    deletedCustodyIds: [],
    deletedMenuItemIds: [],
    deletedInventoryIds: [],
  };
}

function loadDb(): LanDatabase {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LanDatabase>;
      return { ...createEmptyDb(), ...parsed };
    }
  } catch (err) {
    console.warn('Could not read .local-lan-db.json, initializing fresh LAN store:', err);
  }
  return createEmptyDb();
}

let db: LanDatabase = loadDb();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(): void {
  db.updatedAt = new Date().toISOString();
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to persist LAN database:', err);
    }
  }, 120);
}

// Connected SSE clients for instant LAN real-time updates (Cashier, Kitchen, Customer Tracker)
const sseClients = new Set<Response>();

function broadcastLanEvent(eventType: string, payload: unknown): void {
  const data = JSON.stringify({ type: eventType, payload, timestamp: new Date().toISOString() });
  for (const res of sseClients) {
    try {
      res.write(`event: ${eventType}\n`);
      res.write(`data: ${data}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getLanUrls(): Array<{ interfaceName: string; ip: string; url: string }> {
  const results: Array<{ interfaceName: string; ip: string; url: string }> = [];
  try {
    const nets = os.networkInterfaces();
    for (const [iface, addrs] of Object.entries(nets)) {
      if (!addrs) continue;
      for (const addr of addrs) {
        if (addr.family === 'IPv4' && !addr.internal) {
          results.push({
            interfaceName: iface,
            ip: addr.address,
            url: `http://${addr.address}:${PORT}`,
          });
        }
      }
    }
  } catch {
    // Ignore interface lookup failures
  }
  return results;
}

function upsertRecord(list: LanRecordBase[], record: LanRecordBase, prepend = true): LanRecordBase[] {
  const idx = list.findIndex((r) => r.id === record.id);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = { ...next[idx], ...record };
    return next;
  }
  return prepend ? [record, ...list] : [...list, record];
}

function mergeArrayPreserveUnsynced(
  existing: LanRecordBase[],
  incoming: LanRecordBase[],
  deletedIds: string[],
  prependNew = true
): LanRecordBase[] {
  const deletedSet = new Set(deletedIds);
  const byId = new Map<string, LanRecordBase>();

  for (const item of incoming) {
    if (!item?.id || deletedSet.has(item.id)) continue;
    byId.set(item.id, { ...item, cloudSynced: true });
  }

  for (const item of existing) {
    if (!item?.id || deletedSet.has(item.id)) continue;
    const cloudVersion = byId.get(item.id);
    if (!cloudVersion) {
      // Keep locally created/unsynced LAN items so offline/LAN entries are never wiped!
      if (item.cloudSynced === false) {
        byId.set(item.id, item);
      }
    } else if (item.cloudSynced === false) {
      // Prefer newer unsynced local edit until Cashier marks it synced
      const localTs = Date.parse(String(item.updatedAt || item.createdAt || '')) || 0;
      const cloudTs = Date.parse(String(cloudVersion.updatedAt || cloudVersion.createdAt || '')) || 0;
      if (localTs >= cloudTs) {
        byId.set(item.id, item);
      }
    }
  }

  const values = Array.from(byId.values());
  if (prependNew) {
    values.sort((a, b) => {
      const ta = Date.parse(String(a.createdAt || a.date || a.updatedAt || '')) || 0;
      const tb = Date.parse(String(b.createdAt || b.date || b.updatedAt || '')) || 0;
      return tb - ta;
    });
  }
  return values;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Permissive CORS + Private Network Access headers so Android APK & LAN devices connect cleanly
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Freshly-Client');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health & LAN Discovery Info
  app.get('/api/lan/info', (req: Request, res: Response) => {
    const urls = getLanUrls();
    const hostHeader = req.headers.host || `localhost:${PORT}`;
    const protocol = req.protocol || 'http';
    res.json({
      ok: true,
      service: 'FRESHLY-LAN-HUB',
      port: PORT,
      requestOrigin: `${protocol}://${hostHeader}`,
      lanUrls: urls,
      primaryLanUrl: urls[0]?.url || `${protocol}://${hostHeader}`,
      updatedAt: db.updatedAt,
      counts: {
        orders: db.orders.length,
        items: db.items.length,
        categories: db.categories.length,
        expenses: db.expenses.length,
        custody: db.custodyRecords.length,
        unsyncedOrders: db.orders.filter((o) => o.cloudSynced === false).length,
        unsyncedExpenses: db.expenses.filter((e) => e.cloudSynced === false).length,
        unsyncedCustody: db.custodyRecords.filter((c) => c.cloudSynced === false).length,
      },
      sseClients: sseClients.size,
    });
  });

  // Full LAN State Snapshot
  app.get('/api/lan/state', (_req: Request, res: Response) => {
    res.json({ ok: true, data: db });
  });

  // Real-time SSE Stream for LAN devices
  app.get('/api/lan/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        ok: true,
        updatedAt: db.updatedAt,
        counts: { orders: db.orders.length, items: db.items.length },
      })}\n\n`
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Push Cloud Snapshot into LAN Hub (never deletes unsynced LAN records!)
  app.post('/api/lan/bootstrap', (req: Request, res: Response) => {
    const body = (req.body || {}) as Partial<LanDatabase>;
    if (body.settings) {
      db.settings = body.settings;
    }
    if (Array.isArray(body.categories) && body.categories.length > 0) {
      db.categories = body.categories.map((c) => ({ ...c, cloudSynced: true }));
    }
    if (Array.isArray(body.items) && body.items.length > 0) {
      db.items = mergeArrayPreserveUnsynced(db.items, body.items, db.deletedMenuItemIds, false);
    }
    if (Array.isArray(body.deals)) {
      db.deals = mergeArrayPreserveUnsynced(db.deals, body.deals, [], false);
    }
    if (Array.isArray(body.reviews)) {
      db.reviews = mergeArrayPreserveUnsynced(db.reviews, body.reviews, [], true);
    }
    if (Array.isArray(body.inventory) && body.inventory.length > 0) {
      db.inventory = mergeArrayPreserveUnsynced(db.inventory, body.inventory, db.deletedInventoryIds, false);
    }
    if (Array.isArray(body.orders)) {
      db.orders = mergeArrayPreserveUnsynced(db.orders, body.orders, db.deletedOrderIds, true);
    }
    if (Array.isArray(body.expenses)) {
      db.expenses = mergeArrayPreserveUnsynced(db.expenses, body.expenses, db.deletedExpenseIds, true);
    }
    if (Array.isArray(body.custodyRecords)) {
      db.custodyRecords = mergeArrayPreserveUnsynced(
        db.custodyRecords,
        body.custodyRecords,
        db.deletedCustodyIds,
        true
      );
    }
    if (Array.isArray(body.shifts)) {
      db.shifts = mergeArrayPreserveUnsynced(db.shifts, body.shifts, [], true);
    }
    if (Array.isArray(body.staffMembers) && body.staffMembers.length > 0) {
      db.staffMembers = body.staffMembers;
    }
    if (Array.isArray(body.staffInvites)) {
      db.staffInvites = body.staffInvites;
    }
    schedulePersist();
    broadcastLanEvent('state_synced', { updatedAt: db.updatedAt });
    res.json({ ok: true, updatedAt: db.updatedAt });
  });

  // Mark LAN records as synced to Cloud Firestore
  app.post('/api/lan/mark-synced', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      orderIds?: string[];
      expenseIds?: string[];
      custodyIds?: string[];
      shiftIds?: string[];
      itemIds?: string[];
      inventoryIds?: string[];
      deletedOrderIds?: string[];
      deletedExpenseIds?: string[];
      deletedCustodyIds?: string[];
    };

    const markList = (list: LanRecordBase[], ids?: string[]) => {
      if (!ids?.length) return list;
      const set = new Set(ids);
      return list.map((r) => (set.has(r.id) ? { ...r, cloudSynced: true } : r));
    };

    db.orders = markList(db.orders, body.orderIds);
    db.expenses = markList(db.expenses, body.expenseIds);
    db.custodyRecords = markList(db.custodyRecords, body.custodyIds);
    db.shifts = markList(db.shifts, body.shiftIds);
    db.items = markList(db.items, body.itemIds);
    db.inventory = markList(db.inventory, body.inventoryIds);

    if (body.deletedOrderIds?.length) {
      const delSet = new Set(body.deletedOrderIds);
      db.deletedOrderIds = db.deletedOrderIds.filter((id) => !delSet.has(id));
    }
    if (body.deletedExpenseIds?.length) {
      const delSet = new Set(body.deletedExpenseIds);
      db.deletedExpenseIds = db.deletedExpenseIds.filter((id) => !delSet.has(id));
    }
    if (body.deletedCustodyIds?.length) {
      const delSet = new Set(body.deletedCustodyIds);
      db.deletedCustodyIds = db.deletedCustodyIds.filter((id) => !delSet.has(id));
    }

    schedulePersist();
    res.json({ ok: true, updatedAt: db.updatedAt });
  });

  // Customer & POS Orders over LAN
  app.post('/api/lan/orders', (req: Request, res: Response) => {
    const order = (req.body || {}) as LanRecordBase;
    if (!order || typeof order.id !== 'string' || !order.id.trim()) {
      res.status(400).json({ ok: false, error: 'Missing order.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...order,
      createdAt: String(order.createdAt || new Date().toISOString()),
      updatedAt: new Date().toISOString(),
      cloudSynced: order.cloudSynced === true,
    };
    db.orders = upsertRecord(db.orders, normalized, true);
    schedulePersist();
    broadcastLanEvent('order_created', normalized);
    res.json({ ok: true, order: normalized });
  });

  app.get('/api/lan/orders/:idOrNumber', (req: Request, res: Response) => {
    const needle = decodeURIComponent(req.params.idOrNumber || '').trim().replace(/^#/, '').toUpperCase();
    const found = db.orders.find(
      (o) =>
        String(o.id || '').toUpperCase() === needle ||
        String(o.orderNumber || '').toUpperCase() === needle
    );
    if (!found) {
      res.status(404).json({ ok: false, error: 'Order not found on LAN hub' });
      return;
    }
    res.json({ ok: true, order: found });
  });

  app.patch('/api/lan/orders/:id', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '').trim();
    const existing = db.orders.find((o) => o.id === id);
    const patch = (req.body || {}) as LanRecordBase;
    const updated: LanRecordBase = {
      ...(existing || {}),
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
      cloudSynced: patch.cloudSynced === true,
    };
    db.orders = upsertRecord(db.orders, updated, !existing);
    schedulePersist();
    broadcastLanEvent('order_updated', updated);
    res.json({ ok: true, order: updated });
  });

  app.delete('/api/lan/orders/:id', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '').trim();
    db.orders = db.orders.filter((o) => o.id !== id);
    if (!db.deletedOrderIds.includes(id)) db.deletedOrderIds.push(id);
    schedulePersist();
    broadcastLanEvent('order_deleted', { id });
    res.json({ ok: true });
  });

  // Reviews over LAN
  app.post('/api/lan/reviews', (req: Request, res: Response) => {
    const review = (req.body || {}) as LanRecordBase;
    if (!review?.id) {
      res.status(400).json({ ok: false, error: 'Missing review.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...review,
      createdAt: String(review.createdAt || new Date().toISOString()),
      cloudSynced: review.cloudSynced === true,
    };
    db.reviews = upsertRecord(db.reviews, normalized, true);
    schedulePersist();
    broadcastLanEvent('review_created', normalized);
    res.json({ ok: true, review: normalized });
  });

  // Expenses over LAN
  app.post('/api/lan/expenses', (req: Request, res: Response) => {
    const expense = (req.body || {}) as LanRecordBase;
    if (!expense?.id) {
      res.status(400).json({ ok: false, error: 'Missing expense.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...expense,
      updatedAt: new Date().toISOString(),
      cloudSynced: expense.cloudSynced === true,
    };
    db.expenses = upsertRecord(db.expenses, normalized, true);
    schedulePersist();
    broadcastLanEvent('expense_saved', normalized);
    res.json({ ok: true, expense: normalized });
  });

  app.delete('/api/lan/expenses/:id', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '').trim();
    db.expenses = db.expenses.filter((e) => e.id !== id);
    if (!db.deletedExpenseIds.includes(id)) db.deletedExpenseIds.push(id);
    schedulePersist();
    broadcastLanEvent('expense_deleted', { id });
    res.json({ ok: true });
  });

  // Custody over LAN
  app.post('/api/lan/custody', (req: Request, res: Response) => {
    const custody = (req.body || {}) as LanRecordBase;
    if (!custody?.id) {
      res.status(400).json({ ok: false, error: 'Missing custody.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...custody,
      updatedAt: new Date().toISOString(),
      cloudSynced: custody.cloudSynced === true,
    };
    db.custodyRecords = upsertRecord(db.custodyRecords, normalized, true);
    schedulePersist();
    broadcastLanEvent('custody_saved', normalized);
    res.json({ ok: true, custody: normalized });
  });

  app.delete('/api/lan/custody/:id', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '').trim();
    db.custodyRecords = db.custodyRecords.filter((c) => c.id !== id);
    if (!db.deletedCustodyIds.includes(id)) db.deletedCustodyIds.push(id);
    schedulePersist();
    broadcastLanEvent('custody_deleted', { id });
    res.json({ ok: true });
  });

  // Menu, Inventory, Settings, Deals & Shifts over LAN
  app.post('/api/lan/menu-items', (req: Request, res: Response) => {
    const item = (req.body || {}) as LanRecordBase;
    if (!item?.id) {
      res.status(400).json({ ok: false, error: 'Missing item.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...item,
      updatedAt: new Date().toISOString(),
      cloudSynced: item.cloudSynced === true,
    };
    db.items = upsertRecord(db.items, normalized, false);
    schedulePersist();
    broadcastLanEvent('menu_updated', normalized);
    res.json({ ok: true, item: normalized });
  });

  app.delete('/api/lan/menu-items/:id', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '').trim();
    db.items = db.items.filter((i) => i.id !== id);
    if (!db.deletedMenuItemIds.includes(id)) db.deletedMenuItemIds.push(id);
    schedulePersist();
    broadcastLanEvent('menu_updated', { deletedId: id });
    res.json({ ok: true });
  });

  app.post('/api/lan/menu-categories', (req: Request, res: Response) => {
    const cat = (req.body || {}) as LanRecordBase;
    if (!cat?.id) {
      res.status(400).json({ ok: false, error: 'Missing category.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...cat,
      updatedAt: new Date().toISOString(),
      cloudSynced: cat.cloudSynced === true,
    };
    db.categories = upsertRecord(db.categories, normalized, false);
    schedulePersist();
    broadcastLanEvent('menu_updated', normalized);
    res.json({ ok: true, category: normalized });
  });

  app.post('/api/lan/inventory', (req: Request, res: Response) => {
    const inv = (req.body || {}) as LanRecordBase;
    if (!inv?.id) {
      res.status(400).json({ ok: false, error: 'Missing inventory.id' });
      return;
    }
    const normalized: LanRecordBase = {
      ...inv,
      updatedAt: new Date().toISOString(),
      cloudSynced: inv.cloudSynced === true,
    };
    db.inventory = upsertRecord(db.inventory, normalized, false);
    schedulePersist();
    broadcastLanEvent('inventory_updated', normalized);
    res.json({ ok: true, inventory: normalized });
  });

  app.delete('/api/lan/inventory/:id', (req: Request, res: Response) => {
    const id = decodeURIComponent(req.params.id || '').trim();
    db.inventory = db.inventory.filter((i) => i.id !== id);
    if (!db.deletedInventoryIds.includes(id)) db.deletedInventoryIds.push(id);
    schedulePersist();
    broadcastLanEvent('inventory_updated', { deletedId: id });
    res.json({ ok: true });
  });

  app.post('/api/lan/settings', (req: Request, res: Response) => {
    const next = (req.body || {}) as Record<string, unknown>;
    db.settings = { ...next, updatedAt: new Date().toISOString(), cloudSynced: next.cloudSynced === true };
    schedulePersist();
    broadcastLanEvent('settings_updated', db.settings);
    res.json({ ok: true, settings: db.settings });
  });

  app.post('/api/lan/deals', (req: Request, res: Response) => {
    const deal = (req.body || {}) as LanRecordBase;
    if (!deal?.id) {
      res.status(400).json({ ok: false, error: 'Missing deal.id' });
      return;
    }
    const normalized: LanRecordBase = { ...deal, updatedAt: new Date().toISOString(), cloudSynced: deal.cloudSynced === true };
    db.deals = upsertRecord(db.deals, normalized, true);
    schedulePersist();
    broadcastLanEvent('deals_updated', normalized);
    res.json({ ok: true, deal: normalized });
  });

  app.post('/api/lan/shifts', (req: Request, res: Response) => {
    const shift = (req.body || {}) as LanRecordBase;
    if (!shift?.id) {
      res.status(400).json({ ok: false, error: 'Missing shift.id' });
      return;
    }
    const normalized: LanRecordBase = { ...shift, updatedAt: new Date().toISOString(), cloudSynced: shift.cloudSynced === true };
    db.shifts = upsertRecord(db.shifts, normalized, true);
    schedulePersist();
    broadcastLanEvent('shifts_updated', normalized);
    res.json({ ok: true, shift: normalized });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  server.listen(PORT, '0.0.0.0', () => {
    const urls = getLanUrls();
    console.log(`FRESHLY Server running at http://localhost:${PORT} (${IS_PROD ? 'production' : 'development'})`);
    if (urls.length > 0) {
      console.log(`LAN Access URL(s): ${urls.map((u) => u.url).join(', ')}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start FRESHLY server:', err);
  process.exit(1);
});
