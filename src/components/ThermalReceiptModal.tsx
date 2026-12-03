import React, { useState } from 'react';
import { Bluetooth, Edit3, Printer, Usb, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { CafeOrder, CafeSettings, Language } from '../types/cafe';
import { formatMoney, getAllCurrencyEquivalents } from '../utils/currency';
import { TRANSLATIONS } from '../i18n/translations';
import { CoastalLogo } from './CoastalLogo';
import { printEscPosBluetooth, printEscPosUsbSerial } from '../utils/thermalEscPos';
import { getOrderTrackingBaseUrl } from '../utils/capacitorBridge';
import { buildThermalReceiptHtml, printHtmlDocument } from '../utils/reportPrintAndExport';

interface ThermalReceiptModalProps {
  order: CafeOrder | null;
  settings: CafeSettings;
  lang: Language;
  onClose: () => void;
  onEditInvoice?: (order: CafeOrder) => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  order,
  settings,
  lang,
  onClose,
  onEditInvoice,
}) => {
  const [escPosStatus, setEscPosStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [busyEscPos, setBusyEscPos] = useState(false);

  if (!order) return null;
  const t = TRANSLATIONS[lang];
  const equivalents = getAllCurrencyEquivalents(order.totalAmount, order.currency, settings);
  const trackingUrl = `${getOrderTrackingBaseUrl()}?track=${encodeURIComponent(order.id)}`;

  const handlePrint = async () => {
    document.documentElement.style.setProperty('--thermal-width', settings.thermalWidth);
    const html = buildThermalReceiptHtml(order, settings, lang);
    const res = await printHtmlDocument(html, `Receipt_${order.orderNumber}`, lang, 'receipt');
    setEscPosStatus({ ok: res.ok, message: res.message });
  };

  const handleBluetoothPrint = async () => {
    if (busyEscPos) return;
    setBusyEscPos(true);
    try {
      const res = await printEscPosBluetooth(order, settings);
      setEscPosStatus(res);
    } finally {
      setBusyEscPos(false);
    }
  };

  const handleUsbPrint = async () => {
    if (busyEscPos) return;
    setBusyEscPos(true);
    try {
      const res = await printEscPosUsbSerial(order, settings);
      setEscPosStatus(res);
    } finally {
      setBusyEscPos(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-white rounded-2xl border border-sky-100 shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col">
        <div className="no-print shrink-0 flex items-center justify-between px-5 py-4 border-b border-sky-100 bg-[#F4FAFC]">
          <div className="flex items-center gap-2.5">
            <Printer className="w-4 h-4 text-[#0B4F6C]" />
            <h3 className="text-sm font-semibold text-[#06283D]">
              {t.viewReceipt} · {settings.thermalWidth}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 transition-colors cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex-1 min-h-0 overflow-y-auto flex justify-center bg-slate-50">
          <div
            id="thermal-receipt-print-area"
            className="bg-white text-slate-900 border border-dashed border-slate-300 rounded-lg p-5 shadow-xs font-mono-tabular text-xs leading-relaxed"
            style={{ width: settings.thermalWidth === '58mm' ? '260px' : '320px' }}
          >
            <div className="flex flex-col items-center text-center border-b border-dashed border-slate-300 pb-3">
              <CoastalLogo palette={settings.logoPalette} logoUrl={settings.logoUrl} size={42} />
              <div className="mt-2 text-sm font-bold text-[#06283D]">{settings.cafeName}</div>
              <div className="text-[11px] text-slate-500">{settings.tagline}</div>
              <div className="mt-2 text-[11px] text-slate-700">
                #{order.orderNumber} · {t.roomLabel} {order.tableNumber}
              </div>
              <div className="text-[10px] text-slate-500">
                {order.customerAlias} · {order.paymentMethod.toUpperCase()} ({order.paymentStatus})
              </div>
              {Boolean(order.createdAt) && (
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {new Date(
                    typeof order.createdAt === 'object' && order.createdAt !== null && 'seconds' in (order.createdAt as { seconds?: number })
                      ? Number((order.createdAt as { seconds?: number }).seconds) * 1000
                      : String(order.createdAt)
                  ).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                </div>
              )}
            </div>

            <div className="py-3 border-b border-dashed border-slate-300 space-y-2">
              {order.items.map((item, idx) => (
                <div key={`${item.itemId}_${idx}`} className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="font-semibold text-slate-800">
                      {item.qty}x {item.name}
                    </div>
                    {item.notes && <div className="text-[10px] text-slate-500">{item.notes}</div>}
                  </div>
                  <div className="shrink-0 tabular-nums font-medium">
                    {formatMoney(item.unitPrice * item.qty, order.currency, lang)}
                  </div>
                </div>
              ))}
            </div>

            <div className="py-3 border-b border-dashed border-slate-300 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>{t.subtotal}</span>
                <span className="tabular-nums">{formatMoney(order.subtotal, order.currency, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  {t.tax} ({settings.taxPercent}%)
                </span>
                <span className="tabular-nums">{formatMoney(order.taxAmount, order.currency, lang)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  {t.serviceFee} ({settings.serviceFeePercent}%)
                </span>
                <span className="tabular-nums">{formatMoney(order.serviceAmount, order.currency, lang)}</span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-[#06283D]">
                <span>{t.total}</span>
                <span className="tabular-nums">{formatMoney(order.totalAmount, order.currency, lang)}</span>
              </div>
            </div>

            {/* Multi-Currency Breakdown */}
            <div className="py-2.5 border-b border-dashed border-slate-300 text-[11px]">
              <div className="font-semibold text-slate-700 mb-1">{t.multiCurrencyEquiv}</div>
              <div className="grid grid-cols-3 gap-1 text-center bg-sky-50/70 rounded p-1.5">
                <div>
                  <div className="text-[10px] text-slate-500">EGP</div>
                  <div className="font-semibold tabular-nums">{equivalents.EGP.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">EUR</div>
                  <div className="font-semibold tabular-nums">€{equivalents.EUR.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">USD</div>
                  <div className="font-semibold tabular-nums">${equivalents.USD.toFixed(2)}</div>
                </div>
              </div>
            </div>

            <div className="pt-3 flex flex-col items-center text-center gap-2">
              <QRCodeSVG value={trackingUrl} size={76} fgColor="#06283D" />
              <div className="text-[10px] text-slate-500">{order.paymentRef}</div>
              <div className="text-[10px] text-slate-600">{settings.receiptFooter}</div>
            </div>
          </div>
        </div>

        <div className="no-print p-4 border-t border-sky-100 bg-white space-y-2.5">
          {escPosStatus && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-medium ${
                escPosStatus.ok
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {escPosStatus.message}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#06283D] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>{t.printThermal}</span>
            </button>
            {onEditInvoice && (
              <button
                onClick={() => {
                  onClose();
                  onEditInvoice(order);
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-sky-200 bg-sky-50 text-[#0B4F6C] text-xs font-semibold flex items-center gap-1.5 hover:bg-sky-100 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t.editInvoice}</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-slate-700 text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {t.close}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyEscPos}
              onClick={handleBluetoothPrint}
              className="min-h-[40px] px-3 rounded-xl border border-sky-200 bg-[#F4FAFC] text-[#06283D] text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-sky-100 cursor-pointer"
            >
              <Bluetooth className="w-3.5 h-3.5 text-[#0284C7]" />
              <span className="truncate">{t.printBluetooth}</span>
            </button>
            <button
              type="button"
              disabled={busyEscPos}
              onClick={handleUsbPrint}
              className="min-h-[40px] px-3 rounded-xl border border-sky-200 bg-[#F4FAFC] text-[#06283D] text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-sky-100 cursor-pointer"
            >
              <Usb className="w-3.5 h-3.5 text-[#0284C7]" />
              <span className="truncate">{t.printUsb}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

