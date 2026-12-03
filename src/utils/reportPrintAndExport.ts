import {
  CafeOrder,
  CafeSettings,
  Currency,
  CustodyRecord,
  ExpenseItem,
  InventoryItem,
  Language,
  PaymentMethod,
  ShiftReport,
} from '../types/cafe';
import { convertAmount, formatMoney, getAllCurrencyEquivalents } from './currency';
import { isCapacitorNative } from './capacitorBridge';
import { TRANSLATIONS } from '../i18n/translations';

export type ReportPageOrientation = 'portrait' | 'landscape';

export interface SavedReportEntry {
  id: string;
  title: string;
  filename?: string;
  orientation?: ReportPageOrientation;
  period: 'daily' | 'weekly' | 'monthly' | 'custom';
  periodLabel: string;
  savedAtIso: string;
  ordersCount: number;
  expensesCount?: number;
  custodyCount?: number;
  revenueEgp: number;
  expensesEgp: number;
  netProfitEgp: number;
  csvContent: string;
  htmlContent: string;
}

const SAVED_REPORTS_STORAGE_KEY = 'freshly_saved_reports_v1';
const MAX_SAVED_REPORTS = 25;

interface CapacitorFilesystemShareWindow {
  Capacitor?: {
    Plugins?: {
      Filesystem?: {
        writeFile?: (opts: {
          path: string;
          data: string;
          directory?: string;
          encoding?: string;
          recursive?: boolean;
        }) => Promise<{ uri?: string }>;
        getUri?: (opts: { path: string; directory?: string }) => Promise<{ uri?: string }>;
      };
      Share?: {
        share?: (opts: {
          title?: string;
          text?: string;
          url?: string;
          files?: string[];
          dialogTitle?: string;
        }) => Promise<void>;
      };
    };
  };
  FreshlyPrint?: {
    printHtml?: (html: string, jobName: string) => boolean | void;
  };
}

function getExtendedWindow(): CapacitorFilesystemShareWindow {
  return window as unknown as CapacitorFilesystemShareWindow;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Generates a clean local timestamp string for filenames and print job titles:
 * e.g. 2026-12-03_10-28-45
 */
export function formatReportTimestampForFilename(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}_${pad2(
    date.getHours()
  )}-${pad2(date.getMinutes())}-${pad2(date.getSeconds())}`;
}

export function buildReportTimestampedName(prefix: string, date: Date = new Date()): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  return `${safePrefix}_${formatReportTimestampForFilename(date)}`;
}

function parseTimestampMs(value: unknown): number {
  if (!value) return Date.now();
  if (typeof value === 'object' && value !== null && 'seconds' in (value as { seconds?: number })) {
    const sec = Number((value as { seconds?: number }).seconds);
    if (!Number.isNaN(sec) && sec > 0) return sec * 1000;
  }
  const parsed = Date.parse(String(value));
  if (!Number.isNaN(parsed)) return parsed;
  return Date.now();
}

function formatDateTime(value: unknown, lang: Language): string {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return new Date(parseTimestampMs(value)).toLocaleString(locale);
}

function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export interface DailyBreakdownRow {
  dateKey: string;
  dayLabel: string;
  ordersCount: number;
  revenueEgp: number;
  revenueInTarget: number;
  expensesCount: number;
  expensesEgp: number;
  expensesInTarget: number;
  netProfitEgp: number;
  netProfitInTarget: number;
  hasActivity: boolean;
}

/**
 * Generates one row for EVERY calendar day in [startMs .. endMs] inclusive.
 * Days with no recorded sales or expenses still appear with explicit 0 values.
 */
export function buildDailyReportBreakdown(params: {
  startMs: number;
  endMs: number;
  orders: CafeOrder[];
  expenses: ExpenseItem[];
  settings: CafeSettings;
  targetCurrency: Currency;
  lang: Language;
}): DailyBreakdownRow[] {
  const { startMs, endMs, orders, expenses, settings, targetCurrency, lang } = params;
  const sDate = new Date(Math.min(startMs, endMs));
  const eDate = new Date(Math.max(startMs, endMs));
  const cursor = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate(), 12, 0, 0, 0);
  const endNoon = new Date(eDate.getFullYear(), eDate.getMonth(), eDate.getDate(), 12, 0, 0, 0);

  const ordersByDay: Record<string, { count: number; egp: number; target: number }> = {};
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const key = toLocalDateKey(parseTimestampMs(o.createdAt));
    if (!ordersByDay[key]) ordersByDay[key] = { count: 0, egp: 0, target: 0 };
    ordersByDay[key].count += 1;
    ordersByDay[key].egp += convertAmount(o.totalAmount, o.currency, 'EGP', settings);
    ordersByDay[key].target += convertAmount(o.totalAmount, o.currency, targetCurrency, settings);
  }

  const expensesByDay: Record<string, { count: number; egp: number; target: number }> = {};
  for (const ex of expenses) {
    const rawDate = String(ex.date || '').trim();
    const key = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : toLocalDateKey(Date.parse(rawDate) || Date.now());
    if (!expensesByDay[key]) expensesByDay[key] = { count: 0, egp: 0, target: 0 };
    expensesByDay[key].count += 1;
    expensesByDay[key].egp += convertAmount(ex.amount, ex.currency, 'EGP', settings);
    expensesByDay[key].target += convertAmount(ex.amount, ex.currency, targetCurrency, settings);
  }

  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  const rows: DailyBreakdownRow[] = [];
  let guard = 0;
  while (cursor.getTime() <= endNoon.getTime() && guard < 366) {
    guard += 1;
    const dateKey = `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}-${pad2(cursor.getDate())}`;
    const dayLabel = cursor.toLocaleDateString(locale, { weekday: 'short' });
    const ord = ordersByDay[dateKey] || { count: 0, egp: 0, target: 0 };
    const exp = expensesByDay[dateKey] || { count: 0, egp: 0, target: 0 };
    const revenueEgp = Number(ord.egp.toFixed(2));
    const revenueInTarget = Number(ord.target.toFixed(2));
    const expensesEgp = Number(exp.egp.toFixed(2));
    const expensesInTarget = Number(exp.target.toFixed(2));
    rows.push({
      dateKey,
      dayLabel,
      ordersCount: ord.count,
      revenueEgp,
      revenueInTarget,
      expensesCount: exp.count,
      expensesEgp,
      expensesInTarget,
      netProfitEgp: Number((revenueEgp - expensesEgp).toFixed(2)),
      netProfitInTarget: Number((revenueInTarget - expensesInTarget).toFixed(2)),
      hasActivity: ord.count > 0 || exp.count > 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return rows;
}

/**
 * Automatically selects Portrait vs Landscape based on the actual tables/columns in the report.
 */
export function resolveAutoReportOrientation(params: {
  ordersCount: number;
  expensesCount: number;
  custodyCount: number;
  shiftsCount: number;
  lowStockCount: number;
  dailyDaysCount?: number;
  maxRowTextLength?: number;
}): {
  orientation: ReportPageOrientation;
  reasonAr: string;
  reasonEn: string;
} {
  const hasWideLedger =
    params.ordersCount > 0 ||
    params.expensesCount > 0 ||
    params.custodyCount > 0 ||
    params.shiftsCount > 0 ||
    params.lowStockCount > 0 ||
    (params.dailyDaysCount || 0) > 1 ||
    (params.maxRowTextLength || 0) > 42;

  if (hasWideLedger) {
    return {
      orientation: 'landscape',
      reasonAr: 'بالعرض تلقائياً (Landscape) لاستيعاب جداول البيانات الكاملة متعددة الأعمدة بوضوح',
      reasonEn: 'Auto Landscape to fit multi-column ledger & financial tables cleanly',
    };
  }
  return {
    orientation: 'portrait',
    reasonAr: 'بالطول تلقائياً (Portrait) لملخص المؤشرات المضغوط',
    reasonEn: 'Auto Portrait for compact KPI summary',
  };
}

export function loadSavedReports(): SavedReportEntry[] {
  try {
    const raw = localStorage.getItem(SAVED_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string');
  } catch {
    return [];
  }
}

export function saveReportToLocalArchive(entry: SavedReportEntry): SavedReportEntry[] {
  const current = loadSavedReports().filter((r) => r.id !== entry.id);
  const next = [entry, ...current].slice(0, MAX_SAVED_REPORTS);
  try {
    localStorage.setItem(SAVED_REPORTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // If localStorage quota is full, trim oldest entries and retry
    try {
      const trimmed = next.slice(0, 8);
      localStorage.setItem(SAVED_REPORTS_STORAGE_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      return next;
    }
  }
  return next;
}

export function deleteSavedReportFromArchive(id: string): SavedReportEntry[] {
  const next = loadSavedReports().filter((r) => r.id !== id);
  try {
    localStorage.setItem(SAVED_REPORTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
  return next;
}

export interface ExportFileResult {
  ok: boolean;
  method: 'native_documents' | 'native_share' | 'browser_download' | 'fallback_open';
  locationLabel: string;
}

export async function exportTextFile(
  filename: string,
  content: string,
  mimeType: string,
  lang: Language
): Promise<ExportFileResult> {
  const win = getExtendedWindow();
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

  // 1. Native Android Capacitor Filesystem + Share (when bundled in APK)
  if (isCapacitorNative()) {
    const fs = win.Capacitor?.Plugins?.Filesystem;
    const share = win.Capacitor?.Plugins?.Share;

    if (fs?.writeFile) {
      try {
        const docPath = `FRESHLY-Reports/${safeName}`;
        const res = await fs.writeFile({
          path: docPath,
          data: content,
          directory: 'DOCUMENTS',
          encoding: 'utf8',
          recursive: true,
        });
        if (share?.share && res?.uri) {
          await share
            .share({
              title: safeName,
              text: safeName,
              url: res.uri,
              dialogTitle: lang === 'ar' ? 'حفظ أو مشاركة التقرير' : 'Save or share report',
            })
            .catch(() => {});
        }
        return {
          ok: true,
          method: 'native_documents',
          locationLabel:
            lang === 'ar'
              ? `ذاكرة الهاتف: Documents/FRESHLY-Reports/${safeName}`
              : `Phone Storage: Documents/FRESHLY-Reports/${safeName}`,
        };
      } catch {
        // Fallback to CACHE + Share below
      }

      try {
        const res = await fs.writeFile({
          path: safeName,
          data: content,
          directory: 'CACHE',
          encoding: 'utf8',
          recursive: true,
        });
        if (share?.share && res?.uri) {
          await share.share({
            title: safeName,
            url: res.uri,
            dialogTitle: lang === 'ar' ? 'حفظ أو مشاركة التقرير' : 'Save or share report',
          });
          return {
            ok: true,
            method: 'native_share',
            locationLabel: lang === 'ar' ? `تمت مشاركة / حفظ ${safeName}` : `Shared / saved ${safeName}`,
          };
        }
      } catch {
        // Fallback to data URI below
      }
    }

    // Fallback inside Android WebView when Filesystem plugin isn't present
    try {
      const encoded = btoa(unescape(encodeURIComponent(content)));
      const dataUrl = `data:${mimeType};charset=utf-8;base64,${encoded}`;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return {
        ok: true,
        method: 'browser_download',
        locationLabel:
          lang === 'ar'
            ? `أرشيف التطبيق + التنزيلات (${safeName})`
            : `App Archive + Downloads (${safeName})`,
      };
    } catch {
      return {
        ok: false,
        method: 'fallback_open',
        locationLabel:
          lang === 'ar'
            ? 'تم الحفظ في أرشيف التقارير داخل التطبيق بالأسفل'
            : 'Saved in app archive below',
      };
    }
  }

  // 2. Standard Desktop & Mobile Web Browser Download
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }, 1500);
    return {
      ok: true,
      method: 'browser_download',
      locationLabel:
        lang === 'ar'
          ? `مجلد التنزيلات بالجهاز: Downloads/${safeName}`
          : `Device Downloads folder: Downloads/${safeName}`,
    };
  } catch {
    return {
      ok: false,
      method: 'fallback_open',
      locationLabel: lang === 'ar' ? 'تعذر تنزيل الملف في المتصفح الحالي' : 'Browser download blocked',
    };
  }
}

export interface PrintExecutionResult {
  ok: boolean;
  mode: 'android_native_print' | 'iframe_print' | 'dom_print' | 'exported_html';
  message: string;
}

export async function printHtmlDocument(
  html: string,
  jobName: string,
  lang: Language,
  fallbackDomPrintTarget?: 'report' | 'shift' | 'receipt' | 'qr',
  orientation: ReportPageOrientation = 'landscape'
): Promise<PrintExecutionResult> {
  const win = getExtendedWindow();
  const safeJobName = jobName.replace(/[^a-zA-Z0-9._-]/g, '_');

  // 1. Android APK Native PrintManager Bridge (MainActivity FreshlyPrint)
  if (isCapacitorNative() && win.FreshlyPrint?.printHtml) {
    try {
      win.FreshlyPrint.printHtml(html, safeJobName);
      return {
        ok: true,
        mode: 'android_native_print',
        message:
          lang === 'ar'
            ? `تم فتح نافذة الطباعة وحفظ PDF في أندرويد باسم: ${safeJobName}`
            : `Opened Android Print & Save as PDF dialog (${safeJobName}).`,
      };
    } catch {
      // Fall through to HTML export / share below
    }
  }

  // 2. Android APK without FreshlyPrint bridge (older APK) -> share/save ready-to-print HTML
  if (isCapacitorNative()) {
    const safeFile = `${safeJobName}.html`;
    const exportRes = await exportTextFile(safeFile, html, 'text/html;charset=utf-8', lang);
    return {
      ok: exportRes.ok,
      mode: 'exported_html',
      message:
        lang === 'ar'
          ? `تم تجهيز ملف الطباعة (${exportRes.locationLabel}). افتحه في Chrome واختر طباعة أو حفظ كـ PDF.`
          : `Prepared printable report (${exportRes.locationLabel}). Open in Chrome to Print or Save as PDF.`,
    };
  }

  // 3. Browser / Desktop / Mobile Chrome: Isolated Offscreen Iframe Print
  // Skip isolated iframe if we're already inside an external restrictive sandboxed preview iframe
  let isCrossOriginParent = false;
  try {
    isCrossOriginParent = window.self !== window.top && !window.top?.document;
  } catch {
    isCrossOriginParent = true;
  }

  if (!isCrossOriginParent) {
    try {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '1px';
      iframe.style.height = '1px';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';

      const printedViaIframe = await new Promise<boolean>((resolve) => {
        let cleaned = false;
        let triggerStarted = false;
        const originalDocTitle = document.title;

        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          document.title = originalDocTitle;
          setTimeout(() => {
            try {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            } catch {
              // Ignore
            }
          }, 1500);
        };

        const runPrint = () => {
          if (triggerStarted) return;
          triggerStarted = true;
          clearTimeout(timer);
          try {
            const iw = iframe.contentWindow;
            if (!iw) {
              cleanup();
              resolve(false);
              return;
            }
            // Temporarily align outer title so Chrome's Save-as-PDF uses timestamped report name
            document.title = safeJobName;
            iw.addEventListener('afterprint', cleanup, { once: true });
            setTimeout(() => {
              try {
                iw.focus();
                iw.print();
                resolve(true);
              } catch {
                cleanup();
                resolve(false);
              }
            }, 140);
            setTimeout(cleanup, 15000);
          } catch {
            cleanup();
            resolve(false);
          }
        };

        const timer = setTimeout(() => {
          const doc = iframe.contentDocument || iframe.contentWindow?.document;
          if (doc && doc.readyState === 'complete' && doc.body?.innerHTML) {
            runPrint();
          } else {
            cleanup();
            resolve(false);
          }
        }, 1200);

        iframe.onload = runPrint;
        document.body.appendChild(iframe);
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(html);
          doc.close();
          if (doc.readyState === 'complete') {
            setTimeout(runPrint, 80);
          }
        } else {
          iframe.srcdoc = html;
        }
      });

      if (printedViaIframe) {
        return {
          ok: true,
          mode: 'iframe_print',
          message:
            lang === 'ar'
              ? `تم فتح نافذة الطباعة / PDF (${safeJobName}).`
              : `Print / Save as PDF dialog opened (${safeJobName}).`,
        };
      }
    } catch {
      // Fall through to DOM window.print() fallback
    }
  }

  // 4. Fallback: Direct page DOM print with dynamic @page orientation + timestamped title + cleanup
  const originalTitle = document.title;
  const dynamicStyleId = 'freshly-dynamic-print-page-style';
  let injectedStyle: HTMLStyleElement | null = null;
  try {
    document.title = safeJobName;
    if (fallbackDomPrintTarget === 'report' || fallbackDomPrintTarget === 'shift') {
      const existing = document.getElementById(dynamicStyleId);
      if (existing) existing.remove();
      injectedStyle = document.createElement('style');
      injectedStyle.id = dynamicStyleId;
      injectedStyle.textContent = `@media print { @page { size: A4 ${orientation}; margin: 10mm; } }`;
      document.head.appendChild(injectedStyle);
    }
    if (fallbackDomPrintTarget) {
      document.body.dataset.printTarget = fallbackDomPrintTarget;
    }
    const clearPrintState = () => {
      document.title = originalTitle;
      if (fallbackDomPrintTarget) {
        delete document.body.dataset.printTarget;
      }
      const st = document.getElementById(dynamicStyleId);
      if (st) st.remove();
    };
    window.addEventListener('afterprint', clearPrintState, { once: true });
    setTimeout(clearPrintState, 10000);
    window.print();
    return {
      ok: true,
      mode: 'dom_print',
      message:
        lang === 'ar'
          ? `تم إرسال أمر الطباعة (${safeJobName}). إذا كان المتصفح يحجب الطباعة داخل إطار المعاينة، يمكنك فتح التقرير المحفوظ أو تنزيله كملف HTML.`
          : `Print command sent (${safeJobName}). If preview iframe blocks printing, download HTML and print.`,
    };
  } catch {
    document.title = originalTitle;
    if (injectedStyle && injectedStyle.parentNode) {
      injectedStyle.parentNode.removeChild(injectedStyle);
    }
    const safeFile = `${safeJobName}.html`;
    const exportRes = await exportTextFile(safeFile, html, 'text/html;charset=utf-8', lang);
    return {
      ok: exportRes.ok,
      mode: 'exported_html',
      message:
        lang === 'ar'
          ? `المتصفح منع الطباعة المباشرة؛ تم تنزيل ملف التقرير (${exportRes.locationLabel}) للطباعة.`
          : `Direct print blocked; downloaded report file (${exportRes.locationLabel}).`,
    };
  }
}

export function buildAnalyticsCsv(params: {
  settings: CafeSettings;
  lang: Language;
  periodLabel: string;
  startMs?: number;
  endMs?: number;
  generatedAt?: Date;
  reportTitle: string;
  orders: CafeOrder[];
  expenses: ExpenseItem[];
  custodyRecords?: CustodyRecord[];
  targetCurrency?: Currency;
  analytics: {
    totalRevenueAllEgp: number;
    totalExpensesAllEgp: number;
    netProfitAllEgp: number;
    perCurrencyTotals: Record<Currency, number>;
  };
}): string {
  const {
    settings,
    lang,
    periodLabel,
    startMs = Date.now(),
    endMs = Date.now(),
    generatedAt = new Date(),
    reportTitle,
    orders,
    expenses,
    custodyRecords = [],
    targetCurrency = 'EGP',
    analytics,
  } = params;
  const currentEurToEgp = Number(
    ((settings.rateEgpPerUsd || 50) / (settings.rateEurPerUsd || 0.925926)).toFixed(2)
  );
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const dailyRows = buildDailyReportBreakdown({
    startMs,
    endMs,
    orders,
    expenses,
    settings,
    targetCurrency,
    lang,
  });

  const lines: string[] = [
    `${esc(settings.cafeName)},${esc(reportTitle)}`,
    `${esc('Generated At')},${esc(generatedAt.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US'))}`,
    `${esc('Period')},${esc(periodLabel)}`,
    `${esc('FX Rates')},${esc(`1 USD = ${settings.rateEgpPerUsd} EGP | 1 EUR = ${currentEurToEgp} EGP`)}`,
    `${esc('EGP Sales Total')},${analytics.perCurrencyTotals.EGP}`,
    `${esc('EUR Sales Total')},${analytics.perCurrencyTotals.EUR.toFixed(2)}`,
    `${esc('USD Sales Total')},${analytics.perCurrencyTotals.USD.toFixed(2)}`,
    `${esc('Total Revenue (EGP)')},${analytics.totalRevenueAllEgp}`,
    `${esc('Total Expenses (EGP)')},${analytics.totalExpensesAllEgp}`,
    `${esc('Net Profit (EGP)')},${analytics.netProfitAllEgp}`,
    '',
    '=== DAILY BREAKDOWN (ALL DAYS INCLUDING 0-ACTIVITY DAYS) ===',
    'Date,Day,OrdersCount,Sales_EGP,ExpensesCount,Expenses_EGP,NetProfit_EGP,Status',
    ...dailyRows.map((d) =>
      [
        esc(d.dateKey),
        esc(d.dayLabel),
        d.ordersCount,
        d.revenueEgp,
        d.expensesCount,
        d.expensesEgp,
        d.netProfitEgp,
        esc(d.hasActivity ? 'ACTIVE' : 'NO_ACTIVITY_0'),
      ].join(',')
    ),
    '',
    '=== ORDERS ===',
    'OrderNumber,Room,Guest,DateTime,Items,Currency,OriginalTotal,EGP_Equivalent,PaymentMethod,PaymentStatus,Status',
  ];

  for (const o of orders) {
    const dt = formatDateTime(o.createdAt, lang);
    const itemsSummary = o.items.map((it) => `${it.qty}x ${it.name}`).join(' | ');
    const egpVal = convertAmount(o.totalAmount, o.currency, 'EGP', settings);
    lines.push(
      [
        esc(o.orderNumber),
        esc(o.tableNumber),
        esc(o.customerAlias),
        esc(dt),
        esc(itemsSummary),
        o.currency,
        o.totalAmount,
        egpVal,
        esc(o.paymentMethod),
        esc(o.paymentStatus),
        esc(o.status),
      ].join(',')
    );
  }

  if (expenses.length > 0) {
    lines.push('', '=== OPERATING EXPENSES ===', 'Date,Title,Category,Notes,Currency,OriginalAmount,EGP_Equivalent');
    for (const ex of expenses) {
      const egpVal = convertAmount(ex.amount, ex.currency, 'EGP', settings);
      lines.push(
        [
          esc(ex.date),
          esc(ex.title),
          esc(ex.category),
          esc(ex.notes || ''),
          ex.currency,
          ex.amount,
          egpVal,
        ].join(',')
      );
    }
  }

  if (custodyRecords.length > 0) {
    lines.push(
      '',
      '=== CASH CUSTODY ===',
      'Date,Holder,Purpose,Status,Currency,Amount,Spent,Remaining,Remaining_EGP'
    );
    for (const c of custodyRecords) {
      const rem = Math.max(0, c.amount - c.spentAmount);
      const remEgp = convertAmount(rem, c.currency, 'EGP', settings);
      lines.push(
        [
          esc(c.date),
          esc(c.holderName),
          esc(c.title || c.notes || ''),
          esc(c.status),
          c.currency,
          c.amount,
          c.spentAmount,
          rem,
          remEgp,
        ].join(',')
      );
    }
  }

  return '\uFEFF' + lines.join('\n');
}

export function buildAnalyticsReportHtml(params: {
  settings: CafeSettings;
  lang: Language;
  periodLabel: string;
  startMs?: number;
  endMs?: number;
  reportTitle?: string;
  generatedAt?: Date;
  reportCurrencyMode: 'original' | 'egp';
  targetCurrency: Currency;
  orders: CafeOrder[];
  expenses: ExpenseItem[];
  custodyRecords?: CustodyRecord[];
  shifts?: ShiftReport[];
  inventory?: InventoryItem[];
  analytics: {
    totalRevenueInActiveCurrency: number;
    totalRevenueAllEgp: number;
    totalExpensesInTarget: number;
    totalExpensesAllEgp: number;
    netProfitInTarget: number;
    netProfitAllEgp: number;
    treasuryByPaymentEgp?: Record<PaymentMethod, number>;
    perCurrencyTotals: Record<Currency, number>;
    perCurrencyCounts: Record<Currency, number>;
    ordersCount: number;
    avgOrder: number;
    lowStockCount?: number;
    topItems: Array<{ name: string; qty: number; rev: number }>;
    paymentBreakdown: Record<string, number>;
  };
}): { html: string; orientation: ReportPageOrientation; title: string } {
  const {
    settings,
    lang,
    periodLabel,
    startMs = Date.now(),
    endMs = Date.now(),
    reportTitle,
    generatedAt = new Date(),
    reportCurrencyMode,
    targetCurrency,
    orders,
    expenses,
    custodyRecords = [],
    shifts = [],
    inventory = [],
    analytics,
  } = params;
  const t = TRANSLATIONS[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const eurRate = Number(((settings.rateEgpPerUsd || 50) / (settings.rateEurPerUsd || 0.925926)).toFixed(2));
  const generatedStr = generatedAt.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US');
  const lowStockItems = inventory.filter((iv) => iv.quantity <= iv.minThreshold);

  const dailyBreakdown = buildDailyReportBreakdown({
    startMs,
    endMs,
    orders,
    expenses,
    settings,
    targetCurrency,
    lang,
  });

  const maxRowTextLength = orders.reduce((maxLen, o) => {
    const itemsText = o.items.map((it) => `${it.qty}x ${it.name}`).join(', ');
    return Math.max(maxLen, itemsText.length + (o.customerAlias?.length || 0));
  }, 0);

  const orientationInfo = resolveAutoReportOrientation({
    ordersCount: orders.length,
    expensesCount: expenses.length,
    custodyCount: custodyRecords.length,
    shiftsCount: shifts.length,
    lowStockCount: lowStockItems.length,
    dailyDaysCount: dailyBreakdown.length,
    maxRowTextLength,
  });

  const orientationLabel =
    lang === 'ar'
      ? orientationInfo.orientation === 'landscape'
        ? 'توجيه تلقائي: أفقي (بالعرض)'
        : 'توجيه تلقائي: عمودي (بالطول)'
      : orientationInfo.orientation === 'landscape'
        ? 'Auto Orientation: Landscape'
        : 'Auto Orientation: Portrait';

  const docTitle = reportTitle || buildReportTimestampedName(`FRESHLY_Report`, generatedAt);

  const activeCustodyRemainingEgp = custodyRecords
    .filter((c) => c.status === 'active')
    .reduce(
      (s, c) => s + convertAmount(Math.max(0, c.amount - c.spentAmount), c.currency, 'EGP', settings),
      0
    );

  const topItemsHtml = analytics.topItems.length
    ? analytics.topItems
        .map(
          (it, idx) => `<tr>
            <td class="mono center">${idx + 1}</td>
            <td class="strong">${escapeHtml(it.name)}</td>
            <td class="num mono">${it.qty}</td>
            <td class="num strong">${escapeHtml(formatMoney(it.rev, targetCurrency, lang))}</td>
          </tr>`
        )
        .join('')
    : `<tr><td colspan="4" class="empty">${escapeHtml(t.noActiveOrder)}</td></tr>`;

  const payMethods: PaymentMethod[] = ['cash', 'card', 'apple_pay', 'instapay'];
  const payRowsHtml = payMethods
    .map((method) => {
      const cnt = analytics.paymentBreakdown[method] || 0;
      const egpTotal = analytics.treasuryByPaymentEgp?.[method] ?? 0;
      return `<tr>
        <td class="strong">${escapeHtml(method.toUpperCase())}</td>
        <td class="num mono">${cnt}</td>
        <td class="num strong">${escapeHtml(formatMoney(egpTotal, 'EGP', lang))}</td>
      </tr>`;
    })
    .join('');

  const dailyBreakdownRowsHtml = dailyBreakdown
    .map(
      (d) => `<tr>
        <td class="mono strong">${escapeHtml(d.dateKey)}</td>
        <td>${escapeHtml(d.dayLabel)}</td>
        <td class="num mono">${d.ordersCount}</td>
        <td class="num">${escapeHtml(formatMoney(d.revenueEgp, 'EGP', lang))}</td>
        <td class="num mono">${d.expensesCount}</td>
        <td class="num">${escapeHtml(formatMoney(d.expensesEgp, 'EGP', lang))}</td>
        <td class="num strong">${escapeHtml(formatMoney(d.netProfitEgp, 'EGP', lang))}</td>
        <td class="center"><span class="badge">${
          d.hasActivity
            ? lang === 'ar'
              ? 'حركة مسجلة'
              : 'Active'
            : lang === 'ar'
              ? 'لا توجد حركة (0)'
              : 'Zero (0)'
        }</span></td>
      </tr>`
    )
    .join('');

  const ordersRowsHtml = orders.length
    ? orders
        .map((o) => {
          const egpVal = convertAmount(o.totalAmount, o.currency, 'EGP', settings);
          const itemsSummary = o.items.map((it) => `${it.qty}x ${it.name}`).join('، ');
          return `<tr>
            <td class="mono strong">#${escapeHtml(o.orderNumber)}</td>
            <td class="mono small">${escapeHtml(formatDateTime(o.createdAt, lang))}</td>
            <td>${escapeHtml(t.roomLabel)} ${escapeHtml(o.tableNumber)} · ${escapeHtml(o.customerAlias)}</td>
            <td class="small">${escapeHtml(itemsSummary)}</td>
            <td class="small">${escapeHtml(o.paymentMethod.toUpperCase())} (${escapeHtml(o.paymentStatus)})</td>
            <td class="num">${escapeHtml(formatMoney(o.totalAmount, o.currency, lang))}</td>
            <td class="num strong">${escapeHtml(formatMoney(egpVal, 'EGP', lang))}</td>
            <td class="center"><span class="badge">${escapeHtml(o.status)}</span></td>
          </tr>`;
        })
        .join('')
    : `<tr><td colspan="8" class="empty">${lang === 'ar' ? 'لا توجد مبيعات مسجلة في هذه الفترة (0)' : 'No sales recorded in this period (0)'}</td></tr>`;

  const expensesSectionHtml = `<div class="section">
        <div class="section-head">
          <h3>${escapeHtml(t.tabExpenses)} (${expenses.length})</h3>
          <span class="pill-total">${escapeHtml(t.totalExpenses)}: ${escapeHtml(
            formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang)
          )}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>${escapeHtml(t.expenseDate)}</th>
              <th>${escapeHtml(t.expenseTitle)}</th>
              <th>${lang === 'ar' ? 'التصنيف' : 'Category'}</th>
              <th>${escapeHtml(t.orderNotes)}</th>
              <th class="num">${lang === 'ar' ? 'العملة الأصلية' : 'Original'}</th>
              <th class="num">EGP</th>
            </tr>
          </thead>
          <tbody>
            ${
              expenses.length
                ? expenses
                    .map((ex) => {
                      const egpVal = convertAmount(ex.amount, ex.currency, 'EGP', settings);
                      return `<tr>
                  <td class="mono small">${escapeHtml(ex.date)}</td>
                  <td class="strong">${escapeHtml(ex.title)}</td>
                  <td>${escapeHtml(ex.category)}</td>
                  <td class="small">${escapeHtml(ex.notes || '—')}</td>
                  <td class="num">${escapeHtml(formatMoney(ex.amount, ex.currency, lang))}</td>
                  <td class="num strong">${escapeHtml(formatMoney(egpVal, 'EGP', lang))}</td>
                </tr>`;
                    })
                    .join('')
                : `<tr><td colspan="6" class="empty">${
                    lang === 'ar' ? 'لا توجد مصروفات مسجلة في هذه الفترة (0)' : 'No expenses recorded in this period (0)'
                  }</td></tr>`
            }
          </tbody>
          <tfoot>
            <tr>
              <td colspan="5">${escapeHtml(t.totalExpenses)}</td>
              <td class="num">${escapeHtml(formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang))}</td>
            </tr>
          </tfoot>
        </table>
      </div>`;

  const custodySectionHtml = custodyRecords.length
    ? `<div class="section">
        <div class="section-head">
          <h3>${escapeHtml(t.tabCustody)} (${custodyRecords.length})</h3>
          <span class="pill-total">${escapeHtml(t.activeCustody)}: ${escapeHtml(
            formatMoney(activeCustodyRemainingEgp, 'EGP', lang)
          )}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>${escapeHtml(t.expenseDate)}</th>
              <th>${lang === 'ar' ? 'المستلم / الموظف' : 'Holder'}</th>
              <th>${lang === 'ar' ? 'البيان' : 'Purpose'}</th>
              <th>${lang === 'ar' ? 'الحالة' : 'Status'}</th>
              <th class="num">${lang === 'ar' ? 'المبلغ' : 'Amount'}</th>
              <th class="num">${lang === 'ar' ? 'المنصرف' : 'Spent'}</th>
              <th class="num">${lang === 'ar' ? 'المتبقي (EGP)' : 'Remaining (EGP)'}</th>
            </tr>
          </thead>
          <tbody>
            ${custodyRecords
              .map((c) => {
                const rem = Math.max(0, c.amount - c.spentAmount);
                const remEgp = convertAmount(rem, c.currency, 'EGP', settings);
                return `<tr>
                  <td class="mono small">${escapeHtml(c.date)}</td>
                  <td class="strong">${escapeHtml(c.holderName)}</td>
                  <td class="small">${escapeHtml(c.title)}${c.notes ? ` · ${escapeHtml(c.notes)}` : ''}</td>
                  <td class="center"><span class="badge">${escapeHtml(c.status)}</span></td>
                  <td class="num">${escapeHtml(formatMoney(c.amount, c.currency, lang))}</td>
                  <td class="num">${escapeHtml(formatMoney(c.spentAmount, c.currency, lang))}</td>
                  <td class="num strong">${escapeHtml(formatMoney(remEgp, 'EGP', lang))}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`
    : '';

  const shiftsSectionHtml = shifts.length
    ? `<div class="section">
        <div class="section-head">
          <h3>${escapeHtml(t.tabShifts)} / Z-Reports (${shifts.length})</h3>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>${lang === 'ar' ? 'الحالة' : 'Status'}</th>
              <th>${lang === 'ar' ? 'المسؤول' : 'Staff'}</th>
              <th class="num">${escapeHtml(t.ordersCount)}</th>
              <th class="num">${escapeHtml(t.openingCash)}</th>
              <th class="num">${escapeHtml(t.closingCash)}</th>
              <th class="num">${escapeHtml(t.cashVariance)}</th>
              <th class="num">${escapeHtml(t.totalRevenue)} (EGP)</th>
            </tr>
          </thead>
          <tbody>
            ${shifts
              .map(
                (sh) => `<tr>
                  <td class="mono strong">${escapeHtml(sh.shiftNumber)}</td>
                  <td class="center"><span class="badge">${escapeHtml(sh.status.toUpperCase())}</span></td>
                  <td class="small">${escapeHtml(sh.openedBy)}${sh.closedBy ? ` → ${escapeHtml(sh.closedBy)}` : ''}</td>
                  <td class="num mono">${sh.totalOrders}</td>
                  <td class="num">${escapeHtml(formatMoney(sh.openingCashEgp, 'EGP', lang))}</td>
                  <td class="num">${escapeHtml(formatMoney(sh.closingCashEgp, 'EGP', lang))}</td>
                  <td class="num">${sh.varianceEgp > 0 ? '+' : ''}${escapeHtml(
                    formatMoney(sh.varianceEgp, 'EGP', lang)
                  )}</td>
                  <td class="num strong">${escapeHtml(formatMoney(sh.totalConvertedEgp || 0, 'EGP', lang))}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    : '';

  const lowStockSectionHtml = lowStockItems.length
    ? `<div class="section">
        <div class="section-head">
          <h3>${escapeHtml(t.lowStockAlert)} (${lowStockItems.length})</h3>
        </div>
        <table>
          <thead>
            <tr>
              <th>${escapeHtml(t.itemCol)}</th>
              <th>SKU</th>
              <th class="num">${lang === 'ar' ? 'الرصيد الحالي' : 'In Stock'}</th>
              <th class="num">${lang === 'ar' ? 'الحد الأدنى' : 'Min Threshold'}</th>
              <th class="num">${escapeHtml(t.unitCost)}</th>
            </tr>
          </thead>
          <tbody>
            ${lowStockItems
              .map(
                (iv) => `<tr>
                  <td class="strong">${escapeHtml(lang === 'ar' ? iv.nameAr : iv.nameEn)}</td>
                  <td class="mono small">${escapeHtml(iv.sku)}</td>
                  <td class="num strong">${iv.quantity} ${escapeHtml(iv.unit)}</td>
                  <td class="num">${iv.minThreshold} ${escapeHtml(iv.unit)}</td>
                  <td class="num">${escapeHtml(
                    formatMoney(Math.round(iv.costPerUnitUsd * (settings.rateEgpPerUsd || 50)), 'EGP', lang)
                  )}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    : '';

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page { size: A4 ${orientationInfo.orientation}; margin: 10mm; }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: system-ui, -apple-system, "Segoe UI", Tahoma, Arial, sans-serif;
      margin: 0;
      padding: 16px;
      color: #06283D;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.45;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 3px solid #0B4F6C;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .title { font-size: 20px; font-weight: 800; margin: 0; color: #05384C; }
    .subtitle { font-size: 12px; color: #0B4F6C; font-weight: 600; margin-top: 3px; }
    .file-ref { font-size: 10px; color: #475569; font-family: ui-monospace, Menlo, monospace; margin-top: 3px; }
    .meta { text-align: end; font-size: 10.5px; color: #334155; }
    .orient-pill {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 8px;
      border-radius: 6px;
      background: #E0F2FE;
      color: #0B4F6C;
      font-weight: 700;
      font-size: 10px;
      border: 1px solid #BAE6FD;
    }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
    .card {
      border: 1px solid #BAE6FD;
      border-radius: 10px;
      padding: 9px 11px;
      background: #F8FCFE;
      break-inside: avoid;
    }
    .card-label { font-size: 10px; color: #475569; font-weight: 600; }
    .card-val { font-size: 15px; font-weight: 800; color: #06283D; margin-top: 3px; }
    .card-sub { font-size: 10px; color: #0B4F6C; margin-top: 2px; }
    .section { margin-top: 14px; }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      break-after: avoid;
    }
    h3 { font-size: 13px; margin: 0; color: #0B4F6C; font-weight: 800; }
    .pill-total {
      font-size: 10.5px;
      font-weight: 700;
      background: #E0F2FE;
      color: #06283D;
      padding: 3px 9px;
      border-radius: 6px;
      border: 1px solid #BAE6FD;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 4px;
      font-size: 10.5px;
      border: 1px solid #94A3B8;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 6px 8px;
      text-align: start;
      vertical-align: top;
    }
    thead th {
      background: #0B4F6C !important;
      color: #FFFFFF !important;
      font-weight: 700;
      border-color: #083D54;
    }
    /* Zebra Striping (صف وصف مظلل) */
    tbody tr:nth-child(odd) {
      background: #FFFFFF !important;
    }
    tbody tr:nth-child(even) {
      background: #EAF5FA !important;
    }
    tfoot td {
      background: #D7EEF9 !important;
      color: #06283D !important;
      font-weight: 800;
    }
    .num { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .center { text-align: center; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .small { font-size: 9.5px; }
    .strong { font-weight: 700; color: #06283D; }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 5px;
      background: #E0F2FE;
      border: 1px solid #BAE6FD;
      color: #0B4F6C;
      font-size: 9.5px;
      font-weight: 700;
    }
    .empty { text-align: center; color: #64748B; padding: 12px; }
    .actions-bar {
      display: flex;
      gap: 8px;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      padding-bottom: 10px;
      border-bottom: 1px dashed #CBD5E1;
    }
    .btn-print {
      background: #0B4F6C;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-weight: 700;
      cursor: pointer;
      font-size: 12px;
    }
    @media print {
      body { padding: 0; }
      .actions-bar { display: none !important; }
      .grid-4 { grid-template-columns: repeat(4, 1fr); }
    }
  </style>
</head>
<body>
  <div class="actions-bar">
    <span class="orient-pill">${escapeHtml(orientationLabel)}</span>
    <button class="btn-print" onclick="window.print()">${escapeHtml(t.printReport)} / PDF</button>
  </div>

  <div class="header">
    <div>
      <h1 class="title">${escapeHtml(settings.cafeName)}</h1>
      <div class="subtitle">${escapeHtml(t.tabAnalytics)} · ${escapeHtml(periodLabel)}</div>
      <div class="file-ref">${escapeHtml(docTitle)}</div>
    </div>
    <div class="meta">
      <div><strong>${lang === 'ar' ? 'تاريخ ووقت الحفظ/الطباعة' : 'Generated'}:</strong> ${escapeHtml(generatedStr)}</div>
      <div>1 USD = ${settings.rateEgpPerUsd} EGP · 1 EUR = ${eurRate} EGP</div>
      <div>${escapeHtml(reportCurrencyMode === 'egp' ? t.convertAllToEgp : t.keepOriginalCurrencies)}</div>
      <div class="orient-pill">${escapeHtml(orientationLabel)}</div>
    </div>
  </div>

  <div class="grid-4">
    <div class="card">
      <div class="card-label">${escapeHtml(t.totalRevenue)}</div>
      <div class="card-val">${escapeHtml(formatMoney(analytics.totalRevenueInActiveCurrency, targetCurrency, lang))}</div>
      <div class="card-sub">≈ ${escapeHtml(formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang))}</div>
    </div>
    <div class="card">
      <div class="card-label">${escapeHtml(t.totalExpenses)}</div>
      <div class="card-val">${escapeHtml(formatMoney(analytics.totalExpensesInTarget, targetCurrency, lang))}</div>
      <div class="card-sub">≈ ${escapeHtml(formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang))}</div>
    </div>
    <div class="card">
      <div class="card-label">${escapeHtml(t.netProfit)}</div>
      <div class="card-val">${escapeHtml(formatMoney(analytics.netProfitInTarget, targetCurrency, lang))}</div>
      <div class="card-sub">≈ ${escapeHtml(formatMoney(analytics.netProfitAllEgp, 'EGP', lang))}</div>
    </div>
    <div class="card">
      <div class="card-label">${escapeHtml(t.ordersCount)}</div>
      <div class="card-val">${analytics.ordersCount}</div>
      <div class="card-sub">${escapeHtml(t.avgOrderValue)}: ${escapeHtml(formatMoney(analytics.avgOrder, targetCurrency, lang))}</div>
    </div>
  </div>

  <div class="grid-3">
    ${(['EGP', 'EUR', 'USD'] as const)
      .map(
        (curr) => `<div class="card">
        <div class="card-label">${curr} (${analytics.perCurrencyCounts[curr]} ${escapeHtml(t.ordersCount)})</div>
        <div class="card-val">${escapeHtml(formatMoney(analytics.perCurrencyTotals[curr], curr, lang))}</div>
      </div>`
      )
      .join('')}
  </div>

  <div class="grid-2">
    <div class="card">
      <div class="section-head"><h3>${lang === 'ar' ? 'الأصناف الأكثر مبيعاً' : 'Top Menu Items'}</h3></div>
      <table>
        <thead>
          <tr>
            <th class="center">#</th>
            <th>${escapeHtml(t.itemCol)}</th>
            <th class="num">${lang === 'ar' ? 'الكمية' : 'Qty'}</th>
            <th class="num">${escapeHtml(t.totalRevenue)}</th>
          </tr>
        </thead>
        <tbody>${topItemsHtml}</tbody>
      </table>
    </div>
    <div class="card">
      <div class="section-head"><h3>${escapeHtml(t.paymentMethodLabel)} &amp; ${escapeHtml(t.treasuryBalance)}</h3></div>
      <table>
        <thead>
          <tr>
            <th>${escapeHtml(t.paymentMethodLabel)}</th>
            <th class="num">${escapeHtml(t.ordersCount)}</th>
            <th class="num">EGP</th>
          </tr>
        </thead>
        <tbody>${payRowsHtml}</tbody>
        <tfoot>
          <tr>
            <td>${escapeHtml(t.activeCustody)}</td>
            <td class="num mono">${custodyRecords.filter((c) => c.status === 'active').length}</td>
            <td class="num">${escapeHtml(formatMoney(activeCustodyRemainingEgp, 'EGP', lang))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>

  <div class="section">
    <div class="section-head">
      <h3>${lang === 'ar' ? `السجل اليومي الشامل لجميع أيام الفترة (${dailyBreakdown.length} يوم)` : `Daily Summary (${dailyBreakdown.length} Days)`}</h3>
      <span class="pill-total">${escapeHtml(t.netProfit)}: ${escapeHtml(
        formatMoney(analytics.netProfitAllEgp, 'EGP', lang)
      )}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th>${escapeHtml(t.expenseDate)}</th>
          <th>${lang === 'ar' ? 'اليوم' : 'Day'}</th>
          <th class="num">${escapeHtml(t.ordersCount)}</th>
          <th class="num">${escapeHtml(t.totalRevenue)} (EGP)</th>
          <th class="num">${lang === 'ar' ? 'عدد المصروفات' : 'Exp. Count'}</th>
          <th class="num">${escapeHtml(t.totalExpenses)} (EGP)</th>
          <th class="num">${escapeHtml(t.netProfit)} (EGP)</th>
          <th class="center">${lang === 'ar' ? 'الحالة' : 'Status'}</th>
        </tr>
      </thead>
      <tbody>${dailyBreakdownRowsHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan="2">${lang === 'ar' ? 'الإجمالي' : 'Total'} (${dailyBreakdown.length} ${lang === 'ar' ? 'يوم' : 'days'})</td>
          <td class="num mono">${analytics.ordersCount}</td>
          <td class="num">${escapeHtml(formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang))}</td>
          <td class="num mono">${expenses.length}</td>
          <td class="num">${escapeHtml(formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang))}</td>
          <td class="num">${escapeHtml(formatMoney(analytics.netProfitAllEgp, 'EGP', lang))}</td>
          <td></td>
        </tr>
      </tfoot>
    </table>
  </div>

  <div class="section">
    <div class="section-head">
      <h3>${escapeHtml(t.tabOrders)} (${orders.length})</h3>
      <span class="pill-total">${escapeHtml(t.totalRevenue)}: ${escapeHtml(
        formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang)
      )}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>${lang === 'ar' ? 'التاريخ والوقت' : 'Date & Time'}</th>
          <th>${escapeHtml(t.roomLabel)}</th>
          <th>${lang === 'ar' ? 'الأصناف' : 'Items'}</th>
          <th>${escapeHtml(t.paymentMethodLabel)}</th>
          <th class="num">${lang === 'ar' ? 'القيمة' : 'Original'}</th>
          <th class="num">EGP</th>
          <th class="center">${lang === 'ar' ? 'الحالة' : 'Status'}</th>
        </tr>
      </thead>
      <tbody>${ordersRowsHtml}</tbody>
      ${
        orders.length > 0
          ? `<tfoot>
              <tr>
                <td colspan="6">${escapeHtml(t.totalRevenue)} (${orders.length} ${escapeHtml(t.ordersCount)})</td>
                <td class="num">${escapeHtml(formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang))}</td>
                <td></td>
              </tr>
            </tfoot>`
          : ''
      }
    </table>
  </div>

  ${expensesSectionHtml}
  ${custodySectionHtml}
  ${shiftsSectionHtml}
  ${lowStockSectionHtml}
</body>
</html>`;

  return {
    html,
    orientation: orientationInfo.orientation,
    title: docTitle,
  };
}

export function buildShiftZReportHtml(params: {
  shift: ShiftReport;
  settings: CafeSettings;
  lang: Language;
  generatedAt?: Date;
}): string {
  const { shift, settings, lang, generatedAt = new Date() } = params;
  const t = TRANSLATIONS[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const dt = shift.closedAtIso
    ? formatDateTime(shift.closedAtIso, lang)
    : formatDateTime(shift.openedAt, lang);
  const jobTitle = buildReportTimestampedName(`FRESHLY_ZReport_${shift.shiftNumber}`, generatedAt);

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(jobTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: system-ui, -apple-system, "Segoe UI", Tahoma, Arial, sans-serif;
      margin: 0;
      padding: 18px;
      color: #06283D;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.5;
    }
    .header {
      display: flex;
      justify-content: space-between;
      border-bottom: 3px solid #0B4F6C;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .title { font-size: 19px; font-weight: 800; margin: 0; }
    .sub { color: #475569; font-size: 11.5px; margin-top: 4px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .card {
      border: 1px solid #BAE6FD;
      border-radius: 10px;
      padding: 12px;
      background: #F8FCFE;
      break-inside: avoid;
    }
    .label { font-size: 11px; color: #64748B; }
    .val { font-size: 16px; font-weight: 800; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
    th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: start; }
    thead th { background: #0B4F6C !important; color: #fff !important; font-weight: 700; }
    tbody tr:nth-child(odd) { background: #FFFFFF !important; }
    tbody tr:nth-child(even) { background: #EAF5FA !important; }
    .num { text-align: end; font-variant-numeric: tabular-nums; }
    .actions-bar { display: flex; justify-content: flex-end; margin-bottom: 12px; }
    .btn-print {
      background: #0B4F6C; color: #fff; border: none; border-radius: 8px;
      padding: 8px 16px; font-weight: 700; cursor: pointer;
    }
    @media print { .actions-bar { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="actions-bar">
    <button class="btn-print" onclick="window.print()">${escapeHtml(t.printZReport)} / PDF</button>
  </div>
  <div class="header">
    <div>
      <h1 class="title">${escapeHtml(settings.cafeName)} · ${escapeHtml(shift.shiftNumber)}</h1>
      <div class="sub">Z-Report (${escapeHtml(shift.status.toUpperCase())}) · Opened: ${escapeHtml(shift.openedBy)}${shift.closedBy ? ` · Closed: ${escapeHtml(shift.closedBy)}` : ''}</div>
      <div class="sub" style="font-family:monospace;font-size:10px;">${escapeHtml(jobTitle)}</div>
    </div>
    <div style="text-align:end;font-size:11px;color:#475569;">
      <div>${escapeHtml(dt)}</div>
      <div>${shift.totalOrders} ${escapeHtml(t.ordersCount)}</div>
    </div>
  </div>
  <div class="grid-4">
    <div class="card"><div class="label">${escapeHtml(t.openingCash)}</div><div class="val">${escapeHtml(formatMoney(shift.openingCashEgp, 'EGP', lang))}</div></div>
    <div class="card"><div class="label">${escapeHtml(t.expectedCash)}</div><div class="val">${escapeHtml(formatMoney(shift.expectedCashEgp, 'EGP', lang))}</div></div>
    <div class="card"><div class="label">${escapeHtml(t.closingCash)}</div><div class="val">${escapeHtml(formatMoney(shift.closingCashEgp, 'EGP', lang))}</div></div>
    <div class="card"><div class="label">${escapeHtml(t.cashVariance)}</div><div class="val">${shift.varianceEgp > 0 ? '+' : ''}${escapeHtml(formatMoney(shift.varianceEgp, 'EGP', lang))}</div></div>
  </div>
  <div class="grid-2">
    <div class="card">
      <h3 style="margin:0 0 8px;">${escapeHtml(t.totalRevenue)}</h3>
      <table>
        <thead><tr><th>Currency</th><th class="num">Total</th></tr></thead>
        <tbody>
          <tr><td>EGP</td><td class="num"><strong>${escapeHtml(formatMoney(shift.totalsByCurrency?.EGP || 0, 'EGP', lang))}</strong></td></tr>
          <tr><td>EUR</td><td class="num"><strong>${escapeHtml(formatMoney(shift.totalsByCurrency?.EUR || 0, 'EUR', lang))}</strong></td></tr>
          <tr><td>USD</td><td class="num"><strong>${escapeHtml(formatMoney(shift.totalsByCurrency?.USD || 0, 'USD', lang))}</strong></td></tr>
          <tr><td><strong>Total (EGP)</strong></td><td class="num"><strong>${escapeHtml(formatMoney(shift.totalConvertedEgp || 0, 'EGP', lang))}</strong></td></tr>
        </tbody>
      </table>
    </div>
    <div class="card">
      <h3 style="margin:0 0 8px;">${escapeHtml(t.paymentMethodLabel)}</h3>
      <table>
        <thead><tr><th>Method</th><th class="num">EGP</th></tr></thead>
        <tbody>
          ${(['cash', 'card', 'apple_pay', 'instapay'] as PaymentMethod[])
            .map(
              (pm) =>
                `<tr><td>${pm.toUpperCase()}</td><td class="num"><strong>${escapeHtml(
                  formatMoney(shift.totalsByPayment?.[pm] || 0, 'EGP', lang)
                )}</strong></td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </div>
  ${
    shift.notes
      ? `<div class="card" style="margin-top:14px;"><div class="label">${escapeHtml(t.orderNotes)}</div><div>${escapeHtml(shift.notes)}</div></div>`
      : ''
  }
</body>
</html>`;
}

export function buildThermalReceiptHtml(order: CafeOrder, settings: CafeSettings, lang: Language): string {
  const t = TRANSLATIONS[lang];
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const eq = getAllCurrencyEquivalents(order.totalAmount, order.currency, settings);
  const paperWidth = settings.thermalWidth === '58mm' ? '58mm' : '80mm';

  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>Receipt #${escapeHtml(order.orderNumber)}</title>
  <style>
    @page { size: ${paperWidth} auto; margin: 2mm; }
    * { box-sizing: border-box; }
    body {
      font-family: ui-monospace, SFMono-Regular, Menlo, Tahoma, sans-serif;
      width: ${paperWidth};
      max-width: 100%;
      margin: 0 auto;
      padding: 6px;
      color: #000000;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .sep { border-top: 1px dashed #64748B; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin: 3px 0; }
    .total { font-size: 13px; font-weight: 800; border-top: 1px solid #000; padding-top: 5px; margin-top: 5px; }
    .actions-bar { text-align: center; margin-bottom: 8px; }
    @media print { .actions-bar { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="actions-bar">
    <button onclick="window.print()" style="padding:6px 12px;background:#0B4F6C;color:#fff;border:none;border-radius:6px;cursor:pointer;">${escapeHtml(t.printThermal)}</button>
  </div>
  <div class="center">
    <div style="font-size:14px;font-weight:800;">${escapeHtml(settings.cafeName)}</div>
    ${settings.tagline ? `<div style="font-size:10px;">${escapeHtml(settings.tagline)}</div>` : ''}
    <div style="margin-top:4px;font-weight:700;">#${escapeHtml(order.orderNumber)} · ${escapeHtml(t.roomLabel)} ${escapeHtml(order.tableNumber)}</div>
    <div style="font-size:10px;">${escapeHtml(order.customerAlias)} · ${escapeHtml(order.paymentMethod.toUpperCase())} (${escapeHtml(order.paymentStatus)})</div>
    <div style="font-size:10px;color:#475569;">${escapeHtml(formatDateTime(order.createdAt, lang))}</div>
  </div>
  <div class="sep"></div>
  ${order.items
    .map(
      (it) => `<div class="row">
        <span>${it.qty}x ${escapeHtml(it.name)}${it.notes ? ` (${escapeHtml(it.notes)})` : ''}</span>
        <strong>${escapeHtml(formatMoney(it.unitPrice * it.qty, order.currency, lang))}</strong>
      </div>`
    )
    .join('')}
  <div class="sep"></div>
  <div class="row"><span>${escapeHtml(t.subtotal)}</span><span>${escapeHtml(formatMoney(order.subtotal, order.currency, lang))}</span></div>
  <div class="row"><span>${escapeHtml(t.tax)} (${settings.taxPercent}%)</span><span>${escapeHtml(formatMoney(order.taxAmount, order.currency, lang))}</span></div>
  <div class="row"><span>${escapeHtml(t.serviceFee)} (${settings.serviceFeePercent}%)</span><span>${escapeHtml(formatMoney(order.serviceAmount, order.currency, lang))}</span></div>
  <div class="row total"><span>${escapeHtml(t.total)}</span><span>${escapeHtml(formatMoney(order.totalAmount, order.currency, lang))}</span></div>
  <div class="sep"></div>
  <div class="center" style="font-size:10px;">
    EGP ${eq.EGP.toLocaleString()} | EUR €${eq.EUR.toFixed(2)} | USD $${eq.USD.toFixed(2)}
  </div>
  ${order.notes ? `<div style="font-size:10px;margin-top:4px;">${escapeHtml(order.notes)}</div>` : ''}
  <div class="center" style="font-size:10px;margin-top:8px;">${escapeHtml(settings.receiptFooter || '')}</div>
</body>
</html>`;
}
