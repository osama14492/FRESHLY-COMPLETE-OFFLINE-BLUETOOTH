export type Language = 'ar' | 'en' | 'fr' | 'de' | 'ru';

export type Currency = 'EGP' | 'EUR' | 'USD';

export type LogoPalette = 'aegean' | 'lagoon' | 'abyssal' | 'coral_tide';

export type AppThemeId =
  | 'coastal_gold'
  | 'emerald_marina'
  | 'sky_blue'
  | 'sunset_amber'
  | 'midnight_velvet'
  | 'ivory_espresso'
  | 'coral_reef';

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'served' | 'cancelled';

export type PaymentMethod = 'card' | 'apple_pay' | 'instapay' | 'cash';

export type PaymentStatus = 'paid' | 'pending_cash' | 'refunded';

export type OrderAlertTone =
  | 'maritime_bell'
  | 'classic_ding'
  | 'chime_triple'
  | 'urgent_alarm'
  | 'soft_chime';

export interface CafeSettings {
  cafeName: string;
  tagline: string;
  logoPalette: LogoPalette;
  appTheme?: AppThemeId;
  defaultCurrency: Currency;
  rateEgpPerUsd: number;
  rateEurPerUsd: number;
  taxPercent: number;
  serviceFeePercent: number;
  tableCount: number;
  thermalWidth: '58mm' | '80mm';
  receiptFooter: string;
  soundAlertsEnabled: boolean;
  orderAlertTone?: OrderAlertTone;
  logoUrl?: string;
  todaysOffersTitle?: string;
  todaysOffersSubtitle?: string;
  qrLogoUrl?: string;
  qrTitle?: string;
  qrSubtitle?: string;
  qrHeadline?: string;
  qrFooterText?: string;
  updatedAt?: unknown;
}

export interface MenuCategory {
  id: string;
  slug: string;
  iconName: string;
  sortOrder: number;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  nameDe: string;
  nameRu: string;
  imageUrl?: string;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  priceUsd: number;
  priceEgp: number;
  priceEur: number;
  imageUrl: string;
  available: boolean;
  featured: boolean;
  prepMinutes: number;
  calories: number;
  inventoryId: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  nameDe: string;
  nameRu: string;
  descAr: string;
  descEn: string;
  descFr: string;
  descDe: string;
  descRu: string;
  updatedAt?: unknown;
}

export interface ItemReview {
  id: string;
  itemId: string;
  authorName: string;
  rating: number;
  comment: string;
  language: Language;
  createdAt?: unknown;
}

export interface OrderItem {
  itemId: string;
  name: string;
  qty: number;
  unitPrice: number;
  notes?: string;
}

export interface CafeOrder {
  id: string;
  orderNumber: string;
  tableNumber: string;
  customerAlias: string;
  items: OrderItem[];
  currency: Currency;
  subtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string;
  status: OrderStatus;
  language: Language;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  sku: string;
  nameAr: string;
  nameEn: string;
  unit: string;
  quantity: number;
  minThreshold: number;
  costPerUnitUsd: number;
  supplier: string;
  updatedAt?: unknown;
}

export interface ExclusiveDeal {
  id: string;
  titleAr: string;
  titleEn: string;
  titleFr: string;
  titleDe: string;
  titleRu: string;
  messageAr: string;
  messageEn: string;
  discountPercent: number;
  promoCode: string;
  active: boolean;
  validDate?: string;
  createdAt?: unknown;
}

export interface CloudBackup {
  id: string;
  label: string;
  createdBy: string;
  itemCount: number;
  orderCount: number;
  snapshot: Record<string, unknown>;
  createdAt?: unknown;
}

export interface SupportTicket {
  id: string;
  subject: string;
  message: string;
  contact: string;
  priority: 'normal' | 'urgent';
  status: 'open' | 'resolved';
  createdAt?: unknown;
}

export interface CartEntry {
  item: MenuItem;
  qty: number;
  notes?: string;
}

export type StaffRole = 'owner' | 'manager' | 'cashier' | 'barista';

export type StaffPermissionKey =
  | 'pos'
  | 'orders'
  | 'expenses'
  | 'custody'
  | 'menu'
  | 'inventory'
  | 'analytics'
  | 'shifts'
  | 'deals'
  | 'backups'
  | 'settings'
  | 'staff';

export type StaffPermissions = Record<StaffPermissionKey, boolean>;

export interface StaffMember {
  id: string;
  email: string;
  role: StaffRole;
  displayName?: string;
  active?: boolean;
  permissions?: StaffPermissions;
  inviteId?: string;
  createdAt?: unknown;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  permissions: StaffPermissions;
  active: boolean;
  createdBy: string;
  createdAt?: unknown;
}

export interface ShiftReport {
  id: string;
  shiftNumber: string;
  openedBy: string;
  closedBy: string;
  openingCashEgp: number;
  closingCashEgp: number;
  expectedCashEgp: number;
  varianceEgp: number;
  totalOrders: number;
  totalConvertedEgp: number;
  totalsByCurrency: Record<Currency, number>;
  totalsByPayment: Record<PaymentMethod, number>;
  notes: string;
  status: 'open' | 'closed';
  closedAtIso: string;
  openedAt?: unknown;
  updatedAt?: unknown;
}

export interface ExpenseItem {
  id: string;
  title: string;
  category: 'ingredients' | 'utilities' | 'salaries' | 'rent' | 'maintenance' | 'other';
  amount: number;
  currency: Currency;
  notes: string;
  date: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface CustodyRecord {
  id: string;
  title: string;
  holderName: string;
  amount: number;
  spentAmount: number;
  currency: Currency;
  status: 'active' | 'settled';
  date: string;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorRole: StaffRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

