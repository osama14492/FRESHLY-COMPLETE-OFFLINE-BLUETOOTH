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
import { getCategoryName, getItemName } from './LocalizedHelper';
import { CoastalLogo } from './CoastalLogo';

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
}) => {
  const t = TRANSLATIONS[lang];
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
    <div className="rounded-3xl overflow-hidden border-2 border-[#0B4F6C]/30 shadow-xl bg-gradient-to-b from-[#BDE8F7] via-[#DFF4FC] to-[#87D1EC]">
      {/* Top Coastal Yacht Header Bar matching POS Reference */}
      <div className="relative overflow-hidden border-b-2 border-[#D49B2A]/80 bg-[#05384C]">
        <img
          src={YACHT_HERO_IMAGE_PATH}
          alt={settings.cafeName}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(95deg, rgba(4,40,58,0.86) 0%, rgba(7,68,94,0.45) 55%, rgba(5,45,66,0.55) 100%)',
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
                  background: 'linear-gradient(180deg, #FFF7D1 0%, #F2C357 55%, #B87B14 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                FRESHLY
              </div>
              <div className="text-[10px] font-bold tracking-[0.14em] text-[#FFE59B] uppercase">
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
                      ? 'bg-gradient-to-b from-[#FCE588] to-[#D49B2A] text-[#05384C] border-[#FFF5C8] shadow'
                      : 'bg-[#05384C]/80 text-white border-sky-200/40 hover:bg-[#084C66]'
                  }`}
                >
                  <span>{l.label}</span>
                  <span>{l.flag}</span>
                </button>
              );
            })}
          </div>

          {/* Live Date/Time + Quick Settings & Exit */}
          <div className="flex items-center gap-2">
            <div className="hidden sm:block px-3 py-1.5 rounded-xl bg-[#05384C]/85 border border-sky-200/40 text-white text-center leading-tight">
              <div className="text-[11px] font-semibold">{dateText}</div>
              <div className="text-xs font-extrabold tabular-nums text-[#FCE588]">{timeText}</div>
            </div>
            {allowedTabs?.settings !== false && (
              <button
                type="button"
                onClick={() => onNavigateTab('settings')}
                title={t.tabSettings}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#05384C]/90 border border-sky-200/40 text-white flex items-center justify-center hover:bg-[#084C66] cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              title={t.signOut}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#05384C]/90 border border-sky-200/40 text-white flex items-center justify-center hover:bg-rose-700 cursor-pointer"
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
              className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-b from-[#08516B] to-[#042E3F] text-[#FCE588] border border-[#D49B2A]/80 text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-sm hover:brightness-110 transition-all cursor-pointer"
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
                className="w-full min-h-[42px] ps-10 pe-3 rounded-xl bg-white border-2 border-sky-200 text-xs sm:text-sm text-[#05384C] placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7] shadow-2xs"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#05384C] border border-[#D49B2A]/60">
              {(['EGP', 'USD', 'EUR'] as Currency[]).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => onChangeCurrency(curr)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
                    currency === curr
                      ? 'bg-gradient-to-b from-[#FCE588] to-[#D49B2A] text-[#05384C]'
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
                className="lg:hidden min-h-[38px] px-3 rounded-xl bg-gradient-to-b from-[#FCE588] to-[#D49B2A] text-[#05293A] text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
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
            <div className="rounded-2xl bg-white/95 border-2 border-[#D49B2A]/70 p-3 shadow-lg grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-[300px] overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setSelectedCat('offers');
                  setCategoriesOpen(false);
                }}
                className={`min-h-[46px] px-3 py-2 rounded-xl border-2 flex items-center gap-2 text-xs font-extrabold transition-all cursor-pointer ${
                  selectedCat === 'offers'
                    ? 'bg-gradient-to-b from-[#FCE588] via-[#E8BA4A] to-[#C88E22] text-[#05293A] border-[#FFF5C8]'
                    : 'bg-gradient-to-b from-[#F5D27A] to-[#D49B2A] text-[#05293A] border-[#E5B84B]'
                }`}
              >
                <Star className="w-4 h-4 fill-[#05293A] shrink-0" />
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
                    ? 'bg-[#05384C] text-[#FCE588] border-[#F5D27A] shadow-sm'
                    : 'bg-gradient-to-b from-[#0A5D7A] to-[#05384C] text-white border-sky-200/40 hover:brightness-110'
                }`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0 text-[#FCE588]" />
                <span className="truncate">{t.allCategories}</span>
              </button>

              {categories.map((cat) => {
                const active = selectedCat === cat.id;
                const thumb =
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
                        ? 'bg-[#05384C] text-[#FCE588] border-[#F5D27A] ring-2 ring-[#F5D27A]/60'
                        : 'bg-gradient-to-b from-[#0A5D7A] to-[#05384C] text-white border-sky-200/40 hover:brightness-110'
                    }`}
                  >
                    <img
                      src={thumb}
                      alt={getCategoryName(cat, lang)}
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
                    inCart
                      ? 'border-[#D49B2A] ring-2 ring-[#FCE588]/70'
                      : 'border-sky-200 hover:border-[#0284C7]'
                  }`}
                >
                  <div className="aspect-square w-full bg-white overflow-hidden relative">
                    <img
                      src={item.imageUrl}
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
                  <div className="bg-gradient-to-b from-[#08516B] to-[#042E3F] px-2 py-2 text-white">
                    <div className="text-[11px] font-bold truncate">{getItemName(item, lang)}</div>
                    <div className="text-xs font-extrabold tabular-nums text-[#FCE588] mt-0.5">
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
          className="lg:col-span-5 xl:col-span-4 rounded-2xl overflow-hidden bg-white border-2 border-[#08516B]/40 shadow-lg flex flex-col"
        >
          {/* Header */}
          <div className="bg-gradient-to-b from-[#08516B] to-[#05384C] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#FCE588]" />
              <h3 className="text-base font-extrabold">{t.currentOrder}</h3>
            </div>
            <input
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder={t.roomPlaceholder}
              aria-label={t.roomLabel}
              className="w-24 min-h-[30px] px-2 rounded-lg bg-white/15 border border-sky-200/40 text-xs font-bold text-[#FCE588] placeholder:text-sky-200/70 text-center focus:outline-none"
            />
          </div>

          {/* Gold Table Header */}
          <div className="grid grid-cols-12 px-3 py-2 bg-gradient-to-r from-[#DFAA3A] via-[#F7DE8B] to-[#DFAA3A] text-[#05293A] text-xs font-extrabold">
            <div className="col-span-5">{t.itemCol}</div>
            <div className="col-span-4 text-center">{t.qtyCol}</div>
            <div className="col-span-3 text-end">{t.priceCol}</div>
          </div>

          {/* Cart Items */}
          <div className="flex-1 min-h-[220px] max-h-[290px] overflow-y-auto divide-y divide-sky-100 px-3">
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
                        src={line.item.imageUrl}
                        alt={getItemName(line.item, lang)}
                        className="w-8 h-8 rounded-lg object-cover shrink-0 border border-sky-100"
                      />
                      <span className="font-bold text-[#05384C] truncate">
                        {getItemName(line.item, lang)}
                      </span>
                    </div>

                    <div className="col-span-4 flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.item.id, -1)}
                        className="w-6 h-6 rounded-full border border-sky-200 bg-[#F4FAFC] flex items-center justify-center text-[#05384C] hover:bg-sky-100 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center font-extrabold tabular-nums text-[#05384C]">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateLineQty(line.item.id, 1)}
                        className="w-6 h-6 rounded-full border border-sky-200 bg-[#F4FAFC] flex items-center justify-center text-[#05384C] hover:bg-sky-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="col-span-3 flex items-center justify-end gap-1">
                      <span className="font-extrabold tabular-nums text-[#05384C]">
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
          <div className="p-3 bg-[#E9F6FC] border-t border-sky-200 space-y-2">
            <div className="flex items-center justify-between gap-2 bg-white/85 rounded-xl px-3 py-1.5 border border-sky-200 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#05384C]">
                <Tag className="w-3.5 h-3.5 text-[#08516B]" />
                <span>{t.discountLabel}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(Number(e.target.value))}
                  className="w-20 min-h-[30px] px-2 rounded-lg border border-sky-200 bg-white text-end font-extrabold tabular-nums text-[#05384C]"
                />
                <span className="font-bold text-slate-500">{currency}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-white/85 rounded-xl px-3 py-1.5 border border-sky-200 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#05384C]">
                <Percent className="w-3.5 h-3.5 text-[#08516B]" />
                <span>{t.tax}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={taxValue}
                  onChange={(e) => setCustomTaxOverride(Number(e.target.value))}
                  className="w-20 min-h-[30px] px-2 rounded-lg border border-sky-200 bg-white text-end font-extrabold tabular-nums text-[#05384C]"
                />
                <span className="font-bold text-slate-500">{currency}</span>
              </div>
            </div>

            <div className="rounded-xl bg-gradient-to-b from-[#08516B] to-[#042E3F] text-white px-4 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-sm font-extrabold">{t.total}</div>
                <div className="text-[10px] text-sky-200 tabular-nums">
                  {equivalents.EGP} EGP · €{equivalents.EUR.toFixed(2)} · ${equivalents.USD.toFixed(2)}
                </div>
              </div>
              <div className="text-xl font-extrabold tabular-nums text-[#FCE588]">
                {formatMoney(grandTotal, currency, lang)}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom POS Action Toolbar matching Reference */}
      <div className="px-3 sm:px-4 pb-3 sm:pb-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          <button
            type="button"
            onClick={onBackToMenu}
            className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#0B5D7A] to-[#05384C] text-white border border-sky-300/40 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
          >
            <Home className="w-4 h-4 text-[#FCE588]" />
            <span>{t.posHome}</span>
          </button>

          {allowedTabs?.orders !== false && (
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#0B5D7A] to-[#05384C] text-white border border-sky-300/40 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-[#FCE588]" />
              <span>{t.tabOrders.split(' ')[0]}</span>
            </button>
          )}

          {allowedTabs?.analytics !== false && (
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#0B5D7A] to-[#05384C] text-white border border-sky-300/40 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-[#FCE588]" />
              <span>{t.tabAnalytics.split(' ')[0]}</span>
            </button>
          )}

          {allowedTabs?.settings !== false && (
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#0B5D7A] to-[#05384C] text-white border border-sky-300/40 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[#FCE588]" />
              <span>{t.tabSettings.split(' ')[0]}</span>
            </button>
          )}

          <button
            type="button"
            disabled={cart.length === 0 && !lastCompletedOrder}
            onClick={handlePrintCurrentOrLast}
            className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#0B5D7A] to-[#05384C] text-white border border-sky-300/40 text-xs font-bold flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[#FCE588]" />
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
                ? 'bg-gradient-to-b from-[#0F7496] to-[#064157] text-[#FCE588] border-[#FCE588]'
                : 'bg-gradient-to-b from-[#0B5D7A] to-[#05384C] text-white border-sky-300/40'
            }`}
          >
            <Wallet className="w-4 h-4 text-[#FCE588]" />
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
            className="min-h-[48px] px-3 rounded-xl bg-gradient-to-b from-[#FCE588] via-[#E8BA4A] to-[#C88E22] text-[#05293A] border border-[#FFF5C8] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-50 cursor-pointer shadow-md"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>{t.completeOrder}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
