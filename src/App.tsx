import React, { Suspense, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  enqueueOfflineAction,
  getOfflineQueue,
  removeOfflineAction,
} from './utils/offlineQueue';
import { Clock, Globe, Home, Info, Lock, QrCode, ShoppingCart } from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutAdmin,
  testConnection,
} from './lib/firebase';
import {
  AuditLog,
  CafeOrder,
  CafeSettings,
  CartEntry,
  CloudBackup,
  Currency,
  CustodyRecord,
  ExclusiveDeal,
  ExpenseItem,
  InventoryItem,
  ItemReview,
  Language,
  MenuCategory,
  MenuItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShiftReport,
  StaffInvite,
  StaffMember,
  StaffPermissions,
  StaffRole,
  SupportTicket,
} from './types/cafe';
import { resolveEffectivePermissions } from './utils/permissions';
import {
  DEFAULT_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_DEALS,
  INITIAL_INVENTORY,
  INITIAL_MENU_ITEMS,
  INITIAL_REVIEWS,
} from './data/seedData';
import { LANGUAGE_META, TRANSLATIONS } from './i18n/translations';
import { CoastalLogo } from './components/CoastalLogo';
import { CustomerMenuView } from './components/CustomerMenuView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const AdminDashboardView = React.lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const SupportAndMobileView = React.lazy(() =>
  import('./components/SupportAndMobileView').then((m) => ({ default: m.SupportAndMobileView }))
);
const ThermalReceiptModal = React.lazy(() =>
  import('./components/ThermalReceiptModal').then((m) => ({ default: m.ThermalReceiptModal }))
);
import {
  playOrderAlertChime,
  requestBackgroundNotificationPermission,
  showBackgroundNotification,
} from './utils/audioAndAlerts';
import { getItemName } from './components/LocalizedHelper';

type AppRoute = 'menu' | 'tracker' | 'admin' | 'support';

function safeGetStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage denial inside restricted third-party iframes
  }
}

function safeNotificationsGranted(): boolean {
  try {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

export default function App() {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const initialTable = params.get('room') || params.get('table') || '';
  const initialTrackId = params.get('track') || safeGetStorage('bluewave_last_order_id');

  const [lang, setLang] = useState<Language>(() => {
    const saved = safeGetStorage('bluewave_lang');
    if (saved && ['ar', 'en', 'fr', 'de', 'ru'].includes(saved)) return saved as Language;
    return 'ar';
  });
  const [currency, setCurrency] = useState<Currency>(() => {
    const saved = safeGetStorage('bluewave_currency');
    if (saved && ['EGP', 'EUR', 'USD'].includes(saved)) return saved as Currency;
    return 'EGP';
  });

  const [route, setRoute] = useState<AppRoute>(params.get('track') ? 'tracker' : 'menu');
  const [tableNumber, setTableNumber] = useState<string>(initialTable);

  // Auth & Staff RBAC state
  const [user, setUser] = useState<User | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [staffPermissions, setStaffPermissions] = useState<StaffPermissions | null>(null);
  const [demoRole, setDemoRole] = useState<StaffRole>('owner');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => safeNotificationsGranted());

  const isStaff = staffRole !== null;
  const isOwnerOrManager = staffRole === 'owner' || staffRole === 'manager';
  const effectiveRole: StaffRole = staffRole ?? demoRole;

  // Domain State (seeded initially and synced live with Firestore)
  const [settings, setSettings] = useState<CafeSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<MenuCategory[]>(INITIAL_CATEGORIES);
  const [items, setItems] = useState<MenuItem[]>(INITIAL_MENU_ITEMS);
  const [reviews, setReviews] = useState<ItemReview[]>(INITIAL_REVIEWS);
  const [deals, setDeals] = useState<ExclusiveDeal[]>(INITIAL_DEALS);
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>(INITIAL_INVENTORY);
  const [backups, setBackups] = useState<CloudBackup[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [shifts, setShifts] = useState<ShiftReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [custodyRecords, setCustodyRecords] = useState<CustodyRecord[]>([]);

  const [activeOrderId, setActiveOrderId] = useState<string | null>(initialTrackId);
  const [activeOrder, setActiveOrder] = useState<CafeOrder | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<CafeOrder | null>(null);
  const [externalEditingOrder, setExternalEditingOrder] = useState<CafeOrder | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [openCartSignal, setOpenCartSignal] = useState(0);
  const [openQrSignal, setOpenQrSignal] = useState(0);
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [closeModalSignal, setCloseModalSignal] = useState(0);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getOfflineQueue().length);

  const seenOrderIdsRef = useRef<Set<string>>(new Set());
  const initialOrdersLoadedRef = useRef<boolean>(false);
  const lastTrackedStatusRef = useRef<string | null>(null);
  const routeHistoryRef = useRef<AppRoute[]>([params.get('track') ? 'tracker' : 'menu']);
  const latestNavStateRef = useRef<{
    route: AppRoute;
    hasReceipt: boolean;
    hasMenuModal: boolean;
  }>({
    route: params.get('track') ? 'tracker' : 'menu',
    hasReceipt: false,
    hasMenuModal: false,
  });

  latestNavStateRef.current = {
    route,
    hasReceipt: Boolean(receiptOrder),
    hasMenuModal: menuModalOpen,
  };

  const navigateTo = (nextRoute: AppRoute) => {
    setRoute((curr) => {
      if (curr !== nextRoute) {
        routeHistoryRef.current.push(nextRoute);
        if (routeHistoryRef.current.length > 25) {
          routeHistoryRef.current.shift();
        }
        if (typeof window !== 'undefined') {
          try {
            window.history.pushState({ freshlyGuard: true, route: nextRoute }, '');
          } catch {
            // Ignore restricted history push inside sandboxed frames
          }
        }
      }
      return nextRoute;
    });
  };

  // Smart Mobile Back Button: Scroll to top if scrolled down, else close active modal or go back to previous screen
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      window.history.pushState({ freshlyGuard: true }, '');
    } catch {
      // Ignore if history push is restricted
    }

    const handlePopState = () => {
      if (window.scrollY > 80) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        try {
          window.history.pushState({ freshlyGuard: true }, '');
        } catch {
          // Ignore
        }
        return;
      }

      const snap = latestNavStateRef.current;
      if (snap.hasReceipt) {
        setReceiptOrder(null);
        try {
          window.history.pushState({ freshlyGuard: true }, '');
        } catch {
          // Ignore
        }
        return;
      }
      if (snap.hasMenuModal) {
        setCloseModalSignal((n) => n + 1);
        try {
          window.history.pushState({ freshlyGuard: true }, '');
        } catch {
          // Ignore
        }
        return;
      }

      if (routeHistoryRef.current.length > 1) {
        routeHistoryRef.current.pop();
        const prevRoute = routeHistoryRef.current[routeHistoryRef.current.length - 1] || 'menu';
        setRoute(prevRoute);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        try {
          window.history.pushState({ freshlyGuard: true, route: prevRoute }, '');
        } catch {
          // Ignore
        }
        return;
      }

      if (snap.route !== 'menu') {
        routeHistoryRef.current = ['menu'];
        setRoute('menu');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        try {
          window.history.pushState({ freshlyGuard: true, route: 'menu' }, '');
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const t = TRANSLATIONS[lang];

  // Sync HTML dir/lang
  useEffect(() => {
    const meta = LANGUAGE_META[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = meta.dir;
    safeSetStorage('bluewave_lang', lang);
  }, [lang]);

  useEffect(() => {
    safeSetStorage('bluewave_currency', currency);
  }, [currency]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3500);
  };

  // Startup connection check & Auth listener (supports pre-created Staff Invites auto-claim)
  useEffect(() => {
    testConnection();
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setStaffRole(null);
        setStaffPermissions(null);
        return;
      }
      if (u.email === ADMIN_EMAIL && u.emailVerified) {
        setStaffRole('owner');
        setStaffPermissions(resolveEffectivePermissions('owner'));
        return;
      }
      try {
        const adminSnap = await getDoc(doc(db, 'admins', u.uid));
        if (adminSnap.exists() && u.emailVerified) {
          const data = adminSnap.data() as {
            role?: string;
            active?: boolean;
            permissions?: Partial<StaffPermissions>;
          };
          if (data.active === false) {
            setStaffRole(null);
            setStaffPermissions(null);
            return;
          }
          const role = data.role;
          if (role === 'owner' || role === 'manager' || role === 'cashier' || role === 'barista') {
            setStaffRole(role);
            setStaffPermissions(resolveEffectivePermissions(role, data.permissions));
            return;
          }
        }

        // Auto-claim pre-created employee account invite matching verified Google email
        if (u.email && u.emailVerified) {
          const inviteSnap = await getDocs(
            query(collection(db, 'staff_invites'), where('email', '==', u.email.toLowerCase()))
          );
          const matchingDoc = inviteSnap.docs.find((d) => {
            const inv = d.data() as StaffInvite;
            return inv.active !== false;
          });
          if (matchingDoc) {
            const inv = matchingDoc.data() as StaffInvite;
            const claimedPerms = resolveEffectivePermissions(inv.role, inv.permissions);
            await setDoc(doc(db, 'admins', u.uid), {
              email: u.email,
              displayName: (inv.displayName || u.displayName || u.email.split('@')[0]).slice(0, 80),
              role: inv.role,
              permissions: claimedPerms,
              active: true,
              inviteId: matchingDoc.id,
              createdAt: serverTimestamp(),
            });
            setStaffRole(inv.role);
            setStaffPermissions(claimedPerms);
            return;
          }
        }
        setStaffRole(null);
        setStaffPermissions(null);
      } catch {
        setStaffRole(null);
        setStaffPermissions(null);
      }
    });
    return () => unsubAuth();
  }, []);

  // Public Storefront Listeners (No Login Needed)
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'cafe_settings', 'storefront'),
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data() as CafeSettings;
          const legacyNames = new Set([
            '',
            'BlueWave Café',
            'FRESHLY · PREMIER BEVERIDGE CO.',
            'FRESHLY PREMIER BEVERIDGE CO.',
            'Freshly Premier Beveridge Co',
          ]);
          const legacyFooters = new Set([
            '',
            'FRESHLY · PREMIER BEVERIDGE CO. — Good Drinks... Good Mood',
            'Freshly Premier Beveridge Co — Good Drinks... Good Mood',
          ]);
          setSettings({
            ...raw,
            cafeName: legacyNames.has((raw.cafeName || '').trim())
              ? 'FRESHLY · Premier Beveridge Co'
              : raw.cafeName,
            receiptFooter: legacyFooters.has((raw.receiptFooter || '').trim())
              ? 'FRESHLY · Premier Beveridge Co — Good Drinks... Good Mood'
              : raw.receiptFooter,
          });
        }
      },
      (err) => {
        console.warn('Settings listener fallback:', err.message);
      }
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'menu_categories'), where('sortOrder', '>=', 0), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setCategories(snap.docs.map((d) => ({ ...(d.data() as MenuCategory), id: d.id })));
        }
      },
      (err) => {
        console.warn('Categories listener fallback:', err.message);
      }
    );

    const unsubItems = onSnapshot(
      query(collection(db, 'menu_items'), where('priceUsd', '>=', 0)),
      (snap) => {
        if (!snap.empty) {
          setItems(snap.docs.map((d) => ({ ...(d.data() as MenuItem), id: d.id })));
        }
      },
      (err) => {
        console.warn('Items listener fallback:', err.message);
      }
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), where('rating', '>=', 1)),
      (snap) => {
        if (!snap.empty) {
          const sorted = snap.docs
            .map((d) => ({ ...(d.data() as ItemReview), id: d.id }))
            .sort((a, b) => {
              const ta = typeof a.createdAt === 'object' && a.createdAt && 'seconds' in (a.createdAt as { seconds?: number })
                ? Number((a.createdAt as { seconds?: number }).seconds || 0)
                : 0;
              const tb = typeof b.createdAt === 'object' && b.createdAt && 'seconds' in (b.createdAt as { seconds?: number })
                ? Number((b.createdAt as { seconds?: number }).seconds || 0)
                : 0;
              return tb - ta;
            });
          setReviews(sorted);
        }
      },
      (err) => {
        console.warn('Reviews listener fallback:', err.message);
      }
    );

    const unsubDeals = onSnapshot(
      query(collection(db, 'deals'), where('discountPercent', '>=', 1)),
      (snap) => {
        if (!snap.empty) {
          setDeals(snap.docs.map((d) => ({ ...(d.data() as ExclusiveDeal), id: d.id })));
        }
      },
      (err) => {
        console.warn('Deals listener fallback:', err.message);
      }
    );

    return () => {
      unsubSettings();
      unsubCats();
      unsubItems();
      unsubReviews();
      unsubDeals();
    };
  }, []);

  // Single Active Order Tracker Listener (No Login Needed via get by ID)
  useEffect(() => {
    if (!activeOrderId) return;
    const unsubOrder = onSnapshot(
      doc(db, 'orders', activeOrderId),
      (snap) => {
        if (snap.exists()) {
          const next = { ...(snap.data() as CafeOrder), id: snap.id };
          setActiveOrder(next);
          if (
            lastTrackedStatusRef.current &&
            lastTrackedStatusRef.current !== next.status &&
            next.status === 'ready'
          ) {
            if (settings.soundAlertsEnabled) playOrderAlertChime('ready');
            showBackgroundNotification(
              settings.cafeName,
              `${next.orderNumber} (${t.roomLabel} ${next.tableNumber}) — ${t.statusReady}`,
              `order-ready-${next.id}`
            );
            showToast(`${next.orderNumber}: ${t.statusReady}`);
          }
          lastTrackedStatusRef.current = next.status;
        }
      },
      (err) => {
        console.warn('Order tracker listener:', err.message);
      }
    );
    return () => unsubOrder();
  }, [activeOrderId, settings.cafeName, settings.soundAlertsEnabled, t.statusReady, t.roomLabel]);

  // Staff Role-Scoped Real-Time Listeners (Orders, Inventory, Shifts, Backups, Staff, Audit Logs)
  useEffect(() => {
    if (!staffRole) {
      return;
    }

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as CafeOrder), id: d.id }));
        if (!initialOrdersLoadedRef.current) {
          list.forEach((o) => seenOrderIdsRef.current.add(o.id));
          initialOrdersLoadedRef.current = true;
        } else {
          for (const o of list) {
            if (!seenOrderIdsRef.current.has(o.id)) {
              seenOrderIdsRef.current.add(o.id);
              if (o.status === 'pending') {
                if (settings.soundAlertsEnabled) playOrderAlertChime('new_order');
                showBackgroundNotification(
                  `${settings.cafeName} · New Order #${o.orderNumber}`,
                  `${t.roomLabel} ${o.tableNumber} · ${o.customerAlias} (${o.items.length} items)`,
                  `new-order-${o.id}`
                );
                showToast(`New Order #${o.orderNumber} (${t.roomLabel} ${o.tableNumber})`);
              }
            }
          }
        }
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubInv = onSnapshot(
      collection(db, 'inventory'),
      (snap) => {
        if (!snap.empty) {
          setInventory(snap.docs.map((d) => ({ ...(d.data() as InventoryItem), id: d.id })));
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inventory')
    );

    const resolvedPerms = staffPermissions ?? resolveEffectivePermissions(staffRole);
    const canSeeShifts = staffRole === 'owner' || staffRole === 'manager' || staffRole === 'cashier' || resolvedPerms.shifts;
    const canSeeExpenses = staffRole === 'owner' || staffRole === 'manager' || staffRole === 'cashier' || resolvedPerms.expenses;
    const canSeeCustody = staffRole === 'owner' || staffRole === 'manager' || staffRole === 'cashier' || resolvedPerms.custody;
    const canSeeBackups = staffRole === 'owner' || staffRole === 'manager' || resolvedPerms.backups;
    const canSeeStaffAdmin = staffRole === 'owner' || staffRole === 'manager' || resolvedPerms.staff;
    const canSeeAdminTickets = staffRole === 'owner' || staffRole === 'manager';

    const unsubShifts = canSeeShifts
      ? onSnapshot(
          query(collection(db, 'shifts'), orderBy('openedAt', 'desc')),
          (snap) => {
            setShifts(snap.docs.map((d) => ({ ...(d.data() as ShiftReport), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'shifts')
        )
      : () => {};

    const unsubBackups = canSeeBackups
      ? onSnapshot(
          query(collection(db, 'backups'), orderBy('createdAt', 'desc')),
          (snap) => {
            setBackups(snap.docs.map((d) => ({ ...(d.data() as CloudBackup), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'backups')
        )
      : () => {};

    const unsubTickets = canSeeAdminTickets
      ? onSnapshot(
          query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc')),
          (snap) => {
            setTickets(snap.docs.map((d) => ({ ...(d.data() as SupportTicket), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'support_tickets')
        )
      : () => {};

    const unsubStaff = canSeeStaffAdmin
      ? onSnapshot(
          collection(db, 'admins'),
          (snap) => {
            setStaffMembers(snap.docs.map((d) => ({ ...(d.data() as StaffMember), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
        )
      : () => {};

    const unsubInvites = canSeeStaffAdmin
      ? onSnapshot(
          collection(db, 'staff_invites'),
          (snap) => {
            setStaffInvites(snap.docs.map((d) => ({ ...(d.data() as StaffInvite), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'staff_invites')
        )
      : () => {};

    const unsubAudit = canSeeStaffAdmin
      ? onSnapshot(
          query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc')),
          (snap) => {
            setAuditLogs(snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
        )
      : () => {};

    const unsubExpenses = canSeeExpenses
      ? onSnapshot(
          query(collection(db, 'expenses'), orderBy('date', 'desc')),
          (snap) => {
            setExpenses(snap.docs.map((d) => ({ ...(d.data() as ExpenseItem), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
        )
      : () => {};

    const unsubCustody = canSeeCustody
      ? onSnapshot(
          query(collection(db, 'custody'), orderBy('date', 'desc')),
          (snap) => {
            setCustodyRecords(snap.docs.map((d) => ({ ...(d.data() as CustodyRecord), id: d.id })));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'custody')
        )
      : () => {};

    return () => {
      unsubOrders();
      unsubInv();
      unsubShifts();
      unsubBackups();
      unsubTickets();
      unsubStaff();
      unsubInvites();
      unsubAudit();
      unsubExpenses();
      unsubCustody();
    };
  }, [staffRole, staffPermissions, settings.cafeName, settings.soundAlertsEnabled, t.roomLabel]);

  const syncOfflineQueue = async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    let syncedCount = 0;
    for (const action of queue) {
      try {
        if (action.type === 'order') {
          const o = action.payload;
          const isGuestOrder = !isStaff && o.status === 'pending';
          const createdTs =
            !isGuestOrder && typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt))
              ? Timestamp.fromDate(new Date(o.createdAt))
              : serverTimestamp();
          await setDoc(doc(db, 'orders', o.id), {
            orderNumber: o.orderNumber.slice(0, 32),
            tableNumber: o.tableNumber.slice(0, 24),
            customerAlias: (o.customerAlias || `Room ${o.tableNumber}`).slice(0, 60),
            items: o.items,
            currency: o.currency,
            subtotal: o.subtotal,
            taxAmount: o.taxAmount,
            serviceAmount: o.serviceAmount,
            totalAmount: o.totalAmount,
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus,
            paymentRef: o.paymentRef.slice(0, 64),
            status: o.status,
            language: o.language,
            notes: o.notes.slice(0, 300),
            createdAt: createdTs,
            updatedAt: serverTimestamp(),
          });
          removeOfflineAction(action.id);
          syncedCount += 1;
        } else if (action.type === 'expense') {
          if (!isStaff) continue;
          const ex = action.payload;
          await setDoc(doc(db, 'expenses', ex.id), {
            title: ex.title.slice(0, 120),
            category: ex.category,
            amount: ex.amount,
            currency: ex.currency,
            notes: (ex.notes || '').slice(0, 300),
            date: ex.date.slice(0, 30),
            createdBy: (ex.createdBy || user?.email || 'staff').slice(0, 120),
            createdAt: serverTimestamp(),
          });
          removeOfflineAction(action.id);
          syncedCount += 1;
        } else if (action.type === 'custody') {
          if (!isStaff) continue;
          const cu = action.payload;
          await setDoc(doc(db, 'custody', cu.id), {
            title: cu.title.slice(0, 120),
            holderName: cu.holderName.slice(0, 80),
            amount: cu.amount,
            spentAmount: cu.spentAmount,
            currency: cu.currency,
            status: cu.status,
            date: cu.date.slice(0, 30),
            notes: (cu.notes || '').slice(0, 300),
            createdBy: (cu.createdBy || user?.email || 'staff').slice(0, 120),
            createdAt: serverTimestamp(),
          });
          removeOfflineAction(action.id);
          syncedCount += 1;
        }
      } catch {
        // Keep in queue if still offline or permission not ready
      }
    }
    setPendingSyncCount(getOfflineQueue().length);
    if (syncedCount > 0) {
      showToast(`${t.offlineSyncQueue}: +${syncedCount}`);
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      syncOfflineQueue();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      if (navigator.onLine && getOfflineQueue().length > 0) {
        syncOfflineQueue();
      }
      return () => window.removeEventListener('online', handleOnline);
    }
    return undefined;
  }, [isStaff, user?.email]);

  const handleEnableAlerts = async () => {
    playOrderAlertChime('deal');
    const perm = await requestBackgroundNotificationPermission();
    setAlertsEnabled(perm === 'granted');
    showToast(perm === 'granted' ? t.alertsActive : 'Audio alerts enabled');
  };

  const handlePlaceOrder = async (payload: {
    cart: CartEntry[];
    tableNumber: string;
    customerAlias: string;
    notes: string;
    paymentMethod: PaymentMethod;
    discountPercent: number;
    promoCode: string;
  }): Promise<CafeOrder | null> => {
    const orderId = `ord_${Date.now()}`;
    const orderNumber = `FR-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const rawSubtotal = payload.cart.reduce((sum, e) => {
      const p =
        currency === 'USD'
          ? e.item.priceUsd
          : currency === 'EUR'
            ? e.item.priceEur
            : e.item.priceEgp;
      return sum + p * e.qty;
    }, 0);
    const discountAmount = (rawSubtotal * payload.discountPercent) / 100;
    const subtotal = Number(Math.max(0, rawSubtotal - discountAmount).toFixed(2));
    const taxAmount = Number(((subtotal * settings.taxPercent) / 100).toFixed(2));
    const serviceAmount = Number(((subtotal * settings.serviceFeePercent) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount + serviceAmount).toFixed(2));
    const paymentStatus: PaymentStatus = payload.paymentMethod === 'cash' ? 'pending_cash' : 'paid';
    const paymentRef =
      payload.paymentMethod === 'cash'
        ? 'CASH-ROOM'
        : `PAY-${payload.paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;

    const firestorePayload = {
      orderNumber,
      tableNumber: payload.tableNumber.slice(0, 24),
      customerAlias: payload.customerAlias.slice(0, 60),
      items: payload.cart.map((e) => ({
        itemId: e.item.id,
        name: getItemName(e.item, lang),
        qty: e.qty,
        unitPrice:
          currency === 'USD'
            ? e.item.priceUsd
            : currency === 'EUR'
              ? e.item.priceEur
              : e.item.priceEgp,
        notes: e.notes || '',
      })),
      currency,
      subtotal,
      taxAmount,
      serviceAmount,
      totalAmount,
      paymentMethod: payload.paymentMethod,
      paymentStatus,
      paymentRef,
      status: 'pending' as const,
      language: lang,
      notes: (payload.promoCode ? `[${payload.promoCode}] ` : '') + payload.notes.slice(0, 240),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const localOrder: CafeOrder = {
      ...firestorePayload,
      id: orderId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOffline) {
      const nextQ = enqueueOfflineAction({
        id: orderId,
        type: 'order',
        createdAtMs: Date.now(),
        payload: localOrder,
      });
      setPendingSyncCount(nextQ.length);
    } else {
      try {
        await setDoc(doc(db, 'orders', orderId), firestorePayload);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
          const nextQ = enqueueOfflineAction({
            id: orderId,
            type: 'order',
            createdAtMs: Date.now(),
            payload: localOrder,
          });
          setPendingSyncCount(nextQ.length);
        } else {
          handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
        }
      }
    }

    safeSetStorage('bluewave_last_order_id', orderId);
    setActiveOrderId(orderId);
    setActiveOrder(localOrder);
    if (isDemoMode || isOffline) {
      setOrders((prev) => [localOrder, ...prev]);
    }
    if (settings.soundAlertsEnabled) playOrderAlertChime('new_order');
    showToast(`${orderNumber} · ${isOffline ? t.offlineSyncQueue : t.statusPending}`);
    return localOrder;
  };

  const handleLookupOrder = async (idOrNumber: string) => {
    const clean = idOrNumber.trim();
    if (!clean) return;
    try {
      const snap = await getDoc(doc(db, 'orders', clean));
      if (snap.exists()) {
        setActiveOrderId(snap.id);
        setActiveOrder({ ...(snap.data() as CafeOrder), id: snap.id });
        safeSetStorage('bluewave_last_order_id', snap.id);
        return;
      }
      const localMatch = orders.find((o) => o.orderNumber === clean || o.id === clean);
      if (localMatch) {
        setActiveOrder(localMatch);
        setActiveOrderId(localMatch.id);
      } else {
        showToast('Order ID not found');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `orders/${clean}`);
    }
  };

  const handleSubmitReview = async (payload: {
    itemId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => {
    const revId = `rev_${Date.now()}`;
    const docData = {
      itemId: payload.itemId,
      authorName: payload.authorName.slice(0, 60),
      rating: payload.rating,
      comment: payload.comment.slice(0, 480),
      language: lang,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'reviews', revId), docData);
      showToast(t.submitReview);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${revId}`);
    }
  };

  const recordAuditLog = async (
    action: string,
    targetType: string,
    targetId: string,
    summary: string
  ) => {
    const logId = `aud_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const actorEmail = (user?.email || 'local-preview').slice(0, 120);
    const actorRole = effectiveRole;
    if (isDemoMode && !isStaff) {
      setAuditLogs((prev) => [
        {
          id: logId,
          actorEmail,
          actorRole,
          action,
          targetType,
          targetId,
          summary,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return;
    }
    if (!isStaff) return;
    try {
      await setDoc(doc(db, 'audit_logs', logId), {
        actorEmail,
        actorRole,
        action: action.slice(0, 48),
        targetType: targetType.slice(0, 40),
        targetId: targetId.slice(0, 128),
        summary: summary.slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `audit_logs/${logId}`);
    }
  };

  const handleSeedCloud = async () => {
    if (!isOwnerOrManager) return;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'cafe_settings', 'storefront'), {
        ...settings,
        updatedAt: serverTimestamp(),
      });
      for (const cat of INITIAL_CATEGORIES) {
        const { id, ...rest } = cat;
        batch.set(doc(db, 'menu_categories', id), rest);
      }
      for (const it of INITIAL_MENU_ITEMS) {
        const { id, ...rest } = it;
        batch.set(doc(db, 'menu_items', id), { ...rest, updatedAt: serverTimestamp() });
      }
      for (const inv of INITIAL_INVENTORY) {
        const { id, ...rest } = inv;
        batch.set(doc(db, 'inventory', id), { ...rest, updatedAt: serverTimestamp() });
      }
      for (const d of INITIAL_DEALS) {
        const { id, ...rest } = d;
        batch.set(doc(db, 'deals', id), { ...rest, createdAt: serverTimestamp() });
      }
      await batch.commit();
      showToast('Cloud database synced with Freshly Premier Beveridge Co catalog');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    }
  };

  const handleUpdateOrderStatus = async (
    order: CafeOrder,
    status: OrderStatus,
    paymentStatus?: CafeOrder['paymentStatus']
  ) => {
    const nextPaymentStatus = paymentStatus || order.paymentStatus;
    if (isDemoMode && !isStaff) {
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status, paymentStatus: nextPaymentStatus } : o))
      );
      if (activeOrder?.id === order.id) {
        setActiveOrder({ ...order, status, paymentStatus: nextPaymentStatus });
      }
      await recordAuditLog(
        'ORDER_STATUS',
        'order',
        order.id,
        `#${order.orderNumber} -> ${status} (${nextPaymentStatus})`
      );
      return;
    }

    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status,
        paymentStatus: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'ORDER_STATUS',
        'order',
        order.id,
        `#${order.orderNumber} -> ${status} (${nextPaymentStatus})`
      );

      // Smart inventory auto-deduction when moving into preparing
      if (order.status === 'pending' && status === 'preparing') {
        for (const line of order.items) {
          const menuItem = items.find((m) => m.id === line.itemId);
          if (menuItem?.inventoryId) {
            const invItem = inventory.find((iv) => iv.id === menuItem.inventoryId);
            if (invItem) {
              const nextQty = Math.max(0, invItem.quantity - line.qty);
              await updateDoc(doc(db, 'inventory', invItem.id), {
                quantity: nextQty,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleUpdateOrderInvoice = async (updated: CafeOrder) => {
    if (isDemoMode && !isStaff) {
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (activeOrder?.id === updated.id) setActiveOrder(updated);
      if (receiptOrder?.id === updated.id) setReceiptOrder(updated);
      await recordAuditLog(
        'INVOICE_EDIT',
        'order',
        updated.id,
        `#${updated.orderNumber} · Room ${updated.tableNumber} · Total ${updated.totalAmount} ${updated.currency}`
      );
      showToast(t.saveChanges);
      return;
    }

    try {
      const createdAtValue =
        typeof updated.createdAt === 'string' && !Number.isNaN(Date.parse(updated.createdAt))
          ? Timestamp.fromDate(new Date(updated.createdAt))
          : updated.createdAt || serverTimestamp();
      await updateDoc(doc(db, 'orders', updated.id), {
        items: updated.items,
        subtotal: updated.subtotal,
        taxAmount: updated.taxAmount,
        serviceAmount: updated.serviceAmount,
        totalAmount: updated.totalAmount,
        currency: updated.currency,
        paymentMethod: updated.paymentMethod,
        paymentStatus: updated.paymentStatus,
        status: updated.status,
        tableNumber: updated.tableNumber.slice(0, 24),
        customerAlias: (updated.customerAlias || `Room ${updated.tableNumber}`).slice(0, 60),
        notes: updated.notes.slice(0, 300),
        createdAt: createdAtValue,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'INVOICE_EDIT',
        'order',
        updated.id,
        `#${updated.orderNumber} · Room ${updated.tableNumber} · Total ${updated.totalAmount} ${updated.currency}`
      );
      if (activeOrder?.id === updated.id) setActiveOrder(updated);
      if (receiptOrder?.id === updated.id) setReceiptOrder(updated);
      showToast(t.saveChanges);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${updated.id}`);
    }
  };

  const handleSavePosOrder = async (payload: {
    items: CafeOrder['items'];
    tableNumber: string;
    customerAlias: string;
    currency: Currency;
    discountAmount: number;
    taxAmount: number;
    paymentMethod: PaymentMethod;
    notes: string;
  }): Promise<CafeOrder | null> => {
    const orderId = `pos_${Date.now()}`;
    const orderNumber = `POS-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const rawSubtotal = payload.items.reduce((sum, it) => sum + it.unitPrice * it.qty, 0);
    const subtotal = Number(Math.max(0, rawSubtotal - Math.max(0, payload.discountAmount)).toFixed(2));
    const taxAmount = Number(Math.max(0, payload.taxAmount).toFixed(2));
    const serviceAmount = Number(((subtotal * settings.serviceFeePercent) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount + serviceAmount).toFixed(2));
    const paymentStatus: PaymentStatus = payload.paymentMethod === 'cash' ? 'paid' : 'paid';
    const paymentRef = `POS-${payload.paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const notesJoined = `${payload.discountAmount > 0 ? `[Discount ${payload.discountAmount} ${payload.currency}] ` : ''}${payload.notes}`.trim().slice(0, 300);

    const localOrder: CafeOrder = {
      id: orderId,
      orderNumber,
      tableNumber: (payload.tableNumber.trim() || 'POS').slice(0, 24),
      customerAlias: (payload.customerAlias.trim() || 'POS Guest').slice(0, 60),
      items: payload.items,
      currency: payload.currency,
      subtotal,
      taxAmount,
      serviceAmount,
      totalAmount,
      paymentMethod: payload.paymentMethod,
      paymentStatus,
      paymentRef,
      status: 'served',
      language: lang,
      notes: notesJoined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (isDemoMode && !isStaff) {
      setOrders((prev) => [localOrder, ...prev]);
      await recordAuditLog('POS_ORDER', 'order', orderId, `${orderNumber} · ${totalAmount} ${payload.currency}`);
      showToast(`${orderNumber} · ${t.completeOrder}`);
      return localOrder;
    }

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOffline) {
      const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
      setPendingSyncCount(nextQ.length);
      setOrders((prev) => [localOrder, ...prev]);
      showToast(`${orderNumber} · ${t.offlineSyncQueue}`);
      return localOrder;
    }

    try {
      await setDoc(doc(db, 'orders', orderId), {
        orderNumber: localOrder.orderNumber,
        tableNumber: localOrder.tableNumber,
        customerAlias: localOrder.customerAlias,
        items: localOrder.items,
        currency: localOrder.currency,
        subtotal: localOrder.subtotal,
        taxAmount: localOrder.taxAmount,
        serviceAmount: localOrder.serviceAmount,
        totalAmount: localOrder.totalAmount,
        paymentMethod: localOrder.paymentMethod,
        paymentStatus: localOrder.paymentStatus,
        paymentRef: localOrder.paymentRef,
        status: localOrder.status,
        language: localOrder.language,
        notes: localOrder.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('POS_ORDER', 'order', orderId, `${orderNumber} · ${totalAmount} ${payload.currency}`);
      showToast(`${orderNumber} · ${t.completeOrder}`);
      return localOrder;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
        const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
        setPendingSyncCount(nextQ.length);
        setOrders((prev) => [localOrder, ...prev]);
        showToast(`${orderNumber} · ${t.offlineSyncQueue}`);
        return localOrder;
      }
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleSavePastOrder = async (order: CafeOrder, isNew: boolean) => {
    if (!isNew) {
      await handleUpdateOrderInvoice(order);
      return;
    }
    const orderId = order.id || `past_${Date.now()}`;
    const createdIso =
      typeof order.createdAt === 'string' && !Number.isNaN(Date.parse(order.createdAt))
        ? order.createdAt
        : new Date().toISOString();
    const localOrder: CafeOrder = {
      ...order,
      id: orderId,
      createdAt: createdIso,
      updatedAt: new Date().toISOString(),
    };

    if (isDemoMode && !isStaff) {
      setOrders((prev) => [localOrder, ...prev]);
      await recordAuditLog('PAST_ORDER_ADD', 'order', orderId, `#${order.orderNumber} · ${order.totalAmount} ${order.currency}`);
      showToast(t.saveChanges);
      return;
    }

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOffline) {
      const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
      setPendingSyncCount(nextQ.length);
      setOrders((prev) => [localOrder, ...prev]);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      await setDoc(doc(db, 'orders', orderId), {
        orderNumber: order.orderNumber.slice(0, 32),
        tableNumber: order.tableNumber.slice(0, 24),
        customerAlias: (order.customerAlias || `Room ${order.tableNumber}`).slice(0, 60),
        items: order.items,
        currency: order.currency,
        subtotal: order.subtotal,
        taxAmount: order.taxAmount,
        serviceAmount: order.serviceAmount,
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        paymentRef: (order.paymentRef || `PAST-${order.orderNumber}`).slice(0, 64),
        status: order.status,
        language: order.language || lang,
        notes: (order.notes || '').slice(0, 300),
        createdAt: Timestamp.fromDate(new Date(createdIso)),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('PAST_ORDER_ADD', 'order', orderId, `#${order.orderNumber} · ${order.totalAmount} ${order.currency}`);
      showToast(t.saveChanges);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
        const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
        setPendingSyncCount(nextQ.length);
        setOrders((prev) => [localOrder, ...prev]);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleDeleteOrder = async (order: CafeOrder) => {
    if (isDemoMode && !isStaff) {
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      await recordAuditLog('ORDER_DELETE', 'order', order.id, `Deleted #${order.orderNumber}`);
      showToast(t.deleteItem);
      return;
    }
    try {
      await deleteDoc(doc(db, 'orders', order.id));
      await recordAuditLog('ORDER_DELETE', 'order', order.id, `Deleted #${order.orderNumber}`);
      showToast(t.deleteItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${order.id}`);
    }
  };

  const handleSaveExpense = async (expense: ExpenseItem, isNew: boolean) => {
    const expId = expense.id || `exp_${Date.now()}`;
    const cleanExpense: ExpenseItem = {
      ...expense,
      id: expId,
      title: expense.title.trim().slice(0, 120),
      notes: (expense.notes || '').trim().slice(0, 300),
      date: expense.date.slice(0, 30),
      createdBy: (expense.createdBy || user?.email || 'staff').slice(0, 120),
    };

    if (isDemoMode && !isStaff) {
      setExpenses((prev) => {
        const exists = prev.some((x) => x.id === expId);
        return exists ? prev.map((x) => (x.id === expId ? cleanExpense : x)) : [cleanExpense, ...prev];
      });
      await recordAuditLog('EXPENSE_SAVE', 'expense', expId, `${cleanExpense.title} (${cleanExpense.amount} ${cleanExpense.currency})`);
      showToast(t.saveChanges);
      return;
    }

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isNew && isOffline) {
      const nextQ = enqueueOfflineAction({ id: expId, type: 'expense', createdAtMs: Date.now(), payload: cleanExpense });
      setPendingSyncCount(nextQ.length);
      setExpenses((prev) => [cleanExpense, ...prev]);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      if (isNew) {
        await setDoc(doc(db, 'expenses', expId), {
          title: cleanExpense.title,
          category: cleanExpense.category,
          amount: Number(cleanExpense.amount),
          currency: cleanExpense.currency,
          notes: cleanExpense.notes,
          date: cleanExpense.date,
          createdBy: cleanExpense.createdBy,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'expenses', expId), {
          title: cleanExpense.title,
          category: cleanExpense.category,
          amount: Number(cleanExpense.amount),
          currency: cleanExpense.currency,
          notes: cleanExpense.notes,
          date: cleanExpense.date,
          createdBy: cleanExpense.createdBy,
        });
      }
      await recordAuditLog('EXPENSE_SAVE', 'expense', expId, `${cleanExpense.title} (${cleanExpense.amount} ${cleanExpense.currency})`);
      showToast(t.saveChanges);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isNew && (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network'))) {
        const nextQ = enqueueOfflineAction({ id: expId, type: 'expense', createdAtMs: Date.now(), payload: cleanExpense });
        setPendingSyncCount(nextQ.length);
        setExpenses((prev) => [cleanExpense, ...prev]);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `expenses/${expId}`);
    }
  };

  const handleDeleteExpense = async (expense: ExpenseItem) => {
    if (isDemoMode && !isStaff) {
      setExpenses((prev) => prev.filter((x) => x.id !== expense.id));
      await recordAuditLog('EXPENSE_DELETE', 'expense', expense.id, `Deleted expense ${expense.title}`);
      showToast(t.deleteItem);
      return;
    }
    try {
      await deleteDoc(doc(db, 'expenses', expense.id));
      await recordAuditLog('EXPENSE_DELETE', 'expense', expense.id, `Deleted expense ${expense.title}`);
      showToast(t.deleteItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `expenses/${expense.id}`);
    }
  };

  const handleSaveCustody = async (custody: CustodyRecord, isNew: boolean) => {
    const custId = custody.id || `cust_${Date.now()}`;
    const cleanCustody: CustodyRecord = {
      ...custody,
      id: custId,
      title: custody.title.trim().slice(0, 120),
      holderName: custody.holderName.trim().slice(0, 80),
      amount: Math.max(0, Number(custody.amount) || 0),
      spentAmount: Math.max(0, Number(custody.spentAmount) || 0),
      notes: (custody.notes || '').trim().slice(0, 300),
      date: custody.date.slice(0, 30),
      createdBy: (custody.createdBy || user?.email || 'staff').slice(0, 120),
    };

    if (isDemoMode && !isStaff) {
      setCustodyRecords((prev) => {
        const exists = prev.some((x) => x.id === custId);
        return exists ? prev.map((x) => (x.id === custId ? cleanCustody : x)) : [cleanCustody, ...prev];
      });
      await recordAuditLog(
        'CUSTODY_SAVE',
        'custody',
        custId,
        `${cleanCustody.holderName} · ${cleanCustody.title} (${cleanCustody.amount} ${cleanCustody.currency})`
      );
      showToast(t.saveChanges);
      return;
    }

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isNew && isOffline) {
      const nextQ = enqueueOfflineAction({
        id: custId,
        type: 'custody',
        createdAtMs: Date.now(),
        payload: cleanCustody,
      });
      setPendingSyncCount(nextQ.length);
      setCustodyRecords((prev) => [cleanCustody, ...prev]);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      if (isNew) {
        await setDoc(doc(db, 'custody', custId), {
          title: cleanCustody.title,
          holderName: cleanCustody.holderName,
          amount: cleanCustody.amount,
          spentAmount: cleanCustody.spentAmount,
          currency: cleanCustody.currency,
          status: cleanCustody.status,
          date: cleanCustody.date,
          notes: cleanCustody.notes,
          createdBy: cleanCustody.createdBy,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'custody', custId), {
          title: cleanCustody.title,
          holderName: cleanCustody.holderName,
          amount: cleanCustody.amount,
          spentAmount: cleanCustody.spentAmount,
          currency: cleanCustody.currency,
          status: cleanCustody.status,
          date: cleanCustody.date,
          notes: cleanCustody.notes,
          createdBy: cleanCustody.createdBy,
        });
      }
      await recordAuditLog(
        'CUSTODY_SAVE',
        'custody',
        custId,
        `${cleanCustody.holderName} · ${cleanCustody.title} (${cleanCustody.amount} ${cleanCustody.currency})`
      );
      showToast(t.saveChanges);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isNew && (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network'))) {
        const nextQ = enqueueOfflineAction({
          id: custId,
          type: 'custody',
          createdAtMs: Date.now(),
          payload: cleanCustody,
        });
        setPendingSyncCount(nextQ.length);
        setCustodyRecords((prev) => [cleanCustody, ...prev]);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `custody/${custId}`);
    }
  };

  const handleDeleteCustody = async (custody: CustodyRecord) => {
    if (isDemoMode && !isStaff) {
      setCustodyRecords((prev) => prev.filter((x) => x.id !== custody.id));
      await recordAuditLog('CUSTODY_DELETE', 'custody', custody.id, `Deleted custody ${custody.title}`);
      showToast(t.deleteItem);
      return;
    }
    try {
      await deleteDoc(doc(db, 'custody', custody.id));
      await recordAuditLog('CUSTODY_DELETE', 'custody', custody.id, `Deleted custody ${custody.title}`);
      showToast(t.deleteItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `custody/${custody.id}`);
    }
  };

  const handleSaveMenuItem = async (item: MenuItem) => {
    if (isDemoMode && !isStaff) {
      setItems((prev) => {
        const exists = prev.some((x) => x.id === item.id);
        return exists ? prev.map((x) => (x.id === item.id ? item : x)) : [item, ...prev];
      });
      await recordAuditLog(
        'MENU_ITEM_SAVE',
        'menu_item',
        item.id,
        `${item.nameEn} (${item.priceEgp} EGP / €${item.priceEur} / $${item.priceUsd})`
      );
      return;
    }
    const { id, ...rest } = item;
    try {
      await setDoc(doc(db, 'menu_items', id), { ...rest, updatedAt: serverTimestamp() });
      await recordAuditLog(
        'MENU_ITEM_SAVE',
        'menu_item',
        id,
        `${item.nameEn} (${item.priceEgp} EGP / €${item.priceEur} / $${item.priceUsd})`
      );
      showToast(t.saveChanges);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `menu_items/${id}`);
    }
  };

  const handleDeleteMenuItem = async (id: string) => {
    if (isDemoMode && !isStaff) {
      setItems((prev) => prev.filter((x) => x.id !== id));
      await recordAuditLog('MENU_ITEM_DELETE', 'menu_item', id, `Deleted item ${id}`);
      return;
    }
    try {
      await deleteDoc(doc(db, 'menu_items', id));
      await recordAuditLog('MENU_ITEM_DELETE', 'menu_item', id, `Deleted item ${id}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `menu_items/${id}`);
    }
  };

  const handleSaveInventoryItem = async (inv: InventoryItem) => {
    if (isDemoMode && !isStaff) {
      setInventory((prev) => {
        const exists = prev.some((x) => x.id === inv.id);
        return exists ? prev.map((x) => (x.id === inv.id ? inv : x)) : [inv, ...prev];
      });
      showToast(t.saveChanges);
      return;
    }
    const { id, ...rest } = inv;
    try {
      await setDoc(doc(db, 'inventory', id), { ...rest, updatedAt: serverTimestamp() });
      await recordAuditLog('INVENTORY_SAVE', 'inventory', id, `${inv.sku} (${inv.quantity} ${inv.unit})`);
      showToast(t.saveChanges);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `inventory/${id}`);
    }
  };

  const handleDeleteInventoryItem = async (id: string) => {
    if (isDemoMode && !isStaff) {
      setInventory((prev) => prev.filter((x) => x.id !== id));
      await recordAuditLog('INVENTORY_DELETE', 'inventory', id, `Deleted stock ${id}`);
      showToast(t.deleteItem);
      return;
    }
    try {
      await deleteDoc(doc(db, 'inventory', id));
      await recordAuditLog('INVENTORY_DELETE', 'inventory', id, `Deleted stock ${id}`);
      showToast(t.deleteItem);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `inventory/${id}`);
    }
  };

  const handleSaveDeal = async (deal: ExclusiveDeal) => {
    if (isDemoMode && !isStaff) {
      setDeals((prev) => {
        const exists = prev.some((x) => x.id === deal.id);
        return exists ? prev.map((x) => (x.id === deal.id ? deal : x)) : [deal, ...prev];
      });
      if (deal.active) {
        playOrderAlertChime('deal');
        showBackgroundNotification(deal.titleEn, deal.messageEn, `deal-${deal.id}`);
      }
      return;
    }
    const { id, ...rest } = deal;
    try {
      await setDoc(doc(db, 'deals', id), { ...rest, createdAt: serverTimestamp() });
      if (deal.active) {
        playOrderAlertChime('deal');
        showBackgroundNotification(deal.titleEn, deal.messageEn, `deal-${id}`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `deals/${id}`);
    }
  };

  const handleCreateBackup = async (label: string) => {
    const bakId = `bak_${Date.now()}`;
    const snapshot = {
      settings,
      categories,
      items,
      inventory,
      deals,
    };
    if (isDemoMode && !isStaff) {
      setBackups((prev) => [
        {
          id: bakId,
          label,
          createdBy: 'local-preview',
          itemCount: items.length,
          orderCount: orders.length,
          snapshot,
        },
        ...prev,
      ]);
      return;
    }
    try {
      await setDoc(doc(db, 'backups', bakId), {
        label,
        createdBy: user?.email || 'admin',
        itemCount: items.length,
        orderCount: orders.length,
        snapshot,
        createdAt: serverTimestamp(),
      });
      showToast('Cloud backup saved');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `backups/${bakId}`);
    }
  };

  const handleRestoreBackup = async (backup: CloudBackup) => {
    const snap = backup.snapshot as {
      settings?: CafeSettings;
      items?: MenuItem[];
      inventory?: InventoryItem[];
    };
    if (isDemoMode && !isStaff) {
      if (snap.settings) setSettings(snap.settings);
      if (snap.items) setItems(snap.items);
      if (snap.inventory) setInventory(snap.inventory);
      showToast('Snapshot restored locally');
      return;
    }
    try {
      if (snap.settings) {
        await setDoc(doc(db, 'cafe_settings', 'storefront'), {
          ...snap.settings,
          updatedAt: serverTimestamp(),
        });
      }
      if (snap.items) {
        for (const it of snap.items) {
          const { id, ...rest } = it;
          await setDoc(doc(db, 'menu_items', id), { ...rest, updatedAt: serverTimestamp() });
        }
      }
      if (snap.inventory) {
        for (const iv of snap.inventory) {
          const { id, ...rest } = iv;
          await setDoc(doc(db, 'inventory', id), { ...rest, updatedAt: serverTimestamp() });
        }
      }
      await recordAuditLog('BACKUP_RESTORE', 'backup', backup.id, `Restored snapshot: ${backup.label}`);
      showToast('Cloud backup restored');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'restore');
    }
  };

  const handleSaveSettings = async (next: CafeSettings) => {
    if (isDemoMode && !isStaff) {
      setSettings(next);
      await recordAuditLog(
        'SETTINGS_FX_UPDATE',
        'cafe_settings',
        'storefront',
        `1 USD=${next.rateEgpPerUsd} EGP · Tax=${next.taxPercent}% · Service=${next.serviceFeePercent}%`
      );
      return;
    }
    try {
      await setDoc(doc(db, 'cafe_settings', 'storefront'), {
        ...next,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'SETTINGS_FX_UPDATE',
        'cafe_settings',
        'storefront',
        `1 USD=${next.rateEgpPerUsd} EGP · Tax=${next.taxPercent}% · Service=${next.serviceFeePercent}%`
      );
      showToast(t.saveChanges);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cafe_settings/storefront');
    }
  };

  const handleOpenShift = async (openingCashEgp: number, notes: string) => {
    const shiftId = `sh_${Date.now()}`;
    const shiftNumber = `SH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(
      Math.floor(100 + Math.random() * 900)
    )}`;
    const safeOpening = Math.max(0, Number(openingCashEgp) || 0);
    const baseData = {
      shiftNumber,
      openedBy: (user?.email || 'local-staff').slice(0, 120),
      closedBy: '',
      openingCashEgp: safeOpening,
      closingCashEgp: 0,
      expectedCashEgp: safeOpening,
      varianceEgp: 0,
      totalOrders: 0,
      totalConvertedEgp: 0,
      totalsByCurrency: { EGP: 0, EUR: 0, USD: 0 },
      totalsByPayment: { card: 0, apple_pay: 0, instapay: 0, cash: 0 },
      notes: (notes || '').slice(0, 300),
      status: 'open' as const,
      closedAtIso: '',
    };

    if (isDemoMode && !isStaff) {
      const nowIso = new Date().toISOString();
      setShifts((prev) => [{ id: shiftId, ...baseData, openedAt: nowIso, updatedAt: nowIso }, ...prev]);
      await recordAuditLog('SHIFT_OPEN', 'shift', shiftId, `${shiftNumber} opened (${safeOpening} EGP)`);
      showToast(`${shiftNumber} · ${t.openShift}`);
      return;
    }

    try {
      await setDoc(doc(db, 'shifts', shiftId), {
        ...baseData,
        openedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('SHIFT_OPEN', 'shift', shiftId, `${shiftNumber} opened (${safeOpening} EGP)`);
      showToast(`${shiftNumber} · ${t.openShift}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shifts/${shiftId}`);
    }
  };

  const handleCloseShift = async (
    shift: ShiftReport,
    payload: {
      closingCashEgp: number;
      expectedCashEgp: number;
      varianceEgp: number;
      totalOrders: number;
      totalConvertedEgp: number;
      totalsByCurrency: Record<Currency, number>;
      totalsByPayment: Record<PaymentMethod, number>;
      notes: string;
    }
  ) => {
    const closedAtIso = new Date().toISOString();
    const closedBy = (user?.email || 'local-staff').slice(0, 120);

    if (isDemoMode && !isStaff) {
      setShifts((prev) =>
        prev.map((s) =>
          s.id === shift.id
            ? {
                ...s,
                ...payload,
                closedBy,
                status: 'closed',
                closedAtIso,
                updatedAt: closedAtIso,
              }
            : s
        )
      );
      await recordAuditLog(
        'SHIFT_CLOSE',
        'shift',
        shift.id,
        `${shift.shiftNumber} closed · Total ${payload.totalConvertedEgp} EGP · Var ${payload.varianceEgp} EGP`
      );
      showToast(`${shift.shiftNumber} · Z-Report`);
      return;
    }

    try {
      await updateDoc(doc(db, 'shifts', shift.id), {
        closedBy,
        closingCashEgp: payload.closingCashEgp,
        expectedCashEgp: payload.expectedCashEgp,
        varianceEgp: payload.varianceEgp,
        totalOrders: payload.totalOrders,
        totalConvertedEgp: payload.totalConvertedEgp,
        totalsByCurrency: payload.totalsByCurrency,
        totalsByPayment: payload.totalsByPayment,
        notes: payload.notes.slice(0, 300),
        status: 'closed',
        closedAtIso,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'SHIFT_CLOSE',
        'shift',
        shift.id,
        `${shift.shiftNumber} closed · Total ${payload.totalConvertedEgp} EGP · Var ${payload.varianceEgp} EGP`
      );
      showToast(`${shift.shiftNumber} · Z-Report`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shifts/${shift.id}`);
    }
  };

  const handleSaveStaffMember = async (member: {
    uid: string;
    email: string;
    displayName?: string;
    role: StaffRole;
    permissions?: StaffPermissions;
    active?: boolean;
  }) => {
    const cleanPerms = resolveEffectivePermissions(member.role, member.permissions);
    const cleanName = (member.displayName || member.email.split('@')[0]).trim().slice(0, 80);
    const isActive = member.active !== false;

    if (isDemoMode && !isStaff) {
      setStaffMembers((prev) => {
        const exists = prev.some((m) => m.id === member.uid);
        const nextMember: StaffMember = {
          id: member.uid,
          email: member.email,
          displayName: cleanName,
          role: member.role,
          permissions: cleanPerms,
          active: isActive,
          createdAt: new Date().toISOString(),
        };
        return exists ? prev.map((m) => (m.id === member.uid ? nextMember : m)) : [nextMember, ...prev];
      });
      await recordAuditLog('STAFF_ROLE_SAVE', 'admin', member.uid, `${member.email} -> ${member.role}`);
      showToast(t.saveChanges);
      return;
    }

    try {
      const existing = staffMembers.find((m) => m.id === member.uid);
      if (existing) {
        await updateDoc(doc(db, 'admins', member.uid), {
          email: member.email.slice(0, 120),
          displayName: cleanName,
          role: member.role,
          permissions: cleanPerms,
          active: isActive,
        });
      } else {
        await setDoc(doc(db, 'admins', member.uid), {
          email: member.email.slice(0, 120),
          displayName: cleanName,
          role: member.role,
          permissions: cleanPerms,
          active: isActive,
          createdAt: serverTimestamp(),
        });
      }
      await recordAuditLog('STAFF_ROLE_SAVE', 'admin', member.uid, `${member.email} -> ${member.role}`);
      showToast(t.saveChanges);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${member.uid}`);
    }
  };

  const handleDeleteStaffMember = async (uid: string) => {
    if (isDemoMode && !isStaff) {
      setStaffMembers((prev) => prev.filter((m) => m.id !== uid));
      await recordAuditLog('STAFF_ROLE_REMOVE', 'admin', uid, `Removed staff ${uid}`);
      return;
    }
    try {
      await deleteDoc(doc(db, 'admins', uid));
      await recordAuditLog('STAFF_ROLE_REMOVE', 'admin', uid, `Removed staff ${uid}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${uid}`);
    }
  };

  const handleSaveStaffInvite = async (
    invite: Omit<StaffInvite, 'id' | 'createdAt' | 'createdBy'> & { id?: string }
  ) => {
    const inviteId = invite.id || `inv_${Date.now()}`;
    const isExisting = Boolean(invite.id && staffInvites.some((i) => i.id === invite.id));
    const cleanPerms = resolveEffectivePermissions(invite.role, invite.permissions);
    const cleanEmail = invite.email.trim().toLowerCase().slice(0, 120);
    const cleanName = invite.displayName.trim().slice(0, 80);
    const createdBy = (user?.email || 'owner').slice(0, 120);

    if (isDemoMode && !isStaff) {
      const localInvite: StaffInvite = {
        id: inviteId,
        email: cleanEmail,
        displayName: cleanName,
        role: invite.role,
        permissions: cleanPerms,
        active: invite.active,
        createdBy,
        createdAt: new Date().toISOString(),
      };
      setStaffInvites((prev) =>
        isExisting ? prev.map((i) => (i.id === inviteId ? localInvite : i)) : [localInvite, ...prev]
      );
      await recordAuditLog('STAFF_INVITE_SAVE', 'staff_invite', inviteId, `${cleanName} (${cleanEmail})`);
      showToast(t.saveChanges);
      return;
    }

    try {
      if (isExisting) {
        await updateDoc(doc(db, 'staff_invites', inviteId), {
          email: cleanEmail,
          displayName: cleanName,
          role: invite.role,
          permissions: cleanPerms,
          active: invite.active,
          createdBy,
        });
      } else {
        await setDoc(doc(db, 'staff_invites', inviteId), {
          email: cleanEmail,
          displayName: cleanName,
          role: invite.role,
          permissions: cleanPerms,
          active: invite.active,
          createdBy,
          createdAt: serverTimestamp(),
        });
      }
      await recordAuditLog('STAFF_INVITE_SAVE', 'staff_invite', inviteId, `${cleanName} (${cleanEmail})`);
      showToast(t.saveChanges);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `staff_invites/${inviteId}`);
    }
  };

  const handleDeleteStaffInvite = async (id: string) => {
    if (isDemoMode && !isStaff) {
      setStaffInvites((prev) => prev.filter((i) => i.id !== id));
      await recordAuditLog('STAFF_INVITE_DELETE', 'staff_invite', id, `Removed invite ${id}`);
      return;
    }
    try {
      await deleteDoc(doc(db, 'staff_invites', id));
      await recordAuditLog('STAFF_INVITE_DELETE', 'staff_invite', id, `Removed invite ${id}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `staff_invites/${id}`);
    }
  };

  const handleSubmitTicket = async (payload: {
    subject: string;
    contact: string;
    message: string;
    priority: 'normal' | 'urgent';
  }) => {
    const tkId = `tk_${Date.now()}`;
    try {
      await setDoc(doc(db, 'support_tickets', tkId), {
        ...payload,
        status: 'open',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `support_tickets/${tkId}`);
    }
  };

  const handleResolveTicket = async (id: string) => {
    try {
      await updateDoc(doc(db, 'support_tickets', id), { status: 'resolved' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `support_tickets/${id}`);
    }
  };

  const headerLanguages: { code: Language; shortLabel: string; flag: string }[] = [
    { code: 'ar', shortLabel: 'عربي', flag: '🇪🇬' },
    { code: 'en', shortLabel: 'EN', flag: '🇬🇧' },
    { code: 'de', shortLabel: 'DE', flag: '🇩🇪' },
    { code: 'fr', shortLabel: 'FR', flag: '🇫🇷' },
    { code: 'ru', shortLabel: 'RU', flag: '🇷🇺' },
  ];

  return (
    <div className="min-h-screen bg-[#E9F7FB] text-[#05384C] flex flex-col overflow-x-clip">
      {/* Three-Zone Deep Ocean Top Bar */}
      <header className="sticky top-0 z-40 bg-[#05384C] text-white border-b-2 border-[#D49B2A]/60 shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Crest & Wordmark */}
          <button
            onClick={() => navigateTo('menu')}
            className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-initial cursor-pointer text-start"
          >
            <CoastalLogo
              variant="goldCrest"
              palette={settings.logoPalette}
              logoUrl={settings.logoUrl}
              size={34}
            />
            <div className="min-w-0 leading-tight">
              <div
                className="font-pacifico text-lg sm:text-xl font-normal tracking-wide truncate"
                style={{
                  background: 'linear-gradient(180deg, #FFF7D1 0%, #F2C357 60%, #D49B2A 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                FRESHLY
              </div>
              <div className="text-[9px] sm:text-[10px] font-bold tracking-[0.14em] text-[#FFE59B]/90 uppercase truncate">
                Premier Beveridge Co
              </div>
            </div>
          </button>

          {/* Zone 2: Customer-First Clean Navigation (Desktop) */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-sky-100/90">
            <button
              onClick={() => navigateTo('menu')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                route === 'menu'
                  ? 'border-[#F7D774] text-[#F7D774]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {t.navMenu}
            </button>
            <button
              onClick={() => navigateTo('tracker')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                route === 'tracker'
                  ? 'border-[#F7D774] text-[#F7D774]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {t.navTracker}
            </button>
            <button
              onClick={() => navigateTo('support')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                route === 'support'
                  ? 'border-[#F7D774] text-[#F7D774]'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {t.navSupport}
            </button>
          </nav>

          {/* Zone 3: 5-Language Switcher, Currency (off-menu), PWA Install & Staff Lock */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {route !== 'menu' && (
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="min-h-[34px] sm:min-h-[36px] px-1.5 sm:px-2.5 rounded-xl border border-[#D49B2A]/50 bg-[#084C66] text-[11px] sm:text-xs font-bold text-[#F7D774] cursor-pointer"
              >
                <option value="EGP">EGP ج.م</option>
                <option value="EUR">EUR €</option>
                <option value="USD">USD $</option>
              </select>
            )}

            {/* Desktop 5-Language Pill Strip inspired by yacht menu header */}
            <div className="hidden md:flex items-center gap-1">
              {headerLanguages.map((item) => {
                const active = lang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`min-h-[34px] px-2.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-b from-[#FCE588] to-[#D49B2A] text-[#05384C] border-[#FCE588] shadow-xs'
                        : 'bg-[#084C66]/90 text-white border-sky-300/35 hover:border-[#F7D774]/70'
                    }`}
                  >
                    <span>{item.shortLabel}</span>
                    <span aria-hidden="true" className="text-[11px] leading-none">{item.flag}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Mobile Language Selector */}
            <div className="md:hidden flex items-center gap-1 rounded-full border border-sky-300/40 bg-[#084C66] px-2 min-h-[34px]">
              <Globe className="w-3.5 h-3.5 text-[#F7D774] shrink-0" />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="bg-transparent text-[11px] font-bold text-white focus:outline-none cursor-pointer max-w-[68px]"
              >
                {(Object.keys(LANGUAGE_META) as Language[]).map((code) => (
                  <option key={code} value={code} className="bg-[#05384C] text-white">
                    {LANGUAGE_META[code].native}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <PWAInstallButton lang={lang} />
            </div>

            <button
              onClick={() => navigateTo(route === 'admin' ? 'menu' : 'admin')}
              title={t.navAdmin}
              aria-label={t.navAdmin}
              className={`min-h-[34px] sm:min-h-[36px] min-w-[34px] sm:min-w-[36px] px-2.5 rounded-full border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                route === 'admin'
                  ? 'bg-gradient-to-b from-[#FCE588] to-[#D49B2A] border-[#FCE588] text-[#05384C]'
                  : 'bg-[#084C66] border-[#D49B2A]/45 text-[#F7D774] hover:bg-[#0B5D7C]'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t.navAdmin}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {(route === 'menu' || route === 'tracker') && (
          <CustomerMenuView
            lang={lang}
            onLanguageChange={setLang}
            currency={currency}
            onCurrencyChange={setCurrency}
            settings={settings}
            categories={categories}
            items={items}
            reviews={reviews}
            deals={deals}
            tableNumber={tableNumber}
            onTableChange={setTableNumber}
            activeOrder={activeOrder}
            onPlaceOrder={handlePlaceOrder}
            onLookupOrder={handleLookupOrder}
            onSubmitReview={handleSubmitReview}
            onOpenReceipt={(o) => setReceiptOrder(o)}
            subView={route === 'tracker' ? 'tracker' : 'menu'}
            onChangeSubView={(v) => navigateTo(v)}
            alertsEnabled={alertsEnabled}
            onEnableAlerts={handleEnableAlerts}
            openCartSignal={openCartSignal}
            openQrSignal={openQrSignal}
            closeModalSignal={closeModalSignal}
            onModalStateChange={setMenuModalOpen}
            onCartCountChange={setCartCount}
          />
        )}

        {route === 'admin' && (
          <Suspense
            fallback={
              <div className="max-w-7xl mx-auto px-4 py-12 text-center text-sm text-slate-500">
                ...
              </div>
            }
          >
            <AdminDashboardView
              lang={lang}
              currency={currency}
              onChangeLang={setLang}
              onChangeCurrency={setCurrency}
              settings={settings}
              categories={categories}
              items={items}
              orders={orders}
              inventory={inventory}
              deals={deals}
              backups={backups}
              expenses={expenses}
              custodyRecords={custodyRecords}
              pendingSyncCount={pendingSyncCount}
              onSyncOfflineQueue={syncOfflineQueue}
              isAdmin={isStaff}
              isDemoMode={isDemoMode}
              staffRole={effectiveRole}
              userEmail={user?.email || null}
              userUid={user?.uid || null}
              staffMembers={staffMembers}
              staffInvites={staffInvites}
              shifts={shifts}
              auditLogs={auditLogs}
              onSignIn={async () => {
                await signInWithGoogle();
              }}
              onSignOut={async () => {
                await signOutAdmin();
                setIsDemoMode(false);
              }}
              onEnableDemo={() => setIsDemoMode(true)}
              onPreviewRoleChange={(r) => setDemoRole(r)}
              onSeedCloud={handleSeedCloud}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onUpdateOrderInvoice={handleUpdateOrderInvoice}
              onSavePosOrder={handleSavePosOrder}
              onSavePastOrder={handleSavePastOrder}
              onDeleteOrder={handleDeleteOrder}
              onSaveExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
              onSaveCustody={handleSaveCustody}
              onDeleteCustody={handleDeleteCustody}
              onSaveMenuItem={handleSaveMenuItem}
              onDeleteMenuItem={handleDeleteMenuItem}
              onSaveInventoryItem={handleSaveInventoryItem}
              onDeleteInventoryItem={handleDeleteInventoryItem}
              onSaveDeal={handleSaveDeal}
              onCreateBackup={handleCreateBackup}
              onRestoreBackup={handleRestoreBackup}
              onSaveSettings={handleSaveSettings}
              onOpenShift={handleOpenShift}
              onCloseShift={handleCloseShift}
              onSaveStaffMember={handleSaveStaffMember}
              onDeleteStaffMember={handleDeleteStaffMember}
              onSaveStaffInvite={handleSaveStaffInvite}
              onDeleteStaffInvite={handleDeleteStaffInvite}
              onOpenReceipt={(o) => setReceiptOrder(o)}
              onBackToMenu={() => navigateTo('menu')}
              externalEditingOrder={externalEditingOrder}
              onClearExternalEditingOrder={() => setExternalEditingOrder(null)}
            />
          </Suspense>
        )}

        {route === 'support' && (
          <Suspense
            fallback={
              <div className="max-w-6xl mx-auto px-4 py-12 text-center text-sm text-slate-500">
                ...
              </div>
            }
          >
            <SupportAndMobileView
              lang={lang}
              tickets={tickets}
              isAdmin={isOwnerOrManager}
              onSubmitTicket={handleSubmitTicket}
              onResolveTicket={handleResolveTicket}
            />
          </Suspense>
        )}
      </main>

      {/* Luxury Deep-Ocean Bottom Dock (Home · My Order · Track Order · About/Support · Gold Scan QR) */}
      {route !== 'admin' && (
        <nav
          aria-label="Customer Navigation"
          className="no-print fixed bottom-0 left-0 right-0 z-40 bg-[#05384C] text-[#F7D774] border-t-2 border-[#D49B2A]/60 shadow-[0_-6px_24px_rgba(5,56,76,0.28)]"
        >
          <div className="max-w-4xl mx-auto px-1.5 sm:px-4 h-16 grid grid-cols-[1fr_1fr_1fr_1fr_auto] items-center gap-0.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                navigateTo('menu');
                if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                route === 'menu' ? 'text-[#FCE588]' : 'text-sky-100/75 hover:text-[#FCE588]'
              }`}
            >
              <Home className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="truncate max-w-full">{t.navMenu}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigateTo('menu');
                setOpenCartSignal((n) => n + 1);
              }}
              className="relative min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold text-sky-100/85 hover:text-[#FCE588] border-s border-[#D49B2A]/25 transition-colors cursor-pointer"
            >
              <span className="relative inline-flex">
                <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-[#F7D774]" />
                {cartCount > 0 && (
                  <span className=" -top-1.5 -end-2.5 absolute min-w-[16px] h-[16px] px-1 rounded-full bg-[#B91C1C] text-white text-[9px] font-bold flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </span>
              <span className="truncate max-w-full">{t.myOrderTab}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('tracker')}
              className={`min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold border-s border-[#D49B2A]/25 transition-colors cursor-pointer ${
                route === 'tracker' ? 'text-[#FCE588]' : 'text-sky-100/80 hover:text-[#FCE588]'
              }`}
            >
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="truncate max-w-full">{t.navTracker}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('support')}
              className={`min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold border-s border-[#D49B2A]/25 transition-colors cursor-pointer ${
                route === 'support' ? 'text-[#FCE588]' : 'text-sky-100/80 hover:text-[#FCE588]'
              }`}
            >
              <Info className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="truncate max-w-full">{t.navSupport}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigateTo('menu');
                setOpenQrSignal((n) => n + 1);
              }}
              className="shrink-0 ms-0.5 sm:ms-2 px-2.5 sm:px-4 py-2 rounded-xl bg-gradient-to-b from-[#FCE588] via-[#E8BA4A] to-[#C88E22] text-[#05384C] border border-[#FFF2B2] shadow-md hover:brightness-105 transition-all flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>{t.scanQrTab}</span>
            </button>
          </div>
        </nav>
      )}

      {/* Multi-Currency Thermal Receipt Modal */}
      {receiptOrder && (
        <Suspense fallback={null}>
          <ThermalReceiptModal
            order={receiptOrder}
            settings={settings}
            lang={lang}
            onClose={() => setReceiptOrder(null)}
            onEditInvoice={
              (isStaff || isDemoMode) && effectiveRole !== 'barista'
                ? (ord) => {
                    setExternalEditingOrder(ord);
                    navigateTo('admin');
                  }
                : undefined
            }
          />
        </Suspense>
      )}

      {/* Live Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 end-4 z-50 bg-[#06283D] text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-xl shadow-xl border border-sky-400/30">
          {toastMsg}
        </div>
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
}
