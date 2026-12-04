import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../types/cafe';
import { TRANSLATIONS } from '../i18n/translations';

export const PWAInstallButton: React.FC<{ lang: Language }> = ({ lang }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = TRANSLATIONS[lang];

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#FCE588] to-[#D49B2A] px-3 py-1.5 text-xs font-bold text-[#05384C] hover:brightness-105 transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-full border border-[#D49B2A]/50 bg-[#084C66] px-3 py-1.5 text-xs font-bold text-[#F7D774] hover:bg-[#0B5D7C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.installApp}</span>
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-sky-100">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#06283D]">{t.installApp} (iPhone / iPad)</h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700"
                  aria-label={t.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#0B4F6C] py-2.5 text-sm font-medium text-white hover:bg-[#06283D] transition-colors"
              >
                {t.close}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{
  lang: Language;
  lanConnected?: boolean;
  networkMode?: 'hybrid' | 'lan' | 'cloud';
  pendingSyncCount?: number;
}> = ({ lang, lanConnected = false, networkMode = 'hybrid', pendingSyncCount = 0 }) => {
  const isOnline = useOnlineStatus();
  const t = TRANSLATIONS[lang];

  if (isOnline && networkMode !== 'lan' && pendingSyncCount === 0) return null;

  if (networkMode === 'lan' || (!isOnline && lanConnected)) {
    return (
      <div className="no-print fixed bottom-20 left-4 right-4 md:left-auto md:right-6 md:bottom-6 z-50 flex items-center gap-2 rounded-xl bg-[#0B4F6C] border border-sky-400/40 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
        <span>{t.lanConnectedBanner}</span>
        {pendingSyncCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#05384C] font-bold tabular-nums">
            +{pendingSyncCount}
          </span>
        )}
      </div>
    );
  }

  if (!isOnline) {
    return (
      <div className="no-print fixed bottom-20 left-4 right-4 md:left-auto md:right-6 md:bottom-6 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span>{t.offlineBanner}</span>
        {pendingSyncCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-white text-amber-800 font-bold tabular-nums">
            +{pendingSyncCount}
          </span>
        )}
      </div>
    );
  }

  return null;
};
