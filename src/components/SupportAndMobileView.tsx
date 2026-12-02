import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Download, Headphones, LifeBuoy, Send, Smartphone, Wifi } from 'lucide-react';
import { Language, SupportTicket } from '../types/cafe';
import { TRANSLATIONS } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { getPublicAppOrigin } from '../utils/capacitorBridge';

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

const GITHUB_APK_WORKFLOW_YAML = `name: Build Updatable Android APK (FRESHLY)

on:
  workflow_dispatch:
    inputs:
      version_name:
        description: 'App Version Name (e.g. 1.0)'
        required: false
        default: '1.0'
  push:
    branches: [ main, master ]

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'
      - uses: actions/cache@v4
        with:
          path: ~/.android
          key: freshly-debug-keystore-v1
          restore-keys: |
            freshly-debug-keystore-
      - name: Build Web Bundle
        run: |
          npm install --legacy-peer-deps
          npm run build
          rm -rf dist/assets/aistudio
      - name: Setup Capacitor, Deep Link & Native Icons
        run: |
          npm install --no-save --legacy-peer-deps @capacitor/core@^7.6.0 @capacitor/cli@^7.6.0 @capacitor/android@^7.6.0 @capacitor/app@^7.0.0 @capacitor/browser@^7.0.0 @capacitor/status-bar@^7.0.0 @capacitor/assets@^4.0.0
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          mkdir -p assets
          cp public/pwa-512x512.png assets/icon-only.png
          cp public/pwa-maskable-512x512.png assets/icon-foreground.png
          cp public/pwa-512x512.png assets/splash.png
          cp public/pwa-512x512.png assets/splash-dark.png
          node -e "import('sharp').catch(()=>import('./node_modules/@capacitor/assets/node_modules/sharp/lib/index.js')).then(({default:s})=>s({create:{width:1024,height:1024,channels:4,background:'#042433'}}).png().toFile('assets/icon-background.png'))"
          npx capacitor-assets generate --android --iconBackgroundColor '#042433' --splashBackgroundColor '#06283D'
          npx cap sync android
          node --input-type=commonjs -e '
            const fs = require("fs");
            const manifestPath = "android/app/src/main/AndroidManifest.xml";
            let xml = fs.readFileSync(manifestPath, "utf8");
            if (!xml.includes("android:scheme=\\"freshly\\"")) {
              const intent = "\\n            <intent-filter>\\n                <action android:name=\\"android.intent.action.VIEW\\" />\\n                <category android:name=\\"android.intent.category.DEFAULT\\" />\\n                <category android:name=\\"android.intent.category.BROWSABLE\\" />\\n                <data android:scheme=\\"freshly\\" android:host=\\"auth\\" />\\n            </intent-filter>";
              xml = xml.replace("</activity>", intent + "\\n        </activity>");
              fs.writeFileSync(manifestPath, xml, "utf8");
            }
            const baseStylesPath = "android/app/src/main/res/values/styles.xml";
            if (fs.existsSync(baseStylesPath)) {
              const baseStyles = fs.readFileSync(baseStylesPath, "utf8");
              const patched = baseStyles.replace(
                /<\\/style>/g,
                "        <item name=\\"android:windowOptOutEdgeToEdgeEnforcement\\">true</item>\\n        <item name=\\"android:statusBarColor\\">#05384C</item>\\n        <item name=\\"android:navigationBarColor\\">#05384C</item>\\n    </style>"
              );
              const v35Dir = "android/app/src/main/res/values-v35";
              fs.mkdirSync(v35Dir, { recursive: true });
              fs.writeFileSync(v35Dir + "/styles.xml", patched, "utf8");
            }
          '
      - name: Configure Signing & Monotonic Version
        env:
          RUN_NUM: \${{ github.run_number }}
          VER_NAME: \${{ github.event.inputs.version_name || '1.0' }}
          KS_B64: \${{ secrets.FRESHLY_KEYSTORE_BASE64 }}
          KS_PASS: \${{ secrets.FRESHLY_KEYSTORE_PASSWORD }}
          KS_ALIAS: \${{ secrets.FRESHLY_KEY_ALIAS }}
          KEY_PASS: \${{ secrets.FRESHLY_KEY_PASSWORD }}
        run: |
          BUILD_GRADLE="android/app/build.gradle"
          VERSION_CODE=\$((RUN_NUM + 100))
          sed -i -E "s/(versionCode[[:space:]]*=?[[:space:]]*)[0-9]+/\\1\${VERSION_CODE}/" "\$BUILD_GRADLE"
          sed -i -E "s/(versionName[[:space:]]*=?[[:space:]]*)\"[^\"]+\"/\\1\"\${VER_NAME}.\${VERSION_CODE}\"/" "\$BUILD_GRADLE"
          if [ -n "\$KS_B64" ] && [ -n "\$KS_PASS" ]; then
            ALIAS_VAL="\${KS_ALIAS:-freshly}"
            KEY_PASS_VAL="\${KEY_PASS:-\$KS_PASS}"
            printf '%s' "\$KS_B64" | tr -d '[:space:]' | base64 -d > android/app/freshly-release.keystore
            keytool -list -keystore android/app/freshly-release.keystore -storepass "\$KS_PASS" -alias "\$ALIAS_VAL" > /dev/null
            cat <<EOF > android/keystore.properties
          storeFile=freshly-release.keystore
          storePassword=\${KS_PASS}
          keyAlias=\${ALIAS_VAL}
          keyPassword=\${KEY_PASS_VAL}
          EOF
            node --input-type=commonjs -e '
              const fs = require("fs");
              const gp = "android/app/build.gradle";
              let gradle = fs.readFileSync(gp, "utf8");
              if (!gradle.includes("keystore.properties")) {
                const header = "def keystorePropertiesFile = rootProject.file(\\"keystore.properties\\")\\ndef keystoreProperties = new Properties()\\nif (keystorePropertiesFile.exists()) {\\n    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))\\n}\\n\\n";
                gradle = gradle.replace(/\\bandroid\\s*\\{/, header + "android {");
                gradle = gradle.replace(/buildTypes\\s*\\{/, "signingConfigs {\\n        release {\\n            storeFile file(keystoreProperties[\\"storeFile\\"])\\n            storePassword keystoreProperties[\\"storePassword\\"]\\n            keyAlias keystoreProperties[\\"keyAlias\\"]\\n            keyPassword keystoreProperties[\\"keyPassword\\"]\\n        }\\n    }\\n    buildTypes {");
                gradle = gradle.replace(/(buildTypes\\s*\\{[\\s\\S]*?\\brelease\\s*\\{)/, "\$1\\n            signingConfig signingConfigs.release");
                fs.writeFileSync(gp, gradle, "utf8");
              }
            '
            echo "USE_RELEASE_SIGNING=true" >> "\$GITHUB_ENV"
            echo "✅ Release Keystore verified (alias: \${ALIAS_VAL}, versionCode: \${VERSION_CODE})" >> "\$GITHUB_STEP_SUMMARY"
          else
            echo "USE_RELEASE_SIGNING=false" >> "\$GITHUB_ENV"
            echo "⚠️ Using DEBUG keystore fallback because FRESHLY_KEYSTORE_BASE64 / FRESHLY_KEYSTORE_PASSWORD secrets are not set." >> "\$GITHUB_STEP_SUMMARY"
          fi
      - name: Build APK
        env:
          RUN_NUM: \${{ github.run_number }}
        run: |
          cd android
          chmod +x gradlew
          if [ "\$USE_RELEASE_SIGNING" = "true" ]; then
            ./gradlew assembleRelease --no-daemon
            APK_OUT="../FRESHLY-v\${RUN_NUM}-release-universal.apk"
            cp app/build/outputs/apk/release/app-release.apk "\$APK_OUT"
          else
            ./gradlew assembleDebug --no-daemon
            APK_OUT="../FRESHLY-v\${RUN_NUM}-debug-universal.apk"
            cp app/build/outputs/apk/debug/app-debug.apk "\$APK_OUT"
          fi
          keytool -printcert -jarfile "\$APK_OUT" | grep -E "Owner:|SHA256:" || true
      - uses: actions/upload-artifact@v4
        with:
          name: FRESHLY-Android-APK-v\${{ github.run_number }}
          path: FRESHLY-v*-universal.apk
      - name: Publish Release APK
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          RUN_NUM: \${{ github.run_number }}
        run: |
          VERSION_CODE=\$((RUN_NUM + 100))
          APK_FILE=\$(ls FRESHLY-v*-universal.apk | head -n 1)
          gh release create "v1.0.\${VERSION_CODE}" "\$APK_FILE" --target "\${{ github.sha }}" --title "FRESHLY v1.0.\${VERSION_CODE}" --latest || true
`;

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
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim() || sending) return;
    setSending(true);
    setSendError(null);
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
    } catch {
      setSendError(
        lang === 'ar'
          ? 'تعذر إرسال التذكرة حالياً. تحقق من الاتصال بالإنترنت وأعد المحاولة.'
          : 'Could not send ticket right now. Please check your connection and try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleDownloadApkBundle = () => {
    const apkConfig = {
      packageId: 'com.freshly.beveridge',
      appName: 'FRESHLY',
      fullBrandName: 'FRESHLY · Premier Beveridge Co',
      webDir: 'dist',
      bundledAllInOne: true,
      updatableInPlace: true,
      updateRequirement: 'Keep identical packageId (com.freshly.beveridge), same signing keystore, and increment versionCode on every build',
      workflowFile: '.github/workflows/build-android-apk.yml',
      icons: {
        icon512: '/pwa-512x512.png',
        maskable512: '/pwa-maskable-512x512.png',
        icon192: '/pwa-192x192.png',
        appleTouch: '/apple-touch-icon.png',
      },
      appVersionName: '1.0.0',
      appVersionCode: 1,
    };
    const blob = new Blob([JSON.stringify(apkConfig, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'freshly-apk-config.json';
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
                className="min-h-[44px] px-5 rounded-xl bg-[#0B4F6C] text-white text-sm font-medium flex items-center gap-2 hover:bg-[#06283D] transition-colors cursor-pointer disabled:opacity-60"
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
            {sendError && (
              <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {sendError}
              </p>
            )}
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
              <span className="font-medium text-[#06283D]">Package ID (Updatable APK)</span>
              <span className="font-mono-tabular text-[#0B4F6C] font-semibold">com.freshly.beveridge</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <span className="font-medium text-[#06283D]">Web App Manifest + Icons + Favicon</span>
              <span className="text-emerald-700 font-semibold">Ready</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <span className="font-medium text-[#06283D]">Capacitor + GitHub APK Action</span>
              <span className="text-emerald-700 font-semibold">Configured</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <span className="font-medium text-[#06283D]">Service Worker & Auto-Update</span>
              <span className="text-emerald-700 font-semibold">{hasSW ? 'Active' : 'Supported'}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-100 text-xs text-slate-700 space-y-2.5">
            <div className="font-semibold text-[#06283D] flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>
                {lang === 'ar'
                  ? 'تثبيت وتحديث تطبيق أندرويد (APK مستقل بالكامل)'
                  : 'Install & Update Standalone Android APK'}
              </span>
            </div>
            <p className="leading-relaxed">
              {lang === 'ar'
                ? '1) التثبيت الفوري على الموبايل (بدون انتظار): افتح التطبيق في متصفح Chrome على الهاتف واضغط زر "تثبيت التطبيق" أو اختر "إضافة إلى الشاشة الرئيسية" ليتثبت كتطبيق أندرويد يتحدث تلقائياً.'
                : '1) Instant Mobile Install: Open this app in Chrome on Android and tap "Install App" (or "Add to Home Screen") for an auto-updating native-like app.'}
            </p>
            <p className="leading-relaxed">
              {lang === 'ar'
                ? '2) ملف APK مجمّع في ملف واحد وقابل للتحديث: تم تجهيز المشروع بـ Capacitor + GitHub Actions (build-android-apk.yml) لتجميع كل ملفات الموقع والصور داخل ملف APK واحد بالهوية (com.freshly.beveridge) وبنفس التوقيع بحيث يثبّت التحديث الجديد فوق القديم دون فقدان البيانات.'
                : '2) All-in-One Updatable .apk: Configured with Capacitor + GitHub Actions (build-android-apk.yml) bundling all dist/ assets inside a single com.freshly.beveridge APK with preserved signing key and incrementing versionCode.'}
            </p>
            <p className="leading-relaxed text-amber-800 bg-amber-50/90 border border-amber-200 rounded-lg p-2.5">
              {lang === 'ar'
                ? 'ملاحظة مهمة حول PWABuilder: موقع PWABuilder لا يستطيع سحب روابط المعاينة المؤقتة (ais-pre-*.run.app) ويعطي خطأ 403/400 بسبب حماية الخادم، لذلك يُفضّل استخدام ملف الـ APK المجمّع عبر GitHub Actions أو التثبيت المباشر من Chrome (أو النشر على Firebase Hosting أولاً).'
                : 'Note about PWABuilder: AI Studio preview URLs (ais-pre-*.run.app) block automated external scrapers with 403/400 errors. Use the bundled Capacitor GitHub Actions APK or direct Chrome Install (or deploy to Firebase Hosting if using PWABuilder).'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <code
                dir="ltr"
                className="flex-1 text-left px-2.5 py-2 rounded-lg bg-[#06283D] text-sky-100 font-mono-tabular text-[11px] truncate"
              >
                {getPublicAppOrigin()}
              </code>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(getPublicAppOrigin());
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#0B4F6C] text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-[#06283D] cursor-pointer shrink-0"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'OK' : lang === 'ar' ? 'نسخ الرابط' : 'Copy URL'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard.writeText(GITHUB_APK_WORKFLOW_YAML);
                  setCopiedWorkflow(true);
                  setTimeout(() => setCopiedWorkflow(false), 2500);
                }
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
            >
              {copiedWorkflow ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copiedWorkflow
                  ? lang === 'ar'
                    ? 'تم نسخ كود GitHub Action!'
                    : 'Workflow YAML Copied!'
                  : lang === 'ar'
                  ? 'نسخ كود بناء APK على GitHub'
                  : 'Copy GitHub APK Workflow'}
              </span>
            </button>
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
