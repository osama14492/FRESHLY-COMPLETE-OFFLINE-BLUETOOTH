import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  PlusCircle,
  X,
} from 'lucide-react';
import {
  CafeOrder,
  CafeSettings,
  CustodyRecord,
  ExpenseItem,
  Language,
} from '../types/cafe';
import {
  buildLedgerBatchPayloads,
  detectPreferredLedgerYear,
  FieldCompareStatus,
  reconcileRoyalLagoonLedger,
} from '../data/royalLagoonLedger';
import { formatMoney } from '../utils/currency';

interface RoyalLagoonReconcileModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  orders: CafeOrder[];
  expenses: ExpenseItem[];
  custodyRecords: CustodyRecord[];
  settings: CafeSettings;
  userEmail: string;
  onBatchImportLedger: (payload: {
    ordersToCreate: CafeOrder[];
    expensesToCreate: ExpenseItem[];
    custodyToCreate: CustodyRecord[];
  }) => Promise<void>;
}

export const RoyalLagoonReconcileModal: React.FC<RoyalLagoonReconcileModalProps> = ({
  open,
  onClose,
  lang,
  orders,
  expenses,
  custodyRecords,
  settings,
  userEmail,
  onBatchImportLedger,
}) => {
  const isAr = lang === 'ar';
  const [year, setYear] = useState<number>(() =>
    detectPreferredLedgerYear(orders, expenses)
  );
  const [monthFilter, setMonthFilter] = useState<'all' | 9 | 10 | 11>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'missing' | 'different' | 'matched' | 'zero'
  >('all');
  const [selectedLumpSumKeys, setSelectedLumpSumKeys] = useState<Set<string>>(
    () => new Set(['sep_dues', 'sep_salary', 'oct_rent', 'nov_custody_open'])
  );
  const [includeDiffKeys, setIncludeDiffKeys] = useState<Set<string>>(() => new Set());
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const reconciliation = useMemo(
    () =>
      reconcileRoyalLagoonLedger({
        year,
        orders,
        expenses,
        custodyRecords,
        settings,
      }),
    [year, orders, expenses, custodyRecords, settings]
  );

  const visibleRows = useMemo(() => {
    return reconciliation.rows.filter((r) => {
      if (monthFilter !== 'all' && r.month !== monthFilter) return false;
      if (statusFilter === 'all') return true;
      if (statusFilter === 'missing') {
        return r.revStatus === 'missing' || r.expStatus === 'missing';
      }
      if (statusFilter === 'different') {
        return r.revStatus === 'different' || r.expStatus === 'different';
      }
      if (statusFilter === 'zero') {
        return r.revStatus === 'zero' && r.expStatus === 'zero';
      }
      return (
        (r.revStatus === 'matched' || r.revStatus === 'zero') &&
        (r.expStatus === 'matched' || r.expStatus === 'zero') &&
        (r.sheetRev > 0 || r.sheetExp > 0)
      );
    });
  }, [reconciliation.rows, monthFilter, statusFilter]);

  const batchPreview = useMemo(
    () =>
      buildLedgerBatchPayloads({
        year,
        rows: reconciliation.rows,
        lumpSums: reconciliation.lumpSums,
        selectedLumpSumKeys,
        includePositiveDiffDateKeys: includeDiffKeys,
        userEmail,
      }),
    [
      year,
      reconciliation.rows,
      reconciliation.lumpSums,
      selectedLumpSumKeys,
      includeDiffKeys,
      userEmail,
    ]
  );

  if (!open) return null;

  const toggleLumpSum = (key: string) => {
    setSelectedLumpSumKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleDiffKey = (diffKey: string) => {
    setIncludeDiffKeys((prev) => {
      const next = new Set(prev);
      if (next.has(diffKey)) next.delete(diffKey);
      else next.add(diffKey);
      return next;
    });
  };

  const renderFieldStatusBadge = (status: FieldCompareStatus, diff: number) => {
    if (status === 'zero') {
      return (
        <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">
          0
        </span>
      );
    }
    if (status === 'matched') {
      return (
        <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
          {isAr ? 'مطابق ✓' : 'Matched ✓'}
        </span>
      );
    }
    if (status === 'missing') {
      return (
        <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
          {isAr ? 'ناقص (سيُضاف)' : 'Missing (+)'}
        </span>
      );
    }
    return (
      <span className="inline-block px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
        {isAr
          ? `مختلف (${diff > 0 ? `+${diff}` : diff})`
          : `Diff (${diff > 0 ? `+${diff}` : diff})`}
      </span>
    );
  };

  const totalToInsert =
    batchPreview.ordersToCreate.length +
    batchPreview.expensesToCreate.length +
    batchPreview.custodyToCreate.length;

  const handleConfirmImport = async () => {
    if (importing || totalToInsert === 0) return;
    setImporting(true);
    setResultMsg(null);
    try {
      await onBatchImportLedger(batchPreview);
      setResultMsg(
        isAr
          ? `تمت المزامنة بنجاح: إضافة ${batchPreview.ordersToCreate.length} يوم مبيعات، ${batchPreview.expensesToCreate.length} بند مصروفات، ${batchPreview.custodyToCreate.length} عهدة — مع الحفاظ على جميع البيانات السابقة دون حذف أو تكرار.`
          : `Imported ${batchPreview.ordersToCreate.length} revenue day(s), ${batchPreview.expensesToCreate.length} expense(s), ${batchPreview.custodyToCreate.length} custody record(s) with existing data preserved.`
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#042433]/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-sky-200 rounded-3xl max-w-6xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#06283D] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardCheck className="w-5 h-5 text-[#F5D27A] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                {isAr
                  ? 'تحليل ومقارنة كشوف رويال لاجون (سبتمبر – أكتوبر – نوفمبر)'
                  : 'Royal Lagoon Ledger Analysis & Reconciliation (Sep – Nov)'}
              </h3>
              <p className="text-[11px] text-sky-200 truncate">
                {isAr
                  ? 'مقارنة تلقائية مع الأيام المسجلة بالتطبيق وإضافة الغير موجود فقط دون حذف أو تكرار'
                  : 'Compares against existing app records and adds missing days only without overwriting'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Monthly Executive Analysis Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {reconciliation.months.map((m) => (
              <div
                key={m.month}
                className="rounded-2xl border border-sky-100 bg-[#F4FAFC] p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#06283D] text-sm">
                    {isAr ? m.nameAr : m.nameEn}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-sky-200 text-[10px] font-bold text-[#0B4F6C]">
                    {m.missingRevDays + m.missingExpDays > 0
                      ? isAr
                        ? `ناقص: ${m.missingRevDays} إير / ${m.missingExpDays} مصر`
                        : `Miss: ${m.missingRevDays}R / ${m.missingExpDays}E`
                      : isAr
                        ? 'مكتمل بالتطبيق ✓'
                        : 'Synced ✓'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {isAr ? 'إيراد الكشف:' : 'Sheet Rev:'}
                  </span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatMoney(m.sheetRev, 'EGP', lang)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {isAr ? 'المسجل بالتطبيق:' : 'In App:'}
                  </span>
                  <span className="font-semibold text-[#0B4F6C] tabular-nums">
                    {formatMoney(m.appRevEgp, 'EGP', lang)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {isAr ? 'مصروفات يومية:' : 'Daily Exp:'}
                  </span>
                  <span className="font-bold text-rose-700 tabular-nums">
                    {formatMoney(m.sheetDailyExp, 'EGP', lang)}
                  </span>
                </div>
                {m.sheetLumpSumExp > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {isAr ? 'إيجار/رواتب مجمّعة:' : 'Rent/Salary:'}
                    </span>
                    <span className="font-bold text-rose-800 tabular-nums">
                      {formatMoney(m.sheetLumpSumExp, 'EGP', lang)}
                    </span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-sky-200 flex justify-between font-extrabold">
                  <span className="text-[#06283D]">
                    {isAr ? 'صافي الكشف:' : 'Sheet Net:'}
                  </span>
                  <span
                    className={`tabular-nums ${
                      m.sheetFinalNet >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {m.sheetFinalNet > 0 ? '+' : ''}
                    {formatMoney(m.sheetFinalNet, 'EGP', lang)}
                  </span>
                </div>
              </div>
            ))}

            {/* 3-Month Grand Total Card */}
            <div className="rounded-2xl border-2 border-[#0B4F6C] bg-white p-3.5 space-y-1.5 text-xs">
              <div className="font-extrabold text-[#06283D] text-sm">
                {isAr ? 'إجمالي 3 أشهر (9–11)' : '3-Month Grand Total'}
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {isAr ? 'إجمالي الإيرادات:' : 'Total Revenue:'}
                </span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  {formatMoney(reconciliation.totals.sheetRev, 'EGP', lang)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {isAr ? 'تشغيلية يومية:' : 'Daily Operating:'}
                </span>
                <span className="font-bold text-rose-700 tabular-nums">
                  {formatMoney(reconciliation.totals.sheetDailyExp, 'EGP', lang)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {isAr ? 'صافي التشغيل:' : 'Operating Net:'}
                </span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  +{formatMoney(reconciliation.totals.sheetOperatingNet, 'EGP', lang)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {isAr ? 'مجمّعة (إيجار/رواتب):' : 'Lump-Sum Rent:'}
                </span>
                <span className="font-bold text-rose-800 tabular-nums">
                  {formatMoney(reconciliation.totals.sheetLumpSumExp, 'EGP', lang)}
                </span>
              </div>
              <div className="pt-1.5 border-t border-sky-200 flex justify-between font-extrabold">
                <span className="text-[#06283D]">
                  {isAr ? 'الصافي بعد المجمّعة:' : 'Net After Rent:'}
                </span>
                <span
                  className={`tabular-nums ${
                    reconciliation.totals.sheetFinalNet >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {formatMoney(reconciliation.totals.sheetFinalNet, 'EGP', lang)}
                </span>
              </div>
            </div>
          </div>

          {/* Controls: Year + Month Filter + Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8FCFE] border border-sky-100 rounded-2xl p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 font-bold text-[#06283D]">
                <span>{isAr ? 'سنة الكشوف:' : 'Ledger Year:'}</span>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="min-h-[36px] px-2.5 rounded-xl border border-sky-200 bg-white font-mono-tabular font-bold"
                >
                  <option value={2026}>2026</option>
                  <option value={2025}>2025</option>
                  <option value={2024}>2024</option>
                </select>
              </label>

              {(['all', 9, 10, 11] as const).map((m) => (
                <button
                  key={String(m)}
                  type="button"
                  onClick={() => setMonthFilter(m)}
                  className={`min-h-[36px] px-3 rounded-xl font-bold cursor-pointer ${
                    monthFilter === m
                      ? 'bg-[#06283D] text-white'
                      : 'bg-white border border-sky-200 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  {m === 'all'
                    ? isAr
                      ? 'كل الأشهر (84 يوم)'
                      : 'All (84 days)'
                    : m === 9
                      ? isAr
                        ? 'سبتمبر (9/8–9/30)'
                        : 'Sep (9/8–9/30)'
                      : m === 10
                        ? isAr
                          ? 'أكتوبر (10/1–10/31)'
                          : 'Oct (10/1–10/31)'
                        : isAr
                          ? 'نوفمبر (11/1–11/30)'
                          : 'Nov (11/1–11/30)'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'missing', ar: 'الناقص فقط', en: 'Missing Only' },
                  { id: 'matched', ar: 'المطابق', en: 'Matched' },
                  { id: 'different', ar: 'المختلف', en: 'Different' },
                  { id: 'zero', ar: 'أيام الصفر (0)', en: 'Zero (0)' },
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setStatusFilter(flt.id)}
                  className={`min-h-[34px] px-2.5 rounded-lg font-semibold cursor-pointer ${
                    statusFilter === flt.id
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-white border border-sky-200 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  {isAr ? flt.ar : flt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Lump-sum margin items & custody selector */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {isAr
                    ? 'بنود الهامش المجمّعة والعهدة (إيجارات / رواتب / عهدة أسفل الكشوف):'
                    : 'Margin Lump-Sum Rent, Salaries & Custody Items:'}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {reconciliation.lumpSums.map((ls) => {
                const checked = !ls.alreadyExists && selectedLumpSumKeys.has(ls.key);
                return (
                  <label
                    key={ls.key}
                    className={`rounded-xl border p-2.5 flex items-start gap-2 text-xs cursor-pointer ${
                      ls.alreadyExists
                        ? 'bg-emerald-50 border-emerald-200 opacity-80'
                        : checked
                          ? 'bg-white border-[#0284C7]'
                          : 'bg-white/70 border-amber-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={ls.alreadyExists}
                      checked={ls.alreadyExists ? true : checked}
                      onChange={() => toggleLumpSum(ls.key)}
                      className="mt-0.5 w-4 h-4 accent-[#0B4F6C]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#06283D]">
                        {isAr ? ls.titleAr : ls.titleEn}
                      </div>
                      <div className="flex items-center justify-between mt-1 text-[11px]">
                        <span className="font-mono-tabular text-slate-500">
                          {ls.dateKey}
                        </span>
                        <span className="font-extrabold text-[#0B4F6C] tabular-nums">
                          {formatMoney(ls.amount, 'EGP', lang)}
                        </span>
                      </div>
                      {ls.alreadyExists && (
                        <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                          {isAr ? 'مسجل مسبقاً بالتطبيق ✓' : 'Already in App ✓'}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Day-by-Day Comparison Table */}
          <div className="border border-sky-100 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto max-h-[340px]">
              <table className="w-full text-start text-xs border-collapse">
                <thead className="bg-[#0B4F6C] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 text-start font-semibold">
                      {isAr ? 'التاريخ' : 'Date'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr ? 'إيراد الكشف' : 'Sheet Rev'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr ? 'بالتطبيق' : 'In App'}
                    </th>
                    <th className="py-2.5 px-3 text-center font-semibold">
                      {isAr ? 'حالة الإيراد' : 'Rev Status'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr ? 'مصروف الكشف' : 'Sheet Exp'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr ? 'بالتطبيق' : 'In App'}
                    </th>
                    <th className="py-2.5 px-3 text-center font-semibold">
                      {isAr ? 'حالة المصروف' : 'Exp Status'}
                    </th>
                    <th className="py-2.5 px-3 text-end font-semibold">
                      {isAr ? 'صافي الكشف' : 'Sheet Net'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {visibleRows.map((r) => {
                    const sheetNet = r.sheetRev - r.sheetExp;
                    const revDiffKey = `rev:${r.dateKey}`;
                    const expDiffKey = `exp:${r.dateKey}`;
                    return (
                      <tr
                        key={r.dateKey}
                        className="odd:bg-white even:bg-sky-50/75 hover:bg-sky-100/60"
                      >
                        <td className="py-2 px-3 font-mono-tabular font-bold text-[#06283D] whitespace-nowrap">
                          {r.dateKey}
                          {r.sheetCustody ? (
                            <span className="ms-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px]">
                              {isAr ? `عهدة ${r.sheetCustody}` : `Cust ${r.sheetCustody}`}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 px-3 text-end font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatMoney(r.sheetRev, 'EGP', lang)}
                        </td>
                        <td className="py-2 px-3 text-end tabular-nums text-[#0B4F6C] whitespace-nowrap">
                          {formatMoney(r.appRevEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2 px-3 text-center whitespace-nowrap">
                          <div className="flex flex-col items-center gap-1">
                            {renderFieldStatusBadge(r.revStatus, r.revDiffEgp)}
                            {r.revStatus === 'different' && r.revDiffEgp > 0 && (
                              <label className="inline-flex items-center gap-1 text-[10px] text-[#0B4F6C] font-semibold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={includeDiffKeys.has(revDiffKey)}
                                  onChange={() => toggleDiffKey(revDiffKey)}
                                  className="w-3.5 h-3.5 accent-[#0B4F6C]"
                                />
                                <span>
                                  {isAr
                                    ? `أضف الفرق (+${r.revDiffEgp})`
                                    : `Add diff (+${r.revDiffEgp})`}
                                </span>
                              </label>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-end font-bold tabular-nums text-rose-700 whitespace-nowrap">
                          {formatMoney(r.sheetExp, 'EGP', lang)}
                        </td>
                        <td className="py-2 px-3 text-end tabular-nums text-[#0B4F6C] whitespace-nowrap">
                          {formatMoney(r.appExpEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2 px-3 text-center whitespace-nowrap">
                          <div className="flex flex-col items-center gap-1">
                            {renderFieldStatusBadge(r.expStatus, r.expDiffEgp)}
                            {r.expStatus === 'different' && r.expDiffEgp > 0 && (
                              <label className="inline-flex items-center gap-1 text-[10px] text-rose-700 font-semibold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={includeDiffKeys.has(expDiffKey)}
                                  onChange={() => toggleDiffKey(expDiffKey)}
                                  className="w-3.5 h-3.5 accent-rose-600"
                                />
                                <span>
                                  {isAr
                                    ? `أضف الفرق (+${r.expDiffEgp})`
                                    : `Add diff (+${r.expDiffEgp})`}
                                </span>
                              </label>
                            )}
                          </div>
                        </td>
                        <td
                          className={`py-2 px-3 text-end font-bold tabular-nums whitespace-nowrap ${
                            sheetNet >= 0 ? 'text-[#0B4F6C]' : 'text-rose-700'
                          }`}
                        >
                          {sheetNet > 0 ? '+' : ''}
                          {formatMoney(sheetNet, 'EGP', lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {resultMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{resultMsg}</span>
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#F4FAFC] border-t border-sky-100 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>
              {isAr
                ? `سيتم إضافة: ${batchPreview.ordersToCreate.length} يوم مبيعات + ${batchPreview.expensesToCreate.length} مصروف + ${batchPreview.custodyToCreate.length} عهدة (الموجود مسبقاً محفوظ تماماً)`
                : `Ready to add: ${batchPreview.ordersToCreate.length} sales days + ${batchPreview.expensesToCreate.length} expenses + ${batchPreview.custodyToCreate.length} custody (existing data untouched)`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isAr ? 'إغلاق' : 'Close'}
            </button>
            <button
              type="button"
              disabled={importing || totalToInsert === 0}
              onClick={handleConfirmImport}
              className="min-h-[42px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold flex items-center gap-2 hover:bg-[#06283D] disabled:opacity-50 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-[#FCE588]" />
              <span>
                {importing
                  ? isAr
                    ? 'جاري تسجيل الناقص...'
                    : 'Importing Missing...'
                  : totalToInsert === 0
                    ? isAr
                      ? 'كل الأيام مطابقة ومسجلة بالفعل ✓'
                      : 'All Days Already Synced ✓'
                    : isAr
                      ? `تسجيل الغير موجود فقط (${totalToInsert})`
                      : `Add Missing Records Only (${totalToInsert})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
