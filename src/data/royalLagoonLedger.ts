import {
  CafeOrder,
  CafeSettings,
  CustodyRecord,
  ExpenseItem,
} from '../types/cafe';
import { convertAmount } from '../utils/currency';

export interface RoyalLagoonDayRow {
  month: 9 | 10 | 11;
  day: number;
  sheetRev: number;
  sheetExp: number;
  sheetCustody?: number;
  noteAr?: string;
}

export interface RoyalLagoonLumpSumItem {
  key: string;
  month: 9 | 10 | 11;
  day: number;
  kind: 'expense' | 'custody';
  category: ExpenseItem['category'];
  titleAr: string;
  titleEn: string;
  amount: number;
  holderName?: string;
  notesAr: string;
}

export const ROYAL_LAGOON_DAILY_LEDGER: RoyalLagoonDayRow[] = [
  // September (9/8 - 9/30)
  { month: 9, day: 8, sheetRev: 750, sheetExp: 0 },
  { month: 9, day: 9, sheetRev: 0, sheetExp: 0, noteAr: 'مشطوب بالكشف (0)' },
  { month: 9, day: 10, sheetRev: 1000, sheetExp: 0 },
  { month: 9, day: 11, sheetRev: 2600, sheetExp: 0 },
  { month: 9, day: 12, sheetRev: 1500, sheetExp: 0 },
  { month: 9, day: 13, sheetRev: 3050, sheetExp: 1055 },
  { month: 9, day: 14, sheetRev: 3900, sheetExp: 540 },
  { month: 9, day: 15, sheetRev: 200, sheetExp: 1080 },
  { month: 9, day: 16, sheetRev: 3700, sheetExp: 1005 },
  { month: 9, day: 17, sheetRev: 3100, sheetExp: 1200 },
  { month: 9, day: 18, sheetRev: 1500, sheetExp: 250 },
  { month: 9, day: 19, sheetRev: 2150, sheetExp: 1490 },
  { month: 9, day: 20, sheetRev: 2300, sheetExp: 200 },
  { month: 9, day: 21, sheetRev: 2100, sheetExp: 250 },
  { month: 9, day: 22, sheetRev: 1900, sheetExp: 0 },
  { month: 9, day: 23, sheetRev: 2750, sheetExp: 250 },
  { month: 9, day: 24, sheetRev: 0, sheetExp: 2770 },
  { month: 9, day: 25, sheetRev: 0, sheetExp: 0 },
  { month: 9, day: 26, sheetRev: 2900, sheetExp: 970 },
  { month: 9, day: 27, sheetRev: 500, sheetExp: 0 },
  { month: 9, day: 28, sheetRev: 3250, sheetExp: 400 },
  { month: 9, day: 29, sheetRev: 2250, sheetExp: 1840 },
  { month: 9, day: 30, sheetRev: 1100, sheetExp: 0 },

  // October (10/1 - 10/31)
  { month: 10, day: 1, sheetRev: 1550, sheetExp: 150 },
  { month: 10, day: 2, sheetRev: 1200, sheetExp: 250 },
  { month: 10, day: 3, sheetRev: 2150, sheetExp: 1025 },
  { month: 10, day: 4, sheetRev: 4850, sheetExp: 3275 },
  { month: 10, day: 5, sheetRev: 1300, sheetExp: 0 },
  { month: 10, day: 6, sheetRev: 1500, sheetExp: 0 },
  { month: 10, day: 7, sheetRev: 2800, sheetExp: 100 },
  { month: 10, day: 8, sheetRev: 1400, sheetExp: 11300 },
  { month: 10, day: 9, sheetRev: 1000, sheetExp: 0 },
  { month: 10, day: 10, sheetRev: 4100, sheetExp: 3570 },
  { month: 10, day: 11, sheetRev: 1600, sheetExp: 0 },
  { month: 10, day: 12, sheetRev: 3300, sheetExp: 870 },
  { month: 10, day: 13, sheetRev: 900, sheetExp: 300 },
  { month: 10, day: 14, sheetRev: 3400, sheetExp: 200 },
  { month: 10, day: 15, sheetRev: 900, sheetExp: 0 },
  { month: 10, day: 16, sheetRev: 300, sheetExp: 150 },
  { month: 10, day: 17, sheetRev: 3500, sheetExp: 11600 },
  { month: 10, day: 18, sheetRev: 0, sheetExp: 0 },
  { month: 10, day: 19, sheetRev: 900, sheetExp: 0 },
  { month: 10, day: 20, sheetRev: 1200, sheetExp: 1150 },
  { month: 10, day: 21, sheetRev: 1700, sheetExp: 200 },
  { month: 10, day: 22, sheetRev: 1700, sheetExp: 0 },
  { month: 10, day: 23, sheetRev: 0, sheetExp: 0 },
  { month: 10, day: 24, sheetRev: 2700, sheetExp: 1245 },
  { month: 10, day: 25, sheetRev: 0, sheetExp: 0 },
  { month: 10, day: 26, sheetRev: 900, sheetExp: 170 },
  { month: 10, day: 27, sheetRev: 1200, sheetExp: 1000 },
  { month: 10, day: 28, sheetRev: 1400, sheetExp: 450 },
  { month: 10, day: 29, sheetRev: 3000, sheetExp: 750 },
  { month: 10, day: 30, sheetRev: 0, sheetExp: 0 },
  { month: 10, day: 31, sheetRev: 0, sheetExp: 0 },

  // November (11/1 - 11/30)
  { month: 11, day: 1, sheetRev: 1200, sheetExp: 400, sheetCustody: 550 },
  { month: 11, day: 2, sheetRev: 3200, sheetExp: 0 },
  { month: 11, day: 3, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 4, sheetRev: 0, sheetExp: 3415 },
  { month: 11, day: 5, sheetRev: 900, sheetExp: 1750 },
  { month: 11, day: 6, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 7, sheetRev: 600, sheetExp: 350 },
  { month: 11, day: 8, sheetRev: 850, sheetExp: 0 },
  { month: 11, day: 9, sheetRev: 1800, sheetExp: 8100 },
  { month: 11, day: 10, sheetRev: 2400, sheetExp: 2150 },
  { month: 11, day: 11, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 12, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 13, sheetRev: 0, sheetExp: 760 },
  { month: 11, day: 14, sheetRev: 1350, sheetExp: 375 },
  { month: 11, day: 15, sheetRev: 1200, sheetExp: 0 },
  { month: 11, day: 16, sheetRev: 600, sheetExp: 0 },
  { month: 11, day: 17, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 18, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 19, sheetRev: 2400, sheetExp: 2015 },
  { month: 11, day: 20, sheetRev: 900, sheetExp: 0 },
  { month: 11, day: 21, sheetRev: 1200, sheetExp: 0 },
  { month: 11, day: 22, sheetRev: 1850, sheetExp: 1050 },
  { month: 11, day: 23, sheetRev: 900, sheetExp: 0 },
  { month: 11, day: 24, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 25, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 26, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 27, sheetRev: 0, sheetExp: 0 },
  { month: 11, day: 28, sheetRev: 2300, sheetExp: 3800 },
  { month: 11, day: 29, sheetRev: 300, sheetExp: 0 },
  { month: 11, day: 30, sheetRev: 300, sheetExp: 0 },
];

export const ROYAL_LAGOON_LUMP_SUMS: RoyalLagoonLumpSumItem[] = [
  {
    key: 'sep_dues',
    month: 9,
    day: 30,
    kind: 'expense',
    category: 'rent',
    titleAr: 'مستحقات / إيجار مجمّع — سبتمبر (كشف رويال لاجون)',
    titleEn: 'September Lump-Sum Rent / Dues (Royal Lagoon Ledger)',
    amount: 32970,
    notesAr: 'البند المجمّع المسجل أسفل كشف سبتمبر صفحة 2 (+32,970)',
  },
  {
    key: 'sep_salary',
    month: 9,
    day: 30,
    kind: 'expense',
    category: 'salaries',
    titleAr: 'راتب مجمّع — سبتمبر (كشف رويال لاجون)',
    titleEn: 'September Lump-Sum Salary (Royal Lagoon Ledger)',
    amount: 5000,
    notesAr: 'بند الراتب المسجل أسفل كشف سبتمبر صفحة 2 (+5,000)',
  },
  {
    key: 'oct_rent',
    month: 10,
    day: 31,
    kind: 'expense',
    category: 'rent',
    titleAr: 'إيجار / دفعة مضافة — أكتوبر (كشف رويال لاجون)',
    titleEn: 'October Lump-Sum Rent / Addition (Royal Lagoon Ledger)',
    amount: 8000,
    notesAr: 'البند المجمّع المسجل أسفل كشف أكتوبر صفحة 2 (+8,000)',
  },
  {
    key: 'oct_custody_carry',
    month: 10,
    day: 31,
    kind: 'custody',
    category: 'other',
    titleAr: 'صافي نهاية أكتوبر المحوّل كعهدة (كشف رويال لاجون)',
    titleEn: 'October Net Carried to Custody (Royal Lagoon Ledger)',
    amount: 4695,
    holderName: 'أسامة أشرف',
    notesAr: 'الصافي المتبقي أسفل كشف أكتوبر: 4,695 ج.م -> عهدة',
  },
  {
    key: 'nov_custody_open',
    month: 11,
    day: 1,
    kind: 'custody',
    category: 'other',
    titleAr: 'عهدة أول نوفمبر (كشف رويال لاجون)',
    titleEn: 'November 1 Custody (Royal Lagoon Ledger)',
    amount: 550,
    holderName: 'أسامة أشرف',
    notesAr: 'العهدة المسجلة في يوم 11/1 بكشف نوفمبر: 550 ج.م',
  },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getTsMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val) {
      return Number((val as { seconds: number }).seconds) * 1000;
    }
  }
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? null : parsed;
}

function toLocalDateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export type FieldCompareStatus = 'matched' | 'missing' | 'different' | 'zero';

export interface ReconciledDayRow extends RoyalLagoonDayRow {
  dateKey: string;
  appRevEgp: number;
  appOrdersCount: number;
  appExpEgp: number;
  appExpensesCount: number;
  revStatus: FieldCompareStatus;
  expStatus: FieldCompareStatus;
  revDiffEgp: number;
  expDiffEgp: number;
}

export interface ReconciledLumpSumRow extends RoyalLagoonLumpSumItem {
  dateKey: string;
  alreadyExists: boolean;
}

export interface MonthLedgerSummary {
  month: 9 | 10 | 11;
  nameAr: string;
  nameEn: string;
  sheetRev: number;
  sheetDailyExp: number;
  sheetLumpSumExp: number;
  sheetTotalExp: number;
  sheetOperatingNet: number;
  sheetFinalNet: number;
  appRevEgp: number;
  appDailyExpEgp: number;
  missingRevDays: number;
  missingRevAmount: number;
  missingExpDays: number;
  missingExpAmount: number;
  matchedDays: number;
  differentDays: number;
}

export function detectPreferredLedgerYear(
  orders: CafeOrder[],
  expenses: ExpenseItem[]
): number {
  const counts: Record<number, number> = { 2026: 0, 2025: 0, 2024: 0 };
  for (const o of orders) {
    const ms = getTsMs(o.createdAt);
    if (!ms) continue;
    const d = new Date(ms);
    const m = d.getMonth() + 1;
    const y = d.getFullYear();
    if ((m === 9 || m === 10 || m === 11) && y in counts) {
      counts[y] += 1;
    }
  }
  for (const ex of expenses) {
    const mMatch = /^(\d{4})-(09|10|11)-/.exec((ex.date || '').trim());
    if (mMatch) {
      const y = Number(mMatch[1]);
      if (y in counts) counts[y] += 1;
    }
  }
  if (counts[2026] > 0) return 2026;
  if (counts[2025] > 0) return 2025;
  if (counts[2024] > 0) return 2024;
  return 2026;
}

function classifyField(sheetVal: number, appVal: number): FieldCompareStatus {
  const s = Math.round(sheetVal * 100) / 100;
  const a = Math.round(appVal * 100) / 100;
  if (s === 0 && a === 0) return 'zero';
  if (Math.abs(s - a) < 0.5) return 'matched';
  if (s > 0 && a === 0) return 'missing';
  return 'different';
}

export function reconcileRoyalLagoonLedger(params: {
  year: number;
  orders: CafeOrder[];
  expenses: ExpenseItem[];
  custodyRecords: CustodyRecord[];
  settings: CafeSettings;
}): {
  rows: ReconciledDayRow[];
  lumpSums: ReconciledLumpSumRow[];
  months: MonthLedgerSummary[];
  totals: {
    sheetRev: number;
    sheetDailyExp: number;
    sheetLumpSumExp: number;
    sheetTotalExp: number;
    sheetOperatingNet: number;
    sheetFinalNet: number;
    appRevEgp: number;
    appExpEgp: number;
    missingRevDays: number;
    missingRevAmount: number;
    missingExpDays: number;
    missingExpAmount: number;
    matchedDays: number;
    differentDays: number;
  };
} {
  const { year, orders, expenses, custodyRecords, settings } = params;

  const appOrdersByDate: Record<string, { count: number; egp: number }> = {};
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const ms = getTsMs(o.createdAt);
    if (!ms) continue;
    const key = toLocalDateKey(ms);
    if (!appOrdersByDate[key]) appOrdersByDate[key] = { count: 0, egp: 0 };
    appOrdersByDate[key].count += 1;
    appOrdersByDate[key].egp += convertAmount(o.totalAmount, o.currency, 'EGP', settings);
  }

  const appExpensesByDate: Record<string, { count: number; egp: number; items: ExpenseItem[] }> = {};
  for (const ex of expenses) {
    const raw = (ex.date || '').trim();
    const key = /^\d{4}-\d{2}-\d{2}/.test(raw)
      ? raw.slice(0, 10)
      : (() => {
          const parsed = Date.parse(raw);
          return Number.isNaN(parsed) ? '' : toLocalDateKey(parsed);
        })();
    if (!key) continue;
    if (!appExpensesByDate[key]) appExpensesByDate[key] = { count: 0, egp: 0, items: [] };
    appExpensesByDate[key].count += 1;
    appExpensesByDate[key].egp += convertAmount(ex.amount, ex.currency, 'EGP', settings);
    appExpensesByDate[key].items.push(ex);
  }

  const rows: ReconciledDayRow[] = ROYAL_LAGOON_DAILY_LEDGER.map((r) => {
    const dateKey = `${year}-${pad2(r.month)}-${pad2(r.day)}`;
    const ord = appOrdersByDate[dateKey] || { count: 0, egp: 0 };
    const exp = appExpensesByDate[dateKey] || { count: 0, egp: 0, items: [] };
    const appRevEgp = Number(ord.egp.toFixed(2));
    const appExpEgp = Number(exp.egp.toFixed(2));
    return {
      ...r,
      dateKey,
      appRevEgp,
      appOrdersCount: ord.count,
      appExpEgp,
      appExpensesCount: exp.count,
      revStatus: classifyField(r.sheetRev, appRevEgp),
      expStatus: classifyField(r.sheetExp, appExpEgp),
      revDiffEgp: Number((r.sheetRev - appRevEgp).toFixed(2)),
      expDiffEgp: Number((r.sheetExp - appExpEgp).toFixed(2)),
    };
  });

  const lumpSums: ReconciledLumpSumRow[] = ROYAL_LAGOON_LUMP_SUMS.map((ls) => {
    const dateKey = `${year}-${pad2(ls.month)}-${pad2(ls.day)}`;
    const deterministicId = `ledger_${ls.kind}_${year}_${ls.key}`;
    let alreadyExists = false;
    if (ls.kind === 'expense') {
      alreadyExists = expenses.some(
        (ex) =>
          ex.id === deterministicId ||
          (ex.date?.slice(0, 10) === dateKey &&
            Math.abs(convertAmount(ex.amount, ex.currency, 'EGP', settings) - ls.amount) < 1)
      );
    } else {
      alreadyExists = custodyRecords.some(
        (cu) =>
          cu.id === deterministicId ||
          (cu.date?.slice(0, 10) === dateKey &&
            Math.abs(convertAmount(cu.amount, cu.currency, 'EGP', settings) - ls.amount) < 1)
      );
    }
    return {
      ...ls,
      dateKey,
      alreadyExists,
    };
  });

  const monthNames: Record<9 | 10 | 11, { ar: string; en: string; lumpSum: number }> = {
    9: { ar: 'سبتمبر (9)', en: 'September (9)', lumpSum: 32970 + 5000 },
    10: { ar: 'أكتوبر (10)', en: 'October (10)', lumpSum: 8000 },
    11: { ar: 'نوفمبر (11)', en: 'November (11)', lumpSum: 0 },
  };

  const months: MonthLedgerSummary[] = ([9, 10, 11] as const).map((m) => {
    const mRows = rows.filter((x) => x.month === m);
    const sheetRev = mRows.reduce((s, x) => s + x.sheetRev, 0);
    const sheetDailyExp = mRows.reduce((s, x) => s + x.sheetExp, 0);
    const sheetLumpSumExp = monthNames[m].lumpSum;
    const sheetTotalExp = sheetDailyExp + sheetLumpSumExp;
    const sheetOperatingNet = sheetRev - sheetDailyExp;
    const sheetFinalNet = sheetRev - sheetTotalExp;

    const appRevEgp = Number(mRows.reduce((s, x) => s + x.appRevEgp, 0).toFixed(2));
    const appDailyExpEgp = Number(mRows.reduce((s, x) => s + x.appExpEgp, 0).toFixed(2));

    const missingRev = mRows.filter((x) => x.revStatus === 'missing');
    const missingExp = mRows.filter((x) => x.expStatus === 'missing');

    return {
      month: m,
      nameAr: monthNames[m].ar,
      nameEn: monthNames[m].en,
      sheetRev,
      sheetDailyExp,
      sheetLumpSumExp,
      sheetTotalExp,
      sheetOperatingNet,
      sheetFinalNet,
      appRevEgp,
      appDailyExpEgp,
      missingRevDays: missingRev.length,
      missingRevAmount: missingRev.reduce((s, x) => s + x.sheetRev, 0),
      missingExpDays: missingExp.length,
      missingExpAmount: missingExp.reduce((s, x) => s + x.sheetExp, 0),
      matchedDays: mRows.filter(
        (x) =>
          (x.revStatus === 'matched' || x.revStatus === 'zero') &&
          (x.expStatus === 'matched' || x.expStatus === 'zero') &&
          (x.sheetRev > 0 || x.sheetExp > 0)
      ).length,
      differentDays: mRows.filter(
        (x) => x.revStatus === 'different' || x.expStatus === 'different'
      ).length,
    };
  });

  const totals = {
    sheetRev: months.reduce((s, m) => s + m.sheetRev, 0),
    sheetDailyExp: months.reduce((s, m) => s + m.sheetDailyExp, 0),
    sheetLumpSumExp: months.reduce((s, m) => s + m.sheetLumpSumExp, 0),
    sheetTotalExp: months.reduce((s, m) => s + m.sheetTotalExp, 0),
    sheetOperatingNet: months.reduce((s, m) => s + m.sheetOperatingNet, 0),
    sheetFinalNet: months.reduce((s, m) => s + m.sheetFinalNet, 0),
    appRevEgp: Number(months.reduce((s, m) => s + m.appRevEgp, 0).toFixed(2)),
    appExpEgp: Number(months.reduce((s, m) => s + m.appDailyExpEgp, 0).toFixed(2)),
    missingRevDays: months.reduce((s, m) => s + m.missingRevDays, 0),
    missingRevAmount: months.reduce((s, m) => s + m.missingRevAmount, 0),
    missingExpDays: months.reduce((s, m) => s + m.missingExpDays, 0),
    missingExpAmount: months.reduce((s, m) => s + m.missingExpAmount, 0),
    matchedDays: months.reduce((s, m) => s + m.matchedDays, 0),
    differentDays: months.reduce((s, m) => s + m.differentDays, 0),
  };

  return { rows, lumpSums, months, totals };
}

export function buildLedgerBatchPayloads(params: {
  year: number;
  rows: ReconciledDayRow[];
  lumpSums: ReconciledLumpSumRow[];
  selectedLumpSumKeys: Set<string>;
  includePositiveDiffDateKeys?: Set<string>;
  userEmail: string;
}): {
  ordersToCreate: CafeOrder[];
  expensesToCreate: ExpenseItem[];
  custodyToCreate: CustodyRecord[];
} {
  const {
    year,
    rows,
    lumpSums,
    selectedLumpSumKeys,
    includePositiveDiffDateKeys = new Set<string>(),
    userEmail,
  } = params;

  const actor = (userEmail || 'owner').slice(0, 120);
  const ordersToCreate: CafeOrder[] = [];
  const expensesToCreate: ExpenseItem[] = [];
  const custodyToCreate: CustodyRecord[] = [];

  for (const r of rows) {
    const compactDate = `${year}${pad2(r.month)}${pad2(r.day)}`;
    const localMiddayIso = new Date(year, r.month - 1, r.day, 14, 0, 0, 0).toISOString();

    // Revenue -> Past Order (only if missing, or if user explicitly opted to fill positive difference)
    let revAmountToAdd = 0;
    let isDiffFillRev = false;
    if (r.revStatus === 'missing' && r.sheetRev > 0) {
      revAmountToAdd = r.sheetRev;
    } else if (
      r.revStatus === 'different' &&
      r.revDiffEgp > 0 &&
      includePositiveDiffDateKeys.has(`rev:${r.dateKey}`)
    ) {
      revAmountToAdd = r.revDiffEgp;
      isDiffFillRev = true;
    }

    if (revAmountToAdd > 0) {
      const orderId = isDiffFillRev
        ? `ledger_rev_diff_${year}_${pad2(r.month)}_${pad2(r.day)}`
        : `ledger_rev_${year}_${pad2(r.month)}_${pad2(r.day)}`;
      const label = isDiffFillRev
        ? `استكمال إيراد يوم ${r.dateKey} (كشف رويال لاجون)`
        : `إجمالي مبيعات يوم ${r.dateKey} (كشف رويال لاجون)`;
      ordersToCreate.push({
        id: orderId,
        orderNumber: `RL-${compactDate.slice(2)}${isDiffFillRev ? 'D' : ''}`,
        tableNumber: 'رويال لاجون',
        customerAlias: 'كشف الحساب اليومي · أسامة أشرف',
        items: [
          {
            itemId: 'ledger_daily_sales',
            name: label,
            qty: 1,
            unitPrice: revAmountToAdd,
          },
        ],
        currency: 'EGP',
        subtotal: revAmountToAdd,
        taxAmount: 0,
        serviceAmount: 0,
        totalAmount: revAmountToAdd,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        paymentRef: `LEDGER-${compactDate}`,
        status: 'served',
        language: 'ar',
        notes: isDiffFillRev
          ? `فرق إضافي للمطابقة مع الكشف الورقي (${r.sheetRev} الكشف - ${r.appRevEgp} المسجل)`
          : `مطابق لكشف الحركة المالية اليومية (فرع رويال لاجون)`,
        createdAt: localMiddayIso,
        updatedAt: localMiddayIso,
      });
    }

    // Daily Operating Expense (only if missing, or if user explicitly opted to fill positive difference)
    let expAmountToAdd = 0;
    let isDiffFillExp = false;
    if (r.expStatus === 'missing' && r.sheetExp > 0) {
      expAmountToAdd = r.sheetExp;
    } else if (
      r.expStatus === 'different' &&
      r.expDiffEgp > 0 &&
      includePositiveDiffDateKeys.has(`exp:${r.dateKey}`)
    ) {
      expAmountToAdd = r.expDiffEgp;
      isDiffFillExp = true;
    }

    if (expAmountToAdd > 0) {
      const expId = isDiffFillExp
        ? `ledger_exp_diff_${year}_${pad2(r.month)}_${pad2(r.day)}`
        : `ledger_exp_${year}_${pad2(r.month)}_${pad2(r.day)}`;
      expensesToCreate.push({
        id: expId,
        title: isDiffFillExp
          ? `استكمال مصروفات يوم ${r.dateKey} (كشف رويال لاجون)`
          : `مصروفات تشغيلية يوم ${r.dateKey} (كشف رويال لاجون)`,
        category: 'other',
        amount: expAmountToAdd,
        currency: 'EGP',
        notes: isDiffFillExp
          ? `استكمال فرق مصروفات الكشف الورقي (${r.sheetExp} الكشف - ${r.appExpEgp} المسجل)`
          : 'مسجلة من كشف الحركة المالية اليومية لفرع رويال لاجون',
        date: r.dateKey,
        createdBy: actor,
      });
    }
  }

  for (const ls of lumpSums) {
    if (ls.alreadyExists || !selectedLumpSumKeys.has(ls.key)) continue;
    if (ls.kind === 'expense') {
      expensesToCreate.push({
        id: `ledger_expense_${year}_${ls.key}`,
        title: ls.titleAr,
        category: ls.category,
        amount: ls.amount,
        currency: 'EGP',
        notes: ls.notesAr,
        date: ls.dateKey,
        createdBy: actor,
      });
    } else {
      custodyToCreate.push({
        id: `ledger_custody_${year}_${ls.key}`,
        title: ls.titleAr,
        holderName: ls.holderName || 'أسامة أشرف',
        amount: ls.amount,
        spentAmount: 0,
        currency: 'EGP',
        status: 'active',
        date: ls.dateKey,
        notes: ls.notesAr,
        createdBy: actor,
      });
    }
  }

  return { ordersToCreate, expensesToCreate, custodyToCreate };
}
