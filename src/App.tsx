import React, { Suspense, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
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
  clearRememberedStaff,
  enqueueOfflineAction,
  getOfflineQueue,
  loadOfflineSnapshot,
  loadRememberedStaff,
  RememberedStaffSession,
  removeOfflineAction,
  saveOfflineSnapshot,
  saveRememberedStaff,
} from './utils/offlineQueue';
import {
  bootstrapLanState,
  deleteLanCustody,
  deleteLanExpense,
  deleteLanInventory,
  deleteLanMenuItem,
  deleteLanOrder,
  fetchLanInfo,
  fetchLanState,
  getNetworkMode,
  getSavedLanServerUrl,
  LanHubInfo,
  lookupLanOrder,
  markLanRecordsSynced,
  NetworkMode,
  normalizeLanBaseUrl,
  patchLanOrder,
  postLanCategory,
  postLanCustody,
  postLanDeal,
  postLanExpense,
  postLanInventory,
  postLanMenuItem,
  postLanOrder,
  postLanReview,
  postLanSettings,
  postLanShift,
  resolveActiveLanBaseUrl,
  setNetworkMode as persistNetworkMode,
  setSavedLanServerUrl as persistLanServerUrl,
  subscribeLanEvents,
} from './utils/lanSync';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { Clock, Globe, Home, Info, Lock, QrCode, ShoppingCart } from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogleCredential,
  signInWithGoogleGsiDirect,
  signInWithGoogleSafe,
  signOutAdmin,
  testConnection,
} from './lib/firebase';
import {
  closeSystemBrowser,
  ensureNativeNotificationChannel,
  isCapacitorNative,
  openSystemBrowser,
  registerNativeBackButton,
  registerNativeDeepLink,
  startNativeBackgroundMonitor,
  stopNativeBackgroundMonitor,
  syncNativeStatusBar,
} from './utils/capacitorBridge';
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
import { decodeBluetoothOrder } from './utils/bluetoothOrderProtocol';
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
import { getAppTheme } from './constants/themes';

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
  getNotificationPermissionState,
  playOrderAlertChime,
  requestBackgroundNotificationPermission,
  setActiveOrderAlertTone,
  showBackgroundNotification,
} from './utils/audioAndAlerts';
import { getItemName } from './components/LocalizedHelper';
import { getItemPriceInCurrency } from './utils/currency';

type AppRoute = 'menu' | 'tracker' | 'admin' | 'support';

const APK_AUTH_BRIDGE_URL =
  'https://ais-pre-j5zq7w5wz27pohzctxhsfr-549757089254.europe-west2.run.app/?apkAuth=1';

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

function withNetworkTimeout<T>(promise: Promise<T>, ms = 3500): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('network_timeout'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isNetworkFailure(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('deadline') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  );
}

function mergeById<T extends { id: string }>(current: T[], incoming: T[], prependNew = true): T[] {
  const map = new Map<string, T>();
  for (const item of current) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (item?.id) map.set(item.id, { ...(map.get(item.id) || {}), ...item });
  }
  const merged = Array.from(map.values());
  if (!prependNew) return merged;
  return merged;
}

export default function App() {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const isApkAuthBridge = params.get('apkAuth') === '1';
  const initialTable = params.get('room') || params.get('table') || '';
  const initialTrackId = params.get('track') || safeGetStorage('freshly_bluetooth_last_order_id');
  const [isNativeApp] = useState<boolean>(() => isCapacitorNative());
  const [bridgeDeepLink, setBridgeDeepLink] = useState<string | null>(null);
  const [bridgeBusy, setBridgeBusy] = useState(false);
  const [bridgeErr, setBridgeErr] = useState<string | null>(null);

  const [lang, setLang] = useState<Language>(() => {
    const saved = safeGetStorage('freshly_bluetooth_lang');
    if (saved && ['ar', 'en', 'fr', 'de', 'ru'].includes(saved)) return saved as Language;
    return 'ar';
  });
  const [currency, setCurrency] = useState<Currency>(() => {
    const saved = safeGetStorage('freshly_bluetooth_currency');
    if (saved && ['EGP', 'EUR', 'USD'].includes(saved)) return saved as Currency;
    return 'EGP';
  });

  const [route, setRoute] = useState<AppRoute>(params.get('track') ? 'tracker' : 'menu');
  const [tableNumber, setTableNumber] = useState<string>(initialTable);

  const initialSnapshotRef = useRef(loadOfflineSnapshot());
  const isBrowserOnline = useOnlineStatus();

  // Auth & Staff RBAC state (supports Cloud Auth + Offline/LAN Remembered Staff Session)
  const [user, setUser] = useState<User | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [staffPermissions, setStaffPermissions] = useState<StaffPermissions | null>(null);
  const [rememberedStaff, setRememberedStaff] = useState<RememberedStaffSession | null>(() => loadRememberedStaff());
  const [offlineStaffUnlocked, setOfflineStaffUnlocked] = useState<boolean>(false);
  const [demoRole, setDemoRole] = useState<StaffRole>('owner');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [authErrorMsg, setAuthErrorMsg] = useState<string | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => safeNotificationsGranted());

  // Network Mode & Local Internal LAN Hub State
  const [networkMode, setNetworkModeState] = useState<NetworkMode>(() => getNetworkMode());
  const [lanServerUrl, setLanServerUrlState] = useState<string>(() => getSavedLanServerUrl());
  const [lanConnected, setLanConnected] = useState<boolean>(false);
  const [lanHubInfo, setLanHubInfo] = useState<LanHubInfo | null>(null);

  const effectiveStaffRole: StaffRole | null =
    staffRole ?? (offlineStaffUnlocked && rememberedStaff ? rememberedStaff.role : null);
  const effectiveStaffPermissions: StaffPermissions | null =
    staffPermissions ?? (offlineStaffUnlocked && rememberedStaff ? rememberedStaff.permissions : null);
  const isStaff = effectiveStaffRole !== null;
  const isCloudStaff = staffRole !== null;
  const isPureDemo = isDemoMode && !isStaff;
  const isOwnerOrManager = effectiveStaffRole === 'owner' || effectiveStaffRole === 'manager';
  const effectiveRole: StaffRole = effectiveStaffRole ?? demoRole;
  const canUseCloud = networkMode !== 'lan' && isBrowserOnline;
  const activeLanBase =
    networkMode === 'cloud' ? '' : normalizeLanBaseUrl(lanServerUrl) || resolveActiveLanBaseUrl();

  // Domain State (hydrated immediately from local persistent snapshot, then synced live with Firestore & LAN)
  const snap0 = initialSnapshotRef.current;
  const [settings, setSettings] = useState<CafeSettings>(() => snap0?.settings || DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<MenuCategory[]>(() =>
    snap0?.categories?.length ? snap0.categories : INITIAL_CATEGORIES
  );
  const [items, setItems] = useState<MenuItem[]>(() =>
    snap0?.items?.length ? snap0.items : INITIAL_MENU_ITEMS
  );
  const [reviews, setReviews] = useState<ItemReview[]>(() =>
    snap0?.reviews?.length ? snap0.reviews : INITIAL_REVIEWS
  );
  const [deals, setDeals] = useState<ExclusiveDeal[]>(() =>
    snap0?.deals?.length ? snap0.deals : INITIAL_DEALS
  );
  const [orders, setOrders] = useState<CafeOrder[]>(() => snap0?.orders || []);
  const [inventory, setInventory] = useState<InventoryItem[]>(() =>
    snap0?.inventory?.length ? snap0.inventory : INITIAL_INVENTORY
  );
  const [backups, setBackups] = useState<CloudBackup[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(() => snap0?.staffMembers || []);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>(() => snap0?.staffInvites || []);
  const [shifts, setShifts] = useState<ShiftReport[]>(() => snap0?.shifts || []);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>(() => snap0?.expenses || []);
  const [custodyRecords, setCustodyRecords] = useState<CustodyRecord[]>(() => snap0?.custodyRecords || []);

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
  // Native BLE cashier receiver: accept only validated, versioned envelopes.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleBluetoothOrder = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      try {
        const bytes = new TextEncoder().encode(JSON.stringify(detail));
        const decoded = decodeBluetoothOrder(bytes);
        if (!decoded.ok) {
          console.warn('Rejected Bluetooth order:', decoded.reason);
          return;
        }
        const incoming = decoded.envelope.order;
        if (seenOrderIdsRef.current.has(incoming.id) || orders.some((o) => o.id === incoming.id)) {
          return;
        }
        seenOrderIdsRef.current.add(incoming.id);
        const normalizedOrder: CafeOrder = {
          ...incoming,
          createdAt: incoming.createdAt || decoded.envelope.sentAt,
          updatedAt: incoming.updatedAt || decoded.envelope.sentAt,
        };
        const nextQueue = enqueueOfflineAction({
          id: normalizedOrder.id,
          type: 'order',
          createdAtMs: Date.now(),
          payload: normalizedOrder,
        });
        setPendingSyncCount(nextQueue.length);
        setOrders((prev) => [normalizedOrder, ...prev.filter((o) => o.id !== normalizedOrder.id)]);
        if (normalizedOrder.status === 'pending' && settingsRef.current.soundAlertsEnabled) {
          playOrderAlertChime('new_order', settingsRef.current.orderAlertTone);
        }
        showToast(`Bluetooth · #${normalizedOrder.orderNumber}`);
      } catch (error) {
        console.warn('Bluetooth order processing failed:', error);
      }
    };
    window.addEventListener('freshly:bluetooth-order', handleBluetoothOrder);
    return () => window.removeEventListener('freshly:bluetooth-order', handleBluetoothOrder);
  }, [orders]);

  const initialOrdersLoadedRef = useRef<boolean>(false);
  const lastTrackedStatusRef = useRef<string | null>(null);
  const routeHistoryRef = useRef<AppRoute[]>([params.get('track') ? 'tracker' : 'menu']);
  const lastBackPressAtRef = useRef<number>(0);
  const lastHandledDeepLinkRef = useRef<string>('');
  const langRef = useRef<Language>(lang);
  langRef.current = lang;
  const tRef = useRef(TRANSLATIONS[lang]);
  const settingsRef = useRef<CafeSettings>(DEFAULT_SETTINGS);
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

  // Smart Mobile Back Button: Close active modal first -> scroll top -> previous screen -> double-back guard on menu
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      window.history.pushState({ freshlyGuard: true }, '');
    } catch {
      // Ignore if history push is restricted
    }

    const handleBackAction = (): boolean => {
      const snap = latestNavStateRef.current;
      if (snap.hasReceipt) {
        setReceiptOrder(null);
        return true;
      }
      if (snap.hasMenuModal) {
        setCloseModalSignal((n) => n + 1);
        return true;
      }

      if (window.scrollY > 80) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }

      if (routeHistoryRef.current.length > 1) {
        routeHistoryRef.current.pop();
        const prevRoute = routeHistoryRef.current[routeHistoryRef.current.length - 1] || 'menu';
        setRoute(prevRoute);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }

      if (snap.route !== 'menu') {
        routeHistoryRef.current = ['menu'];
        setRoute('menu');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      }

      const now = Date.now();
      if (now - lastBackPressAtRef.current < 2000) {
        lastBackPressAtRef.current = 0;
        return false;
      }
      lastBackPressAtRef.current = now;
      const exitPrompt =
        langRef.current === 'ar'
          ? 'اضغط زر الرجوع مرة أخرى للخروج'
          : 'Press back again to exit';
      setToastMsg(exitPrompt);
      setTimeout(() => setToastMsg((curr) => (curr === exitPrompt ? null : curr)), 2000);
      return true;
    };

    const handlePopState = () => {
      const handled = handleBackAction();
      if (handled) {
        try {
          window.history.pushState({ freshlyGuard: true }, '');
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    const unsubNativeBack = registerNativeBackButton(handleBackAction);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      unsubNativeBack();
    };
  }, []);

  // Native Deep Link Google Auth Return Handler (freshly://auth?idToken=...&accessToken=...)
  useEffect(() => {
    if (!isNativeApp) return undefined;
    return registerNativeDeepLink(async (rawUrl) => {
      if (!rawUrl || !rawUrl.startsWith('freshly://auth')) return;
      if (lastHandledDeepLinkRef.current === rawUrl) return;
      lastHandledDeepLinkRef.current = rawUrl;

      navigateTo('admin');
      closeSystemBrowser().catch(() => {});

      try {
        const delimIdx = rawUrl.search(/[?#]/);
        const queryOrHash = delimIdx >= 0 ? rawUrl.slice(delimIdx + 1).replace(/#/g, '&') : '';
        const qp = new URLSearchParams(queryOrHash);
        const idToken = qp.get('idToken');
        const accessToken = qp.get('accessToken');
        const res = await signInWithGoogleCredential(idToken, accessToken);
        if (res.ok) {
          setAuthErrorMsg(null);
        } else {
          const detail = res.errorCode || res.errorMessage || '';
          const msg =
            langRef.current === 'ar'
              ? `تعذر إتمام تسجيل الدخول عبر Google${detail ? ` (${detail})` : ''}. يمكنك المحاولة مرة أخرى.`
              : `Google Sign-In did not complete${detail ? ` (${detail})` : ''}. Please try again.`;
          setAuthErrorMsg(msg);
          showToast(msg);
        }
      } catch (err) {
        const msg =
          langRef.current === 'ar'
            ? 'تعذر قراءة بيانات تسجيل الدخول من Google. أعد المحاولة.'
            : `Failed to process Google Sign-In response (${err instanceof Error ? err.message : 'error'}).`;
        setAuthErrorMsg(msg);
        showToast(msg);
      }
    });
  }, [isNativeApp]);

  // Sync and prompt native Android 13+ notification permission on first APK open
  useEffect(() => {
    if (!isNativeApp) return;
    let cancelled = false;
    (async () => {
      const current = await getNotificationPermissionState();
      if (cancelled) return;
      if (current === 'granted') {
        setAlertsEnabled(true);
        return;
      }
      if (current === 'default') {
        const requested = await requestBackgroundNotificationPermission();
        if (!cancelled) {
          setAlertsEnabled(requested === 'granted');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isNativeApp]);

  const t = TRANSLATIONS[lang];
  tRef.current = t;
  settingsRef.current = settings;

  // Sync HTML dir/lang
  useEffect(() => {
    const meta = LANGUAGE_META[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = meta.dir;
    safeSetStorage('freshly_bluetooth_lang', lang);
  }, [lang]);

  useEffect(() => {
    safeSetStorage('freshly_bluetooth_currency', currency);
  }, [currency]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3500);
  };

  // Startup connection check & Auth listener (supports pre-created Staff Invites + Offline Remembered Staff)
  useEffect(() => {
    if (networkMode !== 'lan') {
      testConnection();
    }
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setStaffRole(null);
        setStaffPermissions(null);
        return;
      }
      if ((u.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase() && u.emailVerified) {
        const ownerPerms = resolveEffectivePermissions('owner');
        setAuthErrorMsg(null);
        setStaffRole('owner');
        setStaffPermissions(ownerPerms);
        setOfflineStaffUnlocked(false);
        const sess: RememberedStaffSession = {
          uid: u.uid,
          email: u.email || ADMIN_EMAIL,
          displayName: u.displayName || 'Owner',
          role: 'owner',
          permissions: ownerPerms,
          savedAt: new Date().toISOString(),
        };
        setRememberedStaff(sess);
        saveRememberedStaff(sess);
        return;
      }
      try {
        const adminSnap = await getDoc(doc(db, 'admins', u.uid));
        if (adminSnap.exists() && u.emailVerified) {
          const data = adminSnap.data() as {
            role?: string;
            displayName?: string;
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
            const perms = resolveEffectivePermissions(role, data.permissions);
            setStaffRole(role);
            setStaffPermissions(perms);
            setOfflineStaffUnlocked(false);
            const sess: RememberedStaffSession = {
              uid: u.uid,
              email: u.email || '',
              displayName: data.displayName || u.displayName || undefined,
              role,
              permissions: perms,
              savedAt: new Date().toISOString(),
            };
            setRememberedStaff(sess);
            saveRememberedStaff(sess);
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
            setOfflineStaffUnlocked(false);
            const sess: RememberedStaffSession = {
              uid: u.uid,
              email: u.email,
              displayName: inv.displayName || u.displayName || undefined,
              role: inv.role,
              permissions: claimedPerms,
              savedAt: new Date().toISOString(),
            };
            setRememberedStaff(sess);
            saveRememberedStaff(sess);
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
  }, [networkMode]);

  // Persist local full snapshot continuously (debounced) so offline startup retains all prices, settings & records
  useEffect(() => {
    const timer = setTimeout(() => {
      saveOfflineSnapshot({
        savedAt: new Date().toISOString(),
        settings,
        categories,
        items,
        deals,
        reviews,
        inventory,
        orders: orders.slice(0, 600),
        expenses: expenses.slice(0, 600),
        custodyRecords: custodyRecords.slice(0, 300),
        shifts: shifts.slice(0, 120),
        staffMembers,
        staffInvites,
      });
    }, 650);
    return () => clearTimeout(timer);
  }, [
    settings,
    categories,
    items,
    deals,
    reviews,
    inventory,
    orders,
    expenses,
    custodyRecords,
    shifts,
    staffMembers,
    staffInvites,
  ]);

  // Public Storefront Listeners (No Login Needed; skipped only when explicitly locked to LAN-only mode)
  useEffect(() => {
    if (networkMode === 'lan') return undefined;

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
  }, [networkMode]);

  // Single Active Order Tracker Listener (No Login Needed via get by ID)
  useEffect(() => {
    if (!activeOrderId || networkMode === 'lan') return undefined;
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
            if (settings.soundAlertsEnabled) {
              playOrderAlertChime('ready', settings.orderAlertTone);
            }
            showBackgroundNotification(
              settings.cafeName,
              `${next.orderNumber} (${t.roomLabel} ${next.tableNumber}) — ${t.statusReady}`,
              `order-ready-${next.id}`,
              `${import.meta.env.BASE_URL || '/'}?track=${encodeURIComponent(next.id)}`,
              settings.orderAlertTone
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
  }, [activeOrderId, networkMode, settings.cafeName, settings.soundAlertsEnabled, settings.orderAlertTone, t.statusReady, t.roomLabel]);

  // Staff Role-Scoped Real-Time Cloud Listeners (only when live Firebase staff auth is active & not in LAN-only mode)
  useEffect(() => {
    if (!staffRole || networkMode === 'lan') {
      return undefined;
    }

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
      (snap) => {
        const cloudList = snap.docs.map((d) => ({ ...(d.data() as CafeOrder), id: d.id }));
        const liveSettings = settingsRef.current;
        const liveT = tRef.current;
        if (!initialOrdersLoadedRef.current) {
          cloudList.forEach((o) => seenOrderIdsRef.current.add(o.id));
          initialOrdersLoadedRef.current = true;
        } else {
          for (const o of cloudList) {
            if (!seenOrderIdsRef.current.has(o.id)) {
              seenOrderIdsRef.current.add(o.id);
              if (o.status === 'pending') {
                if (liveSettings.soundAlertsEnabled) {
                  playOrderAlertChime('new_order', liveSettings.orderAlertTone);
                }
                showBackgroundNotification(
                  `${liveSettings.cafeName} · New Order #${o.orderNumber}`,
                  `${liveT.roomLabel} ${o.tableNumber} · ${o.customerAlias} (${o.items.length} items)`,
                  `new-order-${o.id}`,
                  import.meta.env.BASE_URL || '/',
                  liveSettings.orderAlertTone
                );
                showToast(`New Order #${o.orderNumber} (${liveT.roomLabel} ${o.tableNumber})`);
              }
            }
          }
        }
        // Preserve any queued/LAN-only orders not yet confirmed in Cloud snapshot
        const queuedOrderIds = new Set(
          getOfflineQueue()
            .filter((q) => q.type === 'order')
            .map((q) => q.id)
        );
        const cloudIds = new Set(cloudList.map((o) => o.id));
        setOrders((prev) => {
          const localUnsynced = prev.filter((o) => !cloudIds.has(o.id) && queuedOrderIds.has(o.id));
          return [...localUnsynced, ...cloudList];
        });
      },
      (err) => {
        console.warn('Orders listener error:', err.message);
      }
    );

    const unsubInv = onSnapshot(
      collection(db, 'inventory'),
      (snap) => {
        if (!snap.empty) {
          setInventory(snap.docs.map((d) => ({ ...(d.data() as InventoryItem), id: d.id })));
        }
      },
      (err) => console.warn('Inventory listener:', err.message)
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
          (err) => console.warn('Shifts listener:', err.message)
        )
      : () => {};

    const unsubBackups = canSeeBackups
      ? onSnapshot(
          query(collection(db, 'backups'), orderBy('createdAt', 'desc')),
          (snap) => {
            setBackups(snap.docs.map((d) => ({ ...(d.data() as CloudBackup), id: d.id })));
          },
          (err) => console.warn('Backups listener:', err.message)
        )
      : () => {};

    const unsubTickets = canSeeAdminTickets
      ? onSnapshot(
          query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc')),
          (snap) => {
            setTickets(snap.docs.map((d) => ({ ...(d.data() as SupportTicket), id: d.id })));
          },
          (err) => console.warn('Tickets listener:', err.message)
        )
      : () => {};

    const unsubStaff = canSeeStaffAdmin
      ? onSnapshot(
          collection(db, 'admins'),
          (snap) => {
            setStaffMembers(snap.docs.map((d) => ({ ...(d.data() as StaffMember), id: d.id })));
          },
          (err) => console.warn('Staff listener:', err.message)
        )
      : () => {};

    const unsubInvites = canSeeStaffAdmin
      ? onSnapshot(
          collection(db, 'staff_invites'),
          (snap) => {
            setStaffInvites(snap.docs.map((d) => ({ ...(d.data() as StaffInvite), id: d.id })));
          },
          (err) => console.warn('Invites listener:', err.message)
        )
      : () => {};

    const unsubAudit = canSeeStaffAdmin
      ? onSnapshot(
          query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc')),
          (snap) => {
            setAuditLogs(snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id })));
          },
          (err) => console.warn('Audit listener:', err.message)
        )
      : () => {};

    const unsubExpenses = canSeeExpenses
      ? onSnapshot(
          query(collection(db, 'expenses'), orderBy('date', 'desc')),
          (snap) => {
            setExpenses(snap.docs.map((d) => ({ ...(d.data() as ExpenseItem), id: d.id })));
          },
          (err) => console.warn('Expenses listener:', err.message)
        )
      : () => {};

    const unsubCustody = canSeeCustody
      ? onSnapshot(
          query(collection(db, 'custody'), orderBy('date', 'desc')),
          (snap) => {
            setCustodyRecords(snap.docs.map((d) => ({ ...(d.data() as CustodyRecord), id: d.id })));
          },
          (err) => console.warn('Custody listener:', err.message)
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
  }, [staffRole, staffPermissions, networkMode]);

  // Real-Time Internal Network (LAN Hub) Discovery, State Hydration & Live SSE Listener
  useEffect(() => {
    if (!activeLanBase || networkMode === 'cloud') {
      setLanConnected(false);
      setLanHubInfo(null);
      return undefined;
    }

    let cancelled = false;

    const pullLanState = async () => {
      const info = await fetchLanInfo(activeLanBase);
      if (cancelled) return;
      if (!info) {
        setLanConnected(false);
        setLanHubInfo(null);
        return;
      }
      setLanConnected(true);
      setLanHubInfo(info);
      const st = await fetchLanState(activeLanBase);
      if (cancelled || !st) return;

      const preferLanCatalog = networkMode === 'lan' || !isBrowserOnline;
      if (st.settings && (preferLanCatalog || !settingsRef.current?.cafeName)) {
        setSettings((prev) => ({ ...prev, ...(st.settings as CafeSettings) }));
      }
      if (Array.isArray(st.categories) && st.categories.length > 0 && preferLanCatalog) {
        setCategories(st.categories);
      }
      if (Array.isArray(st.items) && st.items.length > 0 && preferLanCatalog) {
        setItems(st.items);
      }
      if (Array.isArray(st.deals) && st.deals.length > 0 && preferLanCatalog) {
        setDeals(st.deals);
      }
      if (Array.isArray(st.reviews) && st.reviews.length > 0) {
        setReviews((prev) => mergeById(prev, st.reviews, false));
      }
      if (Array.isArray(st.inventory) && st.inventory.length > 0 && preferLanCatalog) {
        setInventory(st.inventory);
      }
      if (Array.isArray(st.orders) && st.orders.length > 0) {
        st.orders.forEach((o) => {
          if (o?.id) seenOrderIdsRef.current.add(o.id);
        });
        setOrders((prev) => {
          const merged = mergeById(prev, st.orders, true);
          return merged;
        });
        if (activeOrderId) {
          const match = st.orders.find((o) => o.id === activeOrderId);
          if (match) setActiveOrder(match);
        }
      }
      if (Array.isArray(st.expenses) && st.expenses.length > 0) {
        setExpenses((prev) => mergeById(prev, st.expenses, true));
      }
      if (Array.isArray(st.custodyRecords) && st.custodyRecords.length > 0) {
        setCustodyRecords((prev) => mergeById(prev, st.custodyRecords, true));
      }
      if (Array.isArray(st.shifts) && st.shifts.length > 0) {
        setShifts((prev) => mergeById(prev, st.shifts, true));
      }
    };

    pullLanState();
    const pollTimer = setInterval(pullLanState, 18000);

    const unsubSse = subscribeLanEvents(
      activeLanBase,
      (eventType, payload) => {
        const liveSettings = settingsRef.current;
        const liveT = tRef.current;

        if (eventType === 'order_created' && payload && typeof payload === 'object') {
          const o = payload as CafeOrder;
          if (!o.id) return;
          const isNewUnseen = !seenOrderIdsRef.current.has(o.id);
          seenOrderIdsRef.current.add(o.id);
          setOrders((prev) => [o, ...prev.filter((x) => x.id !== o.id)]);
          if (activeOrderId === o.id) setActiveOrder(o);
          if (isNewUnseen && o.status === 'pending' && isStaff) {
            if (liveSettings.soundAlertsEnabled) {
              playOrderAlertChime('new_order', liveSettings.orderAlertTone);
            }
            showBackgroundNotification(
              `${liveSettings.cafeName} · ${o.orderNumber}`,
              `${liveT.roomLabel} ${o.tableNumber} · ${o.customerAlias}`,
              `lan-order-${o.id}`,
              import.meta.env.BASE_URL || '/',
              liveSettings.orderAlertTone
            );
            showToast(`LAN #${o.orderNumber} (${liveT.roomLabel} ${o.tableNumber})`);
          }
        } else if (eventType === 'order_updated' && payload && typeof payload === 'object') {
          const o = payload as CafeOrder;
          if (!o.id) return;
          setOrders((prev) => {
            const exists = prev.some((x) => x.id === o.id);
            return exists ? prev.map((x) => (x.id === o.id ? { ...x, ...o } : x)) : [o, ...prev];
          });
          if (activeOrderId === o.id) {
            setActiveOrder((prev) => {
              if (prev && prev.status !== 'ready' && o.status === 'ready') {
                if (liveSettings.soundAlertsEnabled) {
                  playOrderAlertChime('ready', liveSettings.orderAlertTone);
                }
                showToast(`${o.orderNumber}: ${liveT.statusReady}`);
              }
              return { ...(prev || {}), ...o };
            });
          }
        } else if (eventType === 'order_deleted' && payload && typeof payload === 'object') {
          const { id } = payload as { id?: string };
          if (id) setOrders((prev) => prev.filter((x) => x.id !== id));
        } else if (eventType === 'expense_saved' && payload && typeof payload === 'object') {
          const ex = payload as ExpenseItem;
          if (ex.id) setExpenses((prev) => mergeById(prev, [ex], true));
        } else if (eventType === 'expense_deleted' && payload && typeof payload === 'object') {
          const { id } = payload as { id?: string };
          if (id) setExpenses((prev) => prev.filter((x) => x.id !== id));
        } else if (eventType === 'custody_saved' && payload && typeof payload === 'object') {
          const cu = payload as CustodyRecord;
          if (cu.id) setCustodyRecords((prev) => mergeById(prev, [cu], true));
        } else if (eventType === 'custody_deleted' && payload && typeof payload === 'object') {
          const { id } = payload as { id?: string };
          if (id) setCustodyRecords((prev) => prev.filter((x) => x.id !== id));
        } else if (eventType === 'settings_updated' && payload && typeof payload === 'object') {
          setSettings((prev) => ({ ...prev, ...(payload as CafeSettings) }));
        } else if (eventType === 'menu_updated' || eventType === 'inventory_updated' || eventType === 'deals_updated' || eventType === 'shifts_updated' || eventType === 'state_synced') {
          pullLanState();
        }
      },
      (connected) => {
        if (!cancelled) setLanConnected(connected);
      }
    );

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      unsubSse();
    };
  }, [activeLanBase, networkMode, isBrowserOnline, isStaff, activeOrderId]);

  const syncOfflineQueue = async () => {
    const queue = getOfflineQueue();
    let syncedCount = 0;

    // Step 1: Flush local persistent Offline Queue to Cloud Firestore (when online) and/or LAN Hub
    if (queue.length > 0) {
      for (const action of queue) {
        try {
          if (action.type === 'order') {
            const o = action.payload;
            if (activeLanBase && lanConnected) {
              await postLanOrder({ ...o, cloudSynced: canUseCloud }, activeLanBase);
            }
            if (!canUseCloud) continue;
            const isGuestOrder = !isCloudStaff && o.status === 'pending';
            const createdTs =
              !isGuestOrder && typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt))
                ? Timestamp.fromDate(new Date(o.createdAt))
                : serverTimestamp();
            await withNetworkTimeout(
              setDoc(doc(db, 'orders', o.id), {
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
                notes: (o.notes || '').slice(0, 300),
                createdAt: createdTs,
                updatedAt: serverTimestamp(),
              }),
              4500
            );
            if (activeLanBase) markLanRecordsSynced({ orderIds: [o.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'order_update') {
            if (!canUseCloud || !isCloudStaff) continue;
            const u = action.payload;
            await withNetworkTimeout(
              updateDoc(doc(db, 'orders', u.id), {
                items: u.items,
                subtotal: u.subtotal,
                taxAmount: u.taxAmount,
                serviceAmount: u.serviceAmount,
                totalAmount: u.totalAmount,
                currency: u.currency,
                paymentMethod: u.paymentMethod,
                paymentStatus: u.paymentStatus,
                status: u.status,
                tableNumber: u.tableNumber.slice(0, 24),
                customerAlias: (u.customerAlias || `Room ${u.tableNumber}`).slice(0, 60),
                notes: (u.notes || '').slice(0, 300),
                updatedAt: serverTimestamp(),
              }),
              4500
            );
            if (activeLanBase) markLanRecordsSynced({ orderIds: [u.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'order_delete') {
            if (!canUseCloud || !isCloudStaff) continue;
            await withNetworkTimeout(deleteDoc(doc(db, 'orders', action.payload.id)), 4500);
            if (activeLanBase) markLanRecordsSynced({ deletedOrderIds: [action.payload.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'expense') {
            if (!canUseCloud || !isCloudStaff) continue;
            const ex = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'expenses', ex.id), {
                title: ex.title.slice(0, 120),
                category: ex.category,
                amount: Number(ex.amount),
                currency: ex.currency,
                notes: (ex.notes || '').slice(0, 300),
                date: ex.date.slice(0, 30),
                createdBy: (ex.createdBy || user?.email || 'staff').slice(0, 120),
                createdAt: serverTimestamp(),
              }),
              4500
            );
            if (activeLanBase) markLanRecordsSynced({ expenseIds: [ex.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'expense_delete') {
            if (!canUseCloud || !isCloudStaff) continue;
            await withNetworkTimeout(deleteDoc(doc(db, 'expenses', action.payload.id)), 4500);
            if (activeLanBase) markLanRecordsSynced({ deletedExpenseIds: [action.payload.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'custody') {
            if (!canUseCloud || !isCloudStaff) continue;
            const cu = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'custody', cu.id), {
                title: cu.title.slice(0, 120),
                holderName: cu.holderName.slice(0, 80),
                amount: Number(cu.amount) || 0,
                spentAmount: Number(cu.spentAmount) || 0,
                currency: cu.currency,
                status: cu.status,
                date: cu.date.slice(0, 30),
                notes: (cu.notes || '').slice(0, 300),
                createdBy: (cu.createdBy || user?.email || 'staff').slice(0, 120),
                createdAt: serverTimestamp(),
              }),
              4500
            );
            if (activeLanBase) markLanRecordsSynced({ custodyIds: [cu.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'custody_delete') {
            if (!canUseCloud || !isCloudStaff) continue;
            await withNetworkTimeout(deleteDoc(doc(db, 'custody', action.payload.id)), 4500);
            if (activeLanBase) markLanRecordsSynced({ deletedCustodyIds: [action.payload.id] }, activeLanBase).catch(() => {});
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'menu_item') {
            if (!canUseCloud || !isCloudStaff) continue;
            const it = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'menu_items', it.id), {
                categoryId: it.categoryId,
                priceUsd: Number(it.priceUsd) || 0,
                priceEgp: Number(it.priceEgp) || 0,
                priceEur: Number(it.priceEur) || 0,
                imageUrl: (it.imageUrl || '/freshly-images/ic_classic.webp').slice(0, 350000),
                available: Boolean(it.available),
                featured: Boolean(it.featured),
                prepMinutes: Math.min(180, Math.max(1, Number(it.prepMinutes) || 5)),
                calories: Math.min(5000, Math.max(0, Number(it.calories) || 0)),
                inventoryId: (it.inventoryId || '').slice(0, 64),
                nameAr: (it.nameAr || it.nameEn || 'Drink').slice(0, 100),
                nameEn: (it.nameEn || it.nameAr || 'Drink').slice(0, 100),
                nameFr: (it.nameFr || it.nameEn || it.nameAr || 'Boisson').slice(0, 100),
                nameDe: (it.nameDe || it.nameEn || it.nameAr || 'Getränk').slice(0, 100),
                nameRu: (it.nameRu || it.nameEn || it.nameAr || 'Напиток').slice(0, 100),
                descAr: (it.descAr || '').slice(0, 300),
                descEn: (it.descEn || '').slice(0, 300),
                descFr: (it.descFr || '').slice(0, 300),
                descDe: (it.descDe || '').slice(0, 300),
                descRu: (it.descRu || '').slice(0, 300),
                updatedAt: serverTimestamp(),
              }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'menu_item_delete') {
            if (!canUseCloud || !isCloudStaff) continue;
            await withNetworkTimeout(deleteDoc(doc(db, 'menu_items', action.payload.id)), 4500);
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'menu_category') {
            if (!canUseCloud || !isCloudStaff) continue;
            const c = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'menu_categories', c.id), {
                slug: c.slug,
                iconName: c.iconName,
                sortOrder: c.sortOrder,
                nameAr: c.nameAr,
                nameEn: c.nameEn,
                nameFr: c.nameFr,
                nameDe: c.nameDe,
                nameRu: c.nameRu,
                imageUrl: c.imageUrl || '',
              }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'inventory') {
            if (!canUseCloud || !isCloudStaff) continue;
            const iv = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'inventory', iv.id), {
                sku: (iv.sku || 'SKU').slice(0, 40),
                nameAr: (iv.nameAr || iv.nameEn || 'Item').slice(0, 80),
                nameEn: (iv.nameEn || iv.nameAr || 'Item').slice(0, 80),
                unit: (iv.unit || 'unit').slice(0, 20),
                quantity: Math.max(0, Number(iv.quantity) || 0),
                minThreshold: Math.max(0, Number(iv.minThreshold) || 0),
                costPerUnitUsd: Math.max(0, Number(iv.costPerUnitUsd) || 0),
                supplier: (iv.supplier || '').slice(0, 80),
                updatedAt: serverTimestamp(),
              }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'inventory_delete') {
            if (!canUseCloud || !isCloudStaff) continue;
            await withNetworkTimeout(deleteDoc(doc(db, 'inventory', action.payload.id)), 4500);
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'settings') {
            if (!canUseCloud || !isCloudStaff) continue;
            const s = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'cafe_settings', 'storefront'), {
                ...s,
                updatedAt: serverTimestamp(),
              }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'deal') {
            if (!canUseCloud || !isCloudStaff) continue;
            const d = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'deals', d.id), { ...d, createdAt: serverTimestamp() }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'shift') {
            if (!canUseCloud || !isCloudStaff) continue;
            const sh = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'shifts', sh.id), {
                ...sh,
                openedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          } else if (action.type === 'review') {
            if (!canUseCloud) continue;
            const r = action.payload;
            await withNetworkTimeout(
              setDoc(doc(db, 'reviews', r.id), {
                itemId: r.itemId,
                authorName: r.authorName,
                rating: r.rating,
                comment: r.comment,
                language: r.language,
                createdAt: serverTimestamp(),
              }),
              4500
            );
            removeOfflineAction(action.id, action.type);
            syncedCount += 1;
          }
        } catch {
          // Keep in queue if still offline or permission not ready
        }
      }
    }

    // Step 2: Cashier LAN <-> Cloud Dual Bridge (upload LAN-only orders/expenses/custody to Cloud + push Cloud catalog to LAN)
    if (isCloudStaff && user && canUseCloud && activeLanBase && lanConnected) {
      try {
        const lanState = await fetchLanState(activeLanBase);
        if (lanState) {
          const syncedOrderIds: string[] = [];
          const syncedExpenseIds: string[] = [];
          const syncedCustodyIds: string[] = [];

          for (const o of lanState.orders || []) {
            if (o.cloudSynced === false) {
              try {
                const createdTs =
                  typeof o.createdAt === 'string' && !Number.isNaN(Date.parse(o.createdAt))
                    ? Timestamp.fromDate(new Date(o.createdAt))
                    : serverTimestamp();
                await withNetworkTimeout(
                  setDoc(doc(db, 'orders', o.id), {
                    orderNumber: (o.orderNumber || 'FR-LAN').slice(0, 32),
                    tableNumber: (o.tableNumber || '1').slice(0, 24),
                    customerAlias: (o.customerAlias || `Room ${o.tableNumber || '1'}`).slice(0, 60),
                    items: o.items || [],
                    currency: o.currency || 'EGP',
                    subtotal: Number(o.subtotal) || 0,
                    taxAmount: Number(o.taxAmount) || 0,
                    serviceAmount: Number(o.serviceAmount) || 0,
                    totalAmount: Number(o.totalAmount) || 0,
                    paymentMethod: o.paymentMethod || 'cash',
                    paymentStatus: o.paymentStatus || 'pending_cash',
                    paymentRef: (o.paymentRef || 'LAN-SYNC').slice(0, 64),
                    status: o.status || 'pending',
                    language: o.language || 'ar',
                    notes: (o.notes || '').slice(0, 300),
                    createdAt: createdTs,
                    updatedAt: serverTimestamp(),
                  }),
                  4500
                );
                syncedOrderIds.push(o.id);
                syncedCount += 1;
              } catch {
                // Skip and retry next sync
              }
            }
          }

          for (const ex of lanState.expenses || []) {
            if (ex.cloudSynced === false) {
              try {
                await withNetworkTimeout(
                  setDoc(doc(db, 'expenses', ex.id), {
                    title: ex.title.slice(0, 120),
                    category: ex.category,
                    amount: Number(ex.amount) || 0,
                    currency: ex.currency,
                    notes: (ex.notes || '').slice(0, 300),
                    date: ex.date.slice(0, 30),
                    createdBy: (ex.createdBy || user.email || 'staff').slice(0, 120),
                    createdAt: serverTimestamp(),
                  }),
                  4500
                );
                syncedExpenseIds.push(ex.id);
                syncedCount += 1;
              } catch {
                // Retry next cycle
              }
            }
          }

          for (const cu of lanState.custodyRecords || []) {
            if (cu.cloudSynced === false) {
              try {
                await withNetworkTimeout(
                  setDoc(doc(db, 'custody', cu.id), {
                    title: cu.title.slice(0, 120),
                    holderName: cu.holderName.slice(0, 80),
                    amount: Number(cu.amount) || 0,
                    spentAmount: Number(cu.spentAmount) || 0,
                    currency: cu.currency,
                    status: cu.status,
                    date: cu.date.slice(0, 30),
                    notes: (cu.notes || '').slice(0, 300),
                    createdBy: (cu.createdBy || user.email || 'staff').slice(0, 120),
                    createdAt: serverTimestamp(),
                  }),
                  4500
                );
                syncedCustodyIds.push(cu.id);
                syncedCount += 1;
              } catch {
                // Retry next cycle
              }
            }
          }

          if (syncedOrderIds.length || syncedExpenseIds.length || syncedCustodyIds.length) {
            await markLanRecordsSynced(
              {
                orderIds: syncedOrderIds,
                expenseIds: syncedExpenseIds,
                custodyIds: syncedCustodyIds,
              },
              activeLanBase
            );
          }
        }

        // Push latest Cloud storefront & catalog down to the local LAN Hub so it is always warm offline
        await bootstrapLanState(
          {
            settings,
            categories,
            items,
            deals,
            inventory,
            orders: orders.slice(0, 400),
            expenses: expenses.slice(0, 400),
            custodyRecords: custodyRecords.slice(0, 200),
            shifts: shifts.slice(0, 80),
          },
          activeLanBase
        );
      } catch {
        // Ignore bridge failure; will retry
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
      if (canUseCloud && (getOfflineQueue().length > 0 || (isCloudStaff && lanConnected))) {
        syncOfflineQueue();
      }
      return () => window.removeEventListener('online', handleOnline);
    }
    return undefined;
  }, [isCloudStaff, user?.email, canUseCloud, lanConnected, activeLanBase]);

  // Periodically push live Cloud menu/settings/orders to LAN Hub so Cashier PC stays synchronized for LAN devices
  useEffect(() => {
    if (!isCloudStaff || !activeLanBase || !lanConnected || networkMode === 'lan') return undefined;
    const timer = setTimeout(() => {
      bootstrapLanState(
        {
          settings,
          categories,
          items,
          deals,
          inventory,
          orders: orders.slice(0, 300),
          expenses: expenses.slice(0, 300),
          custodyRecords: custodyRecords.slice(0, 150),
        },
        activeLanBase
      ).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [isCloudStaff, activeLanBase, lanConnected, networkMode, settings, categories, items, deals, inventory, orders.length, expenses.length, custodyRecords.length]);

  const handleEnableAlerts = async () => {
    playOrderAlertChime('new_order', settings.orderAlertTone);
    const perm = await requestBackgroundNotificationPermission();
    const granted = perm === 'granted';
    setAlertsEnabled(granted);
    if (granted) {
      if (isNativeApp) {
        await ensureNativeNotificationChannel(settings.orderAlertTone || 'maritime_bell');
        await startNativeBackgroundMonitor(lang);
      }
      showToast(t.alertsActive);
    } else if (isNativeApp) {
      showToast(
        lang === 'ar'
          ? 'تم تفعيل جرس الصوت. يرجى السماح بالإشعارات من إعدادات التطبيق > الإشعارات.'
          : 'Audio chime enabled. Please allow Notifications in Android App Settings > Notifications.'
      );
    } else {
      showToast('Audio alerts enabled');
    }
  };

  const handleRefreshOrders = async () => {
    if (!isStaff) return;
    if (networkMode === 'lan' || !canUseCloud) {
      if (activeLanBase) {
        const st = await fetchLanState(activeLanBase);
        if (st?.orders) {
          st.orders.forEach((o) => seenOrderIdsRef.current.add(o.id));
          setOrders((prev) => mergeById(prev, st.orders, true));
          showToast(
            langRef.current === 'ar'
              ? `تم تحديث الطلبات من الشبكة الداخلية (${st.orders.length})`
              : `Orders refreshed from LAN (${st.orders.length})`
          );
          return;
        }
      }
      showToast(
        langRef.current === 'ar'
          ? 'تم تحميل الطلبات المحفوظة محلياً'
          : 'Loaded locally cached orders'
      );
      return;
    }
    try {
      const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
      let snap;
      try {
        snap = await withNetworkTimeout(getDocsFromServer(q), 3500);
      } catch {
        snap = await getDocs(q);
      }
      const list = snap.docs.map((d) => ({ ...(d.data() as CafeOrder), id: d.id }));
      list.forEach((o) => seenOrderIdsRef.current.add(o.id));
      setOrders(list);
      showToast(
        langRef.current === 'ar'
          ? `تم تحديث الطلبات (${list.length})`
          : `Orders refreshed (${list.length})`
      );
    } catch (err) {
      console.warn('Manual order refresh failed:', err instanceof Error ? err.message : String(err));
      showToast(
        langRef.current === 'ar'
          ? 'تعذر جلب الطلبات من الخادم — تأكد من الاتصال بالإنترنت أو الشبكة الداخلية.'
          : 'Failed to refresh orders — check internet or LAN connection.'
      );
    }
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
    const orderId = `ord_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
    const orderNumber = `FR-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const safeTable = (payload.tableNumber.trim() || '1').slice(0, 24);
    const safeAlias = (payload.customerAlias.trim() || `Room ${safeTable}`).slice(0, 60);
    const safeItems = payload.cart.slice(0, 30).map((e) => {
      const unitPrice = Number(getItemPriceInCurrency(e.item, currency, settings)) || 0;
      const qty = Math.max(1, Math.min(99, Math.round(Number(e.qty) || 1)));
      const itemName = (getItemName(e.item, lang) || e.item.nameEn || e.item.nameAr || 'Drink').slice(0, 100);
      return {
        itemId: String(e.item.id || 'item').slice(0, 64),
        name: itemName,
        qty,
        unitPrice: Math.max(0, unitPrice),
        notes: String(e.notes || '').slice(0, 120),
      };
    });
    const rawSubtotal = safeItems.reduce((sum, it) => sum + it.unitPrice * it.qty, 0);
    const discountAmount = (rawSubtotal * (Number(payload.discountPercent) || 0)) / 100;
    const subtotal = Number(Math.max(0, rawSubtotal - discountAmount).toFixed(2));
    const taxAmount = Number(Math.max(0, (subtotal * (Number(settings.taxPercent) || 0)) / 100).toFixed(2));
    const serviceAmount = Number(Math.max(0, (subtotal * (Number(settings.serviceFeePercent) || 0)) / 100).toFixed(2));
    const totalAmount = Number(Math.max(0, subtotal + taxAmount + serviceAmount).toFixed(2));
    const paymentStatus: PaymentStatus = payload.paymentMethod === 'cash' ? 'pending_cash' : 'paid';
    const paymentRef =
      payload.paymentMethod === 'cash'
        ? 'CASH-ROOM'
        : `PAY-${payload.paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const combinedNotes = (
      (payload.promoCode ? `[${payload.promoCode}] ` : '') + (payload.notes || '')
    ).slice(0, 300);

    const firestorePayload = {
      orderNumber,
      tableNumber: safeTable,
      customerAlias: safeAlias,
      items: safeItems,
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
      notes: combinedNotes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const localOrder: CafeOrder = {
      ...firestorePayload,
      id: orderId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // In Hybrid / LAN mode, push to LAN Hub immediately (<20ms) so Cashier/Kitchen gets the order even without internet!
    let sentOverLan = false;
    if (activeLanBase && networkMode !== 'cloud') {
      sentOverLan = await postLanOrder({ ...localOrder, cloudSynced: false }, activeLanBase);
    }

    let queuedLocally = !canUseCloud;
    if (!canUseCloud) {
      const nextQ = enqueueOfflineAction({
        id: orderId,
        type: 'order',
        createdAtMs: Date.now(),
        payload: localOrder,
      });
      setPendingSyncCount(nextQ.length);
    } else {
      try {
        await withNetworkTimeout(setDoc(doc(db, 'orders', orderId), firestorePayload), 3500);
        if (sentOverLan && activeLanBase) {
          markLanRecordsSynced({ orderIds: [orderId] }, activeLanBase).catch(() => {});
        }
      } catch (err) {
        if (isNetworkFailure(err) || sentOverLan) {
          queuedLocally = true;
          const nextQ = enqueueOfflineAction({
            id: orderId,
            type: 'order',
            createdAtMs: Date.now(),
            payload: localOrder,
          });
          setPendingSyncCount(nextQ.length);
        } else {
          console.error('Order submit failed:', err);
          const friendly =
            langRef.current === 'ar'
              ? 'تعذر إرسال الطلب إلى الكاشير. تأكد من الاتصال بالإنترنت أو الشبكة الداخلية وحاول مرة أخرى.'
              : 'Could not submit order to cashier. Check internet or LAN connection and retry.';
          showToast(friendly);
          throw new Error(friendly);
        }
      }
    }

    safeSetStorage('freshly_bluetooth_last_order_id', orderId);
    setActiveOrderId(orderId);
    setActiveOrder(localOrder);
    if (isPureDemo || queuedLocally || sentOverLan) {
      setOrders((prev) => [localOrder, ...prev.filter((o) => o.id !== localOrder.id)]);
    }
    if (settings.soundAlertsEnabled) playOrderAlertChime('new_order', settings.orderAlertTone);
    const statusText = sentOverLan && queuedLocally
      ? t.networkStatusLan
      : queuedLocally
      ? t.offlineSyncQueue
      : t.statusPending;
    showToast(`${orderNumber} · ${statusText}`);
    return localOrder;
  };

  const handleLookupOrder = async (idOrNumber: string) => {
    const clean = idOrNumber.trim().replace(/^#/, '');
    if (!clean) return;
    const normalizedUpper = clean.toUpperCase();
    const localFirst = orders.find(
      (o) =>
        o.id.toUpperCase() === normalizedUpper ||
        o.orderNumber.toUpperCase() === normalizedUpper
    );
    if (localFirst) {
      setActiveOrder(localFirst);
      setActiveOrderId(localFirst.id);
      safeSetStorage('freshly_bluetooth_last_order_id', localFirst.id);
      return;
    }
    if (activeLanBase && networkMode !== 'cloud') {
      const lanMatch = await lookupLanOrder(clean, activeLanBase);
      if (lanMatch) {
        setActiveOrder(lanMatch);
        setActiveOrderId(lanMatch.id);
        safeSetStorage('freshly_bluetooth_last_order_id', lanMatch.id);
        return;
      }
    }
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(clean)) {
      showToast(lang === 'ar' ? 'رقم الطلب غير صحيح أو غير موجود' : 'Order ID not found');
      return;
    }
    if (!canUseCloud) {
      showToast(lang === 'ar' ? 'لم يتم العثور على الطلب محلياً أو في الشبكة الداخلية' : 'Order not found on local/LAN hub');
      return;
    }
    try {
      const snap = await withNetworkTimeout(getDoc(doc(db, 'orders', clean)), 3500);
      if (snap.exists()) {
        setActiveOrderId(snap.id);
        setActiveOrder({ ...(snap.data() as CafeOrder), id: snap.id });
        safeSetStorage('freshly_bluetooth_last_order_id', snap.id);
        return;
      }
      showToast(lang === 'ar' ? 'لم يتم العثور على الطلب' : 'Order ID not found');
    } catch (err) {
      console.warn('Order lookup fallback:', err instanceof Error ? err.message : String(err));
      showToast(
        lang === 'ar'
          ? 'تعذر البحث برقم الفاتورة القصير (#FR-) بدون تسجيل دخول، استخدم معرف التتبع أو امسح QR الفاتورة.'
          : 'Order not found. Use the full tracking ID or scan the receipt QR.'
      );
    }
  };

  const handleSubmitReview = async (payload: {
    itemId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => {
    const revId = `rev_${Date.now()}`;
    const localRev: ItemReview = {
      id: revId,
      itemId: payload.itemId,
      authorName: payload.authorName.slice(0, 60),
      rating: payload.rating,
      comment: payload.comment.slice(0, 480),
      language: lang,
      createdAt: new Date().toISOString(),
    };
    const docData = {
      itemId: localRev.itemId,
      authorName: localRev.authorName,
      rating: localRev.rating,
      comment: localRev.comment,
      language: lang,
      createdAt: serverTimestamp(),
    };
    if (activeLanBase && networkMode !== 'cloud') {
      postLanReview({ ...localRev, cloudSynced: canUseCloud }, activeLanBase).catch(() => {});
    }
    if (!canUseCloud) {
      const nextQ = enqueueOfflineAction({ id: revId, type: 'review', createdAtMs: Date.now(), payload: localRev });
      setPendingSyncCount(nextQ.length);
      setReviews((prev) => [localRev, ...prev]);
      showToast(t.submitReview);
      return;
    }
    try {
      await withNetworkTimeout(setDoc(doc(db, 'reviews', revId), docData), 3500);
      showToast(t.submitReview);
    } catch (err) {
      if (isNetworkFailure(err)) {
        const nextQ = enqueueOfflineAction({ id: revId, type: 'review', createdAtMs: Date.now(), payload: localRev });
        setPendingSyncCount(nextQ.length);
        setReviews((prev) => [localRev, ...prev]);
        showToast(t.submitReview);
        return;
      }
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
    const actorEmail = (user?.email || rememberedStaff?.email || 'local-preview').slice(0, 120);
    const actorRole = effectiveRole;
    if (!isCloudStaff || !canUseCloud) {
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
    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'audit_logs', logId), {
          actorEmail,
          actorRole,
          action: action.slice(0, 48),
          targetType: targetType.slice(0, 40),
          targetId: targetId.slice(0, 128),
          summary: summary.slice(0, 300),
          createdAt: serverTimestamp(),
        }),
        3000
      );
    } catch {
      // Do not fail business operation if audit write times out offline
    }
  };

  const handleSeedCloud = async () => {
    if (!isOwnerOrManager || !auth.currentUser) return;
    try {
      const [settingsSnap, catsSnap, itemsSnap, invSnap, dealsSnap] = await Promise.all([
        getDoc(doc(db, 'cafe_settings', 'storefront')),
        getDocs(query(collection(db, 'menu_categories'), where('sortOrder', '>=', 0))),
        getDocs(query(collection(db, 'menu_items'), where('priceUsd', '>=', 0))),
        getDocs(collection(db, 'inventory')),
        getDocs(query(collection(db, 'deals'), where('discountPercent', '>=', 1))),
      ]);

      const existingCatIds = new Set(catsSnap.docs.map((d) => d.id));
      const existingItemIds = new Set(itemsSnap.docs.map((d) => d.id));
      const existingInvIds = new Set(invSnap.docs.map((d) => d.id));
      const existingDealIds = new Set(dealsSnap.docs.map((d) => d.id));

      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      if (!settingsSnap.exists()) {
        ops.push((batch) =>
          batch.set(doc(db, 'cafe_settings', 'storefront'), {
            cafeName: (settings.cafeName || DEFAULT_SETTINGS.cafeName).slice(0, 80),
            tagline: (settings.tagline || DEFAULT_SETTINGS.tagline).slice(0, 160),
            logoPalette: settings.logoPalette || 'aegean',
            appTheme: settings.appTheme || 'coastal_gold',
            defaultCurrency: settings.defaultCurrency || 'EGP',
            rateEgpPerUsd: Number(settings.rateEgpPerUsd) || 50,
            rateEurPerUsd: Number(settings.rateEurPerUsd) || 0.9259,
            taxPercent: Number(settings.taxPercent) || 0,
            serviceFeePercent: Number(settings.serviceFeePercent) || 0,
            tableCount: Number(settings.tableCount) || 20,
            thermalWidth: settings.thermalWidth || '80mm',
            receiptFooter: (settings.receiptFooter || DEFAULT_SETTINGS.receiptFooter).slice(0, 200),
            soundAlertsEnabled: Boolean(settings.soundAlertsEnabled),
            orderAlertTone: settings.orderAlertTone || 'maritime_bell',
            ...(settings.logoUrl ? { logoUrl: settings.logoUrl.slice(0, 350000) } : {}),
            ...(settings.todaysOffersTitle ? { todaysOffersTitle: settings.todaysOffersTitle.slice(0, 100) } : {}),
            ...(settings.todaysOffersSubtitle ? { todaysOffersSubtitle: settings.todaysOffersSubtitle.slice(0, 160) } : {}),
            ...(settings.qrLogoUrl ? { qrLogoUrl: settings.qrLogoUrl.slice(0, 350000) } : {}),
            ...(settings.qrTitle ? { qrTitle: settings.qrTitle.slice(0, 80) } : {}),
            ...(settings.qrSubtitle ? { qrSubtitle: settings.qrSubtitle.slice(0, 160) } : {}),
            ...(settings.qrHeadline ? { qrHeadline: settings.qrHeadline.slice(0, 100) } : {}),
            ...(settings.qrFooterText ? { qrFooterText: settings.qrFooterText.slice(0, 160) } : {}),
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (const cat of INITIAL_CATEGORIES) {
        if (existingCatIds.has(cat.id)) continue;
        ops.push((batch) =>
          batch.set(doc(db, 'menu_categories', cat.id), {
            slug: cat.slug,
            iconName: cat.iconName,
            sortOrder: cat.sortOrder,
            nameAr: cat.nameAr,
            nameEn: cat.nameEn,
            nameFr: cat.nameFr,
            nameDe: cat.nameDe,
            nameRu: cat.nameRu,
          })
        );
      }

      for (const it of INITIAL_MENU_ITEMS) {
        if (existingItemIds.has(it.id)) continue;
        ops.push((batch) =>
          batch.set(doc(db, 'menu_items', it.id), {
            categoryId: it.categoryId,
            priceUsd: it.priceUsd,
            priceEgp: it.priceEgp,
            priceEur: it.priceEur,
            imageUrl: it.imageUrl,
            available: it.available,
            featured: it.featured,
            prepMinutes: it.prepMinutes,
            calories: it.calories,
            inventoryId: it.inventoryId,
            nameAr: it.nameAr,
            nameEn: it.nameEn,
            nameFr: it.nameFr,
            nameDe: it.nameDe,
            nameRu: it.nameRu,
            descAr: it.descAr,
            descEn: it.descEn,
            descFr: it.descFr,
            descDe: it.descDe,
            descRu: it.descRu,
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (const inv of INITIAL_INVENTORY) {
        if (existingInvIds.has(inv.id)) continue;
        ops.push((batch) =>
          batch.set(doc(db, 'inventory', inv.id), {
            sku: inv.sku,
            nameAr: inv.nameAr,
            nameEn: inv.nameEn,
            unit: inv.unit,
            quantity: inv.quantity,
            minThreshold: inv.minThreshold,
            costPerUnitUsd: inv.costPerUnitUsd,
            supplier: inv.supplier,
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (const d of INITIAL_DEALS) {
        if (existingDealIds.has(d.id)) continue;
        ops.push((batch) =>
          batch.set(doc(db, 'deals', d.id), {
            titleAr: d.titleAr,
            titleEn: d.titleEn,
            titleFr: d.titleFr,
            titleDe: d.titleDe,
            titleRu: d.titleRu,
            messageAr: d.messageAr,
            messageEn: d.messageEn,
            discountPercent: d.discountPercent,
            promoCode: d.promoCode,
            active: d.active,
            ...(d.validDate ? { validDate: d.validDate.slice(0, 30) } : {}),
            createdAt: serverTimestamp(),
          })
        );
      }

      if (ops.length === 0) {
        showToast(
          lang === 'ar'
            ? 'جميع البيانات والأسعار محفوظة ومزامنة بالفعل'
            : 'All cloud catalog data & prices are already synced'
        );
        return;
      }

      for (let i = 0; i < ops.length; i += 400) {
        const chunk = ops.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((addOp) => addOp(batch));
        await batch.commit();
      }
      showToast(`Cloud database synced (+${ops.length} new records, existing prices preserved)`);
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
    const updatedOrder: CafeOrder = {
      ...order,
      status,
      paymentStatus: nextPaymentStatus,
      updatedAt: new Date().toISOString(),
    };

    const applyLocalStatusAndDeduction = (alsoQueueInv: boolean) => {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
      if (activeOrder?.id === order.id) {
        setActiveOrder(updatedOrder);
      }
      if (order.status === 'pending' && status === 'preparing') {
        const deductionByInvId: Record<string, number> = {};
        for (const line of order.items) {
          const menuItem = items.find((m) => m.id === line.itemId);
          if (menuItem?.inventoryId) {
            deductionByInvId[menuItem.inventoryId] =
              (deductionByInvId[menuItem.inventoryId] || 0) + (Number(line.qty) || 0);
          }
        }
        setInventory((prev) =>
          prev.map((iv) => {
            const deduct = deductionByInvId[iv.id];
            if (!deduct || deduct <= 0) return iv;
            const updatedInv: InventoryItem = {
              ...iv,
              quantity: Math.max(0, Number(iv.quantity) - deduct),
              updatedAt: new Date().toISOString(),
            };
            if (!isPureDemo && activeLanBase && networkMode !== 'cloud') {
              postLanInventory({ ...updatedInv, cloudSynced: false }, activeLanBase).catch(() => {});
            }
            if (alsoQueueInv) {
              enqueueOfflineAction({
                id: updatedInv.id,
                type: 'inventory',
                createdAtMs: Date.now(),
                payload: updatedInv,
              });
            }
            return updatedInv;
          })
        );
      }
    };

    if (isPureDemo) {
      applyLocalStatusAndDeduction(false);
      await recordAuditLog(
        'ORDER_STATUS',
        'order',
        order.id,
        `#${order.orderNumber} -> ${status} (${nextPaymentStatus})`
      );
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      patchLanOrder(
        { id: order.id, status, paymentStatus: nextPaymentStatus, cloudSynced: false },
        activeLanBase
      ).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      applyLocalStatusAndDeduction(true);
      const nextQ = enqueueOfflineAction({
        id: order.id,
        type: 'order_update',
        createdAtMs: Date.now(),
        payload: updatedOrder,
      });
      setPendingSyncCount(nextQ.length);
      await recordAuditLog(
        'ORDER_STATUS',
        'order',
        order.id,
        `#${order.orderNumber} -> ${status} (${nextPaymentStatus})`
      );
      return;
    }

    try {
      const updatePayload: {
        status: OrderStatus;
        updatedAt: ReturnType<typeof serverTimestamp>;
        paymentStatus?: CafeOrder['paymentStatus'];
      } = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (paymentStatus && paymentStatus !== order.paymentStatus) {
        updatePayload.paymentStatus = paymentStatus;
      }
      await withNetworkTimeout(updateDoc(doc(db, 'orders', order.id), updatePayload), 3500);
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ orderIds: [order.id] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog(
        'ORDER_STATUS',
        'order',
        order.id,
        `#${order.orderNumber} -> ${status} (${nextPaymentStatus})`
      );

      // Smart inventory auto-deduction when moving into preparing (accumulated per inventoryId)
      if (order.status === 'pending' && status === 'preparing') {
        const deductionByInvId: Record<string, number> = {};
        for (const line of order.items) {
          const menuItem = items.find((m) => m.id === line.itemId);
          if (menuItem?.inventoryId) {
            deductionByInvId[menuItem.inventoryId] =
              (deductionByInvId[menuItem.inventoryId] || 0) + (Number(line.qty) || 0);
          }
        }
        for (const [invId, totalDeduct] of Object.entries(deductionByInvId)) {
          const invItem = inventory.find((iv) => iv.id === invId);
          if (invItem && totalDeduct > 0) {
            const nextQty = Math.max(0, Number(invItem.quantity) - totalDeduct);
            await withNetworkTimeout(
              updateDoc(doc(db, 'inventory', invItem.id), {
                quantity: nextQty,
                updatedAt: serverTimestamp(),
              }),
              3500
            ).catch(() => {});
            if (activeLanBase && networkMode !== 'cloud') {
              postLanInventory({ ...invItem, quantity: nextQty, cloudSynced: true }, activeLanBase).catch(() => {});
            }
          }
        }
      }
    } catch (err) {
      if (isNetworkFailure(err)) {
        applyLocalStatusAndDeduction(true);
        const nextQ = enqueueOfflineAction({
          id: order.id,
          type: 'order_update',
          createdAtMs: Date.now(),
          payload: updatedOrder,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleUpdateOrderInvoice = async (updated: CafeOrder) => {
    if (isPureDemo) {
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

    if (activeLanBase && networkMode !== 'cloud') {
      patchLanOrder({ ...updated, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      if (activeOrder?.id === updated.id) setActiveOrder(updated);
      if (receiptOrder?.id === updated.id) setReceiptOrder(updated);
      const nextQ = enqueueOfflineAction({
        id: updated.id,
        type: 'order_update',
        createdAtMs: Date.now(),
        payload: updated,
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      const createdAtValue =
        typeof updated.createdAt === 'string' && !Number.isNaN(Date.parse(updated.createdAt))
          ? Timestamp.fromDate(new Date(updated.createdAt))
          : updated.createdAt || serverTimestamp();
      await withNetworkTimeout(
        updateDoc(doc(db, 'orders', updated.id), {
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
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ orderIds: [updated.id] }, activeLanBase).catch(() => {});
      }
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
      if (isNetworkFailure(err)) {
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        if (activeOrder?.id === updated.id) setActiveOrder(updated);
        if (receiptOrder?.id === updated.id) setReceiptOrder(updated);
        const nextQ = enqueueOfflineAction({
          id: updated.id,
          type: 'order_update',
          createdAtMs: Date.now(),
          payload: updated,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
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

    if (isPureDemo) {
      setOrders((prev) => [localOrder, ...prev]);
      await recordAuditLog('POS_ORDER', 'order', orderId, `${orderNumber} · ${totalAmount} ${payload.currency}`);
      showToast(`${orderNumber} · ${t.completeOrder}`);
      return localOrder;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanOrder({ ...localOrder, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
      setPendingSyncCount(nextQ.length);
      setOrders((prev) => [localOrder, ...prev.filter((o) => o.id !== orderId)]);
      showToast(`${orderNumber} · ${networkMode === 'lan' ? t.networkStatusLan : t.offlineSyncQueue}`);
      return localOrder;
    }

    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'orders', orderId), {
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
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ orderIds: [orderId] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog('POS_ORDER', 'order', orderId, `${orderNumber} · ${totalAmount} ${payload.currency}`);
      showToast(`${orderNumber} · ${t.completeOrder}`);
      return localOrder;
    } catch (err) {
      if (isNetworkFailure(err)) {
        const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
        setPendingSyncCount(nextQ.length);
        setOrders((prev) => [localOrder, ...prev.filter((o) => o.id !== orderId)]);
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

    if (isPureDemo) {
      setOrders((prev) => [localOrder, ...prev]);
      await recordAuditLog('PAST_ORDER_ADD', 'order', orderId, `#${order.orderNumber} · ${order.totalAmount} ${order.currency}`);
      showToast(t.saveChanges);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanOrder({ ...localOrder, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
      setPendingSyncCount(nextQ.length);
      setOrders((prev) => [localOrder, ...prev.filter((o) => o.id !== orderId)]);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'orders', orderId), {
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
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ orderIds: [orderId] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog('PAST_ORDER_ADD', 'order', orderId, `#${order.orderNumber} · ${order.totalAmount} ${order.currency}`);
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        const nextQ = enqueueOfflineAction({ id: orderId, type: 'order', createdAtMs: Date.now(), payload: localOrder });
        setPendingSyncCount(nextQ.length);
        setOrders((prev) => [localOrder, ...prev.filter((o) => o.id !== orderId)]);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }
  };

  const handleBatchImportLedger = async (payload: {
    ordersToCreate: CafeOrder[];
    expensesToCreate: ExpenseItem[];
    custodyToCreate: CustodyRecord[];
  }) => {
    const { ordersToCreate, expensesToCreate, custodyToCreate } = payload;
    const totalCount =
      ordersToCreate.length + expensesToCreate.length + custodyToCreate.length;
    if (totalCount === 0) return;

    if (isPureDemo) {
      if (ordersToCreate.length > 0) {
        setOrders((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          return [...ordersToCreate.filter((o) => !existingIds.has(o.id)), ...prev];
        });
      }
      if (expensesToCreate.length > 0) {
        setExpenses((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          return [...expensesToCreate.filter((e) => !existingIds.has(e.id)), ...prev];
        });
      }
      if (custodyToCreate.length > 0) {
        setCustodyRecords((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          return [...custodyToCreate.filter((c) => !existingIds.has(c.id)), ...prev];
        });
      }
      await recordAuditLog(
        'LEDGER_RECONCILE_IMPORT',
        'ledger',
        'royal_lagoon_sep_nov',
        `Imported missing: ${ordersToCreate.length} orders, ${expensesToCreate.length} expenses, ${custodyToCreate.length} custody`
      );
      showToast(
        lang === 'ar'
          ? `تمت إضافة ${totalCount} سجل ناقص بنجاح`
          : `Added ${totalCount} missing ledger records`
      );
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      bootstrapLanState(
        {
          orders: ordersToCreate.map((o) => ({ ...o, cloudSynced: false })),
          expenses: expensesToCreate.map((e) => ({ ...e, cloudSynced: false })),
          custodyRecords: custodyToCreate.map((c) => ({ ...c, cloudSynced: false })),
        },
        activeLanBase
      ).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      for (const o of ordersToCreate) {
        enqueueOfflineAction({ id: o.id, type: 'order', createdAtMs: Date.now(), payload: o });
      }
      for (const ex of expensesToCreate) {
        enqueueOfflineAction({ id: ex.id, type: 'expense', createdAtMs: Date.now(), payload: ex });
      }
      for (const cu of custodyToCreate) {
        enqueueOfflineAction({ id: cu.id, type: 'custody', createdAtMs: Date.now(), payload: cu });
      }
      setPendingSyncCount(getOfflineQueue().length);
      if (ordersToCreate.length > 0) setOrders((prev) => mergeById(prev, ordersToCreate, true));
      if (expensesToCreate.length > 0) setExpenses((prev) => mergeById(prev, expensesToCreate, true));
      if (custodyToCreate.length > 0) setCustodyRecords((prev) => mergeById(prev, custodyToCreate, true));
      showToast(`${t.offlineSyncQueue}: +${totalCount}`);
      return;
    }

    try {
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      for (const order of ordersToCreate) {
        const createdIso =
          typeof order.createdAt === 'string' && !Number.isNaN(Date.parse(order.createdAt))
            ? order.createdAt
            : new Date().toISOString();
        ops.push((batch) =>
          batch.set(doc(db, 'orders', order.id), {
            orderNumber: order.orderNumber.slice(0, 32),
            tableNumber: order.tableNumber.slice(0, 24),
            customerAlias: (order.customerAlias || 'كشف الحساب اليومي').slice(0, 60),
            items: order.items.slice(0, 30).map((it) => ({
              itemId: String(it.itemId).slice(0, 64),
              name: String(it.name).slice(0, 100),
              qty: Math.max(1, Math.min(99, Math.round(Number(it.qty) || 1))),
              unitPrice: Math.max(0, Number(it.unitPrice) || 0),
            })),
            currency: order.currency,
            subtotal: order.subtotal,
            taxAmount: order.taxAmount,
            serviceAmount: order.serviceAmount,
            totalAmount: order.totalAmount,
            paymentMethod: order.paymentMethod,
            paymentStatus: order.paymentStatus,
            paymentRef: (order.paymentRef || `LEDGER-${order.orderNumber}`).slice(0, 64),
            status: order.status,
            language: order.language || 'ar',
            notes: (order.notes || '').slice(0, 300),
            createdAt: Timestamp.fromDate(new Date(createdIso)),
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (const ex of expensesToCreate) {
        ops.push((batch) =>
          batch.set(doc(db, 'expenses', ex.id), {
            title: ex.title.trim().slice(0, 120),
            category: ex.category,
            amount: Math.max(0, Number(ex.amount) || 0),
            currency: ex.currency,
            notes: (ex.notes || '').trim().slice(0, 300),
            date: ex.date.slice(0, 30),
            createdBy: (ex.createdBy || user?.email || 'staff').slice(0, 120),
            createdAt: serverTimestamp(),
          })
        );
      }

      for (const cu of custodyToCreate) {
        ops.push((batch) =>
          batch.set(doc(db, 'custody', cu.id), {
            title: cu.title.trim().slice(0, 120),
            holderName: cu.holderName.trim().slice(0, 80),
            amount: Math.max(0, Number(cu.amount) || 0),
            spentAmount: Math.max(0, Number(cu.spentAmount) || 0),
            currency: cu.currency,
            status: cu.status,
            date: cu.date.slice(0, 30),
            notes: (cu.notes || '').trim().slice(0, 300),
            createdBy: (cu.createdBy || user?.email || 'staff').slice(0, 120),
            createdAt: serverTimestamp(),
          })
        );
      }

      for (let i = 0; i < ops.length; i += 350) {
        const chunk = ops.slice(i, i + 350);
        const batch = writeBatch(db);
        chunk.forEach((addOp) => addOp(batch));
        await batch.commit();
      }

      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced(
          {
            orderIds: ordersToCreate.map((o) => o.id),
            expenseIds: expensesToCreate.map((e) => e.id),
            custodyIds: custodyToCreate.map((c) => c.id),
          },
          activeLanBase
        ).catch(() => {});
      }

      await recordAuditLog(
        'LEDGER_RECONCILE_IMPORT',
        'ledger',
        'royal_lagoon_sep_nov',
        `Imported missing: ${ordersToCreate.length} orders, ${expensesToCreate.length} expenses, ${custodyToCreate.length} custody`
      );
      showToast(
        lang === 'ar'
          ? `تمت مقارنة وتسجيل ${totalCount} سجل ناقص بنجاح`
          : `Synced ${totalCount} missing ledger records`
      );
    } catch (err) {
      if (isNetworkFailure(err)) {
        for (const o of ordersToCreate) {
          enqueueOfflineAction({ id: o.id, type: 'order', createdAtMs: Date.now(), payload: o });
        }
        for (const ex of expensesToCreate) {
          enqueueOfflineAction({ id: ex.id, type: 'expense', createdAtMs: Date.now(), payload: ex });
        }
        for (const cu of custodyToCreate) {
          enqueueOfflineAction({ id: cu.id, type: 'custody', createdAtMs: Date.now(), payload: cu });
        }
        setPendingSyncCount(getOfflineQueue().length);
        if (ordersToCreate.length > 0) setOrders((prev) => mergeById(prev, ordersToCreate, true));
        if (expensesToCreate.length > 0) setExpenses((prev) => mergeById(prev, expensesToCreate, true));
        if (custodyToCreate.length > 0) setCustodyRecords((prev) => mergeById(prev, custodyToCreate, true));
        showToast(`${t.offlineSyncQueue}: +${totalCount}`);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, 'ledger_batch_import');
    }
  };

  const handleDeleteOrder = async (order: CafeOrder) => {
    if (isPureDemo) {
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      await recordAuditLog('ORDER_DELETE', 'order', order.id, `Deleted #${order.orderNumber}`);
      showToast(t.deleteItem);
      return;
    }
    if (activeLanBase && networkMode !== 'cloud') {
      deleteLanOrder(order.id, activeLanBase).catch(() => {});
    }
    if (!isCloudStaff || !canUseCloud) {
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      const nextQ = enqueueOfflineAction({
        id: order.id,
        type: 'order_delete',
        createdAtMs: Date.now(),
        payload: { id: order.id },
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.deleteItem);
      return;
    }
    try {
      await withNetworkTimeout(deleteDoc(doc(db, 'orders', order.id)), 3500);
      await recordAuditLog('ORDER_DELETE', 'order', order.id, `Deleted #${order.orderNumber}`);
      showToast(t.deleteItem);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setOrders((prev) => prev.filter((o) => o.id !== order.id));
        const nextQ = enqueueOfflineAction({
          id: order.id,
          type: 'order_delete',
          createdAtMs: Date.now(),
          payload: { id: order.id },
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.deleteItem);
        return;
      }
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
      createdBy: (expense.createdBy || user?.email || rememberedStaff?.email || 'staff').slice(0, 120),
    };

    if (isPureDemo) {
      setExpenses((prev) => {
        const exists = prev.some((x) => x.id === expId);
        return exists ? prev.map((x) => (x.id === expId ? cleanExpense : x)) : [cleanExpense, ...prev];
      });
      await recordAuditLog('EXPENSE_SAVE', 'expense', expId, `${cleanExpense.title} (${cleanExpense.amount} ${cleanExpense.currency})`);
      showToast(t.saveChanges);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanExpense({ ...cleanExpense, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      const nextQ = enqueueOfflineAction({ id: expId, type: 'expense', createdAtMs: Date.now(), payload: cleanExpense });
      setPendingSyncCount(nextQ.length);
      setExpenses((prev) => {
        const exists = prev.some((x) => x.id === expId);
        return exists ? prev.map((x) => (x.id === expId ? cleanExpense : x)) : [cleanExpense, ...prev];
      });
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      if (isNew) {
        await withNetworkTimeout(
          setDoc(doc(db, 'expenses', expId), {
            title: cleanExpense.title,
            category: cleanExpense.category,
            amount: Number(cleanExpense.amount),
            currency: cleanExpense.currency,
            notes: cleanExpense.notes,
            date: cleanExpense.date,
            createdBy: cleanExpense.createdBy,
            createdAt: serverTimestamp(),
          }),
          3500
        );
      } else {
        await withNetworkTimeout(
          updateDoc(doc(db, 'expenses', expId), {
            title: cleanExpense.title,
            category: cleanExpense.category,
            amount: Number(cleanExpense.amount),
            currency: cleanExpense.currency,
            notes: cleanExpense.notes,
            date: cleanExpense.date,
            createdBy: cleanExpense.createdBy,
          }),
          3500
        );
      }
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ expenseIds: [expId] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog('EXPENSE_SAVE', 'expense', expId, `${cleanExpense.title} (${cleanExpense.amount} ${cleanExpense.currency})`);
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        const nextQ = enqueueOfflineAction({ id: expId, type: 'expense', createdAtMs: Date.now(), payload: cleanExpense });
        setPendingSyncCount(nextQ.length);
        setExpenses((prev) => {
          const exists = prev.some((x) => x.id === expId);
          return exists ? prev.map((x) => (x.id === expId ? cleanExpense : x)) : [cleanExpense, ...prev];
        });
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `expenses/${expId}`);
    }
  };

  const handleDeleteExpense = async (expense: ExpenseItem) => {
    if (isPureDemo) {
      setExpenses((prev) => prev.filter((x) => x.id !== expense.id));
      await recordAuditLog('EXPENSE_DELETE', 'expense', expense.id, `Deleted expense ${expense.title}`);
      showToast(t.deleteItem);
      return;
    }
    if (activeLanBase && networkMode !== 'cloud') {
      deleteLanExpense(expense.id, activeLanBase).catch(() => {});
    }
    if (!isCloudStaff || !canUseCloud) {
      setExpenses((prev) => prev.filter((x) => x.id !== expense.id));
      const nextQ = enqueueOfflineAction({
        id: expense.id,
        type: 'expense_delete',
        createdAtMs: Date.now(),
        payload: { id: expense.id },
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.deleteItem);
      return;
    }
    try {
      await withNetworkTimeout(deleteDoc(doc(db, 'expenses', expense.id)), 3500);
      await recordAuditLog('EXPENSE_DELETE', 'expense', expense.id, `Deleted expense ${expense.title}`);
      showToast(t.deleteItem);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setExpenses((prev) => prev.filter((x) => x.id !== expense.id));
        const nextQ = enqueueOfflineAction({
          id: expense.id,
          type: 'expense_delete',
          createdAtMs: Date.now(),
          payload: { id: expense.id },
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.deleteItem);
        return;
      }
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
      createdBy: (custody.createdBy || user?.email || rememberedStaff?.email || 'staff').slice(0, 120),
    };

    if (isPureDemo) {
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

    if (activeLanBase && networkMode !== 'cloud') {
      postLanCustody({ ...cleanCustody, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      const nextQ = enqueueOfflineAction({
        id: custId,
        type: 'custody',
        createdAtMs: Date.now(),
        payload: cleanCustody,
      });
      setPendingSyncCount(nextQ.length);
      setCustodyRecords((prev) => {
        const exists = prev.some((x) => x.id === custId);
        return exists ? prev.map((x) => (x.id === custId ? cleanCustody : x)) : [cleanCustody, ...prev];
      });
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      if (isNew) {
        await withNetworkTimeout(
          setDoc(doc(db, 'custody', custId), {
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
          }),
          3500
        );
      } else {
        await withNetworkTimeout(
          updateDoc(doc(db, 'custody', custId), {
            title: cleanCustody.title,
            holderName: cleanCustody.holderName,
            amount: cleanCustody.amount,
            spentAmount: cleanCustody.spentAmount,
            currency: cleanCustody.currency,
            status: cleanCustody.status,
            date: cleanCustody.date,
            notes: cleanCustody.notes,
            createdBy: cleanCustody.createdBy,
          }),
          3500
        );
      }
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ custodyIds: [custId] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog(
        'CUSTODY_SAVE',
        'custody',
        custId,
        `${cleanCustody.holderName} · ${cleanCustody.title} (${cleanCustody.amount} ${cleanCustody.currency})`
      );
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        const nextQ = enqueueOfflineAction({
          id: custId,
          type: 'custody',
          createdAtMs: Date.now(),
          payload: cleanCustody,
        });
        setPendingSyncCount(nextQ.length);
        setCustodyRecords((prev) => {
          const exists = prev.some((x) => x.id === custId);
          return exists ? prev.map((x) => (x.id === custId ? cleanCustody : x)) : [cleanCustody, ...prev];
        });
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `custody/${custId}`);
    }
  };

  const handleDeleteCustody = async (custody: CustodyRecord) => {
    if (isPureDemo) {
      setCustodyRecords((prev) => prev.filter((x) => x.id !== custody.id));
      await recordAuditLog('CUSTODY_DELETE', 'custody', custody.id, `Deleted custody ${custody.title}`);
      showToast(t.deleteItem);
      return;
    }
    if (activeLanBase && networkMode !== 'cloud') {
      deleteLanCustody(custody.id, activeLanBase).catch(() => {});
    }
    if (!isCloudStaff || !canUseCloud) {
      setCustodyRecords((prev) => prev.filter((x) => x.id !== custody.id));
      const nextQ = enqueueOfflineAction({
        id: custody.id,
        type: 'custody_delete',
        createdAtMs: Date.now(),
        payload: { id: custody.id },
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.deleteItem);
      return;
    }
    try {
      await withNetworkTimeout(deleteDoc(doc(db, 'custody', custody.id)), 3500);
      await recordAuditLog('CUSTODY_DELETE', 'custody', custody.id, `Deleted custody ${custody.title}`);
      showToast(t.deleteItem);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setCustodyRecords((prev) => prev.filter((x) => x.id !== custody.id));
        const nextQ = enqueueOfflineAction({
          id: custody.id,
          type: 'custody_delete',
          createdAtMs: Date.now(),
          payload: { id: custody.id },
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.deleteItem);
        return;
      }
      handleFirestoreError(err, OperationType.DELETE, `custody/${custody.id}`);
    }
  };

  const handleSaveMenuItem = async (item: MenuItem) => {
    const cleanItem: MenuItem = {
      ...item,
      priceUsd: Number(item.priceUsd) || 0,
      priceEgp: Number(item.priceEgp) || 0,
      priceEur: Number(item.priceEur) || 0,
      imageUrl: (item.imageUrl || '/freshly-images/ic_classic.webp').slice(0, 350000),
      available: Boolean(item.available),
      featured: Boolean(item.featured),
      prepMinutes: Math.min(180, Math.max(1, Number(item.prepMinutes) || 5)),
      calories: Math.min(5000, Math.max(0, Number(item.calories) || 0)),
      inventoryId: (item.inventoryId || '').slice(0, 64),
      nameAr: (item.nameAr || item.nameEn || 'Drink').slice(0, 100),
      nameEn: (item.nameEn || item.nameAr || 'Drink').slice(0, 100),
      nameFr: (item.nameFr || item.nameEn || item.nameAr || 'Boisson').slice(0, 100),
      nameDe: (item.nameDe || item.nameEn || item.nameAr || 'Getränk').slice(0, 100),
      nameRu: (item.nameRu || item.nameEn || item.nameAr || 'Напиток').slice(0, 100),
      descAr: (item.descAr || '').slice(0, 300),
      descEn: (item.descEn || '').slice(0, 300),
      descFr: (item.descFr || '').slice(0, 300),
      descDe: (item.descDe || '').slice(0, 300),
      descRu: (item.descRu || '').slice(0, 300),
    };

    if (isPureDemo) {
      setItems((prev) => {
        const exists = prev.some((x) => x.id === cleanItem.id);
        return exists ? prev.map((x) => (x.id === cleanItem.id ? cleanItem : x)) : [cleanItem, ...prev];
      });
      await recordAuditLog(
        'MENU_ITEM_SAVE',
        'menu_item',
        cleanItem.id,
        `${cleanItem.nameEn} (${cleanItem.priceEgp} EGP / €${cleanItem.priceEur} / $${cleanItem.priceUsd})`
      );
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanMenuItem({ ...cleanItem, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setItems((prev) => {
        const exists = prev.some((x) => x.id === cleanItem.id);
        return exists ? prev.map((x) => (x.id === cleanItem.id ? cleanItem : x)) : [cleanItem, ...prev];
      });
      const nextQ = enqueueOfflineAction({
        id: cleanItem.id,
        type: 'menu_item',
        createdAtMs: Date.now(),
        payload: cleanItem,
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.offlineSyncQueue);
      return;
    }

    const { id } = cleanItem;
    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'menu_items', id), {
          categoryId: cleanItem.categoryId,
          priceUsd: cleanItem.priceUsd,
          priceEgp: cleanItem.priceEgp,
          priceEur: cleanItem.priceEur,
          imageUrl: cleanItem.imageUrl,
          available: cleanItem.available,
          featured: cleanItem.featured,
          prepMinutes: cleanItem.prepMinutes,
          calories: cleanItem.calories,
          inventoryId: cleanItem.inventoryId,
          nameAr: cleanItem.nameAr,
          nameEn: cleanItem.nameEn,
          nameFr: cleanItem.nameFr,
          nameDe: cleanItem.nameDe,
          nameRu: cleanItem.nameRu,
          descAr: cleanItem.descAr,
          descEn: cleanItem.descEn,
          descFr: cleanItem.descFr,
          descDe: cleanItem.descDe,
          descRu: cleanItem.descRu,
          updatedAt: serverTimestamp(),
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ itemIds: [id] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog(
        'MENU_ITEM_SAVE',
        'menu_item',
        id,
        `${cleanItem.nameEn} (${cleanItem.priceEgp} EGP / €${cleanItem.priceEur} / $${cleanItem.priceUsd})`
      );
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setItems((prev) => {
          const exists = prev.some((x) => x.id === cleanItem.id);
          return exists ? prev.map((x) => (x.id === cleanItem.id ? cleanItem : x)) : [cleanItem, ...prev];
        });
        const nextQ = enqueueOfflineAction({
          id: cleanItem.id,
          type: 'menu_item',
          createdAtMs: Date.now(),
          payload: cleanItem,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `menu_items/${id}`);
    }
  };

  const handleDeleteMenuItem = async (id: string) => {
    if (isPureDemo) {
      setItems((prev) => prev.filter((x) => x.id !== id));
      await recordAuditLog('MENU_ITEM_DELETE', 'menu_item', id, `Deleted item ${id}`);
      return;
    }
    if (activeLanBase && networkMode !== 'cloud') {
      deleteLanMenuItem(id, activeLanBase).catch(() => {});
    }
    if (!isCloudStaff || !canUseCloud) {
      setItems((prev) => prev.filter((x) => x.id !== id));
      const nextQ = enqueueOfflineAction({
        id,
        type: 'menu_item_delete',
        createdAtMs: Date.now(),
        payload: { id },
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.deleteItem);
      return;
    }
    try {
      await withNetworkTimeout(deleteDoc(doc(db, 'menu_items', id)), 3500);
      await recordAuditLog('MENU_ITEM_DELETE', 'menu_item', id, `Deleted item ${id}`);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setItems((prev) => prev.filter((x) => x.id !== id));
        const nextQ = enqueueOfflineAction({
          id,
          type: 'menu_item_delete',
          createdAtMs: Date.now(),
          payload: { id },
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.deleteItem);
        return;
      }
      handleFirestoreError(err, OperationType.DELETE, `menu_items/${id}`);
    }
  };

  const handleSaveMenuCategory = async (category: MenuCategory) => {
    const cleanCat: MenuCategory = {
      id: category.id,
      slug: (category.slug || category.id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64),
      iconName: (category.iconName || 'Coffee').slice(0, 40),
      sortOrder: Math.min(1000, Math.max(0, Number(category.sortOrder) || 0)),
      nameAr: (category.nameAr || category.nameEn || 'قسم').slice(0, 80),
      nameEn: (category.nameEn || category.nameAr || 'Section').slice(0, 80),
      nameFr: (category.nameFr || category.nameEn || category.nameAr || 'Section').slice(0, 80),
      nameDe: (category.nameDe || category.nameEn || category.nameAr || 'Bereich').slice(0, 80),
      nameRu: (category.nameRu || category.nameEn || category.nameAr || 'Раздел').slice(0, 80),
      imageUrl: (category.imageUrl || '').slice(0, 350000),
    };

    if (isPureDemo) {
      setCategories((prev) => {
        const exists = prev.some((c) => c.id === cleanCat.id);
        return exists ? prev.map((c) => (c.id === cleanCat.id ? cleanCat : c)) : [...prev, cleanCat];
      });
      await recordAuditLog('MENU_CATEGORY_SAVE', 'menu_category', cleanCat.id, `Updated ${cleanCat.nameEn}`);
      showToast(t.saveChanges);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanCategory({ ...cleanCat, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setCategories((prev) => {
        const exists = prev.some((c) => c.id === cleanCat.id);
        return exists ? prev.map((c) => (c.id === cleanCat.id ? cleanCat : c)) : [...prev, cleanCat];
      });
      const nextQ = enqueueOfflineAction({
        id: cleanCat.id,
        type: 'menu_category',
        createdAtMs: Date.now(),
        payload: cleanCat,
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'menu_categories', cleanCat.id), {
          slug: cleanCat.slug,
          iconName: cleanCat.iconName,
          sortOrder: cleanCat.sortOrder,
          nameAr: cleanCat.nameAr,
          nameEn: cleanCat.nameEn,
          nameFr: cleanCat.nameFr,
          nameDe: cleanCat.nameDe,
          nameRu: cleanCat.nameRu,
          imageUrl: cleanCat.imageUrl || '',
        }),
        3500
      );
      await recordAuditLog('MENU_CATEGORY_SAVE', 'menu_category', cleanCat.id, `Updated ${cleanCat.nameEn}`);
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setCategories((prev) => {
          const exists = prev.some((c) => c.id === cleanCat.id);
          return exists ? prev.map((c) => (c.id === cleanCat.id ? cleanCat : c)) : [...prev, cleanCat];
        });
        const nextQ = enqueueOfflineAction({
          id: cleanCat.id,
          type: 'menu_category',
          createdAtMs: Date.now(),
          payload: cleanCat,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `menu_categories/${cleanCat.id}`);
    }
  };

  const handleSaveInventoryItem = async (inv: InventoryItem) => {
    const cleanInv: InventoryItem = {
      ...inv,
      sku: (inv.sku || 'SKU').slice(0, 40),
      nameAr: (inv.nameAr || inv.nameEn || 'Item').slice(0, 80),
      nameEn: (inv.nameEn || inv.nameAr || 'Item').slice(0, 80),
      unit: (inv.unit || 'unit').slice(0, 20),
      quantity: Math.max(0, Number(inv.quantity) || 0),
      minThreshold: Math.max(0, Number(inv.minThreshold) || 0),
      costPerUnitUsd: Math.max(0, Number(inv.costPerUnitUsd) || 0),
      supplier: (inv.supplier || '').slice(0, 80),
      updatedAt: new Date().toISOString(),
    };

    if (isPureDemo) {
      setInventory((prev) => {
        const exists = prev.some((x) => x.id === cleanInv.id);
        return exists ? prev.map((x) => (x.id === cleanInv.id ? cleanInv : x)) : [cleanInv, ...prev];
      });
      showToast(t.saveChanges);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanInventory({ ...cleanInv, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setInventory((prev) => {
        const exists = prev.some((x) => x.id === cleanInv.id);
        return exists ? prev.map((x) => (x.id === cleanInv.id ? cleanInv : x)) : [cleanInv, ...prev];
      });
      const nextQ = enqueueOfflineAction({
        id: cleanInv.id,
        type: 'inventory',
        createdAtMs: Date.now(),
        payload: cleanInv,
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.offlineSyncQueue);
      return;
    }

    const { id } = cleanInv;
    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'inventory', id), {
          sku: cleanInv.sku,
          nameAr: cleanInv.nameAr,
          nameEn: cleanInv.nameEn,
          unit: cleanInv.unit,
          quantity: cleanInv.quantity,
          minThreshold: cleanInv.minThreshold,
          costPerUnitUsd: cleanInv.costPerUnitUsd,
          supplier: cleanInv.supplier,
          updatedAt: serverTimestamp(),
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ inventoryIds: [id] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog('INVENTORY_SAVE', 'inventory', id, `${cleanInv.sku} (${cleanInv.quantity} ${cleanInv.unit})`);
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setInventory((prev) => {
          const exists = prev.some((x) => x.id === cleanInv.id);
          return exists ? prev.map((x) => (x.id === cleanInv.id ? cleanInv : x)) : [cleanInv, ...prev];
        });
        const nextQ = enqueueOfflineAction({
          id: cleanInv.id,
          type: 'inventory',
          createdAtMs: Date.now(),
          payload: cleanInv,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `inventory/${id}`);
    }
  };

  const handleDeleteInventoryItem = async (id: string) => {
    if (isPureDemo) {
      setInventory((prev) => prev.filter((x) => x.id !== id));
      await recordAuditLog('INVENTORY_DELETE', 'inventory', id, `Deleted stock ${id}`);
      showToast(t.deleteItem);
      return;
    }
    if (activeLanBase && networkMode !== 'cloud') {
      deleteLanInventory(id, activeLanBase).catch(() => {});
    }
    if (!isCloudStaff || !canUseCloud) {
      setInventory((prev) => prev.filter((x) => x.id !== id));
      const nextQ = enqueueOfflineAction({
        id,
        type: 'inventory_delete',
        createdAtMs: Date.now(),
        payload: { id },
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.deleteItem);
      return;
    }
    try {
      await withNetworkTimeout(deleteDoc(doc(db, 'inventory', id)), 3500);
      await recordAuditLog('INVENTORY_DELETE', 'inventory', id, `Deleted stock ${id}`);
      showToast(t.deleteItem);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setInventory((prev) => prev.filter((x) => x.id !== id));
        const nextQ = enqueueOfflineAction({
          id,
          type: 'inventory_delete',
          createdAtMs: Date.now(),
          payload: { id },
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.deleteItem);
        return;
      }
      handleFirestoreError(err, OperationType.DELETE, `inventory/${id}`);
    }
  };

  const handleSaveDeal = async (deal: ExclusiveDeal) => {
    const cleanDealFields = {
      titleAr: (deal.titleAr || deal.titleEn || 'عرض خاص').slice(0, 100),
      titleEn: (deal.titleEn || deal.titleAr || 'Special Deal').slice(0, 100),
      titleFr: (deal.titleFr || deal.titleEn || deal.titleAr || 'Offre spéciale').slice(0, 100),
      titleDe: (deal.titleDe || deal.titleEn || deal.titleAr || 'Sonderangebot').slice(0, 100),
      titleRu: (deal.titleRu || deal.titleEn || deal.titleAr || 'Спецпредложение').slice(0, 100),
      messageAr: (deal.messageAr || deal.titleAr || 'عرض خاص').slice(0, 240),
      messageEn: (deal.messageEn || deal.titleEn || 'Special Deal').slice(0, 240),
      discountPercent: Math.min(90, Math.max(1, Number(deal.discountPercent) || 10)),
      promoCode: (deal.promoCode || 'FRESHLY').slice(0, 24),
      active: Boolean(deal.active),
      ...(deal.validDate ? { validDate: deal.validDate.slice(0, 30) } : {}),
    };
    const cleanDeal: ExclusiveDeal = { ...deal, ...cleanDealFields };

    if (isPureDemo) {
      setDeals((prev) => {
        const exists = prev.some((x) => x.id === cleanDeal.id);
        return exists ? prev.map((x) => (x.id === cleanDeal.id ? cleanDeal : x)) : [cleanDeal, ...prev];
      });
      if (cleanDeal.active) {
        playOrderAlertChime('deal');
        showBackgroundNotification(cleanDeal.titleEn, cleanDeal.messageEn, `deal-${cleanDeal.id}`);
      }
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanDeal({ ...cleanDeal, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setDeals((prev) => {
        const exists = prev.some((x) => x.id === cleanDeal.id);
        return exists ? prev.map((x) => (x.id === cleanDeal.id ? cleanDeal : x)) : [cleanDeal, ...prev];
      });
      const nextQ = enqueueOfflineAction({
        id: cleanDeal.id,
        type: 'deal',
        createdAtMs: Date.now(),
        payload: cleanDeal,
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.offlineSyncQueue);
      return;
    }

    const { id } = cleanDeal;
    try {
      const existingSnap = await withNetworkTimeout(getDoc(doc(db, 'deals', id)), 3500);
      if (existingSnap.exists()) {
        await withNetworkTimeout(updateDoc(doc(db, 'deals', id), cleanDealFields), 3500);
      } else {
        await withNetworkTimeout(
          setDoc(doc(db, 'deals', id), {
            ...cleanDealFields,
            createdAt: serverTimestamp(),
          }),
          3500
        );
      }
      if (cleanDeal.active) {
        playOrderAlertChime('deal');
        showBackgroundNotification(cleanDeal.titleEn, cleanDeal.messageEn, `deal-${id}`);
      }
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setDeals((prev) => {
          const exists = prev.some((x) => x.id === cleanDeal.id);
          return exists ? prev.map((x) => (x.id === cleanDeal.id ? cleanDeal : x)) : [cleanDeal, ...prev];
        });
        const nextQ = enqueueOfflineAction({
          id: cleanDeal.id,
          type: 'deal',
          createdAtMs: Date.now(),
          payload: cleanDeal,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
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
      categories?: MenuCategory[];
      items?: MenuItem[];
      inventory?: InventoryItem[];
      deals?: ExclusiveDeal[];
    };
    if (isDemoMode && !isStaff) {
      if (snap.settings) setSettings(snap.settings);
      if (snap.categories) setCategories(snap.categories);
      if (snap.items) setItems(snap.items);
      if (snap.inventory) setInventory(snap.inventory);
      if (snap.deals) setDeals(snap.deals);
      showToast('Snapshot restored locally');
      return;
    }
    try {
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      if (snap.settings) {
        const s = snap.settings;
        ops.push((batch) =>
          batch.set(doc(db, 'cafe_settings', 'storefront'), {
            cafeName: (s.cafeName || DEFAULT_SETTINGS.cafeName).slice(0, 80),
            tagline: (s.tagline || '').slice(0, 160),
            logoPalette: s.logoPalette || 'aegean',
            appTheme: s.appTheme || 'coastal_gold',
            defaultCurrency: s.defaultCurrency || 'EGP',
            rateEgpPerUsd: Math.max(0.01, Number(s.rateEgpPerUsd) || 50),
            rateEurPerUsd: Math.max(0.01, Number(s.rateEurPerUsd) || 0.9259),
            taxPercent: Math.min(50, Math.max(0, Number(s.taxPercent) || 0)),
            serviceFeePercent: Math.min(50, Math.max(0, Number(s.serviceFeePercent) || 0)),
            tableCount: Math.min(200, Math.max(1, Number(s.tableCount) || 20)),
            thermalWidth: s.thermalWidth || '80mm',
            receiptFooter: (s.receiptFooter || '').slice(0, 200),
            soundAlertsEnabled: Boolean(s.soundAlertsEnabled),
            orderAlertTone: s.orderAlertTone || 'maritime_bell',
            logoUrl: typeof s.logoUrl === 'string' ? s.logoUrl.slice(0, 350000) : '',
            todaysOffersTitle: typeof s.todaysOffersTitle === 'string' ? s.todaysOffersTitle.slice(0, 100) : '',
            todaysOffersSubtitle: typeof s.todaysOffersSubtitle === 'string' ? s.todaysOffersSubtitle.slice(0, 160) : '',
            qrLogoUrl: typeof s.qrLogoUrl === 'string' ? s.qrLogoUrl.slice(0, 350000) : '',
            qrTitle: typeof s.qrTitle === 'string' ? s.qrTitle.slice(0, 80) : '',
            qrSubtitle: typeof s.qrSubtitle === 'string' ? s.qrSubtitle.slice(0, 160) : '',
            qrHeadline: typeof s.qrHeadline === 'string' ? s.qrHeadline.slice(0, 100) : '',
            qrFooterText: typeof s.qrFooterText === 'string' ? s.qrFooterText.slice(0, 160) : '',
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (snap.categories) {
        for (const cat of snap.categories) {
          if (!cat?.id) continue;
          ops.push((batch) =>
            batch.set(doc(db, 'menu_categories', cat.id), {
              slug: (cat.slug || cat.id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64),
              iconName: (cat.iconName || 'Coffee').slice(0, 40),
              sortOrder: Math.min(1000, Math.max(0, Number(cat.sortOrder) || 0)),
              nameAr: (cat.nameAr || cat.nameEn || 'قسم').slice(0, 80),
              nameEn: (cat.nameEn || cat.nameAr || 'Section').slice(0, 80),
              nameFr: (cat.nameFr || cat.nameEn || cat.nameAr || 'Section').slice(0, 80),
              nameDe: (cat.nameDe || cat.nameEn || cat.nameAr || 'Bereich').slice(0, 80),
              nameRu: (cat.nameRu || cat.nameEn || cat.nameAr || 'Раздел').slice(0, 80),
              imageUrl: (cat.imageUrl || '').slice(0, 350000),
            })
          );
        }
      }

      if (snap.items) {
        for (const it of snap.items) {
          if (!it?.id) continue;
          ops.push((batch) =>
            batch.set(doc(db, 'menu_items', it.id), {
              categoryId: it.categoryId || 'iced-coffee',
              priceUsd: Math.max(0, Number(it.priceUsd) || 0),
              priceEgp: Math.max(0, Number(it.priceEgp) || 0),
              priceEur: Math.max(0, Number(it.priceEur) || 0),
              imageUrl: (it.imageUrl || '/freshly-images/ic_classic.webp').slice(0, 350000),
              available: Boolean(it.available),
              featured: Boolean(it.featured),
              prepMinutes: Math.min(180, Math.max(1, Number(it.prepMinutes) || 5)),
              calories: Math.min(5000, Math.max(0, Number(it.calories) || 0)),
              inventoryId: (it.inventoryId || '').slice(0, 64),
              nameAr: (it.nameAr || it.nameEn || 'Drink').slice(0, 100),
              nameEn: (it.nameEn || it.nameAr || 'Drink').slice(0, 100),
              nameFr: (it.nameFr || it.nameEn || it.nameAr || 'Boisson').slice(0, 100),
              nameDe: (it.nameDe || it.nameEn || it.nameAr || 'Getränk').slice(0, 100),
              nameRu: (it.nameRu || it.nameEn || it.nameAr || 'Напиток').slice(0, 100),
              descAr: (it.descAr || '').slice(0, 300),
              descEn: (it.descEn || '').slice(0, 300),
              descFr: (it.descFr || '').slice(0, 300),
              descDe: (it.descDe || '').slice(0, 300),
              descRu: (it.descRu || '').slice(0, 300),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      if (snap.inventory) {
        for (const iv of snap.inventory) {
          if (!iv?.id) continue;
          ops.push((batch) =>
            batch.set(doc(db, 'inventory', iv.id), {
              sku: (iv.sku || 'SKU').slice(0, 40),
              nameAr: (iv.nameAr || iv.nameEn || 'Item').slice(0, 80),
              nameEn: (iv.nameEn || iv.nameAr || 'Item').slice(0, 80),
              unit: (iv.unit || 'unit').slice(0, 20),
              quantity: Math.max(0, Number(iv.quantity) || 0),
              minThreshold: Math.max(0, Number(iv.minThreshold) || 0),
              costPerUnitUsd: Math.max(0, Number(iv.costPerUnitUsd) || 0),
              supplier: (iv.supplier || '').slice(0, 80),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }

      if (snap.deals) {
        for (const d of snap.deals) {
          if (!d?.id) continue;
          ops.push((batch) =>
            batch.set(doc(db, 'deals', d.id), {
              titleAr: (d.titleAr || d.titleEn || 'عرض خاص').slice(0, 100),
              titleEn: (d.titleEn || d.titleAr || 'Special Deal').slice(0, 100),
              titleFr: (d.titleFr || d.titleEn || d.titleAr || 'Offre spéciale').slice(0, 100),
              titleDe: (d.titleDe || d.titleEn || d.titleAr || 'Sonderangebot').slice(0, 100),
              titleRu: (d.titleRu || d.titleEn || d.titleAr || 'Спецпредложение').slice(0, 100),
              messageAr: (d.messageAr || d.titleAr || 'عرض خاص').slice(0, 240),
              messageEn: (d.messageEn || d.titleEn || 'Special Deal').slice(0, 240),
              discountPercent: Math.min(90, Math.max(1, Number(d.discountPercent) || 10)),
              promoCode: (d.promoCode || 'FRESHLY').slice(0, 24),
              active: Boolean(d.active),
              ...(d.validDate ? { validDate: d.validDate.slice(0, 30) } : {}),
              createdAt: serverTimestamp(),
            })
          );
        }
      }

      for (let i = 0; i < ops.length; i += 400) {
        const chunk = ops.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((addOp) => addOp(batch));
        await batch.commit();
      }
      await recordAuditLog('BACKUP_RESTORE', 'backup', backup.id, `Restored snapshot: ${backup.label}`);
      showToast('Cloud backup restored');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'restore');
    }
  };

  const handleSaveSettings = async (next: CafeSettings) => {
    setActiveOrderAlertTone(next.orderAlertTone || 'maritime_bell');
    if (isNativeApp) {
      ensureNativeNotificationChannel(next.orderAlertTone || 'maritime_bell').catch(() => {});
    }
    const cleanSettings: CafeSettings = {
      cafeName: (next.cafeName || DEFAULT_SETTINGS.cafeName).slice(0, 80),
      tagline: (next.tagline || '').slice(0, 160),
      logoPalette: next.logoPalette || 'aegean',
      appTheme: next.appTheme || 'coastal_gold',
      defaultCurrency: next.defaultCurrency || 'EGP',
      rateEgpPerUsd: Math.max(0.01, Number(next.rateEgpPerUsd) || 50),
      rateEurPerUsd: Math.max(0.01, Number(next.rateEurPerUsd) || 0.9259),
      taxPercent: Math.min(50, Math.max(0, Number(next.taxPercent) || 0)),
      serviceFeePercent: Math.min(50, Math.max(0, Number(next.serviceFeePercent) || 0)),
      tableCount: Math.min(200, Math.max(1, Number(next.tableCount) || 20)),
      thermalWidth: next.thermalWidth || '80mm',
      receiptFooter: (next.receiptFooter || '').slice(0, 200),
      soundAlertsEnabled: Boolean(next.soundAlertsEnabled),
      orderAlertTone: next.orderAlertTone || 'maritime_bell',
      logoUrl: typeof next.logoUrl === 'string' ? next.logoUrl.slice(0, 350000) : '',
      todaysOffersTitle: typeof next.todaysOffersTitle === 'string' ? next.todaysOffersTitle.slice(0, 100) : '',
      todaysOffersSubtitle: typeof next.todaysOffersSubtitle === 'string' ? next.todaysOffersSubtitle.slice(0, 160) : '',
      qrLogoUrl: typeof next.qrLogoUrl === 'string' ? next.qrLogoUrl.slice(0, 350000) : '',
      qrTitle: typeof next.qrTitle === 'string' ? next.qrTitle.slice(0, 80) : '',
      qrSubtitle: typeof next.qrSubtitle === 'string' ? next.qrSubtitle.slice(0, 160) : '',
      qrHeadline: typeof next.qrHeadline === 'string' ? next.qrHeadline.slice(0, 100) : '',
      qrFooterText: typeof next.qrFooterText === 'string' ? next.qrFooterText.slice(0, 160) : '',
    };

    if (isPureDemo) {
      setSettings(cleanSettings);
      await recordAuditLog(
        'SETTINGS_FX_UPDATE',
        'cafe_settings',
        'storefront',
        `1 USD=${cleanSettings.rateEgpPerUsd} EGP · Tax=${cleanSettings.taxPercent}% · Theme=${cleanSettings.appTheme || 'coastal_gold'} · Tone=${cleanSettings.orderAlertTone || 'maritime_bell'}`
      );
      showToast(t.saveChanges);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanSettings({ ...cleanSettings, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setSettings(cleanSettings);
      const nextQ = enqueueOfflineAction({
        id: 'storefront',
        type: 'settings',
        createdAtMs: Date.now(),
        payload: cleanSettings,
      });
      setPendingSyncCount(nextQ.length);
      showToast(t.offlineSyncQueue);
      return;
    }

    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'cafe_settings', 'storefront'), {
          ...cleanSettings,
          updatedAt: serverTimestamp(),
        }),
        3500
      );
      await recordAuditLog(
        'SETTINGS_FX_UPDATE',
        'cafe_settings',
        'storefront',
        `1 USD=${cleanSettings.rateEgpPerUsd} EGP · Tax=${cleanSettings.taxPercent}% · Theme=${cleanSettings.appTheme || 'coastal_gold'} · Tone=${cleanSettings.orderAlertTone || 'maritime_bell'}`
      );
      showToast(t.saveChanges);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setSettings(cleanSettings);
        const nextQ = enqueueOfflineAction({
          id: 'storefront',
          type: 'settings',
          createdAtMs: Date.now(),
          payload: cleanSettings,
        });
        setPendingSyncCount(nextQ.length);
        showToast(t.offlineSyncQueue);
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, 'cafe_settings/storefront');
    }
  };

  const handleOpenShift = async (openingCashEgp: number, notes: string) => {
    const shiftId = `sh_${Date.now()}`;
    const shiftNumber = `SH-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${String(
      Math.floor(100 + Math.random() * 900)
    )}`;
    const safeOpening = Math.max(0, Number(openingCashEgp) || 0);
    const nowIso = new Date().toISOString();
    const baseData = {
      shiftNumber,
      openedBy: (user?.email || rememberedStaff?.email || 'local-staff').slice(0, 120),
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
    const localShift: ShiftReport = { id: shiftId, ...baseData, openedAt: nowIso, updatedAt: nowIso };

    if (isPureDemo) {
      setShifts((prev) => [localShift, ...prev]);
      await recordAuditLog('SHIFT_OPEN', 'shift', shiftId, `${shiftNumber} opened (${safeOpening} EGP)`);
      showToast(`${shiftNumber} · ${t.openShift}`);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanShift({ ...localShift, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setShifts((prev) => [localShift, ...prev]);
      const nextQ = enqueueOfflineAction({
        id: shiftId,
        type: 'shift',
        createdAtMs: Date.now(),
        payload: localShift,
      });
      setPendingSyncCount(nextQ.length);
      showToast(`${shiftNumber} · ${t.offlineSyncQueue}`);
      return;
    }

    try {
      await withNetworkTimeout(
        setDoc(doc(db, 'shifts', shiftId), {
          ...baseData,
          openedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ shiftIds: [shiftId] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog('SHIFT_OPEN', 'shift', shiftId, `${shiftNumber} opened (${safeOpening} EGP)`);
      showToast(`${shiftNumber} · ${t.openShift}`);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setShifts((prev) => [localShift, ...prev]);
        const nextQ = enqueueOfflineAction({
          id: shiftId,
          type: 'shift',
          createdAtMs: Date.now(),
          payload: localShift,
        });
        setPendingSyncCount(nextQ.length);
        showToast(`${shiftNumber} · ${t.offlineSyncQueue}`);
        return;
      }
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
    const closedBy = (user?.email || rememberedStaff?.email || 'local-staff').slice(0, 120);
    const closedShift: ShiftReport = {
      ...shift,
      ...payload,
      closedBy,
      status: 'closed',
      closedAtIso,
      updatedAt: closedAtIso,
    };

    if (isPureDemo) {
      setShifts((prev) => prev.map((s) => (s.id === shift.id ? closedShift : s)));
      await recordAuditLog(
        'SHIFT_CLOSE',
        'shift',
        shift.id,
        `${shift.shiftNumber} closed · Total ${payload.totalConvertedEgp} EGP · Var ${payload.varianceEgp} EGP`
      );
      showToast(`${shift.shiftNumber} · Z-Report`);
      return;
    }

    if (activeLanBase && networkMode !== 'cloud') {
      postLanShift({ ...closedShift, cloudSynced: false }, activeLanBase).catch(() => {});
    }

    if (!isCloudStaff || !canUseCloud) {
      setShifts((prev) => prev.map((s) => (s.id === shift.id ? closedShift : s)));
      const nextQ = enqueueOfflineAction({
        id: shift.id,
        type: 'shift',
        createdAtMs: Date.now(),
        payload: closedShift,
      });
      setPendingSyncCount(nextQ.length);
      showToast(`${shift.shiftNumber} · Z-Report`);
      return;
    }

    try {
      await withNetworkTimeout(
        updateDoc(doc(db, 'shifts', shift.id), {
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
        }),
        3500
      );
      if (activeLanBase && networkMode !== 'cloud') {
        markLanRecordsSynced({ shiftIds: [shift.id] }, activeLanBase).catch(() => {});
      }
      await recordAuditLog(
        'SHIFT_CLOSE',
        'shift',
        shift.id,
        `${shift.shiftNumber} closed · Total ${payload.totalConvertedEgp} EGP · Var ${payload.varianceEgp} EGP`
      );
      showToast(`${shift.shiftNumber} · Z-Report`);
    } catch (err) {
      if (isNetworkFailure(err)) {
        setShifts((prev) => prev.map((s) => (s.id === shift.id ? closedShift : s)));
        const nextQ = enqueueOfflineAction({
          id: shift.id,
          type: 'shift',
          createdAtMs: Date.now(),
          payload: closedShift,
        });
        setPendingSyncCount(nextQ.length);
        showToast(`${shift.shiftNumber} · Z-Report`);
        return;
      }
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

  const activeTheme = getAppTheme(settings.appTheme);

  useEffect(() => {
    if (isNativeApp) {
      syncNativeStatusBar(activeTheme.primaryHex);
    }
  }, [isNativeApp, activeTheme.primaryHex]);

  // Keep active alert tone + native Android notification channels + Foreground Monitor synced
  useEffect(() => {
    const tone = settings.orderAlertTone || 'maritime_bell';
    setActiveOrderAlertTone(tone);
    if (isNativeApp) {
      ensureNativeNotificationChannel(tone).catch(() => {});
    }
  }, [isNativeApp, settings.orderAlertTone]);

  useEffect(() => {
    if (!isNativeApp) return undefined;
    const hasPendingCustomerOrder =
      Boolean(activeOrderId) &&
      activeOrder?.status !== 'served' &&
      activeOrder?.status !== 'cancelled';
    const shouldRunMonitor = alertsEnabled && (isStaff || hasPendingCustomerOrder);
    if (shouldRunMonitor) {
      startNativeBackgroundMonitor(lang).catch(() => {});
    } else {
      stopNativeBackgroundMonitor().catch(() => {});
    }
    return undefined;
  }, [isNativeApp, alertsEnabled, isStaff, activeOrderId, activeOrder?.status, lang]);

  if (isApkAuthBridge) {
    const startBridgeSignIn = async () => {
      if (bridgeBusy) return;
      setBridgeBusy(true);
      setBridgeErr(null);
      try {
        const res = await signInWithGoogleSafe();
        if (res.ok && (res.idToken || res.accessToken)) {
          const qp = new URLSearchParams();
          if (res.idToken) qp.set('idToken', res.idToken);
          if (res.accessToken) qp.set('accessToken', res.accessToken);
          const target = `freshly://auth?${qp.toString()}`;
          setBridgeDeepLink(target);
          window.location.href = target;
        } else if (res.ok) {
          setBridgeErr(
            lang === 'ar'
              ? 'لم يتم استلام رمز التحقق من Google. أعد المحاولة.'
              : 'No Google token returned. Please try again.'
          );
        } else if (
          res.errorCode !== 'auth/popup-closed-by-user' &&
          res.errorCode !== 'auth/cancelled-popup-request'
        ) {
          setBridgeErr(
            lang === 'ar'
              ? `تعذر إتمام تسجيل الدخول عبر Google${res.errorCode ? ` (${res.errorCode})` : ''}. يرجى المحاولة مرة أخرى.`
              : `Could not complete Google Sign-In${res.errorCode ? ` (${res.errorCode})` : ''}. Please try again.`
          );
        }
      } finally {
        setBridgeBusy(false);
      }
    };

    return (
      <div className={`min-h-screen ${activeTheme.appBgClass} flex items-center justify-center p-5`}>
        <div className="w-full max-w-md bg-white border border-sky-200 rounded-3xl p-6 sm:p-8 shadow-xl text-center space-y-5">
          <div className="flex justify-center">
            <CoastalLogo palette={settings.logoPalette} logoUrl={settings.logoUrl} size={64} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#06283D]">FRESHLY · Premier Beveridge Co</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {lang === 'ar'
                ? 'تأكيد حساب Google للعودة إلى تطبيق الهاتف بصلاحيات الإدارة الكاملة.'
                : 'Verify your Google account to return directly to the FRESHLY Android app.'}
            </p>
          </div>
          {bridgeErr && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {bridgeErr}
            </div>
          )}
          {bridgeDeepLink ? (
            <a
              href={bridgeDeepLink}
              className="w-full min-h-[48px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors"
            >
              <span>
                {lang === 'ar' ? 'العودة إلى تطبيق FRESHLY الآن' : 'Return to FRESHLY App Now'}
              </span>
            </a>
          ) : (
            <button
              type="button"
              disabled={bridgeBusy}
              onClick={startBridgeSignIn}
              className={`w-full min-h-[48px] px-5 rounded-xl ${activeTheme.primaryBtnGradientClass} text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60`}
            >
              <span>{t.signInGoogle}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${activeTheme.appBgClass} flex flex-col overflow-x-clip`}>
      {/* Three-Zone Top Bar with Safe-Area Status Bar Protection */}
      <header
        className={`sticky top-0 z-40 ${activeTheme.headerBgClass} text-white border-b-2 ${activeTheme.headerBorderClass} shadow-md`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[54px] sm:min-h-[64px] py-1.5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Crest & Wordmark (Always Visible, Never Clipped) */}
          <button
            onClick={() => navigateTo('menu')}
            className="flex items-center gap-2 min-w-0 shrink-0 cursor-pointer text-start"
          >
            <CoastalLogo
              variant="goldCrest"
              palette={settings.logoPalette}
              logoUrl={settings.logoUrl}
              size={32}
            />
            <div className="leading-tight">
              <div
                className="font-pacifico text-base sm:text-xl font-normal tracking-wide whitespace-nowrap"
                style={{
                  background: `linear-gradient(180deg, #FFF7D1 0%, ${activeTheme.accentLightHex} 60%, ${activeTheme.accentHex} 100%)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                FRESHLY
              </div>
              <div className={`text-[8.5px] sm:text-[10px] font-bold tracking-[0.06em] sm:tracking-[0.14em] ${activeTheme.accentTextClass} opacity-90 uppercase whitespace-nowrap`}>
                Premier Beveridge Co
              </div>
            </div>
          </button>

          {/* Zone 2: Customer-First Clean Navigation (Desktop) */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-white/90">
            <button
              onClick={() => navigateTo('menu')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                route === 'menu'
                  ? activeTheme.navActiveClass
                  : 'border-transparent hover:text-white'
              }`}
            >
              {t.navMenu}
            </button>
            <button
              onClick={() => navigateTo('tracker')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                route === 'tracker'
                  ? activeTheme.navActiveClass
                  : 'border-transparent hover:text-white'
              }`}
            >
              {t.navTracker}
            </button>
            <button
              onClick={() => navigateTo('support')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                route === 'support'
                  ? activeTheme.navActiveClass
                  : 'border-transparent hover:text-white'
              }`}
            >
              {t.navSupport}
            </button>
          </nav>

          {/* Zone 3: 5-Language Switcher, Currency (tracker/support only), PWA Install & Staff Lock */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(route === 'tracker' || route === 'support') && (
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className={`min-h-[34px] sm:min-h-[36px] px-1.5 sm:px-2.5 rounded-xl border ${activeTheme.headerBorderClass} ${activeTheme.pillIdleBgClass} text-[11px] sm:text-xs font-bold ${activeTheme.accentTextClass} cursor-pointer`}
              >
                <option value="EGP">EGP</option>
                <option value="EUR">EUR €</option>
                <option value="USD">USD $</option>
              </select>
            )}

            {/* Desktop 5-Language Pill Strip */}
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
                        ? `${activeTheme.pillActiveGradientClass} ${activeTheme.pillActiveTextClass} border-white/60 shadow-xs`
                        : `${activeTheme.pillIdleBgClass} text-white ${activeTheme.pillIdleBorderClass}`
                    }`}
                  >
                    <span>{item.shortLabel}</span>
                    <span aria-hidden="true" className="text-[11px] leading-none">{item.flag}</span>
                  </button>
                );
              })}
            </div>

            {/* Compact Mobile Language Selector */}
            <div className={`md:hidden flex items-center gap-1 rounded-full border ${activeTheme.pillIdleBorderClass} ${activeTheme.pillIdleBgClass} px-2 min-h-[34px]`}>
              <Globe className={`w-3.5 h-3.5 ${activeTheme.accentTextClass} shrink-0`} />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as Language)}
                className="bg-transparent text-[11px] font-bold text-white focus:outline-none cursor-pointer max-w-[56px]"
              >
                {headerLanguages.map((item) => (
                  <option key={item.code} value={item.code} style={{ backgroundColor: activeTheme.primaryHex, color: '#FFFFFF' }}>
                    {item.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {!isNativeApp && (
              <div>
                <PWAInstallButton lang={lang} />
              </div>
            )}

            <button
              onClick={() => navigateTo(route === 'admin' ? 'menu' : 'admin')}
              title={t.navAdmin}
              aria-label={t.navAdmin}
              className={`min-h-[34px] sm:min-h-[36px] min-w-[34px] sm:min-w-[36px] px-2.5 rounded-full border flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                route === 'admin'
                  ? `${activeTheme.pillActiveGradientClass} border-white/60 ${activeTheme.pillActiveTextClass}`
                  : `${activeTheme.pillIdleBgClass} ${activeTheme.headerBorderClass} ${activeTheme.accentTextClass} hover:brightness-110`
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
              staffPermissions={effectiveStaffPermissions ?? undefined}
              userEmail={user?.email || (offlineStaffUnlocked ? rememberedStaff?.email : null) || null}
              userUid={user?.uid || (offlineStaffUnlocked ? rememberedStaff?.uid : null) || null}
              rememberedStaffEmail={rememberedStaff?.email || null}
              offlineStaffUnlocked={offlineStaffUnlocked}
              onUnlockOfflineStaff={() => setOfflineStaffUnlocked(true)}
              networkMode={networkMode}
              onChangeNetworkMode={(m) => {
                setNetworkModeState(m);
                persistNetworkMode(m);
              }}
              lanServerUrl={lanServerUrl}
              onChangeLanServerUrl={(u) => {
                const n = normalizeLanBaseUrl(u);
                setLanServerUrlState(n);
                persistLanServerUrl(n);
              }}
              lanConnected={lanConnected}
              lanHubInfo={lanHubInfo}
              isBrowserOnline={isBrowserOnline}
              staffMembers={staffMembers}
              staffInvites={staffInvites}
              shifts={shifts}
              auditLogs={auditLogs}
              authError={authErrorMsg}
              onSignIn={async () => {
                setAuthErrorMsg(null);
                const res = await signInWithGoogleSafe();
                if (res.needsExternalAuth) {
                  await openSystemBrowser(APK_AUTH_BRIDGE_URL);
                  return;
                }
                if (!res.ok) {
                  let msg: string;
                  if (res.errorCode === 'auth/network-request-failed') {
                    msg =
                      lang === 'ar'
                        ? 'تعذر الاتصال بخدمة تسجيل الدخول من Google (تحقق من الاتصال بالإنترنت أو عطّل مانع الإعلانات وأعد المحاولة).'
                        : 'Could not reach Google Sign-In servers (check your internet connection or disable ad-blockers and try again).';
                  } else if (res.errorCode === 'auth/popup-blocked') {
                    msg =
                      lang === 'ar'
                        ? 'تم حظر نافذة تسجيل الدخول المنبثقة. يرجى السماح بالنوافذ المنبثقة ثم المحاولة مجدداً.'
                        : 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
                  } else if (
                    res.errorCode === 'auth/popup-closed-by-user' ||
                    res.errorCode === 'auth/cancelled-popup-request'
                  ) {
                    return;
                  } else {
                    msg =
                      lang === 'ar'
                        ? 'تعذر إتمام تسجيل الدخول عبر Google. يمكنك المحاولة مرة أخرى.'
                        : 'Google Sign-In did not complete. Please try again.';
                  }
                  setAuthErrorMsg(msg);
                  showToast(msg);
                } else {
                  setAuthErrorMsg(null);
                }
              }}
              onSignInAlternative={async () => {
                setAuthErrorMsg(null);
                const res = await signInWithGoogleGsiDirect();
                if (!res.ok) {
                  if (
                    res.errorCode === 'auth/popup-closed-by-user' ||
                    res.errorCode === 'auth/cancelled-popup-request'
                  ) {
                    return;
                  }
                  const msg =
                    res.errorCode === 'auth/popup-blocked'
                      ? lang === 'ar'
                        ? 'تم حظر النافذة المنبثقة. استخدم "فتح في تبويب متصفح مستقل" بالأسفل.'
                        : 'Popup blocked by browser. Use "Open in Standalone Tab" below.'
                      : lang === 'ar'
                      ? `تعذر تسجيل الدخول المباشر${res.errorCode ? ` (${res.errorCode})` : ''}. جرّب فتح التطبيق في تبويب مستقل.`
                      : `Direct Google Sign-In failed${res.errorCode ? ` (${res.errorCode})` : ''}. Try opening in a standalone tab.`;
                  setAuthErrorMsg(msg);
                  showToast(msg);
                } else {
                  setAuthErrorMsg(null);
                }
              }}
              onSignOut={async () => {
                setAuthErrorMsg(null);
                clearRememberedStaff();
                setRememberedStaff(null);
                setOfflineStaffUnlocked(false);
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
              onBatchImportLedger={handleBatchImportLedger}
              onSaveCategory={handleSaveMenuCategory}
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
              onRefreshOrders={handleRefreshOrders}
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

      {/* Luxury Bottom Dock with Safe-Area Bottom Inset */}
      {route !== 'admin' && (
        <nav
          aria-label="Customer Navigation"
          className={`no-print fixed bottom-0 left-0 right-0 z-40 ${activeTheme.dockBgClass} ${activeTheme.dockTextClass} border-t-2 ${activeTheme.dockBorderClass} shadow-[0_-6px_24px_rgba(0,0,0,0.28)]`}
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="max-w-4xl mx-auto px-1.5 sm:px-4 h-16 grid grid-cols-[1fr_1fr_1fr_1fr_auto] items-center gap-0.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                navigateTo('menu');
                if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                route === 'menu' ? activeTheme.dockTextClass : 'text-white/75 hover:text-white'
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
              className={`relative min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold text-white/85 hover:text-white border-s ${activeTheme.dockBorderClass} transition-colors cursor-pointer`}
            >
              <span className="relative inline-flex">
                <ShoppingCart className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${activeTheme.dockTextClass}`} />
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
              className={`min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold border-s ${activeTheme.dockBorderClass} transition-colors cursor-pointer ${
                route === 'tracker' ? activeTheme.dockTextClass : 'text-white/80 hover:text-white'
              }`}
            >
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="truncate max-w-full">{t.navTracker}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('support')}
              className={`min-w-0 flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 text-[10px] sm:text-xs font-semibold border-s ${activeTheme.dockBorderClass} transition-colors cursor-pointer ${
                route === 'support' ? activeTheme.dockTextClass : 'text-white/80 hover:text-white'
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
              className={`shrink-0 ms-0.5 sm:ms-2 px-2.5 sm:px-4 py-2 rounded-xl ${activeTheme.dockQrBtnClass} border shadow-md hover:brightness-105 transition-all flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer`}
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

      <OfflineIndicator
        lang={lang}
        lanConnected={lanConnected}
        networkMode={networkMode}
        pendingSyncCount={pendingSyncCount}
      />
    </div>
  );
}
