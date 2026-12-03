import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Home,
  LayoutGrid,
  LogOut,
  Minus,
  Percent,
  Plus,
  Printer,
  Search,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  CafeOrder,
  CafeSettings,
  Currency,
  Language,
  MenuCategory,
  MenuItem,
  PaymentMethod,
} from '../types/cafe';
import { TRANSLATIONS } from '../i18n/translations';
import { CATEGORY_THUMBNAILS, YACHT_HERO_IMAGE_PATH } from '../data/seedData';
import { formatMoney, getAllCurrencyEquivalents, getItemPriceInCurrency } from '../utils/currency';
import { getCategoryName, getItemName, resolveAssetUrl } from './LocalizedHelper';
import { CoastalLogo } from './CoastalLogo';
import { getAppTheme } from '../constants/themes';

interface PosCartLine {
  item: MenuItem;
  qty: number;
}

interface PosCashierPanelProps {
  lang: Language;
  currency: Currency;
  settings: CafeSettings;
  categories: MenuCategory[];
  items: MenuItem[];
  onChangeLang: (l: Language) => void;
  onChangeCurrency: (c: Currency) => void;
  onCompleteOrder: (payload: {
    items: CafeOrder['items'];
    tableNumber: string;
    customerAlias: string;
    currency: Currency;
    discountAmount: number;
    taxAmount: number;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<CafeOrder | null>;
  onOpenReceipt: (order: CafeOrder) => void;
  onNavigateTab: (tab: 'orders' | 'analytics' | 'settings') => void;
  allowedTabs?: {
    orders?: boolean;
    analytics?: boolean;
    settings?: boolean;
  };
  onBackToMenu: () => void;
  onSignOut: () => void;
  pendingOrdersCount?: number;
  latestPendingOrder?: CafeOrder | null;
}

export const PosCashierPanel: React.FC<PosCashierPanelProps> = ({
  lang,
  currency,
  settings,
  categories,
  items,
  onChangeLang,
  onChangeCurrency,
  onCompleteOrder,
  onOpenReceipt,
  onNavigateTab,
  allowedTabs,
  onBackToMenu,
  onSignOut,
  pendingOrdersCount = 0,
  latestPendingOrder = null,
}) => {
  const t = TRANSLATIONS[lang];
  const theme = useMemo(() => getAppTheme(settings.appTheme), [settings.appTheme]);
  const [selectedCat, setSelectedCat] = useState<string>('offers');
  const [categoriesOpen, setCategoriesOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [tableNumber, setTableNumber] = useState('POS-01');
  const [discountInput, setDiscountInput] = useState<number>(0);
  const [customTaxOverride, setCustomTaxOverride] = useState<number | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod>('cash');
  const [submitting, setSubmitting] = useState(false);
  const [lastCompletedOrder, setLastCompletedOrder] = useState<CafeOrder | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (!it.available) return false;
      if (q) {
        return (
          getItemName(it, lang).toLowerCase().includes(q) ||
          it.nameEn.toLowerCase().includes(q) ||
          it.nameAr.toLowerCase().includes(q)
        );
      }
      if (selectedCat === 'all') return true;
      if (selectedCat === 'offers') return it.featured;
      return it.categoryId === selectedCat;
    });
  }, [items, selectedCat, searchQuery, lang]);

  const fallbackOffers = useMemo(() => {
    if (selectedCat === 'offers' && visibleItems.length === 0) {
      return items.filter((i) => i.available).slice(0, 12);
    }
    return visibleItems;
  }, [selectedCat, visibleItems, items]);

  const addItemToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === item.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === item.id ? { ...line, qty: line.qty + 1 } : line
        );
      }
      return [...prev, { item, qty: 1 }];
    });
  };

  const updateLineQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => (line.item.id === itemId ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0)
    );
  };

  const removeLine = (itemId: string) => {
    setCart((prev) => prev.filter((line) => line.item.id !== itemId));
  };

  const rawSubtotal = useMemo(
    () =>
      cart.reduce(
        (sum, line) => sum + getItemPriceInCurrency(line.item, currency, settings) * line.qty,
        0
      ),
    [cart, currency, settings]
  );

  const safeDiscount = Math.min(rawSubtotal, Math.max(0, Number(discountInput) || 0));
  const netSubtotal = Math.max(0, rawSubtotal - safeDiscount);
  const autoTax = Number(((netSubtotal * settings.taxPercent) / 100).toFixed(2));
  const taxValue = customTaxOverride !== null ? Math.max(0, customTaxOverride) : autoTax;
  const serviceValue = Number(((netSubtotal * settings.serviceFeePercent) / 100).toFixed(2));
  const grandTotal = Number((netSubtotal + taxValue + serviceValue).toFixed(2));
  const equivalents = getAllCurrencyEquivalents(grandTotal, currency, settings);

  const submitOrder = async (method: PaymentMethod, openReceiptAfter = false) => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const created = await onCompleteOrder({
        items: cart.map((line) => ({
          itemId: line.item.id,
          name: getItemName(line.item, lang),
          qty: line.qty,
          unitPrice: getItemPriceInCurrency(line.item, currency, settings),
        })),
        tableNumber: tableNumber.trim() || 'POS',
        customerAlias: tableNumber.trim() ? `${t.roomLabel} ${tableNumber.trim()}` : 'POS Guest',
        currency,
        discountAmount: safeDiscount,
        taxAmount: taxValue,
        paymentMethod: method,
        notes: 'POS Cashier',
      });
      if (created) {
        setLastCompletedOrder(created);
        setCart([]);
        setDiscountInput(0);
        setCustomTaxOverride(null);
        if (openReceiptAfter) {
          onOpenReceipt(created);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintCurrentOrLast = () => {
    if (cart.length > 0) {
      const previewOrder: CafeOrder = {
        id: `draft_${Date.now()}`,
        orderNumber: 'POS-BILL',
        tableNumber: tableNumber.trim() || 'POS',
        customerAlias: 'POS Guest',
        items: cart.map((line) => ({
          itemId: line.item.id,
          name: getItemName(line.item, lang),
          qty: line.qty,
          unitPrice: getItemPriceInCurrency(line.item, currency, settings),
        })),
        currency,
        subtotal: netSubtotal,
        taxAmount: taxValue,
        serviceAmount: serviceValue,
        totalAmount: grandTotal,
        paymentMethod: selectedPayment,
        paymentStatus: 'paid',
        paymentRef: 'POS-PREVIEW',
        status: 'served',
        language: lang,
        notes: safeDiscount > 0 ? `Discount: ${safeDiscount} ${currency}` : '',
      };
      onOpenReceipt(previewOrder);
      return;
    }
    if (lastCompletedOrder) {
      onOpenReceipt(lastCompletedOrder);
    }
  };

  const posLanguages: { code: Language; label: string; flag: string }[] = [
    { code: 'ar', label: 'العربية', flag: '🇪🇬' },
    { code: 'en', label: 'EN', flag: '🇬🇧' },
    { code: 'de', label: 'DE', flag: '🇩🇪' },
    { code: 'fr', label: 'FR', flag: '🇫🇷' },
    { code: 'ru', label: 'RU', flag: '🇷🇺' },
  ];

  const dateText = now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timeText = now.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className={`rounded-3xl overflow-hidden border-2 shadow-xl ${theme.menuPageBgClass}`}
      style={{ borderColor: `${theme.primaryHex}4D` }}
    >
      {/* Top Coastal Yacht Header Bar matching Active Theme */}
      <div
        className={`relative overflow-hidden border-b-2 ${theme.headerBgClass} ${theme.headerBorderClass}`}
      >
        <img
          src={resolveAssetUrl(YACHT_HERO_IMAGE_PATH)}
          alt={settings.cafeName}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0"
          style={{
            background: theme.heroOverlay,
          }}
        />
        <div className="relative px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand Crest */}
          <div className="flex items-center gap-2.5">
            <CoastalLogo variant="goldCrest" palette={settings.logoPalette} logoUrl={settings.logoUrl} size={42} />
            <div>
              <div
                className="font-pacifico text-xl sm:text-2xl font-normal tracking-wide leading-tight"
                style={{
                  background: `linear-gradient(180deg, #FFFFFF 0%, ${theme.accentLightHex} 55%, ${theme.accentHex} 100%)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                FRESHLY
              </div>
              <div
                className="text-[10px] font-bold tracking-[0.14em] uppercase"
                style={{ color: theme.accentLightHex }}
              >
                Premier Beveridge Co
              </div>
            </div>
          </div>

          {/* 5 Language Flags */}
          <div className="flex flex-wrap items-center gap-1.5">
            {posLanguages.map((l) => {
              const active = lang === l.code;
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => onChangeLang(l.code)}
                  className={`min-h-[34px] px-2.5 rounded-full text-xs font-bold border flex items-center gap-1 transition-all cursor-pointer ${
                    active
                      ? `${theme.pillActiveGradientClass} ${theme.pillActiveTextClass} border-white/80 shadow`
                      : `${theme.pillIdleBgClass} text-white ${theme.pillIdleBorderClass}`
                  }`}
                >
                  <span>{l.label}</span>
                  <span>{l.flag}</span>
                </button>
              );
            })}
          </div>

          {/* Live Incoming Orders Indicator + Date/Time + Quick Settings & Exit */}
          <div className="flex items-center gap-2">
            {allowedTabs?.orders !== false && (
              <button
                type="button"
                onClick={() => onNavigateTab('orders')}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                  pendingOrdersCount > 0
                    ? 'bg-[#D91B23] border-[#FCE588] text-white shadow-lg animate-pulse'
                    : `${theme.pillIdleBgClass} border-white/30 text-white hover:brightness-110`
                }`}
                title={
                  latestPendingOrder
                    ? `#${latestPendingOrder.orderNumber} (${latestPendingOrder.tableNumber})`
                    : t.tabOrders
                }
              >
                <ClipboardList className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? `طلبات العملاء (${pendingOrdersCount})`
                    : `Orders (${pendingOrdersCount})`}
                </span>
              </button>
            )}
            <div className={`hidden sm:block px-3 py-1.5 rounded-xl ${theme.headerBgClass} border border-white/30 text-white text-center leading-tight`}>
              <div className="text-[11px] font-semibold">{dateText}</div>
              <div className={`text-xs font-extrabold tabular-nums ${theme.accentTextClass}`}>{timeText}</div>
            </div>
            {allowedTabs?.settings !== false && (
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                title={t.tabSettings}
                className={`min-h-[38px] min-w-[38px] rounded-xl ${theme.pillIdleBgClass} border border-white/30 text-white flex items-center justify-center hover:brightness-110 cursor-pointer`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              title={t.signOut}
              className={`min-h-[38px] min-w-[38px] rounded-xl ${theme.pillIdleBgClass} border border-white/30 text-white flex items-center justify-center hover:bg-rose-700 cursor-pointer`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Zone POS Workspace (Single Categories/Items Drawer Button + Expanded Catalog Grid + Cart) */}
      <div className="p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4">
        {/* Catalog Section (with Single Collapsible Categories/Items Button) */}
        <section className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3">
          {/* Toolbar: Single Categories Drawer Toggle Button + Search + Multi-Currency Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategoriesOpen((prev) => !prev)}
              className={`min-h-[42px] px-3.5 rounded-xl ${theme.primaryBtnGradientClass} ${theme.accentTextClass} border text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm hover:brightness-110 transition-all cursor-pointer`}
              style={{ borderColor: theme.accentHex }}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span>
                {(() => {
                  if (selectedCat === 'offers') return `${t.categoriesDrawerBtn} · ${t.todaysOffersBtn}`;
                  if (selectedCat === 'all') return `${t.categoriesDrawerBtn} · ${t.allCategories}`;
                  const cat = categories.find((c) => c.id === selectedCat);
                  return cat ? `${t.categoriesDrawerBtn} · ${getCategoryName(cat, lang)}` : t.categoriesDrawerBtn;
                })()}
              </span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform ${categoriesOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div className="relative flex-1 min-w-[170px]">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className={`w-full min-h-[42px] ps-10 pe-3 rounded-xl bg-white border-2 ${theme.surfaceBorderClass} text-xs sm:text-sm ${theme.primaryTextClass} placeholder:text-slate-400 focus:outline-none shadow-2xs`}
              />
            </div>

            <div
              className={`inline-flex items-center gap-1 p-1 rounded-xl ${theme.headerBgClass} border`}
              style={{ borderColor: `${theme.accentHex}99` }}
            >
              {(['EGP', 'USD', 'EUR'] as Currency[]).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => onChangeCurrency(curr)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                    currency === curr
                      ? `${theme.pillActiveGradientClass} ${theme.pillActiveTextClass}`
                      : 'text-white hover:bg-white/10'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>

            {cart.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  document.getElementById('pos-current-order')?.scrollIntoView({ behavior: 'smooth' })
                }
                className={`lg:hidden min-h-[38px] px-3 rounded-xl ${theme.pillActiveGradientClass} ${theme.pillActiveTextClass} text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer`}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  {cart.reduce((s, l) => s + l.qty, 0)} · {formatMoney(grandTotal, currency, lang)}
                </span>
              </button>
            )}
          </div>

          {/* Collapsible Single-Button Categories & Items Drawer Panel */}
          {categoriesOpen && (
            <div
              className="rounded-2xl bg-white/95 border-2 p-3 shadow-lg grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[300px] overflow-y-auto"
              style={{ borderColor: theme.accentHex }}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedCat('offers');
                  setCategoriesOpen(false);
                }}
                className={`min-h-[46px] px-3 py-2 rounded-xl border-2 flex items-center gap-2 text-xs font-extrabold transition-all cursor-pointer ${
                  selectedCat === 'offers'
                    ? `${theme.pillActiveGradientClass} ${theme.pillActiveTextClass} border-white/80 shadow`
                    : `${theme.offerBannerGradientClass} ${theme.offerBannerTextClass} ${theme.offerBannerBorderClass}`
                }`}
              >
                <Star className="w-4 h-4 fill-current shrink-0" />
                <span className="truncate">{t.todaysOffersBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCat('all');
                  setCategoriesOpen(false);
                }}
                className={`min-h-[46px] px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                  selectedCat === 'all'
                    ? `${theme.catActiveBarClass} border-white/80 shadow-sm`
                    : `${theme.catIdleBarClass} border-white/25 hover:brightness-110`
                }`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.allCategories}</span>
              </button>

              {categories.map((cat) => {
                const active = selectedCat === cat.id;
                const thumb =
                  cat.imageUrl?.trim() ||
                  CATEGORY_THUMBNAILS[cat.id] ||
                  items.find((i) => i.categoryId === cat.id && i.imageUrl)?.imageUrl ||
                  '/freshly-images/ic_classic.webp';
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCat(cat.id);
                      setCategoriesOpen(false);
                    }}
                    className={`min-h-[46px] px-2.5 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? `${theme.catActiveBarClass} ${theme.catActiveCardClass} shadow-sm`
                        : `${theme.catIdleBarClass} border-white/25 hover:brightness-110`
                    }`}
                  >
                    <img
                      src={resolveAssetUrl(thumb)}
                      alt={getCategoryName(cat, lang)}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-lg object-cover bg-white shrink-0 border border-white/40"
                    />
                    <span className="truncate">{getCategoryName(cat, lang)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Product Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 max-h-[545px] overflow-y-auto pe-0.5">
            {fallbackOffers.map((item) => {
              const price = getItemPriceInCurrency(item, currency, settings);
              const inCart = cart.find((l) => l.item.id === item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addItemToCart(item)}
                  className={`group relative rounded-2xl overflow-hidden bg-white border-2 transition-all flex flex-col justify-between text-center shadow-xs hover:shadow-md cursor-pointer ${
                    inCart ? theme.catActiveCardClass : theme.catIdleCardClass
                  }`}
                >
                  <div className="aspect-square w-full bg-white overflow-hidden relative">
                    <img
                      src={resolveAssetUrl(item.imageUrl)}
                      alt={getItemName(item, lang)}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    {inCart && (
                      <span className="absolute top-1.5 end-1.5 min-w-[24px] h-6 px-1.5 rounded-full bg-[#D91B23] text-white text-xs font-extrabold flex items-center justify-center shadow">
                        {inCart.qty}
                      </span>
                    )}
                  </div>
                  <div className={`${theme.primaryBtnGradientClass} px-2 py-2 text-white`}>
                    <div className="text-[11px] font-bold truncate">{getItemName(item, lang)}</div>
                    <div className={`text-xs font-extrabold tabular-nums mt-0.5 ${theme.accentTextClass}`}>
                      {formatMoney(price, currency, lang)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right "Current Order" Cart Panel */}
        <aside
          id="pos-current-order"
          className={`lg:col-span-5 xl:col-span-4 rounded-2xl overflow-hidden bg-white border-2 ${theme.surfaceBorderClass} shadow-lg flex flex-col`}
        >
          {/* Header */}
          <div className={`${theme.primaryBtnGradientClass} text-white px-4 py-3 flex items-center justify-between gap-2`}>
            <div className="flex items-center gap-2">
              <ShoppingCart className={`w-5 h-5 ${theme.accentTextClass}`} />
              <h3 className="text-base font-extrabold">{t.currentOrder}</h3>
            </div>
            <input
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder={t.roomPlaceholder}
              aria-label={t.roomLabel}
              className={`w-24 min-h-[30px] px-2 rounded-lg bg-white/15 border border-white/30 text-xs font-bold ${theme.accentTextClass} placeholder:text-white/60 text-center focus:outline-none`}
            />
          </div>

          {/* Accent Table Header */}
          <div
            className={`grid grid-cols-12 px-3 py-2 ${theme.offerBannerGradientClass} ${theme.offerBannerTextClass} text-xs font-extrabold`}
          >
            <div className="col-span-5">{t.itemCol}</div>
            <div className="col-span-4 text-center">{t.qtyCol}</div>
            <div className="col-span-3 text-end">{t.priceCol}</div>
          </div>

          {/* Cart Items */}
          <div className="flex-1 min-h-[220px] max-h-[290px] overflow-y-auto divide-y divide-slate-100 px-3">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">{t.emptyCart}</div>
            ) : (
              cart.map((line) => {
                const unitPrice = getItemPriceInCurrency(line.item, currency, settings);
                const lineTotal = unitPrice * line.qty;
                return (
                  <div
                    key={line.item.id}
                    className="py-2.5 grid grid-cols-12 items-center gap-1 text-xs"
                  >
                    <div className="col-span-5 flex items-center gap-2 min-w-0">
                      <img
                        src={resolveAssetUrl(line.item.imageUrl)}
                        alt={getItemName(line.item, lang)}
                        className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200"
                      />
                      <span className={`font-bold ${theme.primaryTextClass} truncate`}>
                        {getItemName(line.item, lang)}
                      </span>
                    </div>

                    <div className="col-span-4 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.item.id, -1)}
                        className={`w-6 h-6 rounded-full border ${theme.surfaceBorderClass} ${theme.surfaceSoftBgClass} flex items-center justify-center ${theme.primaryTextClass} hover:brightness-95 cursor-pointer`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className={`w-5 text-center font-extrabold tabular-nums ${theme.primaryTextClass}`}>
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.item.id, 1)}
                        className={`w-6 h-6 rounded-full border ${theme.surfaceBorderClass} ${theme.surfaceSoftBgClass} flex items-center justify-center ${theme.primaryTextClass} hover:brightness-95 cursor-pointer`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="col-span-3 flex items-center justify-end gap-1">
                      <span className={`font-extrabold tabular-nums ${theme.primaryTextClass}`}>
                        {formatMoney(lineTotal, currency, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLine(line.item.id)}
                        className="text-rose-600 hover:text-rose-800 p-0.5 cursor-pointer"
                        aria-label={t.deleteItem}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Discount, Tax & Total Footer */}
          <div className={`p-3 ${theme.surfaceSoftBgClass} border-t ${theme.surfaceBorderClass} space-y-2`}>
            <div className={`flex items-center justify-between gap-2 bg-white/85 rounded-xl px-3 py-1.5 border ${theme.surfaceBorderClass} text-xs`}>
              <span className={`flex items-center gap-1.5 font-bold ${theme.primaryTextClass}`}>
                <Tag className="w-3.5 h-3.5" />
                <span>{t.discountLabel}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(Number(e.target.value))}
                  className={`w-20 min-h-[30px] px-2 rounded-lg border ${theme.surfaceBorderClass} bg-white text-end font-extrabold tabular-nums ${theme.primaryTextClass}`}
                />
                <span className="font-bold text-slate-500">{currency}</span>
              </div>
            </div>

            <div className={`flex items-center justify-between gap-2 bg-white/85 rounded-xl px-3 py-1.5 border ${theme.surfaceBorderClass} text-xs`}>
              <span className={`flex items-center gap-1.5 font-bold ${theme.primaryTextClass}`}>
                <Percent className="w-3.5 h-3.5" />
                <span>{t.tax}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={taxValue}
                  onChange={(e) => setCustomTaxOverride(Number(e.target.value))}
                  className={`w-20 min-h-[30px] px-2 rounded-lg border ${theme.surfaceBorderClass} bg-white text-end font-extrabold tabular-nums ${theme.primaryTextClass}`}
                />
                <span className="font-bold text-slate-500">{currency}</span>
              </div>
            </div>

            <div className={`rounded-xl ${theme.primaryBtnGradientClass} text-white px-4 py-2.5 flex items-center justify-between`}>
              <div>
                <div className="text-sm font-extrabold">{t.total}</div>
                <div className="text-[10px] text-white/75 tabular-nums">
                  {equivalents.EGP} EGP · €{equivalents.EUR.toFixed(2)} · ${equivalents.USD.toFixed(2)}
                </div>
              </div>
              <div className={`text-xl font-extrabold tabular-nums ${theme.accentTextClass}`}>
                {formatMoney(grandTotal, currency, lang)}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom POS Action Toolbar */}
      <div className="px-3 sm:px-4 pb-3 sm:pb-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          <button
            type="button"
            onClick={onBackToMenu}
            className={`min-h-[48px] px-3 rounded-xl ${theme.primaryBtnGradientClass} text-white border border-white/25 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer`}
          >
            <Home className={`w-4 h-4 ${theme.accentTextClass}`} />
            <span>{t.posHome}</span>
          </button>

          {allowedTabs?.orders !== false && (
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className={`min-h-[48px] px-3 rounded-xl ${theme.primaryBtnGradientClass} text-white border border-white/25 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer`}
            >
              <ClipboardList className={`w-4 h-4 ${theme.accentTextClass}`} />
              <span>{t.tabOrders.split(' ')[0]}</span>
            </button>
          )}

          {allowedTabs?.analytics !== false && (
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className={`min-h-[48px] px-3 rounded-xl ${theme.primaryBtnGradientClass} text-white border border-white/25 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer`}
            >
              <BarChart3 className={`w-4 h-4 ${theme.accentTextClass}`} />
              <span>{t.tabAnalytics.split(' ')[0]}</span>
            </button>
          )}

          {allowedTabs?.settings !== false && (
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className={`min-h-[48px] px-3 rounded-xl ${theme.primaryBtnGradientClass} text-white border border-white/25 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer`}
            >
              <Settings className={`w-4 h-4 ${theme.accentTextClass}`} />
              <span>{t.tabSettings.split(' ')[0]}</span>
            </button>
          )}

          <button
            type="button"
            disabled={cart.length === 0 && !lastCompletedOrder}
            onClick={handlePrintCurrentOrLast}
            className={`min-h-[48px] px-3 rounded-xl ${theme.primaryBtnGradientClass} text-white border border-white/25 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-50 cursor-pointer`}
          >
            <Printer className={`w-4 h-4 ${theme.accentTextClass}`} />
            <span>{t.printBill}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPayment('cash');
              if (cart.length > 0) submitOrder('cash', true);
            }}
            className={`min-h-[48px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              selectedPayment === 'cash'
                ? `${theme.catActiveBarClass} border-white/80`
                : `${theme.primaryBtnGradientClass} text-white border-white/25`
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>{t.cashPay}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPayment('card');
              if (cart.length > 0) submitOrder('card', true);
            }}
            className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#1D6CE0] to-[#0F479C] text-white border border-sky-200/50 text-xs font-extrabold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer shadow"
          >
            <CreditCard className="w-4 h-4" />
            <span>{t.payByVisa}</span>
          </button>

          <button
            type="button"
            disabled={cart.length === 0 || submitting}
            onClick={() => submitOrder(selectedPayment, true)}
            className={`min-h-[48px] px-3 rounded-xl ${theme.pillActiveGradientClass} ${theme.pillActiveTextClass} border border-white/70 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-50 cursor-pointer shadow-md`}
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>{t.completeOrder}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
