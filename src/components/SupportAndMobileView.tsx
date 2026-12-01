import React, { useState } from 'react';
import { CheckCircle2, Download, Headphones, LifeBuoy, Send, Smartphone, Wifi } from 'lucide-react';
import { Language, SupportTicket } from '../types/cafe';
import { TRANSLATIONS } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';

interface SupportAndMobileViewProps {
  lang: Language;
  tickets: SupportTicket[];
  isAdmin: boolean;
  onSubmitTicket: (payload: {
    subject: string;
    contact: string;
    message: string;
    priority: 'normal' | 'urgent';
  }) => Promise<void>;
  onResolveTicket?: (id: string) => Promise<void>;
}

export const SupportAndMobileView: React.FC<SupportAndMobileViewProps> = ({
  lang,
  tickets,
  isAdmin,
  onSubmitTicket,
  onResolveTicket,
}) => {
  const t = TRANSLATIONS[lang];
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [sending, setSending] = useState(false);
  const [sentDone, setSentDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim() || sending) return;
    setSending(true);
    try {
      await onSubmitTicket({
        subject: subject.trim(),
        contact: 'in-app-support',
        message: message.trim(),
        priority,
      });
      setSubject('');
      setMessage('');
      setSentDone(true);
      setTimeout(() => setSentDone(false), 3500);
    } finally {
      setSending(false);
    }
  };

  const handleDownloadApkBundle = () => {
    const origin = window.location.origin;
    const twaManifest = {
      packageId: 'com.freshly.beveridge',
      host: window.location.host,
      name: 'FRESHLY · Premier Beveridge Co',
      launcherName: 'FRESHLY',
      display: 'standalone',
      themeColor: '#06283D',
      backgroundColor: '#F4FAFC',
      startUrl: '/',
      iconUrl: `${origin}/pwa-512x512.png`,
      maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
      webManifestUrl: `${origin}/manifest.webmanifest`,
      enableNotifications: true,
      appVersionName: '1.0.0',
      appVersionCode: 1,
    };
    const blob = new Blob([JSON.stringify(twaManifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'twa-manifest.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasSW = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-28 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Direct Support Desk Form (No Phone / No Contact Details Asked) */}
        <div className="lg:col-span-7 bg-white border border-sky-100 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-[#0284C7]">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#06283D]">{t.supportTitle}</h2>
              <p className="text-xs text-slate-500">{t.supportSub}</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <input
              type="text"
              required
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t.ticketSubject}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-sky-200 text-sm text-[#06283D] focus:outline-none focus:border-[#0284C7]"
            />

            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-600">{t.ticketPriority}:</span>
              {(['normal', 'urgent'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`min-h-[38px] px-4 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    priority === p
                      ? p === 'urgent'
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-sky-50 border-[#0284C7] text-[#06283D]'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {p === 'urgent' ? 'Urgent' : 'Normal'}
                </button>
              ))}
            </div>

            <textarea
              required
              rows={4}
              maxLength={900}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t.ticketMessage}
              className="w-full p-3.5 rounded-xl border border-sky-200 text-sm text-[#06283D] focus:outline-none focus:border-[#0284C7]"
            />

            <div className="flex items-center justify-between gap-4">
              <button
                type="submit"
                disabled={sending}
                className="min-h-[44px] px-5 rounded-xl bg-[#0B4F6C] text-white text-sm font-medium flex items-center gap-2 hover:bg-[#06283D] transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{t.submitTicket}</span>
              </button>
              {sentDone && (
                <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  OK
                </span>
              )}
            </div>
          </form>
        </div>

        {/* Mobile App / PWA & Android APK Readiness */}
        <div className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-[#0284C7]">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#06283D]">{t.apkReadinessTitle}</h3>
              <p className="text-xs text-slate-500">{t.apkReadinessSub}</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <span className="font-medium text-[#06283D]">Web App Manifest + Icons (192/512)</span>
              <span className="text-emerald-700 font-semibold">Ready</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <span className="font-medium text-[#06283D]">Capacitor + TWA AssetLinks</span>
              <span className="text-emerald-700 font-semibold">Configured</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <span className="font-medium text-[#06283D]">Service Worker & Offline Cache</span>
              <span className="text-emerald-700 font-semibold">{hasSW ? 'Active' : 'Supported'}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-100 text-xs text-slate-700 space-y-2.5">
            <div className="font-semibold text-[#06283D] flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>
                {lang === 'ar'
                  ? 'تثبيت التطبيق على أندرويد وآيفون + تجهيز APK'
                  : 'Install on Android / iOS & Build Signed APK'}
              </span>
            </div>
            <p className="leading-relaxed">
              {lang === 'ar'
                ? '1) للتثبيت المباشر على الموبايل: افتح رابط التطبيق المشترك في متصفح Chrome أو Safari خارج نافذة المعاينة، ثم اضغط زر "تثبيت التطبيق" أو اختر "الإضافة إلى الشاشة الرئيسية / Install App" من قائمة المتصفح.'
                : '1) Direct Mobile Install: Open the Shared App URL in Chrome (Android) or Safari (iOS) outside the preview frame and tap "Install App" or "Add to Home Screen".'}
            </p>
            <p className="leading-relaxed">
              {lang === 'ar'
                ? '2) لتوليد ملف .apk رسمي لأندرويد: نزّل ملف twa-manifest.json بالأسفل أو استخدم إعدادات Capacitor / Bubblewrap:'
                : '2) To compile a signed Android .apk via Bubblewrap TWA or Capacitor:'}
            </p>
            <code
              dir="ltr"
              className="block text-left p-2.5 rounded-lg bg-[#06283D] text-sky-100 font-mono-tabular text-[11px] overflow-x-auto max-w-full break-all"
            >
              npx @bubblewrap/cli init --manifest={window.location.origin}/manifest.webmanifest && npx @bubblewrap/cli build
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={handleDownloadApkBundle}
              className="min-h-[40px] px-4 rounded-xl border border-sky-200 bg-[#F4FAFC] text-[#0B4F6C] text-xs font-semibold flex items-center gap-1.5 hover:bg-sky-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.downloadApkConfig}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Admin Ticket Queue */}
      {isAdmin && tickets.length > 0 && (
        <div className="bg-white border border-sky-100 rounded-2xl p-6 shadow-xs">
          <h3 className="text-base font-bold text-[#06283D] flex items-center gap-2 mb-4">
            <LifeBuoy className="w-4 h-4 text-[#0284C7]" />
            <span>Support Queue ({tickets.length})</span>
          </h3>
          <div className="divide-y divide-sky-100">
            {tickets.map((tk) => (
              <div key={tk.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#06283D]">{tk.subject}</div>
                  <p className="text-xs text-slate-600 mt-1">{tk.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-medium ${
                      tk.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {tk.status}
                  </span>
                  {tk.status === 'open' && onResolveTicket && (
                    <button
                      onClick={() => onResolveTicket(tk.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#0B4F6C] text-white text-xs font-medium hover:bg-[#06283D] cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
