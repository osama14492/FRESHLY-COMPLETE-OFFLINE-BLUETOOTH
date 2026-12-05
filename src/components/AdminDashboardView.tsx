import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  BellRing,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Coffee,
  Copy,
  DollarSign,
  Download,
  Edit3,
  ExternalLink,
  FileCheck,
  History,
  ImagePlus,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Package,
  Palette,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  UserPlus,
  Volume2,
  Wallet,
  Wifi,
  WifiOff,
  Server,
  X,
} from 'lucide-react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import {
  AppThemeId,
  AuditLog,
  CafeOrder,
  CafeSettings,
  CloudBackup,
  Currency,
  CustodyRecord,
  ExclusiveDeal,
  ExpenseItem,
  InventoryItem,
  Language,
  LogoPalette,
  MenuCategory,
  MenuItem,
  OrderAlertTone,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShiftReport,
  StaffInvite,
  StaffMember,
  StaffPermissionKey,
  StaffPermissions,
  StaffRole,
} from '../types/cafe';
import { TRANSLATIONS } from '../i18n/translations';
import { convertAmount, formatMoney, getAllCurrencyEquivalents } from '../utils/currency';
import { CoastalLogo, LOGO_PALETTES } from './CoastalLogo';
import { getCategoryName, getDealTitle, getItemName, resolveAssetUrl } from './LocalizedHelper';
import {
  ORDER_ALERT_TONES,
  playOrderAlertChime,
  previewOrderAlertTone,
  requestBackgroundNotificationPermission,
  setActiveOrderAlertTone,
  showBackgroundNotification,
} from '../utils/audioAndAlerts';
import { CATEGORY_THUMBNAILS, ORIGINAL_QR_IMAGE_PATH, ORIGINAL_QR_URL } from '../data/seedData';
import { PosCashierPanel } from './PosCashierPanel';
import {
  ALL_PERMISSION_KEYS,
  getDefaultPermissionsForRole,
  resolveEffectivePermissions,
} from '../utils/permissions';
import { APP_THEMES, getAppTheme, getThemeDisplayName } from '../constants/themes';
import {
  ensureNativeNotificationChannel,
  getCustomerMenuQrUrl,
  getPublicAppOrigin,
  isCapacitorNative,
  startNativeBackgroundMonitor,
} from '../utils/capacitorBridge';
import { preloadGoogleGsi } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';
import {
  SavedReportEntry,
  buildAnalyticsCsv,
  buildAnalyticsReportHtml,
  buildDailyReportBreakdown,
  buildReportTimestampedName,
  buildShiftZReportHtml,
  deleteSavedReportFromArchive,
  exportTextFile,
  loadSavedReports,
  printHtmlDocument,
  resolveAutoReportOrientation,
  saveReportToLocalArchive,
} from '../utils/reportPrintAndExport';
import { RoyalLagoonReconcileModal } from './RoyalLagoonReconcileModal';
import { fetchLanInfo, LanHubInfo, NetworkMode } from '../utils/lanSync';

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
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Setup Java 21
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Cache Android Debug Keystore Fallback
        id: debug_cache
        uses: actions/cache@v4
        with:
          path: ~/.android
          key: freshly-debug-keystore-v1
          restore-keys: |
            freshly-debug-keystore-

      - name: Install dependencies and build web bundle
        run: |
          npm install --legacy-peer-deps
          npm run build
          rm -rf dist/assets/aistudio

      - name: Initialize Capacitor Android project, Plugins, Deep Link & Native Icons
        run: |
          npm install --legacy-peer-deps @capacitor/core@^7.6.0 @capacitor/app@^7.0.0 @capacitor/browser@^7.0.0 @capacitor/status-bar@^7.0.0 @capacitor/local-notifications@^7.0.0 @capacitor/filesystem@^7.0.0 @capacitor/share@^7.0.0 @capawesome-team/capacitor-android-foreground-service@^7.0.0
          npm install --save-dev --legacy-peer-deps @capacitor/cli@^7.6.0 @capacitor/android@^7.6.0 @capacitor/assets@^4.0.0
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
            const path = require("path");
            const pluginsJsonPath = "android/app/src/main/assets/capacitor.plugins.json";
            if (!fs.existsSync(pluginsJsonPath)) {
              throw new Error("Missing capacitor.plugins.json after cap sync android");
            }
            const pluginsJson = fs.readFileSync(pluginsJsonPath, "utf8");
            for (const reqPlugin of [
              "@capacitor/app",
              "@capacitor/browser",
              "@capacitor/status-bar",
              "@capacitor/local-notifications",
              "@capacitor/filesystem",
              "@capacitor/share",
              "@capawesome-team/capacitor-android-foreground-service"
            ]) {
              if (!pluginsJson.includes(reqPlugin)) {
                throw new Error("Capacitor plugin missing from Android sync: " + reqPlugin + " -> " + pluginsJson);
              }
            }

            // Inject native Android PrintManager JavascriptInterface (window.FreshlyPrint.printHtml)
            const mainActivityPath = "android/app/src/main/java/com/freshly/beveridge/MainActivity.java";
            const mainActivityJava = [
              "package com.freshly.beveridge;",
              "",
              "import android.content.Context;",
              "import android.os.Bundle;",
              "import android.print.PrintAttributes;",
              "import android.print.PrintDocumentAdapter;",
              "import android.print.PrintManager;",
              "import android.webkit.JavascriptInterface;",
              "import android.webkit.WebView;",
              "import android.webkit.WebViewClient;",
              "import com.getcapacitor.BridgeActivity;",
              "",
              "public class MainActivity extends BridgeActivity {",
              "    private WebView activePrintWebView;",
              "",
              "    @Override",
              "    public void onCreate(Bundle savedInstanceState) {",
              "        super.onCreate(savedInstanceState);",
              "        if (getBridge() != null && getBridge().getWebView() != null) {",
              "            getBridge().getWebView().addJavascriptInterface(new FreshlyPrintBridge(), \\"FreshlyPrint\\");",
              "        }",
              "    }",
              "",
              "    private class FreshlyPrintBridge {",
              "        @JavascriptInterface",
              "        public boolean printHtml(final String htmlContent, final String jobName) {",
              "            runOnUiThread(new Runnable() {",
              "                @Override",
              "                public void run() {",
              "                    WebView printView = new WebView(MainActivity.this);",
              "                    printView.setWebViewClient(new WebViewClient() {",
              "                        @Override",
              "                        public void onPageFinished(WebView view, String url) {",
              "                            PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);",
              "                            if (printManager != null) {",
              "                                String safeJob = (jobName != null && !jobName.trim().isEmpty()) ? jobName : \\"FRESHLY_Report\\";",
              "                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJob);",
              "                                PrintAttributes.Builder attrBuilder = new PrintAttributes.Builder();",
              "                                if (htmlContent != null && htmlContent.contains(\\"A4 landscape\\")) {",
              "                                    attrBuilder.setMediaSize(PrintAttributes.MediaSize.ISO_A4.asLandscape());",
              "                                } else {",
              "                                    attrBuilder.setMediaSize(PrintAttributes.MediaSize.ISO_A4.asPortrait());",
              "                                }",
              "                                printManager.print(safeJob, adapter, attrBuilder.build());",
              "                            }",
              "                        }",
              "                    });",
              "                    activePrintWebView = printView;",
              "                    printView.loadDataWithBaseURL(\\"https://localhost/\\", htmlContent, \\"text/html\\", \\"UTF-8\\", null);",
              "                }",
              "            });",
              "            return true;",
              "        }",
              "    }",
              "}",
              ""
            ].join("\\n");
            fs.writeFileSync(mainActivityPath, mainActivityJava, "utf8");

            // Notification smallIcon in res/drawable (required by LocalNotifications & ForegroundService)
            const drawableDir = "android/app/src/main/res/drawable";
            fs.mkdirSync(drawableDir, { recursive: true });
            fs.copyFileSync("public/pwa-192x192.png", path.join(drawableDir, "ic_stat_freshly.png"));

            // Generate 5 native PCM WAV order alert ringtones in res/raw
            const rawDir = "android/app/src/main/res/raw";
            fs.mkdirSync(rawDir, { recursive: true });
            const sr = 22050;
            const tones = [
              { id: "maritime_bell", notes: [587.33, 783.99, 1046.5], step: 0.14, dur: 0.48, wave: "sine", amp: 0.42 },
              { id: "classic_ding", notes: [1174.66, 1567.98, 1174.66], step: 0.16, dur: 0.44, wave: "triangle", amp: 0.45 },
              { id: "chime_triple", notes: [523.25, 659.25, 783.99, 1046.5], step: 0.11, dur: 0.42, wave: "sine", amp: 0.40 },
              { id: "urgent_alarm", notes: [880, 1174.66, 880, 1174.66, 1318.51], step: 0.12, dur: 0.30, wave: "square", amp: 0.28 },
              { id: "soft_chime", notes: [440, 554.37, 659.25, 880], step: 0.15, dur: 0.50, wave: "sine", amp: 0.36 }
            ];
            for (const t of tones) {
              const totalSec = (t.notes.length - 1) * t.step + t.dur + 0.05;
              const numSamples = Math.ceil(totalSec * sr);
              const mix = new Float32Array(numSamples);
              t.notes.forEach((freq, idx) => {
                const startSample = Math.floor(idx * t.step * sr);
                const lenSamples = Math.floor(t.dur * sr);
                for (let n = 0; n < lenSamples && startSample + n < numSamples; n++) {
                  const tm = n / sr;
                  const env = Math.min(1, tm / 0.015) * Math.exp(-5.0 * (tm / t.dur));
                  const phase = 2 * Math.PI * freq * tm;
                  let osc = Math.sin(phase);
                  if (t.wave === "triangle") {
                    osc = (2 / Math.PI) * Math.asin(Math.sin(phase));
                  } else if (t.wave === "square") {
                    osc = Math.sin(phase) >= 0 ? 1 : -1;
                  }
                  mix[startSample + n] += osc * env * t.amp;
                }
              });
              const dataBytes = numSamples * 2;
              const buf = Buffer.alloc(44 + dataBytes);
              buf.write("RIFF", 0);
              buf.writeUInt32LE(36 + dataBytes, 4);
              buf.write("WAVE", 8);
              buf.write("fmt ", 12);
              buf.writeUInt32LE(16, 16);
              buf.writeUInt16LE(1, 20);
              buf.writeUInt16LE(1, 22);
              buf.writeUInt32LE(sr, 24);
              buf.writeUInt32LE(sr * 2, 28);
              buf.writeUInt16LE(2, 32);
              buf.writeUInt16LE(16, 34);
              buf.write("data", 36);
              buf.writeUInt32LE(dataBytes, 40);
              for (let i = 0; i < numSamples; i++) {
                const clamped = Math.max(-1, Math.min(1, mix[i]));
                buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
              }
              fs.writeFileSync(path.join(rawDir, t.id + ".wav"), buf);
            }

            const manifestPath = "android/app/src/main/AndroidManifest.xml";
            let xml = fs.readFileSync(manifestPath, "utf8");
            if (xml.includes("android:usesCleartextTraffic=\\"")) {
              xml = xml.replace(/android:usesCleartextTraffic="[^"]*"/, "android:usesCleartextTraffic=\\"true\\"");
            } else {
              xml = xml.replace("<application", "<application\\n            android:usesCleartextTraffic=\\"true\\"");
            }
            if (xml.includes("android:launchMode=\\"")) {
              xml = xml.replace(/android:launchMode="[^"]*"/, "android:launchMode=\\"singleTask\\"");
            } else {
              xml = xml.replace("<activity", "<activity\\n            android:launchMode=\\"singleTask\\"");
            }
            if (!xml.includes("android:scheme=\\"freshly\\"")) {
              const intent = "\\n            <intent-filter>\\n                <action android:name=\\"android.intent.action.VIEW\\" />\\n                <category android:name=\\"android.intent.category.DEFAULT\\" />\\n                <category android:name=\\"android.intent.category.BROWSABLE\\" />\\n                <data android:scheme=\\"freshly\\" android:host=\\"auth\\" />\\n            </intent-filter>";
              xml = xml.replace("</activity>", intent + "\\n        </activity>");
            }
            if (!xml.includes("io.capawesome.capacitorjs.plugins.foregroundservice.AndroidForegroundService")) {
              const fgServiceXml = "\\n        <receiver android:name=\\"io.capawesome.capacitorjs.plugins.foregroundservice.NotificationActionBroadcastReceiver\\" android:exported=\\"false\\" />\\n        <service android:name=\\"io.capawesome.capacitorjs.plugins.foregroundservice.AndroidForegroundService\\" android:exported=\\"false\\" android:foregroundServiceType=\\"dataSync\\" />";
              xml = xml.replace("</application>", fgServiceXml + "\\n    </application>");
            }
            const extraManifestEntries = [
              ["android.permission.ACCESS_NETWORK_STATE", "    <uses-permission android:name=\\"android.permission.ACCESS_NETWORK_STATE\\" />"],
              ["android.permission.ACCESS_WIFI_STATE", "    <uses-permission android:name=\\"android.permission.ACCESS_WIFI_STATE\\" />"],
              ["android.permission.POST_NOTIFICATIONS", "    <uses-permission android:name=\\"android.permission.POST_NOTIFICATIONS\\" />"],
              ["android.permission.VIBRATE", "    <uses-permission android:name=\\"android.permission.VIBRATE\\" />"],
              ["android.permission.WAKE_LOCK", "    <uses-permission android:name=\\"android.permission.WAKE_LOCK\\" />"],
              ["android.permission.FOREGROUND_SERVICE\\"", "    <uses-permission android:name=\\"android.permission.FOREGROUND_SERVICE\\" />"],
              ["android.permission.FOREGROUND_SERVICE_DATA_SYNC", "    <uses-permission android:name=\\"android.permission.FOREGROUND_SERVICE_DATA_SYNC\\" />"],
              ["android.permission.RECEIVE_BOOT_COMPLETED", "    <uses-permission android:name=\\"android.permission.RECEIVE_BOOT_COMPLETED\\" />"],
              ["android.permission.CAMERA", "    <uses-permission android:name=\\"android.permission.CAMERA\\" />"],
              ["android.permission.READ_MEDIA_IMAGES", "    <uses-permission android:name=\\"android.permission.READ_MEDIA_IMAGES\\" />"],
              ["android.permission.READ_EXTERNAL_STORAGE", "    <uses-permission android:name=\\"android.permission.READ_EXTERNAL_STORAGE\\" android:maxSdkVersion=\\"32\\" />"],
              ["android.permission.BLUETOOTH\\"", "    <uses-permission android:name=\\"android.permission.BLUETOOTH\\" android:maxSdkVersion=\\"30\\" />"],
              ["android.permission.BLUETOOTH_ADMIN", "    <uses-permission android:name=\\"android.permission.BLUETOOTH_ADMIN\\" android:maxSdkVersion=\\"30\\" />"],
              ["android.permission.BLUETOOTH_CONNECT", "    <uses-permission android:name=\\"android.permission.BLUETOOTH_CONNECT\\" />"],
              ["android.permission.BLUETOOTH_SCAN", "    <uses-permission android:name=\\"android.permission.BLUETOOTH_SCAN\\" android:usesPermissionFlags=\\"neverForLocation\\" />"],
              ["android.permission.ACCESS_FINE_LOCATION", "    <uses-permission android:name=\\"android.permission.ACCESS_FINE_LOCATION\\" android:maxSdkVersion=\\"30\\" />"],
              ["android.hardware.camera", "    <uses-feature android:name=\\"android.hardware.camera\\" android:required=\\"false\\" />"],
              ["android.hardware.bluetooth\\"", "    <uses-feature android:name=\\"android.hardware.bluetooth\\" android:required=\\"false\\" />"],
              ["android.hardware.bluetooth_le", "    <uses-feature android:name=\\"android.hardware.bluetooth_le\\" android:required=\\"false\\" />"],
              ["android.hardware.usb.host", "    <uses-feature android:name=\\"android.hardware.usb.host\\" android:required=\\"false\\" />"]
            ];
            const toInsert = extraManifestEntries
              .filter(([needle]) => !xml.includes(needle))
              .map(([, line]) => line)
              .join("\\n");
            if (toInsert) {
              xml = xml.replace("</manifest>", toInsert + "\\n</manifest>");
            }
            fs.writeFileSync(manifestPath, xml, "utf8");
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

      - name: Configure Signing Keystore and Monotonic versionCode
        env:
          RUN_NUM: \${{ github.run_number }}
          VER_NAME: \${{ github.event.inputs.version_name || '1.0' }}
          KS_B64: \${{ secrets.FRESHLY_KEYSTORE_BASE64 }}
          KS_PASS: \${{ secrets.FRESHLY_KEYSTORE_PASSWORD }}
          KS_ALIAS: \${{ secrets.FRESHLY_KEYSTORE_ALIAS }}
          KEY_PASS: \${{ secrets.FRESHLY_KEY_PASSWORD }}
        run: |
          BUILD_GRADLE="android/app/build.gradle"
          VERSION_CODE=\$((RUN_NUM + 1000000))
          sed -i -E "s/(versionCode[[:space:]]*=?[[:space:]]*)[0-9]+/\\1\${VERSION_CODE}/" "\$BUILD_GRADLE"
          sed -i -E "s/(versionName[[:space:]]*=?[[:space:]]*)\"[^\"]+\"/\\1\"\${VER_NAME}.\${RUN_NUM}\"/" "\$BUILD_GRADLE"

          if [ -n "\$KS_B64" ] && [ -n "\$KS_PASS" ]; then
            printf '%s' "\$KS_B64" | tr -d '[:space:]' | base64 -d > android/app/freshly-release.keystore
            if [ -n "\$KS_ALIAS" ]; then
              ALIAS_VAL="\$KS_ALIAS"
            else
              DETECTED_ALIAS=\$(keytool -list -keystore android/app/freshly-release.keystore -storepass "\$KS_PASS" 2>/dev/null | awk -F',' '/PrivateKeyEntry/{print \$1; exit}' | xargs || true)
              ALIAS_VAL="\${DETECTED_ALIAS:-freshly}"
            fi
            KEY_PASS_VAL="\${KEY_PASS:-\$KS_PASS}"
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
                gradle = gradle.replace(
                  /buildTypes\\s*\\{/,
                  "signingConfigs {\\n        release {\\n            storeFile file(keystoreProperties[\\"storeFile\\"])\\n            storePassword keystoreProperties[\\"storePassword\\"]\\n            keyAlias keystoreProperties[\\"keyAlias\\"]\\n            keyPassword keystoreProperties[\\"keyPassword\\"]\\n        }\\n    }\\n    buildTypes {"
                );
                gradle = gradle.replace(
                  /(buildTypes\\s*\\{[\\s\\S]*?\\brelease\\s*\\{)/,
                  "\$1\\n            signingConfig signingConfigs.release"
                );
                fs.writeFileSync(gp, gradle, "utf8");
              }
            '
            echo "USE_RELEASE_SIGNING=true" >> "\$GITHUB_ENV"
            echo "✅ Release Keystore verified (alias: \${ALIAS_VAL}, versionCode: \${VERSION_CODE})" >> "\$GITHUB_STEP_SUMMARY"
          else
            echo "USE_RELEASE_SIGNING=false" >> "\$GITHUB_ENV"
            echo "⚠️ Using DEBUG keystore fallback because FRESHLY_KEYSTORE_BASE64 / FRESHLY_KEYSTORE_PASSWORD secrets are not set." >> "\$GITHUB_STEP_SUMMARY"
          fi

      - name: Build Universal Installable APK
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
          unzip -t "\$APK_OUT" > /dev/null
          ls -lh "\$APK_OUT"
          CERT_INFO=\$(keytool -printcert -jarfile "\$APK_OUT" | grep -E "Owner:|SHA256:" || true)
          echo "\$CERT_INFO"
          echo "### APK Signing Info (v\${RUN_NUM})" >> "\$GITHUB_STEP_SUMMARY"
          echo "- Debug Keystore Cache Hit: \\\`\${{ steps.debug_cache.outputs.cache-hit }}\\\`" >> "\$GITHUB_STEP_SUMMARY"
          echo "- Release Signing Active: \\\`\${USE_RELEASE_SIGNING}\\\`" >> "\$GITHUB_STEP_SUMMARY"
          echo '\`\`\`' >> "\$GITHUB_STEP_SUMMARY"
          echo "\$CERT_INFO" >> "\$GITHUB_STEP_SUMMARY"
          echo '\`\`\`' >> "\$GITHUB_STEP_SUMMARY"

      - name: Upload Updatable APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: FRESHLY-Android-APK-v\${{ github.run_number }}
          path: FRESHLY-v*-universal.apk
          retention-days: 90

      - name: Publish Direct Download APK to GitHub Releases
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
          RUN_NUM: \${{ github.run_number }}
        run: |
          VERSION_CODE=\$((RUN_NUM + 1000000))
          APK_FILE=\$(ls FRESHLY-v*-universal.apk | head -n 1)
          if ! gh release create "v1.0.\${RUN_NUM}" "\$APK_FILE" \\
            --target "\${{ github.sha }}" \\
            --title "FRESHLY v1.0.\${RUN_NUM}" \\
            --notes "Direct APK download (no ZIP needed). versionCode=\${VERSION_CODE}, release_signed=\${USE_RELEASE_SIGNING}." \\
            --latest; then
            echo "⚠️ Release creation skipped (check Repo Settings -> Actions -> Workflow permissions -> Read and write)." >> "\$GITHUB_STEP_SUMMARY"
          fi
`;

type AdminTab =
  | 'pos'
  | 'orders'
  | 'expenses'
  | 'custody'
  | 'menu'
  | 'inventory'
  | 'analytics'
  | 'shifts'
  | 'qr'
  | 'deals'
  | 'backups'
  | 'settings'
  | 'staff_audit';

interface AdminDashboardViewProps {
  lang: Language;
  currency: Currency;
  onChangeLang: (l: Language) => void;
  onChangeCurrency: (c: Currency) => void;
  settings: CafeSettings;
  categories: MenuCategory[];
  items: MenuItem[];
  orders: CafeOrder[];
  inventory: InventoryItem[];
  deals: ExclusiveDeal[];
  backups: CloudBackup[];
  expenses: ExpenseItem[];
  custodyRecords: CustodyRecord[];
  pendingSyncCount: number;
  onSyncOfflineQueue: () => Promise<void>;
  isAdmin: boolean;
  isDemoMode: boolean;
  staffRole: StaffRole;
  staffPermissions?: StaffPermissions;
  userEmail: string | null;
  userUid: string | null;
  rememberedStaffEmail?: string | null;
  offlineStaffUnlocked?: boolean;
  onUnlockOfflineStaff?: () => void;
  networkMode?: NetworkMode;
  onChangeNetworkMode?: (mode: NetworkMode) => void;
  lanServerUrl?: string;
  onChangeLanServerUrl?: (url: string) => void;
  lanConnected?: boolean;
  lanHubInfo?: LanHubInfo | null;
  isBrowserOnline?: boolean;
  staffMembers: StaffMember[];
  staffInvites: StaffInvite[];
  shifts: ShiftReport[];
  auditLogs: AuditLog[];
  authError?: string | null;
  onSignIn: () => Promise<void>;
  onSignInAlternative?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnableDemo: () => void;
  onPreviewRoleChange?: (role: StaffRole) => void;
  onSeedCloud: () => Promise<void>;
  onUpdateOrderStatus: (order: CafeOrder, status: OrderStatus, paymentStatus?: CafeOrder['paymentStatus']) => Promise<void>;
  onUpdateOrderInvoice: (order: CafeOrder) => Promise<void>;
  onSavePosOrder: (payload: {
    items: CafeOrder['items'];
    tableNumber: string;
    customerAlias: string;
    currency: Currency;
    discountAmount: number;
    taxAmount: number;
    paymentMethod: PaymentMethod;
    notes: string;
  }) => Promise<CafeOrder | null>;
  onSavePastOrder: (order: CafeOrder, isNew: boolean) => Promise<void>;
  onDeleteOrder: (order: CafeOrder) => Promise<void>;
  onSaveExpense: (expense: ExpenseItem, isNew: boolean) => Promise<void>;
  onDeleteExpense: (expense: ExpenseItem) => Promise<void>;
  onSaveCustody: (custody: CustodyRecord, isNew: boolean) => Promise<void>;
  onDeleteCustody: (custody: CustodyRecord) => Promise<void>;
  onBatchImportLedger: (payload: {
    ordersToCreate: CafeOrder[];
    expensesToCreate: ExpenseItem[];
    custodyToCreate: CustodyRecord[];
  }) => Promise<void>;
  onSaveCategory: (category: MenuCategory) => Promise<void>;
  onSaveMenuItem: (item: MenuItem) => Promise<void>;
  onDeleteMenuItem: (id: string) => Promise<void>;
  onSaveInventoryItem: (inv: InventoryItem) => Promise<void>;
  onDeleteInventoryItem: (id: string) => Promise<void>;
  onSaveDeal: (deal: ExclusiveDeal) => Promise<void>;
  onCreateBackup: (label: string) => Promise<void>;
  onRestoreBackup: (backup: CloudBackup) => Promise<void>;
  onSaveSettings: (next: CafeSettings) => Promise<void>;
  onOpenShift: (openingCashEgp: number, notes: string) => Promise<void>;
  onCloseShift: (
    shift: ShiftReport,
    payload: {
      closingCashEgp: number;
      expectedCashEgp: number;
      varianceEgp: number;
      totalOrders: number;
      totalConvertedEgp: number;
      totalsByCurrency: Record<Currency, number>;
      totalsByPayment: Record<PaymentMethod, number>;
      notes: string;
    }
  ) => Promise<void>;
  onSaveStaffMember: (member: {
    uid: string;
    email: string;
    displayName?: string;
    role: StaffRole;
    permissions?: StaffPermissions;
    active?: boolean;
  }) => Promise<void>;
  onDeleteStaffMember: (uid: string) => Promise<void>;
  onSaveStaffInvite: (
    invite: Omit<StaffInvite, 'id' | 'createdAt' | 'createdBy'> & { id?: string }
  ) => Promise<void>;
  onDeleteStaffInvite: (id: string) => Promise<void>;
  onOpenReceipt: (order: CafeOrder) => void;
  onBackToMenu: () => void;
  onRefreshOrders?: () => Promise<void>;
  externalEditingOrder?: CafeOrder | null;
  onClearExternalEditingOrder?: () => void;
}

function getOrderTimestampMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val) {
      return Number((val as { seconds: number }).seconds) * 1000;
    }
  }
  const parsed = Date.parse(String(val));
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function getTodayDateString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDaysAgoDateString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const isTransparentSource =
          file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml';
        const maxLength = 320000;
        const dimensions = [720, 560, 420, 320];
        const qualities = [0.82, 0.7, 0.56, 0.44];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }

        let best = '';
        for (const maxDim of dimensions) {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          if (isTransparentSource) {
            const webpData = canvas.toDataURL('image/webp', 0.8);
            if (webpData.length <= maxLength && webpData.startsWith('data:image/webp')) {
              resolve(webpData);
              return;
            }
          }

          for (const q of qualities) {
            const dataUrl = canvas.toDataURL('image/jpeg', q);
            best = dataUrl;
            if (dataUrl.length <= maxLength) {
              resolve(dataUrl);
              return;
            }
          }
        }
        resolve(best);
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Read error'));
    reader.readAsDataURL(file);
  });
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  lang,
  currency,
  onChangeLang,
  onChangeCurrency,
  settings,
  categories,
  items,
  orders,
  inventory,
  deals,
  backups,
  expenses,
  custodyRecords,
  pendingSyncCount,
  onSyncOfflineQueue,
  isAdmin,
  isDemoMode,
  staffRole,
  staffPermissions,
  userEmail,
  userUid,
  rememberedStaffEmail = null,
  offlineStaffUnlocked = false,
  onUnlockOfflineStaff,
  networkMode = 'hybrid',
  onChangeNetworkMode,
  lanServerUrl = '',
  onChangeLanServerUrl,
  lanConnected = false,
  lanHubInfo = null,
  isBrowserOnline = true,
  staffMembers,
  staffInvites,
  shifts,
  auditLogs,
  authError,
  onSignIn,
  onSignInAlternative,
  onSignOut,
  onEnableDemo,
  onPreviewRoleChange,
  onSeedCloud,
  onUpdateOrderStatus,
  onUpdateOrderInvoice,
  onSavePosOrder,
  onSavePastOrder,
  onDeleteOrder,
  onSaveExpense,
  onDeleteExpense,
  onSaveCustody,
  onDeleteCustody,
  onBatchImportLedger,
  onSaveCategory,
  onSaveMenuItem,
  onDeleteMenuItem,
  onSaveInventoryItem,
  onDeleteInventoryItem,
  onSaveDeal,
  onCreateBackup,
  onRestoreBackup,
  onSaveSettings,
  onOpenShift,
  onCloseShift,
  onSaveStaffMember,
  onDeleteStaffMember,
  onSaveStaffInvite,
  onDeleteStaffInvite,
  onOpenReceipt,
  onBackToMenu,
  onRefreshOrders,
  externalEditingOrder,
  onClearExternalEditingOrder,
}) => {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<AdminTab>(staffRole === 'barista' ? 'orders' : 'pos');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [seeding, setSeeding] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [refreshingOrders, setRefreshingOrders] = useState(false);

  // Menu Editor Modal + Category Photos + Quick Price Modal + Filters
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editingCategory, setEditingCategory] = useState<MenuCategory | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryStudioOpen, setCategoryStudioOpen] = useState(true);
  const [quickPriceItem, setQuickPriceItem] = useState<MenuItem | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuCatFilter, setMenuCatFilter] = useState<string>('all');

  // Invoice & Past Sale Editor Modal
  const [editingOrder, setEditingOrder] = useState<CafeOrder | null>(null);
  const [isNewPastOrder, setIsNewPastOrder] = useState(false);
  const [orderDateInput, setOrderDateInput] = useState<string>('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [addLineItemId, setAddLineItemId] = useState<string>('');

  // Operating Expenses State
  const [expenseCatFilter, setExpenseCatFilter] = useState<'all' | ExpenseItem['category']>('all');
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [isNewExpense, setIsNewExpense] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);

  // Cash Custody & Past Custody State
  const [custodyFilter, setCustodyFilter] = useState<'all' | 'active' | 'settled'>('all');
  const [editingCustody, setEditingCustody] = useState<CustodyRecord | null>(null);
  const [isNewCustody, setIsNewCustody] = useState(false);
  const [savingCustody, setSavingCustody] = useState(false);
  const [reconcileModalOpen, setReconcileModalOpen] = useState(false);

  // Inventory Edit Modal
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [savingInv, setSavingInv] = useState(false);

  // Reports & Analytics Controls
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  const [customFrom, setCustomFrom] = useState<string>(() => getDaysAgoDateString(6));
  const [customTo, setCustomTo] = useState<string>(() => getTodayDateString());
  const [reportCurrencyMode, setReportCurrencyMode] = useState<'original' | 'egp'>('original');
  const [reportSavedToast, setReportSavedToast] = useState(false);
  const [savedReports, setSavedReports] = useState<SavedReportEntry[]>(() => loadSavedReports());
  const [reportActionStatus, setReportActionStatus] = useState<{
    ok: boolean;
    title: string;
    detail: string;
  } | null>(null);
  const [busyReportAction, setBusyReportAction] = useState(false);

  // Shift Z-Report State
  const [openingCashInput, setOpeningCashInput] = useState<number>(1000);
  const [openShiftNotes, setOpenShiftNotes] = useState<string>('');
  const [closingCashInput, setClosingCashInput] = useState<number>(0);
  const [closeShiftNotes, setCloseShiftNotes] = useState<string>('');
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [busyShift, setBusyShift] = useState(false);

  // Staff Accounts, Permissions & Audit Trail State
  const [staffUidInput, setStaffUidInput] = useState('');
  const [staffNameInput, setStaffNameInput] = useState('');
  const [staffEmailInput, setStaffEmailInput] = useState('');
  const [staffRoleInput, setStaffRoleInput] = useState<StaffRole>('cashier');
  const [staffPermsInput, setStaffPermsInput] = useState<StaffPermissions>(() =>
    getDefaultPermissionsForRole('cashier')
  );
  const [staffActiveInput, setStaffActiveInput] = useState<boolean>(true);
  const [editingInviteId, setEditingInviteId] = useState<string | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  // Inventory Modal
  const [newInvNameAr, setNewInvNameAr] = useState('');
  const [newInvNameEn, setNewInvNameEn] = useState('');
  const [newInvSku, setNewInvSku] = useState('');
  const [newInvQty, setNewInvQty] = useState(30);
  const [newInvMin, setNewInvMin] = useState(10);
  const [newInvCostUsd, setNewInvCostUsd] = useState(1.2);

  // Unified QR Studio Ref
  const qrCanvasWrapperRef = useRef<HTMLDivElement | null>(null);

  // Deals
  const [dealTitleAr, setDealTitleAr] = useState('');
  const [dealTitleEn, setDealTitleEn] = useState('');
  const [dealCode, setDealCode] = useState('SEA20');
  const [dealDiscount, setDealDiscount] = useState(20);
  const [dealValidDate, setDealValidDate] = useState(() => getTodayDateString());
  const [dealMsgAr, setDealMsgAr] = useState('');
  const [dealMsgEn, setDealMsgEn] = useState('');
  const [editingDeal, setEditingDeal] = useState<ExclusiveDeal | null>(null);
  const [savingDeal, setSavingDeal] = useState(false);

  // Backups
  const [backupLabel, setBackupLabel] = useState('');
  const [busyBackup, setBusyBackup] = useState(false);

  // Settings & Exchange Rates Draft
  const [settingsDraft, setSettingsDraft] = useState<CafeSettings>(settings);
  const [fxUsdToEgp, setFxUsdToEgp] = useState<number>(settings.rateEgpPerUsd || 50);
  const [fxEurToEgp, setFxEurToEgp] = useState<number>(
    Number(((settings.rateEgpPerUsd || 50) / (settings.rateEurPerUsd || 0.925926)).toFixed(2))
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);
  const [notifTestResult, setNotifTestResult] = useState<string | null>(null);
  const [bridgeTargetUrl, setBridgeTargetUrl] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
      const seg = window.location.pathname.split('/').filter(Boolean)[0];
      if (seg && seg !== 'FRESHLY-MENU-') {
        return `https://${window.location.hostname}/${seg}/`;
      }
    }
    return 'https://osama14492.github.io/Freshly-App-AI-Studio-/';
  });
  const [copiedBridgeHtml, setCopiedBridgeHtml] = useState(false);
  const [lanUrlInput, setLanUrlInput] = useState<string>(lanServerUrl || '');
  const [testingLan, setTestingLan] = useState<boolean>(false);
  const [lanTestStatus, setLanTestStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [copiedLanUrl, setCopiedLanUrl] = useState<string | null>(null);
  const [qrNetworkTarget, setQrNetworkTarget] = useState<'public' | 'lan'>('public');
  const activeTheme = useMemo(() => getAppTheme(settingsDraft.appTheme || settings.appTheme), [settingsDraft.appTheme, settings.appTheme]);

  const handleDownloadApkBundle = () => {
    const apkConfig = {
      packageId: 'com.freshly.beveridge',
      appName: 'FRESHLY',
      fullBrandName: 'FRESHLY · Premier Beveridge Co',
      webDir: 'dist',
      bundledAllInOne: true,
      updatableInPlace: true,
      updateRequirement:
        'Keep identical packageId (com.freshly.beveridge), same signing keystore, and increment versionCode on every build',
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

  const currentStaffRecord = useMemo(
    () =>
      staffMembers.find(
        (m) =>
          (userUid && m.id === userUid) ||
          (userEmail && m.email.toLowerCase() === userEmail.toLowerCase())
      ) || null,
    [staffMembers, userUid, userEmail]
  );

  const effectivePerms = useMemo(() => {
    if (isDemoMode && !isAdmin) return getDefaultPermissionsForRole(staffRole);
    if (userEmail?.toLowerCase() === 'okamel441@gmail.com') {
      return getDefaultPermissionsForRole('owner');
    }
    return resolveEffectivePermissions(staffRole, staffPermissions || currentStaffRecord?.permissions);
  }, [isDemoMode, isAdmin, userEmail, staffRole, staffPermissions, currentStaffRecord]);

  const canManageCatalog = effectivePerms.menu || effectivePerms.settings || effectivePerms.staff;
  const canEditInvoices = effectivePerms.pos || effectivePerms.orders || effectivePerms.expenses;
  const canManageCustody = effectivePerms.custody;
  const canManageStaff = effectivePerms.staff;
  const canSeedCloud = isAdmin && (staffRole === 'owner' || effectivePerms.settings);

  React.useEffect(() => {
    setLanUrlInput(lanServerUrl || '');
  }, [lanServerUrl]);

  React.useEffect(() => {
    setSettingsDraft(settings);
    setFxUsdToEgp(settings.rateEgpPerUsd || 50);
    setFxEurToEgp(
      Number(((settings.rateEgpPerUsd || 50) / (settings.rateEurPerUsd || 0.925926)).toFixed(2))
    );
  }, [settings]);

  React.useEffect(() => {
    if (externalEditingOrder && canEditInvoices) {
      setActiveTab('orders');
      setIsNewPastOrder(false);
      const ms = getOrderTimestampMs(externalEditingOrder.createdAt);
      const localDt = new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setOrderDateInput(localDt);
      setEditingOrder({
        ...externalEditingOrder,
        items: externalEditingOrder.items.map((it) => ({ ...it })),
      });
      onClearExternalEditingOrder?.();
    }
  }, [externalEditingOrder, canEditInvoices, onClearExternalEditingOrder]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending'),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const reportBounds = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();

    if (reportPeriod === 'daily') {
      return { startMs: startOfToday, endMs: endOfToday, label: t.reportDaily };
    }
    if (reportPeriod === 'weekly') {
      const startWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0).getTime();
      return { startMs: startWeek, endMs: endOfToday, label: t.reportWeekly };
    }
    if (reportPeriod === 'monthly') {
      const startMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
      return { startMs: startMonth, endMs: endOfToday, label: t.reportMonthly };
    }
    const fromDate = customFrom ? new Date(`${customFrom}T00:00:00`).getTime() : startOfToday;
    const toDate = customTo ? new Date(`${customTo}T23:59:59.999`).getTime() : endOfToday;
    return {
      startMs: Math.min(fromDate, toDate),
      endMs: Math.max(fromDate, toDate),
      label: `${t.reportCustom}: ${customFrom} → ${customTo}`,
    };
  }, [reportPeriod, customFrom, customTo, t.reportDaily, t.reportWeekly, t.reportMonthly, t.reportCustom]);

  const reportOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      const ms = getOrderTimestampMs(o.createdAt);
      return ms >= reportBounds.startMs && ms <= reportBounds.endMs;
    });
  }, [orders, reportBounds]);

  const reportExpenses = useMemo(() => {
    return expenses.filter((ex) => {
      const ms = Date.parse(`${ex.date}T12:00:00`);
      if (Number.isNaN(ms)) return true;
      return ms >= reportBounds.startMs && ms <= reportBounds.endMs;
    });
  }, [expenses, reportBounds]);

  const reportTargetCurrency: Currency = reportCurrencyMode === 'egp' ? 'EGP' : currency;

  const analytics = useMemo(() => {
    const perCurrencyTotals: Record<Currency, number> = { EGP: 0, EUR: 0, USD: 0 };
    const perCurrencyCounts: Record<Currency, number> = { EGP: 0, EUR: 0, USD: 0 };
    const treasuryByPaymentEgp: Record<PaymentMethod, number> = {
      cash: 0,
      card: 0,
      apple_pay: 0,
      instapay: 0,
    };
    const totalRevenueInTarget = reportOrders.reduce((sum, o) => {
      perCurrencyTotals[o.currency] = (perCurrencyTotals[o.currency] || 0) + o.totalAmount;
      perCurrencyCounts[o.currency] = (perCurrencyCounts[o.currency] || 0) + 1;
      const egpVal = convertAmount(o.totalAmount, o.currency, 'EGP', settings);
      treasuryByPaymentEgp[o.paymentMethod] = (treasuryByPaymentEgp[o.paymentMethod] || 0) + egpVal;
      return sum + convertAmount(o.totalAmount, o.currency, reportTargetCurrency, settings);
    }, 0);
    const totalRevenueAllEgp = reportOrders.reduce(
      (sum, o) => sum + convertAmount(o.totalAmount, o.currency, 'EGP', settings),
      0
    );

    const totalExpensesInTarget = reportExpenses.reduce(
      (sum, ex) => sum + convertAmount(ex.amount, ex.currency, reportTargetCurrency, settings),
      0
    );
    const totalExpensesAllEgp = reportExpenses.reduce(
      (sum, ex) => sum + convertAmount(ex.amount, ex.currency, 'EGP', settings),
      0
    );
    const netProfitInTarget = Number((totalRevenueInTarget - totalExpensesInTarget).toFixed(2));
    const netProfitAllEgp = Number((totalRevenueAllEgp - totalExpensesAllEgp).toFixed(2));

    const avgOrder = reportOrders.length > 0 ? totalRevenueInTarget / reportOrders.length : 0;
    const lowStock = inventory.filter((i) => i.quantity <= i.minThreshold);

    const itemCounts: Record<string, { name: string; qty: number; rev: number }> = {};
    const paymentBreakdown: Record<string, number> = { card: 0, apple_pay: 0, instapay: 0, cash: 0 };
    for (const o of reportOrders) {
      paymentBreakdown[o.paymentMethod] = (paymentBreakdown[o.paymentMethod] || 0) + 1;
      for (const it of o.items) {
        if (!itemCounts[it.itemId]) {
          itemCounts[it.itemId] = { name: it.name, qty: 0, rev: 0 };
        }
        itemCounts[it.itemId].qty += it.qty;
        itemCounts[it.itemId].rev += convertAmount(
          it.unitPrice * it.qty,
          o.currency,
          reportTargetCurrency,
          settings
        );
      }
    }
    const topItems = Object.values(itemCounts)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);

    return {
      totalRevenueInActiveCurrency: totalRevenueInTarget,
      totalRevenueAllEgp,
      totalExpensesInTarget,
      totalExpensesAllEgp,
      netProfitInTarget,
      netProfitAllEgp,
      treasuryByPaymentEgp,
      perCurrencyTotals,
      perCurrencyCounts,
      ordersCount: reportOrders.length,
      avgOrder,
      lowStockCount: lowStock.length,
      lowStockItems: lowStock,
      topItems,
      paymentBreakdown,
    };
  }, [reportOrders, reportExpenses, inventory, reportTargetCurrency, settings]);

  const dailyReportRows = useMemo(
    () =>
      buildDailyReportBreakdown({
        startMs: reportBounds.startMs,
        endMs: reportBounds.endMs,
        orders: reportOrders,
        expenses: reportExpenses,
        settings,
        targetCurrency: reportTargetCurrency,
        lang,
      }),
    [reportBounds.startMs, reportBounds.endMs, reportOrders, reportExpenses, settings, reportTargetCurrency, lang]
  );

  const autoOrientationInfo = useMemo(() => {
    const maxRowTextLength = reportOrders.reduce((maxLen, o) => {
      const itemsText = o.items.map((it) => `${it.qty}x ${it.name}`).join(', ');
      return Math.max(maxLen, itemsText.length + (o.customerAlias?.length || 0));
    }, 0);
    return resolveAutoReportOrientation({
      ordersCount: reportOrders.length,
      expensesCount: reportExpenses.length,
      custodyCount: custodyRecords.length,
      shiftsCount: shifts.length,
      lowStockCount: analytics.lowStockCount,
      dailyDaysCount: dailyReportRows.length,
      maxRowTextLength,
    });
  }, [
    reportOrders,
    reportExpenses.length,
    custodyRecords.length,
    shifts.length,
    analytics.lowStockCount,
    dailyReportRows.length,
  ]);

  const openShift = useMemo(() => shifts.find((s) => s.status === 'open') || null, [shifts]);

  const liveShiftMetrics = useMemo(() => {
    const emptyCurr: Record<Currency, number> = { EGP: 0, EUR: 0, USD: 0 };
    const emptyPay: Record<PaymentMethod, number> = { card: 0, apple_pay: 0, instapay: 0, cash: 0 };
    if (!openShift) {
      return {
        shiftOrders: [] as CafeOrder[],
        totalsByCurrency: emptyCurr,
        totalsByPayment: emptyPay,
        totalConvertedEgp: 0,
        cashSalesEgp: 0,
        expectedCashEgp: 0,
      };
    }
    const openedMs = getOrderTimestampMs(openShift.openedAt);
    const shiftOrders = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      return getOrderTimestampMs(o.createdAt) >= openedMs;
    });
    const totalsByCurrency: Record<Currency, number> = { EGP: 0, EUR: 0, USD: 0 };
    const totalsByPayment: Record<PaymentMethod, number> = { card: 0, apple_pay: 0, instapay: 0, cash: 0 };
    let totalConvertedEgp = 0;
    let cashSalesEgp = 0;
    for (const o of shiftOrders) {
      totalsByCurrency[o.currency] = Number(((totalsByCurrency[o.currency] || 0) + o.totalAmount).toFixed(2));
      const egpVal = convertAmount(o.totalAmount, o.currency, 'EGP', settings);
      totalConvertedEgp += egpVal;
      totalsByPayment[o.paymentMethod] = Number(((totalsByPayment[o.paymentMethod] || 0) + egpVal).toFixed(2));
      if (o.paymentMethod === 'cash') {
        cashSalesEgp += egpVal;
      }
    }
    totalConvertedEgp = Number(totalConvertedEgp.toFixed(2));
    cashSalesEgp = Number(cashSalesEgp.toFixed(2));
    const expectedCashEgp = Number((openShift.openingCashEgp + cashSalesEgp).toFixed(2));
    return {
      shiftOrders,
      totalsByCurrency,
      totalsByPayment,
      totalConvertedEgp,
      cashSalesEgp,
      expectedCashEgp,
    };
  }, [openShift, orders, settings]);

  React.useEffect(() => {
    if (openShift) {
      setClosingCashInput(liveShiftMetrics.expectedCashEgp);
    }
  }, [openShift?.id, liveShiftMetrics.expectedCashEgp]);

  const roleLabels: Record<StaffRole, string> = {
    owner: t.roleOwner,
    manager: t.roleManager,
    cashier: t.roleCashier,
    barista: t.roleBarista,
  };

  const permissionLabels: Record<StaffPermissionKey, string> = {
    pos: t.permPos,
    orders: t.permOrders,
    expenses: t.permExpenses,
    custody: t.permCustody,
    menu: t.permMenu,
    inventory: t.permInventory,
    analytics: t.permAnalytics,
    shifts: t.permShifts,
    deals: t.permDeals,
    backups: t.permBackups,
    settings: t.permSettings,
    staff: t.permStaff,
  };

  const allTabs: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    perm: StaffPermissionKey;
  }> = [
    { id: 'pos', label: t.tabPos, icon: ShoppingCart, perm: 'pos' },
    { id: 'orders', label: t.tabOrders, icon: Coffee, perm: 'orders' },
    { id: 'expenses', label: t.tabExpenses, icon: Receipt, perm: 'expenses' },
    { id: 'custody', label: t.tabCustody, icon: Briefcase, perm: 'custody' },
    { id: 'menu', label: t.tabMenu, icon: Layers, perm: 'menu' },
    { id: 'inventory', label: t.tabInventory, icon: Package, perm: 'inventory' },
    { id: 'analytics', label: t.tabAnalytics, icon: BarChart3, perm: 'analytics' },
    { id: 'shifts', label: t.tabShifts, icon: Lock, perm: 'shifts' },
    { id: 'qr', label: t.tabQrStudio, icon: QrCode, perm: 'menu' },
    { id: 'deals', label: t.tabDeals, icon: Tag, perm: 'deals' },
    { id: 'backups', label: t.tabBackups, icon: Cloud, perm: 'backups' },
    { id: 'settings', label: t.tabSettings, icon: Settings, perm: 'settings' },
    { id: 'staff_audit', label: t.tabStaffAudit, icon: Shield, perm: 'staff' },
  ];

  const tabs = allTabs.filter((tb) => effectivePerms[tb.perm]);

  React.useEffect(() => {
    if (tabs.length > 0 && !tabs.some((tb) => tb.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [staffRole, activeTab, tabs]);

  React.useEffect(() => {
    if (!isAdmin && !isDemoMode && !isCapacitorNative()) {
      preloadGoogleGsi().catch(() => {});
    }
  }, [isAdmin, isDemoMode]);

  if (!isAdmin && !isDemoMode) {
    const inIframe = typeof window !== 'undefined' && (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="bg-white border border-sky-100 rounded-3xl p-8 shadow-sm text-center space-y-5">
          <div className="flex justify-center">
            <CoastalLogo palette={settings.logoPalette} logoUrl={settings.logoUrl} size={60} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#06283D]">{t.adminSignInTitle}</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{t.adminSignInSub}</p>
            {userEmail && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                <p className="font-semibold">
                  Signed in as {userEmail} (not yet added to Staff Roles).
                </p>
                {userUid && (
                  <p className="font-mono-tabular break-all text-[11px] text-slate-700">
                    UID: {userUid}
                  </p>
                )}
              </div>
            )}
            {isCapacitorNative() && (
              <div className="mt-3 p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-[#0B4F6C] leading-relaxed">
                {lang === 'ar'
                  ? 'سيتم فتح متصفح Chrome لحظة لتأكيد حسابك في Google ثم إعادتك تلقائياً إلى تطبيق FRESHLY.'
                  : 'Chrome will open briefly to verify your Google account and return you automatically to FRESHLY.'}
              </div>
            )}
            {authError && (
              <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {authError}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                if (signingIn) return;
                setSigningIn(true);
                try {
                  await onSignIn();
                } finally {
                  setSigningIn(false);
                }
              }}
              className="w-full min-h-[48px] px-5 rounded-xl bg-[#0B4F6C] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#06283D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{t.signInGoogle}</span>
            </button>
            {authError && !isCapacitorNative() && onSignInAlternative && (
              <button
                type="button"
                disabled={signingIn}
                onClick={async () => {
                  if (signingIn) return;
                  setSigningIn(true);
                  try {
                    await onSignInAlternative();
                  } finally {
                    setSigningIn(false);
                  }
                }}
                className="w-full min-h-[44px] px-5 rounded-xl bg-sky-50 border border-[#0284C7] text-[#0B4F6C] text-xs font-bold flex items-center justify-center gap-2 hover:bg-sky-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? 'الطريقة البديلة: تسجيل الدخول المباشر عبر Google'
                    : 'Alternative: Direct Google Sign-In'}
                </span>
              </button>
            )}
            {authError && !isCapacitorNative() && inIframe && typeof window !== 'undefined' && (
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center justify-center gap-2 hover:bg-amber-100 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>
                  {lang === 'ar'
                    ? 'فتح في تبويب متصفح مستقل لتسجيل الدخول'
                    : 'Open in Standalone Tab to Sign In'}
                </span>
              </a>
            )}
            {rememberedStaffEmail && onUnlockOfflineStaff && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 text-start">
                <div className="text-xs font-bold text-emerald-900">
                  {lang === 'ar'
                    ? `الحساب المحفوظ للعمل بدون إنترنت / شبكة داخلية: ${rememberedStaffEmail}`
                    : `Saved Staff Session for Offline / LAN Work: ${rememberedStaffEmail}`}
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  {lang === 'ar'
                    ? 'افتح لوحة الكاشير والإدارة ببياناتك وأسعارك الحقيقية فوراً حتى بدون اتصال بالإنترنت، وسيتم رفع أي تغييرات تلقائياً فور عودة الشبكة.'
                    : 'Open your real Cashier & Management dashboard immediately without internet. Changes queue and sync automatically when online.'}
                </p>
                <button
                  type="button"
                  onClick={onUnlockOfflineStaff}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-emerald-700 transition-colors cursor-pointer"
                >
                  <Wifi className="w-4 h-4" />
                  <span>
                    {lang === 'ar'
                      ? 'متابعة بالحساب المحفوظ (بدون إنترنت / شبكة داخلية)'
                      : 'Continue Offline / LAN with Saved Account'}
                  </span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onEnableDemo}
              className="w-full min-h-[44px] px-5 rounded-xl border border-sky-200 text-[#0B4F6C] text-sm font-medium hover:bg-sky-50 transition-colors cursor-pointer"
            >
              {t.demoModeBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const qrUrl = getCustomerMenuQrUrl();

  const buildMenuBridgeHtml = (targetRaw: string): string => {
    const cleanTarget = (targetRaw.trim() || 'https://osama14492.github.io/Freshly-App-AI-Studio-/').replace(/["<>\\]/g, '');
    return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>FRESHLY · Premier Beveridge Co Menu</title>
    <script>
      (function () {
        var targetBase = "${cleanTarget}";
        try {
          var target = new URL(targetBase);
          var incoming = new URLSearchParams(window.location.search);
          incoming.forEach(function (val, key) {
            target.searchParams.set(key, val);
          });
          window.location.replace(target.toString());
        } catch (e) {
          window.location.replace(targetBase + (window.location.search || ""));
        }
      })();
    </script>
    <style>
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #05384C; color: #fff; min-height: 100vh; display: flex; align-items: center; justify-content: center; text-align: center; padding: 24px; }
      .card { max-width: 360px; background: rgba(255,255,255,0.08); border: 1px solid rgba(245,210,122,0.4); border-radius: 20px; padding: 28px; }
      h1 { margin: 0 0 8px; font-size: 26px; color: #F5D27A; letter-spacing: 0.04em; }
      p { margin: 0 0 18px; font-size: 14px; color: #E0F2FE; line-height: 1.7; }
      a { display: inline-block; padding: 12px 22px; border-radius: 12px; background: #F5D27A; color: #05384C; font-weight: 700; text-decoration: none; font-size: 14px; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>FRESHLY</h1>
      <p>جاري تحويلك الآن إلى المنيو المباشر...<br />Opening live menu...</p>
      <a id="go" href="${cleanTarget}">فتح المنيو الآن · Open Menu</a>
    </div>
    <script>
      try {
        var el = document.getElementById("go");
        if (el) el.href = "${cleanTarget}" + (window.location.search || "");
      } catch (e) {}
    </script>
  </body>
</html>
`;
  };

  const handleDownloadQrCard = async () => {
    const canvas = qrCanvasWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 520;
    exportCanvas.height = 700;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 520, 700);
    grad.addColorStop(0, activeTheme.primaryHex);
    grad.addColorStop(1, activeTheme.primaryDarkHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 520, 700);

    // White card inner
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(36, 36, 448, 628, 28);
    ctx.fill();

    const effectiveQrLogo = resolveAssetUrl(settingsDraft.qrLogoUrl || settingsDraft.logoUrl || '');
    let topOffset = 104;
    if (effectiveQrLogo.trim()) {
      try {
        const logoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Logo load failed'));
          img.src = effectiveQrLogo;
        });
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(226, 56, 68, 68, 16);
        ctx.clip();
        ctx.drawImage(logoImg, 226, 56, 68, 68);
        ctx.restore();
        topOffset = 152;
      } catch {
        topOffset = 104;
      }
    }

    const lanUrlForFooter =
      lanHubInfo?.primaryLanUrl || lanServerUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    const titleText = (settingsDraft.qrTitle || settingsDraft.cafeName || 'FRESHLY · Premier Beveridge Co').slice(0, 48);
    const subtitleText = (
      settingsDraft.qrSubtitle ||
      (qrNetworkTarget === 'lan'
        ? lang === 'ar'
          ? 'منيو الشبكة الداخلية (بدون إنترنت)'
          : 'Local Wi-Fi Menu (Offline LAN)'
        : `${t.singleQrLabel} · ${t.noLoginBadge}`)
    ).slice(0, 72);
    const headlineText = (settingsDraft.qrHeadline || t.qrDefaultHeadline).slice(0, 64);
    const footerText = (
      qrNetworkTarget === 'lan' && lanUrlForFooter
        ? `${lanUrlForFooter.replace(/\/+$/, '')}/`
        : settingsDraft.qrFooterText || t.qrDefaultFooter
    ).slice(0, 80);

    ctx.fillStyle = activeTheme.primaryHex;
    ctx.font = 'bold 24px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(titleText, 260, topOffset);

    ctx.fillStyle = '#475569';
    ctx.font = '14px sans-serif';
    ctx.fillText(subtitleText, 260, topOffset + 28);

    const qrTop = topOffset + 52;
    ctx.drawImage(canvas, 120, qrTop, 280, 280);

    ctx.fillStyle = activeTheme.accentHex;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(headlineText, 260, qrTop + 322);

    ctx.fillStyle = '#64748B';
    ctx.font = '13px monospace';
    ctx.fillText(footerText, 260, qrTop + 356);

    const link = document.createElement('a');
    link.download =
      qrNetworkTarget === 'lan'
        ? 'Freshly_LAN_WiFi_Menu_QR.png'
        : 'Freshly_Premier_Beveridge_Co_Unified_QR.png';
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  };

  const buildCurrentReportArtifacts = (now: Date = new Date()) => {
    const baseName = buildReportTimestampedName(`FRESHLY_Report_${reportPeriod}`, now);
    const htmlBuild = buildAnalyticsReportHtml({
      settings,
      lang,
      periodLabel: reportBounds.label,
      startMs: reportBounds.startMs,
      endMs: reportBounds.endMs,
      reportTitle: baseName,
      generatedAt: now,
      reportCurrencyMode,
      targetCurrency: reportTargetCurrency,
      orders: reportOrders,
      expenses: reportExpenses,
      custodyRecords,
      shifts,
      inventory,
      analytics,
    });
    const csvContent = buildAnalyticsCsv({
      settings,
      lang,
      periodLabel: reportBounds.label,
      startMs: reportBounds.startMs,
      endMs: reportBounds.endMs,
      generatedAt: now,
      reportTitle: baseName,
      orders: reportOrders,
      expenses: reportExpenses,
      custodyRecords,
      targetCurrency: reportTargetCurrency,
      analytics,
    });
    return {
      baseName,
      htmlFilename: `${baseName}.html`,
      csvFilename: `${baseName}.csv`,
      html: htmlBuild.html,
      orientation: htmlBuild.orientation,
      csvContent,
    };
  };

  const handleSaveReport = async () => {
    if (busyReportAction) return;
    setBusyReportAction(true);
    try {
      const now = new Date();
      const artifacts = buildCurrentReportArtifacts(now);
      const entry: SavedReportEntry = {
        id: `rep_${now.getTime()}`,
        title: `${reportBounds.label} (${now.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')})`,
        filename: artifacts.htmlFilename,
        orientation: artifacts.orientation,
        period: reportPeriod,
        periodLabel: reportBounds.label,
        savedAtIso: now.toISOString(),
        ordersCount: analytics.ordersCount,
        expensesCount: reportExpenses.length,
        custodyCount: custodyRecords.length,
        revenueEgp: analytics.totalRevenueAllEgp,
        expensesEgp: analytics.totalExpensesAllEgp,
        netProfitEgp: analytics.netProfitAllEgp,
        csvContent: artifacts.csvContent,
        htmlContent: artifacts.html,
      };
      const updatedArchive = saveReportToLocalArchive(entry);
      setSavedReports(updatedArchive);

      const exportRes = await exportTextFile(
        artifacts.htmlFilename,
        artifacts.html,
        'text/html;charset=utf-8',
        lang
      );

      setReportSavedToast(true);
      setReportActionStatus({
        ok: true,
        title:
          lang === 'ar'
            ? `تم حفظ التقرير باسم: ${artifacts.htmlFilename}`
            : `Report saved: ${artifacts.htmlFilename}`,
        detail:
          lang === 'ar'
            ? `مكان الحفظ: (1) أرشيف التقارير داخل التطبيق بالأسفل + (2) ${exportRes.locationLabel}`
            : `Saved to: (1) In-App Reports Archive below + (2) ${exportRes.locationLabel}`,
      });
      setTimeout(() => setReportSavedToast(false), 3000);
    } finally {
      setBusyReportAction(false);
    }
  };

  const handleExportReportCsv = async () => {
    if (busyReportAction) return;
    setBusyReportAction(true);
    try {
      const now = new Date();
      const artifacts = buildCurrentReportArtifacts(now);
      const exportRes = await exportTextFile(
        artifacts.csvFilename,
        artifacts.csvContent,
        'text/csv;charset=utf-8;',
        lang
      );
      setReportActionStatus({
        ok: exportRes.ok,
        title:
          lang === 'ar'
            ? `تم تصدير ملف البيانات: ${artifacts.csvFilename}`
            : `Exported CSV: ${artifacts.csvFilename}`,
        detail: exportRes.locationLabel,
      });
    } finally {
      setBusyReportAction(false);
    }
  };

  const handlePrintReport = async (existingEntry?: SavedReportEntry) => {
    if (busyReportAction) return;
    setBusyReportAction(true);
    try {
      const now = new Date();
      const jobName = existingEntry?.filename
        ? existingEntry.filename.replace(/\.html$/i, '')
        : buildReportTimestampedName(`FRESHLY_Report_${reportPeriod}`, now);
      const htmlToPrint = existingEntry
        ? existingEntry.htmlContent
        : buildCurrentReportArtifacts(now).html;
      const orientation = existingEntry?.orientation || autoOrientationInfo.orientation;

      const printRes = await printHtmlDocument(
        htmlToPrint,
        jobName,
        lang,
        'report',
        orientation
      );
      setReportActionStatus({
        ok: printRes.ok,
        title:
          lang === 'ar'
            ? `جاهز للطباعة / PDF (${jobName})`
            : `Print / PDF Ready (${jobName})`,
        detail: printRes.message,
      });
    } finally {
      setBusyReportAction(false);
    }
  };

  const handlePrintShiftZReport = async (shift: ShiftReport) => {
    const now = new Date();
    const jobName = buildReportTimestampedName(`FRESHLY_ZReport_${shift.shiftNumber}`, now);
    const html = buildShiftZReportHtml({
      shift,
      settings,
      lang,
      generatedAt: now,
    });
    const res = await printHtmlDocument(html, jobName, lang, 'shift', 'portrait');
    setReportActionStatus({
      ok: res.ok,
      title: jobName,
      detail: res.message,
    });
  };

  const handleApplyInlineFxRates = async () => {
    const safeUsd = Math.max(1, Number(fxUsdToEgp) || 50);
    const safeEur = Math.max(1, Number(fxEurToEgp) || 54);
    const nextEurPerUsd = Number((safeUsd / safeEur).toFixed(6));
    await onSaveSettings({
      ...settings,
      rateEgpPerUsd: safeUsd,
      rateEurPerUsd: nextEurPerUsd,
    });
  };

  const recalculateOrderDraft = (draft: CafeOrder, nextCurrency?: Currency): CafeOrder => {
    const targetCurr = nextCurrency || draft.currency;
    const convertedItems: OrderItem[] =
      nextCurrency && nextCurrency !== draft.currency
        ? draft.items.map((it) => ({
            ...it,
            unitPrice: convertAmount(it.unitPrice, draft.currency, nextCurrency, settings),
          }))
        : draft.items;
    const subtotal = Number(
      convertedItems.reduce((sum, it) => sum + it.unitPrice * it.qty, 0).toFixed(2)
    );
    const taxAmount = Number(((subtotal * settings.taxPercent) / 100).toFixed(2));
    const serviceAmount = Number(((subtotal * settings.serviceFeePercent) / 100).toFixed(2));
    const totalAmount = Number((subtotal + taxAmount + serviceAmount).toFixed(2));
    return {
      ...draft,
      currency: targetCurr,
      items: convertedItems,
      subtotal,
      taxAmount,
      serviceAmount,
      totalAmount,
    };
  };

  const openNewItemModal = () => {
    const firstCat = categories[0]?.id || 'cat_hot_coffee';
    const firstInv = inventory[0]?.id || 'inv_espresso_beans';
    setEditingItem({
      id: `item_${Date.now()}`,
      categoryId: firstCat,
      priceUsd: 4.5,
      priceEgp: Math.round(4.5 * settings.rateEgpPerUsd),
      priceEur: Number((4.5 * settings.rateEurPerUsd).toFixed(2)),
      imageUrl: '/freshly-images/ic_classic.webp',
      available: true,
      featured: false,
      prepMinutes: 5,
      calories: 120,
      inventoryId: firstInv,
      nameAr: '',
      nameEn: '',
      nameFr: '',
      nameDe: '',
      nameRu: '',
      descAr: '',
      descEn: '',
      descFr: '',
      descDe: '',
      descRu: '',
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-28 space-y-6">
      {/* Status / Sync Bar */}
      <div className="bg-white border border-sky-100 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <CoastalLogo palette={settings.logoPalette} logoUrl={settings.logoUrl} size={38} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[#06283D]">
                {isAdmin ? userEmail : t.demoModeBanner}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0B4F6C]">
                {roleLabels[staffRole]}
              </span>
              {offlineStaffUnlocked && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                  {lang === 'ar' ? 'جلسة محلية محفوظة' : 'Offline Session'}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${
                  lanConnected && networkMode !== 'cloud'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : isBrowserOnline && networkMode !== 'lan'
                    ? 'bg-sky-50 border-sky-200 text-[#0284C7]'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {lanConnected && networkMode !== 'cloud' ? (
                  <>
                    <Server className="w-3 h-3" />
                    <span>
                      {isBrowserOnline && networkMode === 'hybrid'
                        ? lang === 'ar'
                          ? 'إنترنت + شبكة داخلية (LAN)'
                          : 'Online + LAN Hub'
                        : t.networkStatusLan}
                    </span>
                  </>
                ) : isBrowserOnline && networkMode !== 'lan' ? (
                  <>
                    <Wifi className="w-3 h-3" />
                    <span>{t.networkStatusOnline}</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3" />
                    <span>{t.networkStatusOffline}</span>
                  </>
                )}
              </span>
            </div>
            <div className="text-xs text-slate-500">
              {settings.cafeName} · {orders.length} {t.ordersCount} · {items.length} Menu Items
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pendingSyncCount > 0 && (
            <button
              type="button"
              onClick={onSyncOfflineQueue}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-800 flex items-center gap-1.5 hover:bg-amber-100 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {t.offlineSyncQueue} ({pendingSyncCount}) · {t.syncNow}
              </span>
            </button>
          )}
          {isDemoMode && !isAdmin && onPreviewRoleChange && (
            <select
              aria-label="Preview Role"
              value={staffRole}
              onChange={(e) => onPreviewRoleChange(e.target.value as StaffRole)}
              className="min-h-[40px] px-3 rounded-xl border border-sky-200 bg-[#F4FAFC] text-xs font-semibold text-[#06283D] cursor-pointer"
            >
              <option value="owner">{t.roleOwner}</option>
              <option value="manager">{t.roleManager}</option>
              <option value="cashier">{t.roleCashier}</option>
              <option value="barista">{t.roleBarista}</option>
            </select>
          )}
          {canSeedCloud && (
            <button
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedCloud();
                } finally {
                  setSeeding(false);
                }
              }}
              disabled={seeding}
              className="min-h-[40px] px-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0B4F6C] flex items-center gap-1.5 hover:bg-sky-100 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${seeding ? 'animate-spin' : ''}`} />
              <span>{t.seedCloudBtn}</span>
            </button>
          )}
          <button
            onClick={() => playOrderAlertChime('new_order')}
            className="min-h-[40px] px-3.5 rounded-xl border border-sky-200 text-xs font-medium text-[#06283D] flex items-center gap-1.5 hover:bg-sky-50 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{t.kitchenBellTest}</span>
          </button>
          {isAdmin ? (
            <button
              onClick={onSignOut}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.signOut}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={async () => {
                if (signingIn) return;
                setSigningIn(true);
                try {
                  await onSignIn();
                } finally {
                  setSigningIn(false);
                }
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-medium flex items-center gap-1.5 hover:bg-[#06283D] disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.signInGoogle}</span>
            </button>
          )}
        </div>
      </div>

      {/* Warning when Cashier is in Local Demo Mode instead of Signed-in Staff */}
      {!isAdmin && isDemoMode && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {lang === 'ar'
                ? 'تنبيه: أنت حالياً في وضع المعاينة المحلي — لاستقبال طلبات العملاء الحقيقية من الهواتف الأخرى، يرجى تسجيل الدخول بحساب الموظف/المالك في Google.'
                : 'Demo Mode active: real customer orders from other phones only sync after signing in with your Google Staff/Owner account.'}
            </span>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={async () => {
              if (signingIn) return;
              setSigningIn(true);
              try {
                await onSignIn();
              } finally {
                setSigningIn(false);
              }
            }}
            className="min-h-[36px] px-3.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{t.signInGoogle}</span>
          </button>
        </div>
      )}

      {/* High-Visibility Live Incoming Customer Orders Alert Banner */}
      {pendingOrders.length > 0 && activeTab !== 'orders' && effectivePerms.orders && (
        <div className="rounded-2xl border-2 border-[#D91B23] bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-extrabold text-[#991B1B]">
            <BellRing className="w-5 h-5 text-[#D91B23] animate-bounce shrink-0" />
            <span>
              {lang === 'ar'
                ? `يوجد ${pendingOrders.length} طلب عميل جديد بانتظار التحضير · أحدث طلب #${pendingOrders[0].orderNumber} (${t.roomLabel} ${pendingOrders[0].tableNumber})`
                : `${pendingOrders.length} new customer order(s) waiting · Latest #${pendingOrders[0].orderNumber} (${t.roomLabel} ${pendingOrders[0].tableNumber})`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOrderFilter('pending');
              setActiveTab('orders');
            }}
            className="min-h-[38px] px-4 rounded-xl bg-[#D91B23] text-white text-xs font-extrabold hover:brightness-110 cursor-pointer shrink-0 shadow"
          >
            {lang === 'ar' ? 'فتح الطلبات الواردة الآن' : 'Open Incoming Orders'}
          </button>
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          const active = activeTab === tb.id;
          const showPendingBadge = tb.id === 'orders' && pendingOrders.length > 0;
          return (
            <button
              key={tb.id}
              onClick={() => setActiveTab(tb.id)}
              className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#06283D] text-white'
                  : 'bg-white border border-sky-100 text-slate-700 hover:bg-sky-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tb.label}</span>
              {showPendingBadge && (
                <span className="px-2 py-0.5 rounded-full bg-[#D91B23] text-white text-[11px] font-extrabold tabular-nums">
                  {pendingOrders.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 0: POS CASHIER WORKSPACE */}
      {activeTab === 'pos' && effectivePerms.pos && (
        <PosCashierPanel
          lang={lang}
          currency={currency}
          settings={settings}
          categories={categories}
          items={items}
          onChangeLang={onChangeLang}
          onChangeCurrency={onChangeCurrency}
          onCompleteOrder={onSavePosOrder}
          onOpenReceipt={onOpenReceipt}
          onNavigateTab={(tb) => setActiveTab(tb)}
          allowedTabs={{
            orders: effectivePerms.orders,
            analytics: effectivePerms.analytics,
            settings: effectivePerms.settings,
          }}
          onBackToMenu={onBackToMenu}
          onSignOut={onSignOut}
          pendingOrdersCount={pendingOrders.length}
          latestPendingOrder={pendingOrders[0] || null}
        />
      )}

      {/* TAB 1: ORDERS & KITCHEN POS + PAST SALES CRUD */}
      {activeTab === 'orders' && effectivePerms.orders && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'pending', 'preparing', 'ready', 'served', 'cancelled'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setOrderFilter(st)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    orderFilter === st
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-white border border-sky-100 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  {st === 'all' ? t.allCategories : st}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && onRefreshOrders && (
                <button
                  type="button"
                  disabled={refreshingOrders}
                  onClick={async () => {
                    if (refreshingOrders) return;
                    setRefreshingOrders(true);
                    try {
                      await onRefreshOrders();
                    } finally {
                      setRefreshingOrders(false);
                    }
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-sky-200 bg-white text-[#0B4F6C] text-xs font-bold flex items-center gap-1.5 hover:bg-sky-50 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingOrders ? 'animate-spin' : ''}`} />
                  <span>{lang === 'ar' ? 'تحديث الطلبات' : 'Refresh'}</span>
                </button>
              )}
              {canEditInvoices && (
                <button
                  type="button"
                  onClick={() => setReconcileModalOpen(true)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold flex items-center gap-1.5 hover:bg-amber-100 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4 text-amber-700" />
                  <span>
                    {lang === 'ar'
                      ? 'كشوف رويال لاجون (9–11)'
                      : 'Royal Lagoon Ledger (9–11)'}
                  </span>
                </button>
              )}
              {canEditInvoices && (
                <button
                  type="button"
                onClick={() => {
                  const defaultItem = items[0];
                  const localDt = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 16);
                  const unitP = defaultItem ? defaultItem.priceEgp : 300;
                  const sub = unitP;
                  const taxA = Number(((sub * settings.taxPercent) / 100).toFixed(2));
                  const srvA = Number(((sub * settings.serviceFeePercent) / 100).toFixed(2));
                  setIsNewPastOrder(true);
                  setOrderDateInput(localDt);
                  setEditingOrder({
                    id: `past_${Date.now()}`,
                    orderNumber: `PAST-${String(Math.floor(1000 + Math.random() * 9000))}`,
                    tableNumber: '101',
                    customerAlias: 'Past Guest',
                    items: defaultItem
                      ? [{ itemId: defaultItem.id, name: getItemName(defaultItem, lang), qty: 1, unitPrice: unitP }]
                      : [{ itemId: 'custom_item', name: 'Drink', qty: 1, unitPrice: 300 }],
                    currency: 'EGP',
                    subtotal: sub,
                    taxAmount: taxA,
                    serviceAmount: srvA,
                    totalAmount: Number((sub + taxA + srvA).toFixed(2)),
                    paymentMethod: 'cash',
                    paymentStatus: 'paid',
                    paymentRef: `PAST-${Date.now().toString().slice(-6)}`,
                    status: 'served',
                    language: lang,
                    notes: '',
                    createdAt: new Date().toISOString(),
                  });
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4 text-[#FCE588]" />
                <span>{t.addPastOrder}</span>
              </button>
            )}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-sky-100 rounded-2xl p-10 text-center text-sm text-slate-500">
              {t.noActiveOrder}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredOrders.map((order) => {
                const eq = getAllCurrencyEquivalents(order.totalAmount, order.currency, settings);
                return (
                  <div
                    key={order.id}
                    className="bg-white border border-sky-100 rounded-2xl p-5 space-y-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 font-mono-tabular">
                          #{order.orderNumber} · {t.roomLabel} {order.tableNumber} · {order.language.toUpperCase()}
                        </div>
                        <h4 className="text-base font-bold text-[#06283D] mt-0.5">
                          {order.customerAlias}
                        </h4>
                        <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                          {new Date(getOrderTimestampMs(order.createdAt)).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-end">
                        <div className="text-base font-bold text-[#0B4F6C] tabular-nums">
                          {formatMoney(order.totalAmount, order.currency, lang)}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono-tabular">
                          {eq.EGP} EGP · €{eq.EUR.toFixed(2)} · ${eq.USD.toFixed(2)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {order.status} · {order.paymentStatus}
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#F4FAFC] rounded-xl p-3 space-y-1.5 text-xs">
                      {order.items.map((it, idx) => (
                        <div key={`${it.itemId}_${idx}`} className="flex justify-between">
                          <span className="font-medium text-[#06283D]">
                            {it.qty}× {it.name}
                          </span>
                          <span className="tabular-nums text-slate-600">
                            {formatMoney(it.unitPrice * it.qty, order.currency, lang)}
                          </span>
                        </div>
                      ))}
                      {order.notes && (
                        <div className="pt-1.5 border-t border-sky-100 text-slate-500">{order.notes}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.status === 'pending' && (
                        <button
                          onClick={() => onUpdateOrderStatus(order, 'preparing')}
                          className="min-h-[38px] px-3 rounded-lg bg-[#0284C7] text-white text-xs font-medium hover:bg-[#0369A1] cursor-pointer"
                        >
                          {t.markPreparing}
                        </button>
                      )}
                      {order.status === 'preparing' && (
                        <button
                          onClick={() => onUpdateOrderStatus(order, 'ready')}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                        >
                          {t.markReady}
                        </button>
                      )}
                      {order.status === 'ready' && (
                        <button
                          onClick={() => onUpdateOrderStatus(order, 'served')}
                          className="min-h-[38px] px-3 rounded-lg bg-[#0B4F6C] text-white text-xs font-medium hover:bg-[#06283D] cursor-pointer"
                        >
                          {t.markServed}
                        </button>
                      )}
                      {canEditInvoices && order.paymentStatus === 'pending_cash' && (
                        <button
                          onClick={() => onUpdateOrderStatus(order, order.status, 'paid')}
                          className="min-h-[38px] px-3 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-medium cursor-pointer"
                        >
                          {t.markPaid}
                        </button>
                      )}
                      {canEditInvoices && (
                        <button
                          onClick={() => {
                            setIsNewPastOrder(false);
                            const ms = getOrderTimestampMs(order.createdAt);
                            const localDt = new Date(ms - new Date().getTimezoneOffset() * 60000)
                              .toISOString()
                              .slice(0, 16);
                            setOrderDateInput(localDt);
                            setEditingOrder({
                              ...order,
                              items: order.items.map((it) => ({ ...it })),
                            });
                          }}
                          className="min-h-[38px] px-3 rounded-lg border border-sky-200 bg-sky-50 text-[#0B4F6C] text-xs font-semibold flex items-center gap-1 hover:bg-sky-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{t.editInvoice}</span>
                        </button>
                      )}
                      <button
                        onClick={() => onOpenReceipt(order)}
                        className="min-h-[38px] px-3 rounded-lg border border-sky-200 text-[#0B4F6C] text-xs font-medium flex items-center gap-1 hover:bg-sky-50 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{t.printThermal}</span>
                      </button>
                      {canEditInvoices && order.status !== 'served' && order.status !== 'cancelled' && (
                        <button
                          onClick={() => onUpdateOrderStatus(order, 'cancelled')}
                          className="min-h-[38px] px-3 rounded-lg border border-amber-200 text-amber-700 text-xs font-medium hover:bg-amber-50 cursor-pointer"
                        >
                          {t.cancelOrder}
                        </button>
                      )}
                      {canEditInvoices && (
                        <button
                          onClick={() => onDeleteOrder(order)}
                          className="min-h-[38px] px-3 rounded-lg border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-1 hover:bg-rose-50 cursor-pointer"
                          title={t.deleteOrder}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t.deleteItem}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: OPERATING EXPENSES MANAGEMENT */}
      {activeTab === 'expenses' && effectivePerms.expenses && (() => {
        const expCatLabels: Record<ExpenseItem['category'], string> = {
          ingredients: t.catIngredients,
          utilities: t.catUtilities,
          salaries: t.catSalaries,
          rent: t.catRent,
          maintenance: t.catMaintenance,
          other: t.catOther,
        };
        const visibleExpenses =
          expenseCatFilter === 'all'
            ? expenses
            : expenses.filter((ex) => ex.category === expenseCatFilter);
        const totalExpEgp = visibleExpenses.reduce(
          (sum, ex) => sum + convertAmount(ex.amount, ex.currency, 'EGP', settings),
          0
        );
        const totalExpUsd = convertAmount(totalExpEgp, 'EGP', 'USD', settings);
        const totalExpEur = convertAmount(totalExpEgp, 'EGP', 'EUR', settings);

        return (
          <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="text-xs text-slate-500">{t.totalExpenses}</div>
                <div className="mt-2 text-2xl font-bold text-rose-700 tabular-nums">
                  {formatMoney(totalExpEgp, 'EGP', lang)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 font-mono-tabular">
                  ≈ €{totalExpEur.toFixed(2)} · ${totalExpUsd.toFixed(2)}
                </div>
              </div>
              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="text-xs text-slate-500">{t.tabExpenses}</div>
                <div className="mt-2 text-2xl font-bold text-[#06283D] tabular-nums">
                  {visibleExpenses.length}
                </div>
              </div>
              <div className="bg-white border border-sky-100 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500">{t.addExpense}</div>
                  <div className="text-xs text-slate-400 mt-1">{t.expenseDate}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReconcileModalOpen(true)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold flex items-center gap-1.5 hover:bg-amber-100 cursor-pointer"
                  >
                    <ClipboardCheck className="w-4 h-4 text-amber-700" />
                    <span>
                      {lang === 'ar'
                        ? 'مقارنة كشوف رويال لاجون'
                        : 'Compare Ledger'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewExpense(true);
                      setEditingExpense({
                        id: `exp_${Date.now()}`,
                        title: '',
                        category: 'ingredients',
                        amount: 0,
                        currency: 'EGP',
                        notes: '',
                        date: getTodayDateString(),
                        createdBy: userEmail || 'staff',
                      });
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#FCE588]" />
                    <span>{t.addExpense}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setExpenseCatFilter('all')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  expenseCatFilter === 'all'
                    ? 'bg-[#06283D] text-white'
                    : 'bg-white border border-sky-100 text-slate-600 hover:bg-sky-50'
                }`}
              >
                {t.allCategories}
              </button>
              {(['ingredients', 'utilities', 'salaries', 'rent', 'maintenance', 'other'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setExpenseCatFilter(cat)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      expenseCatFilter === cat
                        ? 'bg-[#0284C7] text-white'
                        : 'bg-white border border-sky-100 text-slate-600 hover:bg-sky-50'
                    }`}
                  >
                    {expCatLabels[cat]}
                  </button>
                )
              )}
            </div>

            {/* Expenses Ledger Table */}
            <div className="bg-white border border-sky-100 rounded-2xl overflow-x-auto">
              <table className="w-full text-start text-xs sm:text-sm">
                <thead className="bg-[#F4FAFC] border-b border-sky-100 text-slate-600">
                  <tr>
                    <th className="py-3.5 px-4 text-start font-semibold">{t.expenseDate}</th>
                    <th className="py-3.5 px-4 text-start font-semibold">{t.expenseTitle}</th>
                    <th className="py-3.5 px-4 text-start font-semibold">{t.expenseCategory}</th>
                    <th className="py-3.5 px-4 text-end font-semibold">{t.expenseAmount}</th>
                    <th className="py-3.5 px-4 text-end font-semibold">EGP</th>
                    <th className="py-3.5 px-4 text-end font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-50">
                  {visibleExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        {t.noExpensesYet}
                      </td>
                    </tr>
                  ) : (
                    visibleExpenses.map((ex) => (
                      <tr key={ex.id} className="hover:bg-sky-50/40">
                        <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                          {ex.date}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#06283D]">{ex.title}</div>
                          {ex.notes && <div className="text-[11px] text-slate-400">{ex.notes}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {expCatLabels[ex.category] || ex.category}
                        </td>
                        <td className="py-3 px-4 text-end font-bold tabular-nums text-rose-700">
                          {formatMoney(ex.amount, ex.currency, lang)}
                        </td>
                        <td className="py-3 px-4 text-end font-semibold tabular-nums text-[#0B4F6C]">
                          {formatMoney(convertAmount(ex.amount, ex.currency, 'EGP', settings), 'EGP', lang)}
                        </td>
                        <td className="py-3 px-4 text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsNewExpense(false);
                                setEditingExpense({ ...ex });
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 bg-sky-50 text-[#0B4F6C] text-xs font-semibold hover:bg-sky-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteExpense(ex)}
                              className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-rose-600 text-xs hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB: CASH CUSTODY & PAST CUSTODY (العهدة والعهدة السابقة) */}
      {activeTab === 'custody' && canManageCustody && (() => {
        const visibleCustody =
          custodyFilter === 'all'
            ? custodyRecords
            : custodyRecords.filter((c) => c.status === custodyFilter);
        const activeRemainingEgp = custodyRecords
          .filter((c) => c.status === 'active')
          .reduce(
            (sum, c) =>
              sum + convertAmount(Math.max(0, c.amount - c.spentAmount), c.currency, 'EGP', settings),
            0
          );
        const pastCustodyTotalEgp = custodyRecords
          .filter((c) => c.status === 'settled')
          .reduce((sum, c) => sum + convertAmount(c.amount, c.currency, 'EGP', settings), 0);

        return (
          <div className="space-y-6">
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="text-xs text-slate-500">{t.activeCustody}</div>
                <div className="mt-2 text-2xl font-bold text-[#0B4F6C] tabular-nums">
                  {formatMoney(activeRemainingEgp, 'EGP', lang)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {custodyRecords.filter((c) => c.status === 'active').length} {t.activeLabel}
                </div>
              </div>
              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="text-xs text-slate-500">{t.pastCustody}</div>
                <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                  {formatMoney(pastCustodyTotalEgp, 'EGP', lang)}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {custodyRecords.filter((c) => c.status === 'settled').length} {t.settledLabel}
                </div>
              </div>
              <div className="bg-white border border-sky-100 rounded-2xl p-5 flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">{t.addCustody}</div>
                  <div className="text-xs text-slate-400 mt-1">{t.custodyDate}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewCustody(true);
                    setEditingCustody({
                      id: `cust_${Date.now()}`,
                      title: '',
                      holderName: '',
                      amount: 0,
                      spentAmount: 0,
                      currency: 'EGP',
                      status: 'active',
                      date: getTodayDateString(),
                      notes: '',
                      createdBy: userEmail || 'staff',
                    });
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#FCE588]" />
                  <span>{t.addCustody}</span>
                </button>
              </div>
            </div>

            {/* Filter Pills: All | Active | Settled/Past */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: t.allCategories },
                  { id: 'active', label: t.activeCustody },
                  { id: 'settled', label: t.pastCustody },
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setCustodyFilter(flt.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    custodyFilter === flt.id
                      ? 'bg-[#06283D] text-white'
                      : 'bg-white border border-sky-100 text-slate-600 hover:bg-sky-50'
                  }`}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            {/* Custody Records Table */}
            <div className="bg-white border border-sky-100 rounded-2xl overflow-x-auto">
              <table className="w-full text-start text-xs sm:text-sm">
                <thead className="bg-[#F4FAFC] border-b border-sky-100 text-slate-600">
                  <tr>
                    <th className="py-3.5 px-4 text-start font-semibold">{t.custodyDate}</th>
                    <th className="py-3.5 px-4 text-start font-semibold">{t.custodyHolder}</th>
                    <th className="py-3.5 px-4 text-start font-semibold">{t.custodyTitle}</th>
                    <th className="py-3.5 px-4 text-end font-semibold">{t.custodyAmount}</th>
                    <th className="py-3.5 px-4 text-end font-semibold">{t.custodySpent}</th>
                    <th className="py-3.5 px-4 text-end font-semibold">{t.custodyRemaining}</th>
                    <th className="py-3.5 px-4 text-center font-semibold">{t.custodyStatus}</th>
                    <th className="py-3.5 px-4 text-end font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-50">
                  {visibleCustody.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        {t.noCustodyYet}
                      </td>
                    </tr>
                  ) : (
                    visibleCustody.map((c) => {
                      const remaining = Number((c.amount - c.spentAmount).toFixed(2));
                      return (
                        <tr key={c.id} className="hover:bg-sky-50/40">
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                            {c.date}
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#06283D]">
                            {c.holderName}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-[#06283D]">{c.title}</div>
                            {c.notes && <div className="text-[11px] text-slate-400">{c.notes}</div>}
                          </td>
                          <td className="py-3 px-4 text-end font-bold tabular-nums text-[#06283D]">
                            {formatMoney(c.amount, c.currency, lang)}
                          </td>
                          <td className="py-3 px-4 text-end tabular-nums text-rose-700">
                            {formatMoney(c.spentAmount, c.currency, lang)}
                          </td>
                          <td className="py-3 px-4 text-end font-bold tabular-nums text-[#0B4F6C]">
                            {formatMoney(remaining, c.currency, lang)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                                c.status === 'active'
                                  ? 'bg-amber-50 border border-amber-200 text-amber-800'
                                  : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                              }`}
                            >
                              {c.status === 'active' ? t.activeLabel : t.settledLabel}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-end">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsNewCustody(false);
                                  setEditingCustody({ ...c });
                                }}
                                className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 bg-sky-50 text-[#0B4F6C] text-xs font-semibold hover:bg-sky-100 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteCustody(c)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-rose-600 text-xs hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* TAB 2: MENU, CATEGORY PHOTOS & PHOTO STUDIO */}
      {activeTab === 'menu' && effectivePerms.menu && (
        <div className="space-y-6">
          {/* Editable Category Photos Manager */}
          <div className="bg-white border border-sky-100 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#06283D] flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-[#0284C7]" />
                  <span>{t.categoryPhotosTitle} ({categories.length})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{t.categoryPhotosSub}</p>
              </div>
              <button
                type="button"
                onClick={() => setCategoryStudioOpen((prev) => !prev)}
                className="min-h-[36px] px-3.5 rounded-xl border border-sky-200 bg-sky-50 text-xs font-semibold text-[#0B4F6C] hover:bg-sky-100 cursor-pointer"
              >
                {categoryStudioOpen ? t.close : t.changeCategoryPhoto}
              </button>
            </div>

            {categoryStudioOpen && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                {categories.map((cat) => {
                  const previewImg =
                    cat.imageUrl?.trim() ||
                    CATEGORY_THUMBNAILS[cat.id] ||
                    items.find((i) => i.categoryId === cat.id && i.imageUrl)?.imageUrl ||
                    '/freshly-images/ic_classic.webp';
                  return (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-sky-100 bg-[#F8FCFE] overflow-hidden flex flex-col justify-between shadow-2xs"
                    >
                      <div className="aspect-[4/3] bg-sky-50 relative overflow-hidden">
                        <img
                          src={resolveAssetUrl(previewImg)}
                          alt={getCategoryName(cat, lang)}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {cat.imageUrl?.trim() && (
                          <span className="absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
                            Custom
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 space-y-2">
                        <div className="text-xs font-bold text-[#06283D] truncate text-center">
                          {getCategoryName(cat, lang)}
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingCategory({ ...cat })}
                          className="w-full min-h-[34px] px-2 rounded-lg bg-[#0B4F6C] text-white text-[11px] font-semibold hover:bg-[#06283D] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{t.changeCategoryPhoto}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3">
            <h3 className="text-base font-bold text-[#06283D]">
              {t.tabMenu} ({items.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 min-w-[160px] sm:flex-initial sm:min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full min-h-[40px] ps-9 pe-3 rounded-xl border border-sky-200 bg-white text-xs"
                />
              </div>
              <select
                value={menuCatFilter}
                onChange={(e) => setMenuCatFilter(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-sky-200 bg-white text-xs font-semibold"
              >
                <option value="all">{t.allCategories}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCategoryName(c, lang)}
                  </option>
                ))}
              </select>
              <button
                onClick={openNewItemModal}
                className="min-h-[40px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-medium flex items-center gap-2 hover:bg-[#06283D] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addMenuItem}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items
              .filter((it) => {
                if (menuCatFilter !== 'all' && it.categoryId !== menuCatFilter) return false;
                if (!menuSearch.trim()) return true;
                const q = menuSearch.toLowerCase();
                return (
                  getItemName(it, lang).toLowerCase().includes(q) ||
                  it.nameEn.toLowerCase().includes(q) ||
                  it.nameAr.toLowerCase().includes(q)
                );
              })
              .map((item) => {
                const cat = categories.find((c) => c.id === item.categoryId);
                return (
                  <div
                    key={item.id}
                    className="bg-white border border-sky-100 rounded-2xl overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-sky-50 relative">
                        <img
                          src={resolveAssetUrl(item.imageUrl)}
                          alt={getItemName(item, lang)}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4">
                        <div className="text-xs text-slate-500">
                          {cat ? getCategoryName(cat, lang) : ''} · {item.available ? 'Active' : 'Hidden'}
                        </div>
                        <div className="text-sm font-bold text-[#06283D] mt-1">
                          {getItemName(item, lang)}
                        </div>
                        <div className="mt-2 text-xs font-mono-tabular text-[#0B4F6C]">
                          {item.priceEgp} EGP · €{item.priceEur.toFixed(2)} · ${item.priceUsd.toFixed(2)}
                        </div>
                      </div>
                    </div>
                    <div className="px-4 pb-4 flex items-center gap-2">
                      <button
                        onClick={() => setQuickPriceItem({ ...item })}
                        className="min-h-[40px] px-3 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{t.editPrice}</span>
                      </button>
                      <button
                        onClick={() => setEditingItem({ ...item })}
                        className="flex-1 min-h-[40px] rounded-xl bg-sky-50 border border-sky-200 text-[#0B4F6C] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-sky-100 cursor-pointer"
                      >
                        <span>{t.editMenuItem}</span>
                      </button>
                      <button
                        onClick={() => onDeleteMenuItem(item.id)}
                        className="min-h-[40px] min-w-[40px] rounded-xl border border-rose-200 text-rose-600 flex items-center justify-center hover:bg-rose-50 cursor-pointer"
                        aria-label={t.deleteItem}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 3: SMART INVENTORY & DRINK COSTING */}
      {activeTab === 'inventory' && effectivePerms.inventory && (
        <div className="space-y-6">
          {canManageCatalog && (
            <div className="bg-white border border-sky-100 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-[#06283D] mb-4">{t.addInventoryItem}</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newInvNameEn.trim() || !newInvSku.trim()) return;
                  await onSaveInventoryItem({
                    id: `inv_${Date.now()}`,
                    sku: newInvSku.trim().toUpperCase(),
                    nameAr: newInvNameAr.trim() || newInvNameEn.trim(),
                    nameEn: newInvNameEn.trim(),
                    unit: 'servings',
                    quantity: Number(newInvQty),
                    minThreshold: Number(newInvMin),
                    costPerUnitUsd: Number(newInvCostUsd) || 1.0,
                    supplier: 'Coastal Supply',
                  });
                  setNewInvNameAr('');
                  setNewInvNameEn('');
                  setNewInvSku('');
                }}
                className="grid grid-cols-1 sm:grid-cols-6 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="SKU (e.g. COF-09)"
                  value={newInvSku}
                  onChange={(e) => setNewInvSku(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Name (EN)"
                  value={newInvNameEn}
                  onChange={(e) => setNewInvNameEn(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs"
                />
                <input
                  type="text"
                  placeholder="الاسم (AR)"
                  value={newInvNameAr}
                  onChange={(e) => setNewInvNameAr(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Qty"
                  value={newInvQty}
                  onChange={(e) => setNewInvQty(Number(e.target.value))}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  step="0.05"
                  placeholder="Cost USD"
                  value={newInvCostUsd}
                  onChange={(e) => setNewInvCostUsd(Number(e.target.value))}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                />
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
                >
                  {t.addInventoryItem}
                </button>
              </form>
            </div>
          )}

          <div className="bg-white border border-sky-100 rounded-2xl overflow-x-auto">
            <table className="w-full text-start text-xs sm:text-sm">
              <thead className="bg-[#F4FAFC] border-b border-sky-100 text-slate-600">
                <tr>
                  <th className="py-3.5 px-4 text-start font-semibold">SKU</th>
                  <th className="py-3.5 px-4 text-start font-semibold">Item</th>
                  <th className="py-3.5 px-4 text-end font-semibold">Qty</th>
                  <th className="py-3.5 px-4 text-end font-semibold">{t.unitCost}</th>
                  <th className="py-3.5 px-4 text-end font-semibold">Threshold</th>
                  <th className="py-3.5 px-4 text-start font-semibold">Status</th>
                  <th className="py-3.5 px-4 text-end font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-50">
                {inventory.map((inv) => {
                  const isLow = inv.quantity <= inv.minThreshold;
                  const unitCostEgp = Math.round(inv.costPerUnitUsd * (settings.rateEgpPerUsd || 50));
                  return (
                    <tr key={inv.id} className="hover:bg-sky-50/40">
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">{inv.sku}</td>
                      <td className="py-3 px-4 font-medium text-[#06283D]">
                        <div>{lang === 'ar' ? inv.nameAr : inv.nameEn}</div>
                        <div className="text-[10px] text-slate-400">{inv.supplier}</div>
                      </td>
                      <td className="py-3 px-4 text-end font-semibold tabular-nums">
                        {inv.quantity} {inv.unit}
                      </td>
                      <td className="py-3 px-4 text-end font-mono-tabular text-xs text-slate-700">
                        ${inv.costPerUnitUsd.toFixed(2)} ({unitCostEgp} EGP)
                      </td>
                      <td className="py-3 px-4 text-end tabular-nums text-slate-500">
                        {inv.minThreshold}
                      </td>
                      <td className="py-3 px-4">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{t.lowStockAlert}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>OK</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              onSaveInventoryItem({ ...inv, quantity: inv.quantity + 10 })
                            }
                            className="min-h-[34px] px-2.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0B4F6C] hover:bg-sky-100 cursor-pointer"
                          >
                            {t.restockPlus10}
                          </button>
                          {canManageCatalog && (
                            <>
                              <button
                                onClick={() => setEditingInv({ ...inv })}
                                className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 text-[#0B4F6C] hover:bg-sky-50 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => onDeleteInventoryItem(inv.id)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Drink Costing & Profit Margin Table */}
          <div className="bg-white border border-sky-100 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#F4FAFC] border-b border-sky-100 flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#06283D]">{t.drinkCostAnalysis}</h4>
              <span className="text-xs text-slate-500">{items.length} items</span>
            </div>
            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-start text-xs">
                <thead className="bg-sky-50/50 border-b border-sky-100 text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4 text-start font-semibold">{t.itemCol}</th>
                    <th className="py-2.5 px-4 text-start font-semibold">SKU</th>
                    <th className="py-2.5 px-4 text-end font-semibold">{t.sellingPrice}</th>
                    <th className="py-2.5 px-4 text-end font-semibold">{t.unitCost}</th>
                    <th className="py-2.5 px-4 text-end font-semibold">{t.profitMargin}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-50">
                  {items.map((it) => {
                    const linkedInv = inventory.find((iv) => iv.id === it.inventoryId);
                    const costEgp = linkedInv
                      ? Math.round(linkedInv.costPerUnitUsd * (settings.rateEgpPerUsd || 50))
                      : Math.round(it.priceEgp * 0.25);
                    const marginEgp = Math.max(0, it.priceEgp - costEgp);
                    const marginPct = it.priceEgp > 0 ? Math.round((marginEgp / it.priceEgp) * 100) : 0;
                    return (
                      <tr key={`cost_${it.id}`} className="hover:bg-sky-50/40">
                        <td className="py-2.5 px-4 font-semibold text-[#06283D]">
                          {getItemName(it, lang)}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-slate-500">
                          {linkedInv?.sku || it.inventoryId || '-'}
                        </td>
                        <td className="py-2.5 px-4 text-end font-bold tabular-nums">
                          {formatMoney(it.priceEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-4 text-end tabular-nums text-rose-700">
                          {formatMoney(costEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-4 text-end font-bold tabular-nums text-emerald-700">
                          {formatMoney(marginEgp, 'EGP', lang)} ({marginPct}%)
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SALES REPORTS & FX ANALYTICS */}
      {activeTab === 'analytics' && effectivePerms.analytics && (
        <div className="space-y-6">
          {/* Controls Bar: Period Filters, Currency Conversion, Inline FX Rate Editor, Save & Print */}
          <div className="no-print bg-white border border-sky-100 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0284C7]" />
                {(
                  [
                    { id: 'daily', label: t.reportDaily },
                    { id: 'weekly', label: t.reportWeekly },
                    { id: 'monthly', label: t.reportMonthly },
                    { id: 'custom', label: t.reportCustom },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setReportPeriod(p.id)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      reportPeriod === p.id
                        ? 'bg-[#06283D] text-white'
                        : 'bg-[#F4FAFC] border border-sky-200 text-[#06283D] hover:bg-sky-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {canEditInvoices && (
                  <button
                    type="button"
                    onClick={() => setReconcileModalOpen(true)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-950 flex items-center gap-1.5 hover:bg-amber-100 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-amber-700" />
                    <span>
                      {lang === 'ar'
                        ? 'مقارنة كشوف رويال لاجون (9–11)'
                        : 'Royal Lagoon Ledger (9–11)'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyReportAction}
                  onClick={handleSaveReport}
                  className="min-h-[38px] px-4 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0B4F6C] flex items-center gap-1.5 hover:bg-sky-100 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t.saveReport}</span>
                </button>
                <button
                  type="button"
                  disabled={busyReportAction}
                  onClick={handleExportReportCsv}
                  className="min-h-[38px] px-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-1.5 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV / Excel</span>
                </button>
                <button
                  type="button"
                  disabled={busyReportAction}
                  onClick={() => handlePrintReport()}
                  className="min-h-[38px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#06283D] disabled:opacity-60 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t.exportPdf}</span>
                </button>
                {reportSavedToast && (
                  <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                    <FileCheck className="w-4 h-4" />
                    OK
                  </span>
                )}
              </div>
            </div>

            {/* Auto-orientation & save location summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#F4FAFC] border border-sky-100 rounded-xl px-3.5 py-2.5 text-[#0B4F6C]">
              <span className="font-semibold">
                {lang === 'ar'
                  ? `توجيه الصفحة التلقائي: ${autoOrientationInfo.reasonAr}`
                  : `Auto Page Layout: ${autoOrientationInfo.reasonEn}`}
              </span>
              <span className="text-slate-600">
                {lang === 'ar'
                  ? 'الحفظ: أرشيف التطبيق بالأسفل + مجلد التنزيلات/المستندات باسم التاريخ والوقت'
                  : 'Saves to: In-App Archive below + Device Downloads/Documents (timestamped filename)'}
              </span>
            </div>

            {reportActionStatus && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs flex items-start justify-between gap-3 ${
                  reportActionStatus.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <FileCheck className="w-4 h-4 shrink-0" />
                    <span>{reportActionStatus.title}</span>
                  </div>
                  <div className="text-[11px] opacity-90">{reportActionStatus.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setReportActionStatus(null)}
                  className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {reportPeriod === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-sky-50 text-xs">
                <label className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">{t.reportFrom}:</span>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="min-h-[38px] px-3 rounded-lg border border-sky-200 bg-[#F4FAFC]"
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="font-semibold text-slate-600">{t.reportTo}:</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="min-h-[38px] px-3 rounded-lg border border-sky-200 bg-[#F4FAFC]"
                  />
                </label>
              </div>
            )}

            <div className="pt-3 border-t border-sky-100 flex flex-wrap items-center justify-between gap-4">
              {/* Currency Display Mode */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReportCurrencyMode('original')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    reportCurrencyMode === 'original'
                      ? 'bg-sky-50 border-[#0284C7] text-[#06283D] font-semibold'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {t.keepOriginalCurrencies}
                </button>
                <button
                  type="button"
                  onClick={() => setReportCurrencyMode('egp')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    reportCurrencyMode === 'egp'
                      ? 'bg-sky-50 border-[#0284C7] text-[#06283D] font-semibold'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {t.convertAllToEgp}
                </button>
              </div>

              {/* Inline Editable Exchange Rates (Owner / Manager only) */}
              {canManageCatalog && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="flex items-center gap-1.5 bg-[#F4FAFC] border border-sky-200 rounded-xl px-3 min-h-[38px]">
                    <span className="text-slate-600 font-medium">{t.rateUsdToEgp}:</span>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      value={fxUsdToEgp}
                      onChange={(e) => setFxUsdToEgp(Number(e.target.value))}
                      className="w-16 bg-transparent font-bold text-[#06283D] tabular-nums focus:outline-none text-center"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 bg-[#F4FAFC] border border-sky-200 rounded-xl px-3 min-h-[38px]">
                    <span className="text-slate-600 font-medium">{t.rateEurToEgp}:</span>
                    <input
                      type="number"
                      step="0.1"
                      min="1"
                      value={fxEurToEgp}
                      onChange={(e) => setFxEurToEgp(Number(e.target.value))}
                      className="w-16 bg-transparent font-bold text-[#06283D] tabular-nums focus:outline-none text-center"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleApplyInlineFxRates}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#0284C7] text-white font-semibold hover:bg-[#0369A1] cursor-pointer"
                  >
                    {t.saveChanges}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Printable Formatted Report Container */}
          <div id="formatted-report-print-area" className="space-y-6">
            {/* Report Print Header */}
            <div className="bg-white border border-sky-100 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CoastalLogo palette={settings.logoPalette} logoUrl={settings.logoUrl} size={44} />
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#06283D]">{settings.cafeName}</h3>
                  <div className="text-xs text-slate-500">
                    {t.tabAnalytics} · {reportBounds.label}
                  </div>
                </div>
              </div>
              <div className="text-end text-xs text-slate-600 font-mono-tabular space-y-1">
                <div>
                  1 USD = {settings.rateEgpPerUsd} EGP · 1 EUR ={' '}
                  {Number(
                    ((settings.rateEgpPerUsd || 50) / (settings.rateEurPerUsd || 0.925926)).toFixed(2)
                  )}{' '}
                  EGP
                </div>
                <div>
                  {reportCurrencyMode === 'egp' ? t.convertAllToEgp : t.keepOriginalCurrencies} ·{' '}
                  {new Date().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                </div>
                <div className="inline-block px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[#0B4F6C] font-semibold">
                  {lang === 'ar'
                    ? autoOrientationInfo.orientation === 'landscape'
                      ? 'صفحة بالعرض تلقائياً (Landscape)'
                      : 'صفحة بالطول تلقائياً (Portrait)'
                    : autoOrientationInfo.orientation === 'landscape'
                      ? 'Auto Landscape'
                      : 'Auto Portrait'}
                </div>
              </div>
            </div>

            {/* KPI Cards: Revenue, Expenses, Net Profit, Orders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t.totalRevenue}</span>
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-[#06283D] tabular-nums">
                  {formatMoney(analytics.totalRevenueInActiveCurrency, reportTargetCurrency, lang)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  ≈ {formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang)}
                </div>
              </div>

              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t.totalExpenses}</span>
                  <TrendingDown className="w-4 h-4 text-rose-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-rose-700 tabular-nums">
                  {formatMoney(analytics.totalExpensesInTarget, reportTargetCurrency, lang)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  ≈ {formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang)}
                </div>
              </div>

              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t.netProfit}</span>
                  <DollarSign className="w-4 h-4 text-[#0284C7]" />
                </div>
                <div
                  className={`mt-2 text-2xl font-bold tabular-nums ${
                    analytics.netProfitAllEgp >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatMoney(analytics.netProfitInTarget, reportTargetCurrency, lang)}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  ≈ {formatMoney(analytics.netProfitAllEgp, 'EGP', lang)}
                </div>
              </div>

              <div className="bg-white border border-sky-100 rounded-2xl p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{t.ordersCount}</span>
                  <Wallet className="w-4 h-4 text-[#0B4F6C]" />
                </div>
                <div className="mt-2 text-2xl font-bold text-[#06283D] tabular-nums">
                  {analytics.ordersCount}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  {t.avgOrderValue}: {formatMoney(analytics.avgOrder, reportTargetCurrency, lang)}
                </div>
              </div>
            </div>

            {/* Treasury & Multi-Currency Breakdown Strip */}
            <div className="bg-white border border-sky-100 rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#06283D]">{t.treasuryBalance}</h4>
                <span className="text-xs font-semibold text-[#0B4F6C] bg-sky-50 border border-sky-100 px-3 py-1 rounded-lg tabular-nums">
                  {t.activeCustody}:{' '}
                  {formatMoney(
                    custodyRecords
                      .filter((c) => c.status === 'active')
                      .reduce(
                        (s, c) =>
                          s +
                          convertAmount(
                            Math.max(0, c.amount - c.spentAmount),
                            c.currency,
                            'EGP',
                            settings
                          ),
                        0
                      ),
                    'EGP',
                    lang
                  )}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(['EGP', 'EUR', 'USD'] as const).map((curr) => (
                  <div
                    key={curr}
                    className="bg-[#F4FAFC] border border-sky-100 rounded-2xl p-4 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs text-slate-500 font-semibold">{curr}</div>
                      <div className="text-lg font-bold text-[#06283D] tabular-nums mt-0.5">
                        {formatMoney(analytics.perCurrencyTotals[curr], curr, lang)}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {analytics.perCurrencyCounts[curr]} {t.ordersCount}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Zebra-Striped Tables: Top Items + Payment Methods Treasury */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-sky-100 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F4FAFC] border-b border-sky-100 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#06283D]">
                    {lang === 'ar' ? 'الأصناف الأكثر مبيعاً' : 'Top Menu Items'}
                  </h4>
                  <span className="text-xs text-slate-500">{analytics.topItems.length}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs border-collapse">
                    <thead className="bg-[#0B4F6C] text-white">
                      <tr>
                        <th className="py-2.5 px-3 text-center font-semibold">#</th>
                        <th className="py-2.5 px-4 text-start font-semibold">{t.itemCol}</th>
                        <th className="py-2.5 px-3 text-end font-semibold">
                          {lang === 'ar' ? 'الكمية' : 'Qty'}
                        </th>
                        <th className="py-2.5 px-4 text-end font-semibold">{t.totalRevenue}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {analytics.topItems.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500">
                            {t.noActiveOrder}
                          </td>
                        </tr>
                      ) : (
                        analytics.topItems.map((it, idx) => (
                          <tr
                            key={it.name}
                            className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                          >
                            <td className="py-2.5 px-3 text-center font-mono-tabular text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-[#06283D]">{it.name}</td>
                            <td className="py-2.5 px-3 text-end font-mono-tabular font-semibold">
                              {it.qty}
                            </td>
                            <td className="py-2.5 px-4 text-end font-bold tabular-nums text-[#0B4F6C]">
                              {formatMoney(it.rev, reportTargetCurrency, lang)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F4FAFC] border-b border-sky-100">
                  <h4 className="text-sm font-bold text-[#06283D]">{t.paymentMethodLabel}</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs border-collapse">
                    <thead className="bg-[#0B4F6C] text-white">
                      <tr>
                        <th className="py-2.5 px-4 text-start font-semibold">
                          {t.paymentMethodLabel}
                        </th>
                        <th className="py-2.5 px-3 text-end font-semibold">{t.ordersCount}</th>
                        <th className="py-2.5 px-4 text-end font-semibold">EGP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {(['cash', 'card', 'apple_pay', 'instapay'] as PaymentMethod[]).map((method) => (
                        <tr
                          key={method}
                          className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                        >
                          <td className="py-2.5 px-4 font-semibold text-[#06283D]">
                            {method.toUpperCase()}
                          </td>
                          <td className="py-2.5 px-3 text-end font-mono-tabular">
                            {analytics.paymentBreakdown[method] || 0}
                          </td>
                          <td className="py-2.5 px-4 text-end font-bold tabular-nums text-[#0B4F6C]">
                            {formatMoney(
                              analytics.treasuryByPaymentEgp[method] || 0,
                              'EGP',
                              lang
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Complete Daily Summary Table (includes days with 0 sales / 0 expenses) */}
            <div className="bg-white border border-sky-100 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F4FAFC] border-b border-sky-100 flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#06283D]">
                  {lang === 'ar'
                    ? `السجل اليومي الشامل لجميع أيام الفترة (${dailyReportRows.length} يوم)`
                    : `Daily Summary — All Period Days (${dailyReportRows.length})`}
                </h4>
                <span className="text-xs font-bold text-[#0B4F6C] tabular-nums">
                  {t.netProfit}: {formatMoney(analytics.netProfitAllEgp, 'EGP', lang)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-[#0B4F6C] text-white">
                    <tr>
                      <th className="py-2.5 px-3 text-start font-semibold">{t.expenseDate}</th>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {lang === 'ar' ? 'اليوم' : 'Day'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-semibold">{t.ordersCount}</th>
                      <th className="py-2.5 px-3 text-end font-semibold">
                        {t.totalRevenue} (EGP)
                      </th>
                      <th className="py-2.5 px-3 text-end font-semibold">
                        {lang === 'ar' ? 'عدد المصروفات' : 'Exp. Count'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-semibold">
                        {t.totalExpenses} (EGP)
                      </th>
                      <th className="py-2.5 px-3 text-end font-semibold">{t.netProfit} (EGP)</th>
                      <th className="py-2.5 px-3 text-center font-semibold">
                        {lang === 'ar' ? 'الحالة' : 'Status'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {dailyReportRows.map((d) => (
                      <tr
                        key={`daily_row_${d.dateKey}`}
                        className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                      >
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#06283D] whitespace-nowrap">
                          {d.dateKey}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{d.dayLabel}</td>
                        <td className="py-2.5 px-3 text-end font-mono-tabular">{d.ordersCount}</td>
                        <td className="py-2.5 px-3 text-end font-semibold tabular-nums">
                          {formatMoney(d.revenueEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-3 text-end font-mono-tabular">{d.expensesCount}</td>
                        <td className="py-2.5 px-3 text-end font-semibold tabular-nums text-rose-700">
                          {formatMoney(d.expensesEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-3 text-end font-bold tabular-nums text-[#0B4F6C]">
                          {formatMoney(d.netProfitEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              d.hasActivity
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {d.hasActivity
                              ? lang === 'ar'
                                ? 'حركة مسجلة'
                                : 'Active'
                              : lang === 'ar'
                                ? 'لا توجد حركة (0)'
                                : 'Zero (0)'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-sky-100/90 border-t-2 border-sky-200 font-bold text-[#06283D]">
                    <tr>
                      <td colSpan={2} className="py-2.5 px-3">
                        {lang === 'ar'
                          ? `الإجمالي (${dailyReportRows.length} يوم)`
                          : `Total (${dailyReportRows.length} days)`}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-tabular">
                        {analytics.ordersCount}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums">
                        {formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang)}
                      </td>
                      <td className="py-2.5 px-3 text-end font-mono-tabular">
                        {reportExpenses.length}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-rose-700">
                        {formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang)}
                      </td>
                      <td className="py-2.5 px-3 text-end tabular-nums text-[#0B4F6C]">
                        {formatMoney(analytics.netProfitAllEgp, 'EGP', lang)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Full Formatted Order Ledger Table (Zebra-Striped) */}
            <div className="bg-white border border-sky-100 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F4FAFC] border-b border-sky-100 flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#06283D]">
                  {t.tabOrders} ({reportOrders.length})
                </h4>
                <span className="text-xs font-bold text-[#0B4F6C] tabular-nums">
                  {formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-[#0B4F6C] text-white">
                    <tr>
                      <th className="py-2.5 px-3 text-start font-semibold">#</th>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {lang === 'ar' ? 'التاريخ والوقت' : 'Date & Time'}
                      </th>
                      <th className="py-2.5 px-3 text-start font-semibold">{t.roomLabel}</th>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {lang === 'ar' ? 'الأصناف' : 'Items'}
                      </th>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {t.paymentMethodLabel}
                      </th>
                      <th className="py-2.5 px-3 text-end font-semibold">Original</th>
                      <th className="py-2.5 px-3 text-end font-semibold">EGP</th>
                      <th className="py-2.5 px-3 text-center font-semibold">
                        {lang === 'ar' ? 'الحالة' : 'Status'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {reportOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-slate-500">
                          {t.noActiveOrder}
                        </td>
                      </tr>
                    ) : (
                      reportOrders.map((o) => (
                        <tr key={o.id} className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60">
                          <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#06283D] whitespace-nowrap">
                            #{o.orderNumber}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-[11px] text-slate-500 whitespace-nowrap">
                            {new Date(getOrderTimestampMs(o.createdAt)).toLocaleString(
                              lang === 'ar' ? 'ar-EG' : 'en-US'
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {t.roomLabel} {o.tableNumber} · {o.customerAlias}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-700 max-w-[260px]">
                            {o.items.map((it) => `${it.qty}x ${it.name}`).join('، ')}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                            {o.paymentMethod.toUpperCase()} ({o.paymentStatus})
                          </td>
                          <td className="py-2.5 px-3 text-end font-semibold tabular-nums whitespace-nowrap">
                            {formatMoney(o.totalAmount, o.currency, lang)}
                          </td>
                          <td className="py-2.5 px-3 text-end font-bold tabular-nums text-[#0B4F6C] whitespace-nowrap">
                            {formatMoney(
                              convertAmount(o.totalAmount, o.currency, 'EGP', settings),
                              'EGP',
                              lang
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span className="inline-block px-2 py-0.5 rounded-md bg-sky-100 text-[#0B4F6C] font-semibold text-[10px]">
                              {o.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {reportOrders.length > 0 && (
                    <tfoot className="bg-sky-100/90 border-t-2 border-sky-200 font-bold text-[#06283D]">
                      <tr>
                        <td colSpan={6} className="py-2.5 px-3">
                          {t.totalRevenue} ({reportOrders.length} {t.ordersCount})
                        </td>
                        <td className="py-2.5 px-3 text-end tabular-nums text-[#0B4F6C]">
                          {formatMoney(analytics.totalRevenueAllEgp, 'EGP', lang)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Expenses Summary Section inside Printable Report (Zebra-Striped) */}
            <div className="bg-white border border-sky-100 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#F4FAFC] border-b border-sky-100 flex items-center justify-between text-xs font-bold text-[#06283D]">
                <span>
                  {t.tabExpenses} ({reportExpenses.length})
                </span>
                <span className="text-rose-700 tabular-nums">
                  {formatMoney(analytics.totalExpensesAllEgp, 'EGP', lang)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-[#0B4F6C] text-white">
                    <tr>
                      <th className="py-2.5 px-3 text-start font-semibold">{t.expenseDate}</th>
                      <th className="py-2.5 px-3 text-start font-semibold">{t.expenseTitle}</th>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {lang === 'ar' ? 'التصنيف' : 'Category'}
                      </th>
                      <th className="py-2.5 px-3 text-start font-semibold">{t.orderNotes}</th>
                      <th className="py-2.5 px-3 text-end font-semibold">Original</th>
                      <th className="py-2.5 px-3 text-end font-semibold">EGP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {reportExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          {lang === 'ar'
                            ? 'لا توجد مصروفات مسجلة في هذه الفترة (0)'
                            : 'No expenses recorded in this period (0)'}
                        </td>
                      </tr>
                    ) : (
                      reportExpenses.map((ex) => (
                        <tr
                          key={`rep_exp_${ex.id}`}
                          className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                        >
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                            {ex.date}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#06283D]">{ex.title}</td>
                          <td className="py-2.5 px-3 text-slate-600">{ex.category}</td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                            {ex.notes || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-end tabular-nums text-rose-700 whitespace-nowrap">
                            {formatMoney(ex.amount, ex.currency, lang)}
                          </td>
                          <td className="py-2.5 px-3 text-end tabular-nums font-bold text-[#0B4F6C] whitespace-nowrap">
                            {formatMoney(
                              convertAmount(ex.amount, ex.currency, 'EGP', settings),
                              'EGP',
                              lang
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Custody Summary inside Printable Report (Zebra-Striped) */}
            {custodyRecords.length > 0 && (
              <div className="bg-white border border-sky-100 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-[#F4FAFC] border-b border-sky-100 flex items-center justify-between text-xs font-bold text-[#06283D]">
                  <span>
                    {t.tabCustody} ({custodyRecords.length})
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs border-collapse">
                    <thead className="bg-[#0B4F6C] text-white">
                      <tr>
                        <th className="py-2.5 px-3 text-start font-semibold">{t.expenseDate}</th>
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {lang === 'ar' ? 'المستلم' : 'Holder'}
                        </th>
                        <th className="py-2.5 px-3 text-start font-semibold">
                          {lang === 'ar' ? 'البيان' : 'Purpose'}
                        </th>
                        <th className="py-2.5 px-3 text-center font-semibold">
                          {lang === 'ar' ? 'الحالة' : 'Status'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-semibold">
                          {lang === 'ar' ? 'المبلغ' : 'Amount'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-semibold">
                          {lang === 'ar' ? 'المتبقي EGP' : 'Remaining EGP'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {custodyRecords.map((c) => {
                        const remEgp = convertAmount(
                          Math.max(0, c.amount - c.spentAmount),
                          c.currency,
                          'EGP',
                          settings
                        );
                        return (
                          <tr
                            key={`rep_cus_${c.id}`}
                            className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                          >
                            <td className="py-2.5 px-3 font-mono-tabular text-slate-500">{c.date}</td>
                            <td className="py-2.5 px-3 font-semibold text-[#06283D]">
                              {c.holderName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {c.title}
                              {c.notes ? ` · ${c.notes}` : ''}
                            </td>
                            <td className="py-2.5 px-3 text-center">{c.status}</td>
                            <td className="py-2.5 px-3 text-end tabular-nums">
                              {formatMoney(c.amount, c.currency, lang)}
                            </td>
                            <td className="py-2.5 px-3 text-end tabular-nums font-bold text-[#0B4F6C]">
                              {formatMoney(remEgp, 'EGP', lang)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Low Stock Inventory Alerts inside Report (Zebra-Striped) */}
            {analytics.lowStockItems.length > 0 && (
              <div className="bg-white border border-sky-100 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 text-xs font-bold text-amber-900">
                  {t.lowStockAlert} ({analytics.lowStockItems.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-start text-xs border-collapse">
                    <thead className="bg-[#0B4F6C] text-white">
                      <tr>
                        <th className="py-2.5 px-3 text-start font-semibold">{t.itemCol}</th>
                        <th className="py-2.5 px-3 text-start font-semibold">SKU</th>
                        <th className="py-2.5 px-3 text-end font-semibold">
                          {lang === 'ar' ? 'الرصيد الحالي' : 'In Stock'}
                        </th>
                        <th className="py-2.5 px-3 text-end font-semibold">
                          {lang === 'ar' ? 'الحد الأدنى' : 'Min Threshold'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {analytics.lowStockItems.map((iv) => (
                        <tr
                          key={`rep_inv_${iv.id}`}
                          className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                        >
                          <td className="py-2.5 px-3 font-semibold text-[#06283D]">
                            {lang === 'ar' ? iv.nameAr : iv.nameEn}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-slate-500">{iv.sku}</td>
                          <td className="py-2.5 px-3 text-end font-bold text-rose-700 tabular-nums">
                            {iv.quantity} {iv.unit}
                          </td>
                          <td className="py-2.5 px-3 text-end tabular-nums text-slate-600">
                            {iv.minThreshold} {iv.unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Saved Reports Archive Section (In-App Location + Re-print / Download) */}
          <div className="no-print bg-white border border-sky-100 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-3">
              <div>
                <h4 className="text-sm font-bold text-[#06283D] flex items-center gap-2">
                  <Archive className="w-4 h-4 text-[#0284C7]" />
                  <span>
                    {lang === 'ar'
                      ? `أرشيف التقارير المحفوظة داخل التطبيق (${savedReports.length})`
                      : `In-App Saved Reports Archive (${savedReports.length})`}
                  </span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-1">
                  {lang === 'ar'
                    ? 'يحفظ التطبيق التقارير في الأرشيف المحلي هنا + يصدرها بملف يحمل تاريخ ووقت الحفظ إلى مجلد التنزيلات (Downloads) أو Documents/FRESHLY-Reports على الهاتف.'
                    : 'Reports are stored in this local app archive AND exported with a timestamped filename to Downloads or Documents/FRESHLY-Reports.'}
                </p>
              </div>
            </div>

            {savedReports.length === 0 ? (
              <p className="text-xs text-slate-500 py-5 text-center">
                {lang === 'ar'
                  ? 'لا توجد تقارير محفوظة بعد. اضغط "حفظ التقرير" لحفظ نسخة مؤرخة بالتاريخ والوقت وإتاحتها للطباعة والتنزيل في أي وقت.'
                  : 'No saved reports yet. Click "Save Report" to archive a timestamped snapshot.'}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-sky-100">
                <table className="w-full text-start text-xs border-collapse">
                  <thead className="bg-[#0B4F6C] text-white">
                    <tr>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {lang === 'ar' ? 'اسم الملف (التاريخ والوقت)' : 'Filename & Timestamp'}
                      </th>
                      <th className="py-2.5 px-3 text-start font-semibold">
                        {lang === 'ar' ? 'الفترة' : 'Period'}
                      </th>
                      <th className="py-2.5 px-3 text-end font-semibold">{t.ordersCount}</th>
                      <th className="py-2.5 px-3 text-end font-semibold">{t.totalRevenue}</th>
                      <th className="py-2.5 px-3 text-end font-semibold">{t.netProfit}</th>
                      <th className="py-2.5 px-3 text-end font-semibold">
                        {lang === 'ar' ? 'إجراءات' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {savedReports.map((entry) => (
                      <tr
                        key={entry.id}
                        className="odd:bg-white even:bg-sky-50/85 hover:bg-sky-100/60"
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-mono-tabular font-bold text-[#06283D] text-[11px]">
                            {entry.filename || `${buildReportTimestampedName(`FRESHLY_Report_${entry.period}`, new Date(entry.savedAtIso))}.html`}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {new Date(entry.savedAtIso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                            {entry.orientation
                              ? ` · ${
                                  entry.orientation === 'landscape'
                                    ? lang === 'ar'
                                      ? 'بالعرض'
                                      : 'Landscape'
                                    : lang === 'ar'
                                      ? 'بالطول'
                                      : 'Portrait'
                                }`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#0B4F6C]">{entry.periodLabel}</td>
                        <td className="py-2.5 px-3 text-end font-mono-tabular">{entry.ordersCount}</td>
                        <td className="py-2.5 px-3 text-end font-bold tabular-nums">
                          {formatMoney(entry.revenueEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-3 text-end font-bold tabular-nums text-emerald-700">
                          {formatMoney(entry.netProfitEgp, 'EGP', lang)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlePrintReport(entry)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0B4F6C] text-white text-[11px] font-semibold flex items-center gap-1 hover:bg-[#06283D] cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>{lang === 'ar' ? 'طباعة' : 'Print'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const fn =
                                  entry.filename ||
                                  `${buildReportTimestampedName(`FRESHLY_Report_${entry.period}`, new Date(entry.savedAtIso))}.html`;
                                const res = await exportTextFile(
                                  fn,
                                  entry.htmlContent,
                                  'text/html;charset=utf-8',
                                  lang
                                );
                                setReportActionStatus({
                                  ok: res.ok,
                                  title: fn,
                                  detail: res.locationLabel,
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-[#0B4F6C] text-[11px] font-semibold flex items-center gap-1 hover:bg-sky-100 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>HTML</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const base = (entry.filename || entry.id).replace(/\.html$/i, '');
                                const fn = `${base}.csv`;
                                const res = await exportTextFile(
                                  fn,
                                  entry.csvContent,
                                  'text/csv;charset=utf-8;',
                                  lang
                                );
                                setReportActionStatus({
                                  ok: res.ok,
                                  title: fn,
                                  detail: res.locationLabel,
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer"
                            >
                              CSV
                            </button>
                            <button
                              type="button"
                              onClick={() => setSavedReports(deleteSavedReportFromArchive(entry.id))}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              aria-label="Delete saved report"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: UNIFIED SINGLE QR STUDIO & FULL CARD CUSTOMIZATION */}
      {activeTab === 'qr' && effectivePerms.menu && (() => {
        const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        const isLocalOrigin =
          /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
            currentOrigin
          );
        const lanQrOrigin =
          lanHubInfo?.primaryLanUrl || lanServerUrl || (isLocalOrigin ? currentOrigin : '');
        const activeQrUrl =
          qrNetworkTarget === 'lan' && lanQrOrigin
            ? `${lanQrOrigin.replace(/\/+$/, '')}/`
            : qrUrl;

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#06283D]">{t.qrStudioTitle}</h3>
              <p className="text-xs text-slate-500 mt-1">{t.qrStudioSub}</p>
            </div>

            {/* Public Online QR vs Local Wi-Fi LAN QR Selector */}
            <div className="grid grid-cols-2 gap-2 p-1.5 rounded-xl bg-[#F4FAFC] border border-sky-100">
              <button
                type="button"
                onClick={() => setQrNetworkTarget('public')}
                className={`min-h-[38px] px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  qrNetworkTarget === 'public'
                    ? 'bg-[#0B4F6C] text-white shadow-xs'
                    : 'text-[#06283D] hover:bg-white'
                }`}
              >
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'الباركود الموحد (إنترنت)' : 'Public Cloud QR'}</span>
              </button>
              <button
                type="button"
                onClick={() => setQrNetworkTarget('lan')}
                className={`min-h-[38px] px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  qrNetworkTarget === 'lan'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[#06283D] hover:bg-white'
                }`}
              >
                <Server className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'باركود الشبكة الداخلية (بدون نت)' : 'Offline LAN Wi-Fi QR'}</span>
              </button>
            </div>

            {qrNetworkTarget === 'lan' && !lanQrOrigin && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                {lang === 'ar'
                  ? 'لم يتم تحديد عنوان خادم الشبكة الداخلية بعد. انتقل إلى الإعدادات > وضع العمل بدون إنترنت والشبكة الداخلية وأدخل عنوان جهاز الكاشير (مثل http://192.168.1.50:3000).'
                  : 'No LAN Hub URL detected yet. Configure your Cashier PC LAN Hub address in Settings (e.g. http://192.168.1.50:3000).'}
              </div>
            )}

            {/* Print-ready Single Unified QR Card */}
            <div
              id="qr-card-print-area"
              className="p-6 rounded-3xl border border-sky-200 text-center text-white space-y-4"
              style={{
                background: `linear-gradient(180deg, ${activeTheme.primaryHex} 0%, ${activeTheme.primaryDarkHex} 100%)`,
              }}
            >
              <div className="bg-white rounded-2xl p-6 text-[#06283D] space-y-3">
                <div className="flex justify-center">
                  <CoastalLogo
                    palette={settingsDraft.logoPalette}
                    logoUrl={settingsDraft.qrLogoUrl || settingsDraft.logoUrl}
                    size={56}
                  />
                </div>
                <div className="text-base font-bold" style={{ color: activeTheme.primaryHex }}>
                  {settingsDraft.qrTitle?.trim() || settingsDraft.cafeName}
                </div>
                <div className="text-xs text-slate-600">
                  {settingsDraft.qrSubtitle?.trim() ||
                    (qrNetworkTarget === 'lan'
                      ? lang === 'ar'
                        ? 'منيو الشبكة الداخلية (Wi-Fi المقهى بدون إنترنت)'
                        : 'Local Wi-Fi Menu (No Internet Needed)'
                      : `${t.singleQrLabel} · ${t.noLoginBadge}`)}
                </div>
                <div className="flex justify-center py-2">
                  <QRCodeSVG value={activeQrUrl} size={185} fgColor={activeTheme.primaryHex} />
                </div>
                <div ref={qrCanvasWrapperRef} className="hidden">
                  <QRCodeCanvas value={activeQrUrl} size={300} fgColor={activeTheme.primaryHex} />
                </div>
                <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: activeTheme.accentHex }}>
                  {settingsDraft.qrHeadline?.trim() || t.qrDefaultHeadline}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-600 break-all" dir="ltr">
                  {qrNetworkTarget === 'lan' ? activeQrUrl : settingsDraft.qrFooterText?.trim() || activeQrUrl}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadQrCard}
                className="flex-1 min-h-[44px] rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#06283D] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadQrPng}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  document.body.dataset.printTarget = 'qr';
                  window.print();
                }}
                className="min-h-[44px] px-4 rounded-xl border border-sky-200 text-[#0B4F6C] text-xs sm:text-sm font-medium flex items-center gap-2 hover:bg-sky-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>{t.printQrCard}</span>
              </button>
            </div>

            {/* Pre-Printed Table QR Linking & GitHub Pages Bridge */}
            <div className="p-4 rounded-2xl bg-[#F4FAFC] border border-sky-200 space-y-3">
              <div className="flex items-center gap-3.5">
                <img
                  src={resolveAssetUrl(ORIGINAL_QR_IMAGE_PATH)}
                  alt="Original Customer Menu QR"
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-xl object-cover border border-sky-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-[#06283D]">
                    {lang === 'ar'
                      ? 'ربط الباركود المطبوع على الترابيزات (FRESHLY-MENU-)'
                      : 'Pre-Printed Table QR Link (FRESHLY-MENU-)'}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#0284C7] break-all mt-0.5" dir="ltr">
                    {ORIGINAL_QR_URL}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    {lang === 'ar'
                      ? `جميع الأقسام (${categories.length}) والأصناف (${items.length}) بالأسعار المحدثة والطلبات المباشرة مرتبطة بقاعدة البيانات بدون تسجيل دخول للعميل.`
                      : `All ${categories.length} sections and ${items.length} items with live prices & instant kitchen orders (no customer login required).`}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-sky-200/80 space-y-2.5">
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {lang === 'ar'
                    ? 'لتشغيل هذا المنيو فور مسح الكود المطبوع: إما انشر هذا المشروع على مستودع FRESHLY-MENU- مباشرة (سيُبنى تلقائياً عبر GitHub Pages)، أو حمّل ملف الجسر index.html أدناه وضعه داخل مستودع FRESHLY-MENU- ليحوّل العملاء تلقائياً لرابط GitHub Pages الخاص بالمنيو الحالي.'
                    : 'To open this exact menu from the pre-printed table QR: deploy this project to osama14492/FRESHLY-MENU-, OR download the 1-file index.html bridge below and upload it to FRESHLY-MENU-.'}
                </p>

                <div>
                  <label className="block text-[11px] font-semibold text-[#06283D] mb-1">
                    {lang === 'ar'
                      ? 'رابط المنيو المستضاف (GitHub Pages أو رابط التطبيق العام)'
                      : 'Target Hosted Menu URL (GitHub Pages)'}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={bridgeTargetUrl}
                    onChange={(e) => setBridgeTargetUrl(e.target.value)}
                    placeholder="https://osama14492.github.io/Freshly-App-AI-Studio-/"
                    className="w-full min-h-[38px] px-3 rounded-xl border border-sky-200 bg-white text-xs font-mono-tabular text-[#06283D]"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {['Freshly-App-AI-Studio-', 'Freshly-new-app', 'FRESHLY-MENU-'].map((repo) => (
                      <button
                        key={repo}
                        type="button"
                        onClick={() => setBridgeTargetUrl(`https://osama14492.github.io/${repo}/`)}
                        className="px-2 py-1 rounded-lg bg-white border border-sky-200 text-[10px] font-mono-tabular text-[#0B4F6C] hover:bg-sky-50 cursor-pointer"
                      >
                        {repo}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const html = buildMenuBridgeHtml(bridgeTargetUrl);
                      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'index.html';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'تحميل ملف index.html للجسر' : 'Download index.html Bridge'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard.writeText(buildMenuBridgeHtml(bridgeTargetUrl));
                        setCopiedBridgeHtml(true);
                        setTimeout(() => setCopiedBridgeHtml(false), 2500);
                      }
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-sky-200 bg-white text-[#0B4F6C] text-xs font-semibold flex items-center gap-1.5 hover:bg-sky-50 cursor-pointer"
                  >
                    {copiedBridgeHtml ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedBridgeHtml ? (lang === 'ar' ? 'تم النسخ' : 'Copied') : (lang === 'ar' ? 'نسخ الكود' : 'Copy HTML')}</span>
                  </button>
                  <a
                    href={ORIGINAL_QR_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl border border-sky-200 bg-white text-[#0284C7] text-xs font-semibold flex items-center gap-1.5 hover:bg-sky-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'فتح رابط الكود' : 'Test QR URL'}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Full QR Card Customizer + Complete QR Menu Preview */}
          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingSettings(true);
                try {
                  await onSaveSettings(settingsDraft);
                  setSettingsSavedMsg(true);
                  setTimeout(() => setSettingsSavedMsg(false), 3000);
                } finally {
                  setSavingSettings(false);
                }
              }}
              className="bg-white border border-sky-100 rounded-2xl p-6 space-y-4"
            >
              <h4 className="text-sm font-bold text-[#06283D] flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#0284C7]" />
                <span>{t.qrCustomizeTitle}</span>
              </h4>

              {/* QR Logo Upload */}
              <div className="p-3.5 rounded-2xl bg-[#F4FAFC] border border-sky-100 flex flex-col sm:flex-row items-center gap-4">
                <CoastalLogo
                  palette={settingsDraft.logoPalette}
                  logoUrl={settingsDraft.qrLogoUrl || settingsDraft.logoUrl}
                  size={52}
                />
                <div className="flex-1 w-full space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 min-h-[36px] px-3.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold cursor-pointer hover:bg-[#0369A1]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t.qrLogoUploadLabel}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const dataUrl = await compressImageFileToDataUrl(file);
                          setSettingsDraft({ ...settingsDraft, qrLogoUrl: dataUrl });
                        }}
                      />
                    </label>
                    {settingsDraft.qrLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setSettingsDraft({ ...settingsDraft, qrLogoUrl: '' })}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.resetDefaultLogo}</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="QR Logo Image URL (optional)..."
                    value={settingsDraft.qrLogoUrl || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, qrLogoUrl: e.target.value })}
                    className="w-full min-h-[36px] px-3 rounded-lg border border-sky-200 bg-white text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">{t.qrTitleLabel}</label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder={settingsDraft.cafeName}
                    value={settingsDraft.qrTitle || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, qrTitle: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">{t.qrSubtitleLabel}</label>
                  <input
                    type="text"
                    maxLength={160}
                    placeholder={`${t.singleQrLabel} · ${t.noLoginBadge}`}
                    value={settingsDraft.qrSubtitle || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, qrSubtitle: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">{t.qrHeadlineLabel}</label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder={t.qrDefaultHeadline}
                    value={settingsDraft.qrHeadline || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, qrHeadline: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">{t.qrFooterLabel}</label>
                  <input
                    type="text"
                    maxLength={160}
                    placeholder={t.qrDefaultFooter}
                    value={settingsDraft.qrFooterText || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, qrFooterText: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-semibold hover:bg-[#06283D] cursor-pointer flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>{t.saveQrSettings}</span>
                </button>
                {settingsSavedMsg && (
                  <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> {t.saveChanges}
                  </span>
                )}
              </div>
            </form>

            <div className="bg-white border border-sky-100 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                <h4 className="text-sm font-bold text-[#06283D]">
                  Live QR Menu Sections & Pricing ({currency})
                </h4>
                <span className="text-xs text-slate-500">{items.length} Items</span>
              </div>
              <div className="space-y-5 max-h-[360px] overflow-y-auto pe-1">
                {categories.map((cat) => {
                  const catItems = items.filter((it) => it.categoryId === cat.id);
                  return (
                    <div key={cat.id} className="space-y-2">
                      <div className="text-xs font-bold text-[#0284C7] uppercase tracking-wider">
                        {getCategoryName(cat, lang)}
                      </div>
                      <div className="divide-y divide-sky-50 border border-sky-100 rounded-xl">
                        {catItems.map((it) => (
                          <div
                            key={it.id}
                            className="p-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                          >
                            <div className="font-medium text-[#06283D]">{getItemName(it, lang)}</div>
                            <div className="font-mono-tabular text-[#0B4F6C] shrink-0">
                              {it.priceEgp} EGP · €{it.priceEur.toFixed(2)} · ${it.priceUsd.toFixed(2)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* TAB 6: SMART EXCLUSIVE DEALS, TODAY'S OFFERS TEXT & NOTIFICATIONS */}
      {activeTab === 'deals' && effectivePerms.deals && (
        <div className="space-y-6">
          {/* Today's Offers Banner Sentence Customizer */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingSettings(true);
              try {
                await onSaveSettings(settingsDraft);
                setSettingsSavedMsg(true);
                setTimeout(() => setSettingsSavedMsg(false), 3000);
              } finally {
                setSavingSettings(false);
              }
            }}
            className="bg-white border border-sky-100 rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-sm sm:text-base font-bold text-[#06283D] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#D49B2A]" />
              <span>{t.todaysOffersBannerConfig}</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.todaysOffersTitleInput}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  placeholder={t.todaysOffersTitle}
                  value={settingsDraft.todaysOffersTitle || ''}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, todaysOffersTitle: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.todaysOffersSubtitleInput}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  placeholder={t.todaysOffersSub}
                  value={settingsDraft.todaysOffersSubtitle || ''}
                  onChange={(e) =>
                    setSettingsDraft({ ...settingsDraft, todaysOffersSubtitle: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs sm:text-sm"
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[40px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t.saveBannerText}</span>
              </button>
              {settingsSavedMsg && (
                <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> {t.saveChanges}
                </span>
              )}
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!dealTitleEn.trim() || !dealCode.trim()) return;
                await onSaveDeal({
                  id: `deal_${Date.now()}`,
                  titleAr: dealTitleAr.trim() || dealTitleEn.trim(),
                  titleEn: dealTitleEn.trim(),
                  titleFr: dealTitleEn.trim(),
                  titleDe: dealTitleEn.trim(),
                  titleRu: dealTitleEn.trim(),
                  messageAr: dealMsgAr.trim() || 'عرض ساحلي حصري متاح الآن!',
                  messageEn: dealMsgEn.trim() || 'Exclusive coastal offer available now!',
                  discountPercent: Number(dealDiscount),
                  promoCode: dealCode.trim().toUpperCase(),
                  validDate: dealValidDate || getTodayDateString(),
                  active: true,
                });
                setDealTitleAr('');
                setDealTitleEn('');
                setDealMsgAr('');
                setDealMsgEn('');
              }}
              className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl p-6 space-y-4"
            >
              <h3 className="text-base font-bold text-[#06283D]">{t.createDeal}</h3>
              <input
                type="text"
                required
                placeholder="Deal Title (AR)"
                value={dealTitleAr}
                onChange={(e) => setDealTitleAr(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Deal Title (EN)"
                value={dealTitleEn}
                onChange={(e) => setDealTitleEn(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={20}
                  placeholder="Promo Code"
                  value={dealCode}
                  onChange={(e) => setDealCode(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs font-mono-tabular uppercase"
                />
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={dealDiscount}
                  onChange={(e) => setDealDiscount(Number(e.target.value))}
                  className="min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                />
                <input
                  type="date"
                  required
                  aria-label={t.offerDateLabel}
                  value={dealValidDate}
                  onChange={(e) => setDealValidDate(e.target.value)}
                  className="min-h-[42px] px-2.5 rounded-xl border border-sky-200 text-xs font-mono-tabular"
                />
              </div>
              <input
                type="text"
                placeholder="Notification Message (AR)"
                value={dealMsgAr}
                onChange={(e) => setDealMsgAr(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
              />
              <input
                type="text"
                placeholder="Notification Message (EN)"
                value={dealMsgEn}
                onChange={(e) => setDealMsgEn(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.broadcastDeal}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-sky-100 rounded-2xl p-6 space-y-3">
              <h4 className="text-sm font-bold text-[#06283D]">Active & Scheduled Deals</h4>
              {deals.map((d) => (
                <div
                  key={d.id}
                  className="p-4 rounded-xl bg-[#F4FAFC] border border-sky-100 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#06283D]">{getDealTitle(d, lang)}</div>
                    <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>
                        {d.promoCode} · -{d.discountPercent}%
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-sky-200 font-mono-tabular text-[11px]">
                        <Calendar className="w-3 h-3 text-[#0284C7]" />
                        {d.validDate || getTodayDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingDeal({ ...d })}
                      className="min-h-[36px] px-3 rounded-lg border border-sky-200 bg-white text-[#0B4F6C] text-xs font-semibold hover:bg-sky-50 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{t.editDealBtn}</span>
                    </button>
                    <input
                      type="date"
                      aria-label={t.offerDateLabel}
                      value={d.validDate || getTodayDateString()}
                      onChange={(e) => onSaveDeal({ ...d, validDate: e.target.value })}
                      className="min-h-[36px] px-2.5 rounded-lg border border-sky-200 bg-white text-xs font-mono-tabular"
                    />
                    <button
                      type="button"
                      onClick={() => onSaveDeal({ ...d, active: !d.active })}
                      className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        d.active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {d.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: CLOUD BACKUPS */}
      {activeTab === 'backups' && effectivePerms.backups && (
        <div className="space-y-5">
          <div className="bg-white border border-sky-100 rounded-2xl p-6 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Backup Snapshot Label (e.g. Pre-Weekend Menu)"
              className="flex-1 min-w-[220px] min-h-[44px] px-3.5 rounded-xl border border-sky-200 text-sm"
            />
            <button
              disabled={busyBackup}
              onClick={async () => {
                setBusyBackup(true);
                try {
                  await onCreateBackup(
                    backupLabel.trim() || `Cloud Snapshot ${new Date().toLocaleDateString()}`
                  );
                  setBackupLabel('');
                } finally {
                  setBusyBackup(false);
                }
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-medium flex items-center gap-2 hover:bg-[#06283D] cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>{t.createBackup}</span>
            </button>
            <button
              onClick={() => {
                const payload = { settings, categories, items, inventory, deals, exportedAt: new Date().toISOString() };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `freshly_backup_${Date.now()}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-sky-200 text-[#0B4F6C] text-xs sm:text-sm font-medium flex items-center gap-2 hover:bg-sky-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{t.downloadJson}</span>
            </button>
          </div>

          <div className="bg-white border border-sky-100 rounded-2xl divide-y divide-sky-100">
            {backups.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No cloud snapshots saved yet. Create your first snapshot above.
              </div>
            ) : (
              backups.map((bak) => (
                <div key={bak.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Archive className="w-4 h-4 text-[#0284C7]" />
                    <div>
                      <div className="text-sm font-semibold text-[#06283D]">{bak.label}</div>
                      <div className="text-xs text-slate-500">
                        {bak.itemCount} items · {bak.orderCount} orders · {bak.createdBy}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onRestoreBackup(bak)}
                    className="min-h-[38px] px-4 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0B4F6C] hover:bg-sky-100 cursor-pointer"
                  >
                    {t.restoreBackup}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 8: STORE SETTINGS & THERMAL PRINTER + MOBILE/APK SETUP */}
      {activeTab === 'settings' && effectivePerms.settings && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingSettings(true);
              try {
                await onSaveSettings(settingsDraft);
                setSettingsSavedMsg(true);
                setTimeout(() => setSettingsSavedMsg(false), 3000);
              } finally {
                setSavingSettings(false);
              }
            }}
            className="bg-white border border-sky-100 rounded-2xl p-6 space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="text-xs font-semibold text-[#06283D] block mb-1.5">Café Name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={settingsDraft.cafeName}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, cafeName: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#06283D] block mb-1.5">Tagline</label>
                <input
                  type="text"
                  maxLength={160}
                  value={settingsDraft.tagline}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-sm"
                />
              </div>
            </div>

            {/* App & Menu Theme Studio */}
            <div className="p-5 rounded-2xl bg-[#F4FAFC] border border-sky-200 space-y-3">
              <div>
                <h4 className="text-sm font-bold text-[#06283D] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#0284C7]" />
                  <span>{t.appThemesSectionTitle}</span>
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">{t.appThemesSectionSub}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(Object.keys(APP_THEMES) as AppThemeId[]).map((themeKey) => {
                  const theme = APP_THEMES[themeKey];
                  const isSelected = (settingsDraft.appTheme || 'emerald_marina') === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={async () => {
                        const nextThemeSettings = { ...settingsDraft, appTheme: themeKey };
                        setSettingsDraft(nextThemeSettings);
                        setSavingSettings(true);
                        try {
                          await onSaveSettings(nextThemeSettings);
                          setSettingsSavedMsg(true);
                          setTimeout(() => setSettingsSavedMsg(false), 3000);
                        } finally {
                          setSavingSettings(false);
                        }
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-start transition-all cursor-pointer flex flex-col gap-2.5 ${
                        isSelected
                          ? 'border-[#0284C7] bg-white ring-2 ring-[#0284C7]/25 shadow-sm'
                          : 'border-sky-100 bg-white/85 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-6 h-6 rounded-lg border border-black/10 shadow-2xs"
                            style={{ backgroundColor: theme.primaryHex }}
                          />
                          <span
                            className="w-6 h-6 rounded-lg border border-black/10 shadow-2xs"
                            style={{ backgroundColor: theme.accentHex }}
                          />
                          <span
                            className="w-6 h-6 rounded-lg border border-slate-300 shadow-2xs"
                            style={{ backgroundColor: theme.pageBgHex }}
                          />
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-[#0284C7] shrink-0" />
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#06283D]">
                          {getThemeDisplayName(theme, lang)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                          {lang === 'ar' ? theme.descAr : theme.descEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logo Recoloring Palette & Custom Brand Logo Upload */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#06283D] block mb-2.5">
                  {t.logoPaletteLabel}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(Object.keys(LOGO_PALETTES) as LogoPalette[]).map((palKey) => {
                    const p = LOGO_PALETTES[palKey];
                    const active = settingsDraft.logoPalette === palKey;
                    return (
                      <button
                        key={palKey}
                        type="button"
                        onClick={() => setSettingsDraft({ ...settingsDraft, logoPalette: palKey })}
                        className={`p-3 rounded-2xl border flex items-center gap-3 text-start transition-all cursor-pointer ${
                          active ? 'border-[#0284C7] bg-sky-50' : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <CoastalLogo palette={palKey} logoUrl={settingsDraft.logoUrl} size={36} />
                        <span className="text-xs font-semibold text-[#06283D]">
                          {lang === 'ar' ? p.nameAr : p.nameEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#F4FAFC] border border-sky-100 flex flex-col sm:flex-row items-center gap-4">
                <CoastalLogo
                  palette={settingsDraft.logoPalette}
                  logoUrl={settingsDraft.logoUrl}
                  variant="goldCrest"
                  size={64}
                />
                <div className="flex-1 w-full space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-xl bg-[#0284C7] text-white text-xs font-semibold cursor-pointer hover:bg-[#0369A1]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t.uploadLogoLabel}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const dataUrl = await compressImageFileToDataUrl(file);
                          setSettingsDraft({ ...settingsDraft, logoUrl: dataUrl });
                        }}
                      />
                    </label>
                    {settingsDraft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setSettingsDraft({ ...settingsDraft, logoUrl: '' })}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.resetDefaultLogo}</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Logo Image URL (optional)..."
                    value={settingsDraft.logoUrl || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, logoUrl: e.target.value })}
                    className="w-full min-h-[36px] px-3 rounded-lg border border-sky-200 bg-white text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Exchange Rates & Taxes */}
            <div>
              <div className="text-xs font-semibold text-[#06283D] mb-2.5">{t.exchangeRatesLabel}</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Default Currency</label>
                  <select
                    value={settingsDraft.defaultCurrency}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        defaultCurrency: e.target.value as Currency,
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs font-semibold"
                  >
                    <option value="EGP">EGP</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">{t.rateUsdToEgp}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={settingsDraft.rateEgpPerUsd}
                    onChange={(e) => {
                      const nextUsd = Math.max(1, Number(e.target.value));
                      const curEurToEgp = (settingsDraft.rateEgpPerUsd || 50) / (settingsDraft.rateEurPerUsd || 0.925926);
                      setSettingsDraft({
                        ...settingsDraft,
                        rateEgpPerUsd: nextUsd,
                        rateEurPerUsd: Number((nextUsd / Math.max(1, curEurToEgp)).toFixed(6)),
                      });
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">{t.rateEurToEgp}</label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={Number(
                      ((settingsDraft.rateEgpPerUsd || 50) / (settingsDraft.rateEurPerUsd || 0.925926)).toFixed(2)
                    )}
                    onChange={(e) => {
                      const nextEurToEgp = Math.max(1, Number(e.target.value));
                      setSettingsDraft({
                        ...settingsDraft,
                        rateEurPerUsd: Number(((settingsDraft.rateEgpPerUsd || 50) / nextEurToEgp).toFixed(6)),
                      });
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Tax %</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={settingsDraft.taxPercent}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, taxPercent: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Service %</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={settingsDraft.serviceFeePercent}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        serviceFeePercent: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Thermal Settings */}
            <div>
              <div className="text-xs font-semibold text-[#06283D] mb-2.5">{t.thermalSettingsLabel}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Paper Width</label>
                  <select
                    value={settingsDraft.thermalWidth}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        thermalWidth: e.target.value as '58mm' | '80mm',
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs font-semibold"
                  >
                    <option value="58mm">58mm</option>
                    <option value="80mm">80mm</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Receipt Footer</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={settingsDraft.receiptFooter}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, receiptFooter: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Order Alert Ringtone & Background Monitor Settings */}
            <div className="p-5 rounded-2xl bg-[#F4FAFC] border border-sky-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#06283D] flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-[#0284C7]" />
                    <span>
                      {lang === 'ar'
                        ? 'تنبيهات الطلبات وتغيير نغمة الرنين'
                        : 'Order Alerts & Custom Ringtone'}
                    </span>
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'ar'
                      ? 'اختر نغمة التنبيه للطلبات الجديدة وجرّبها مباشرة. تعمل في التطبيق وإشعارات الأندرويد.'
                      : 'Choose and preview the incoming order alert ringtone for both in-app and Android notifications.'}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-sky-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsDraft.soundAlertsEnabled)}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        soundAlertsEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#0284C7]"
                  />
                  <span className="text-xs font-bold text-[#06283D]">
                    {lang === 'ar' ? 'تفعيل صوت تنبيه الطلبات' : 'Enable Order Sound Alerts'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ORDER_ALERT_TONES.map((tone) => {
                  const activeTone: OrderAlertTone =
                    (settingsDraft.orderAlertTone as OrderAlertTone) || 'maritime_bell';
                  const isSelected = activeTone === tone.id;
                  return (
                    <div
                      key={tone.id}
                      onClick={() => {
                        setSettingsDraft({ ...settingsDraft, orderAlertTone: tone.id });
                        setActiveOrderAlertTone(tone.id);
                        previewOrderAlertTone(tone.id);
                      }}
                      className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-[#0284C7] bg-white ring-2 ring-[#0284C7]/25 shadow-sm'
                          : 'border-sky-100 bg-white/85 hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#06283D]">
                            {lang === 'ar' ? tone.labelAr : tone.labelEn}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {lang === 'ar' ? tone.descAr : tone.descEn}
                          </div>
                        </div>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-[#0284C7] shrink-0" />}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-sky-50">
                        <span className="text-[10px] font-semibold text-slate-500">
                          {isSelected
                            ? lang === 'ar'
                              ? 'النغمة المختارة'
                              : 'Active Ringtone'
                            : lang === 'ar'
                            ? 'اضغط للاختيار'
                            : 'Tap to select'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            previewOrderAlertTone(tone.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0B4F6C] text-[11px] font-semibold cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'تجربة' : 'Preview'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs text-slate-600">
                  <div className="font-bold text-[#06283D]">
                    {lang === 'ar'
                      ? 'تشغيل الإشعارات في الخلفية وقفل الشاشة'
                      : 'Background & Lock-Screen Order Monitoring'}
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {lang === 'ar'
                      ? 'عند تفعيل الإشعارات، يعمل التطبيق كمراقب حي في الخلفية عند تصغيره أو قفل الشاشة. لإبقائه شغالاً دائماً على أندرويد: افتح معلومات التطبيق > البطارية > اختر "بلا قيود" (Unrestricted) وتجنب إغلاقه بالسحب الكامل.'
                      : 'Keeps live order alerts running while minimized or screen-locked via Foreground Service. For best reliability on Android, set Battery usage to Unrestricted and keep the app minimized rather than swiped away.'}
                  </p>
                  {notifTestResult && (
                    <div className="text-[11px] font-semibold text-[#0284C7] pt-0.5">
                      {notifTestResult}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const selectedTone = settingsDraft.orderAlertTone || 'maritime_bell';
                    setActiveOrderAlertTone(selectedTone);
                    previewOrderAlertTone(selectedTone);
                    const perm = await requestBackgroundNotificationPermission();
                    if (perm === 'granted') {
                      if (isCapacitorNative()) {
                        await ensureNativeNotificationChannel(selectedTone);
                        await startNativeBackgroundMonitor(lang);
                      }
                      await showBackgroundNotification(
                        `${settingsDraft.cafeName} · ${lang === 'ar' ? 'اختبار تنبيه الطلب' : 'Order Alert Test'}`,
                        lang === 'ar'
                          ? 'النغمة والإشعارات جاهزة للعمل في الخلفية'
                          : 'Selected ringtone & background alerts are active',
                        `test-alert-${Date.now()}`,
                        '/',
                        selectedTone
                      );
                      setNotifTestResult(
                        lang === 'ar'
                          ? 'تم إرسال إشعار تجريبي وتفعيل المراقبة في الخلفية بنجاح.'
                          : 'Test notification dispatched & background monitor started.'
                      );
                    } else {
                      setNotifTestResult(
                        lang === 'ar'
                          ? 'يرجى السماح بإذن الإشعارات من إعدادات الهاتف للتطبيق.'
                          : 'Please enable notification permission in phone App Info settings.'
                      );
                    }
                    setTimeout(() => setNotifTestResult(null), 5000);
                  }}
                  className="shrink-0 min-h-[40px] px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ar' ? 'تجربة إشعار الخلفية الآن' : 'Test Background Alert Now'}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[44px] px-6 rounded-xl bg-[#0B4F6C] text-white text-sm font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
              {settingsSavedMsg && (
                <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Saved
                </span>
              )}
            </div>
          </form>

          {/* Offline Mode & Internal Local Network (LAN Hub) Settings */}
          <div className="bg-white border border-sky-100 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-700">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#06283D]">
                    {lang === 'ar'
                      ? 'العمل بدون إنترنت والشبكة الداخلية (LAN Hub + Offline)'
                      : 'Offline Mode & Internal Wi-Fi Network (LAN Hub)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {lang === 'ar'
                      ? 'تشغيل الكاشير والمطبخ وهواتف العملاء على نفس شبكة Wi-Fi أو الهوتسبوت بدون إنترنت، مع مزامنة تلقائية مع السحابة فور توفر الإنترنت.'
                      : 'Run Cashier, Kitchen & Customer phones over local Wi-Fi/Hotspot with zero internet, plus automatic cloud sync whenever internet returns.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onSyncOfflineQueue}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0B4F6C] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? `مزامنة الآن (${pendingSyncCount + (lanHubInfo?.counts.unsyncedOrders || 0)})`
                    : `Sync Now (${pendingSyncCount + (lanHubInfo?.counts.unsyncedOrders || 0)})`}
                </span>
              </button>
            </div>

            {/* Connection Status Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F4FAFC] border border-sky-100 flex items-center justify-between">
                <span className="font-medium text-[#06283D]">
                  {lang === 'ar' ? 'حالة الإنترنت (السحابة)' : 'Internet (Cloud)'}
                </span>
                <span className={`font-bold ${isBrowserOnline ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isBrowserOnline
                    ? lang === 'ar'
                      ? 'متصل'
                      : 'Online'
                    : lang === 'ar'
                    ? 'غير متصل'
                    : 'Offline'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F4FAFC] border border-sky-100 flex items-center justify-between">
                <span className="font-medium text-[#06283D]">
                  {lang === 'ar' ? 'خادم الشبكة الداخلية (LAN)' : 'Internal LAN Hub'}
                </span>
                <span className={`font-bold ${lanConnected ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {lanConnected
                    ? lang === 'ar'
                      ? `متصل (${lanHubInfo?.sseClients || 1})`
                      : `Connected (${lanHubInfo?.sseClients || 1})`
                    : lang === 'ar'
                    ? 'غير متصل'
                    : 'Not Connected'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F4FAFC] border border-sky-100 flex items-center justify-between">
                <span className="font-medium text-[#06283D]">
                  {lang === 'ar' ? 'عمليات بانتظار الرفع' : 'Pending Cloud Sync'}
                </span>
                <span className="font-mono-tabular font-bold text-[#0B4F6C]">
                  {pendingSyncCount +
                    (lanHubInfo?.counts.unsyncedOrders || 0) +
                    (lanHubInfo?.counts.unsyncedExpenses || 0) +
                    (lanHubInfo?.counts.unsyncedCustody || 0)}
                </span>
              </div>
            </div>

            {/* 3-Way Network Mode Selector */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#06283D]">
                {lang === 'ar' ? 'وضع التشغيل والشبكة:' : 'Active Network Mode:'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'hybrid' as NetworkMode,
                    titleAr: 'هجين: إنترنت + شبكة داخلية (موصى به)',
                    titleEn: 'Hybrid: Cloud + LAN (Recommended)',
                    descAr: 'يعمل في الحالتين معاً ويزامن الطلبات والأسعار تلقائياً.',
                    descEn: 'Works both online & on local Wi-Fi with automatic bidirectional sync.',
                  },
                  {
                    id: 'lan' as NetworkMode,
                    titleAr: 'شبكة داخلية فقط (بدون إنترنت)',
                    titleEn: 'Internal LAN Only (Offline Wi-Fi)',
                    descAr: 'يعتمد كلياً على الشبكة الداخلية والتخزين المحلي دون انتظار الإنترنت.',
                    descEn: 'Zero internet wait; instant local Wi-Fi hub & cache operation.',
                  },
                  {
                    id: 'cloud' as NetworkMode,
                    titleAr: 'إنترنت وسحابة فقط',
                    titleEn: 'Internet / Cloud Only',
                    descAr: 'اتصال مباشر بقاعدة بيانات السحابة (Firebase) بدون خادم محلي.',
                    descEn: 'Direct Cloud Firestore sync without local LAN hub.',
                  },
                ].map((opt) => {
                  const selected = networkMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeNetworkMode?.(opt.id)}
                      className={`p-3 rounded-xl border-2 text-start transition-all cursor-pointer ${
                        selected
                          ? 'border-[#0284C7] bg-sky-50/70 shadow-xs'
                          : 'border-sky-100 bg-[#F8FBFD] hover:border-sky-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#06283D]">
                          {lang === 'ar' ? opt.titleAr : opt.titleEn}
                        </span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-[#0284C7] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        {lang === 'ar' ? opt.descAr : opt.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* LAN Hub Server URL & Auto-Detected IPs */}
            <div className="p-4 rounded-xl bg-[#F4FAFC] border border-sky-100 space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#06283D] mb-1">
                  {lang === 'ar'
                    ? 'عنوان جهاز الخادم على الشبكة الداخلية (لربط تطبيق الأندرويد والأجهزة الأخرى)'
                    : 'Cashier LAN Hub URL (to link Android APK & other Wi-Fi devices)'}
                </label>
                <p className="text-[11px] text-slate-600">
                  {lang === 'ar'
                    ? 'شغّل النظام على كمبيوتر الكاشير بنفس شبكة Wi-Fi، ثم أدخل عنوانه المحلي هنا في تطبيق الأندرويد أو التابلت (مثال: http://192.168.1.50:3000).'
                    : 'Run the server on the Cashier PC on the same Wi-Fi, then enter its LAN IP URL here inside Android APKs or kitchen tablets (e.g. http://192.168.1.50:3000).'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={lanUrlInput}
                  onChange={(e) => setLanUrlInput(e.target.value)}
                  placeholder="http://192.168.1.50:3000"
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-sky-200 bg-white text-xs font-mono-tabular text-[#06283D]"
                />
                <button
                  type="button"
                  disabled={testingLan}
                  onClick={async () => {
                    setTestingLan(true);
                    setLanTestStatus(null);
                    try {
                      onChangeLanServerUrl?.(lanUrlInput);
                      const info = await fetchLanInfo(lanUrlInput);
                      if (info) {
                        setLanTestStatus({
                          ok: true,
                          msg:
                            lang === 'ar'
                              ? `تم الاتصال بنجاح بخادم الشبكة (${info.primaryLanUrl || lanUrlInput}) · الطلبات: ${info.counts.orders}`
                              : `Connected to LAN Hub (${info.primaryLanUrl || lanUrlInput}) · Orders: ${info.counts.orders}`,
                        });
                      } else {
                        setLanTestStatus({
                          ok: false,
                          msg:
                            lang === 'ar'
                              ? 'تعذر الوصول لعنوان الخادم المحدد — تأكد أن الأجهزة على نفس الواي فاي وأن الخادم يعمل.'
                              : 'Could not reach LAN Hub at that URL — ensure devices share the same Wi-Fi and the server is running.',
                        });
                      }
                    } finally {
                      setTestingLan(false);
                    }
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>
                    {testingLan
                      ? lang === 'ar'
                        ? 'جاري الاختبار...'
                        : 'Testing...'
                      : lang === 'ar'
                      ? 'حفظ واختبار الاتصال'
                      : 'Save & Test LAN'}
                  </span>
                </button>
                {lanUrlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setLanUrlInput('');
                      onChangeLanServerUrl?.('');
                      setLanTestStatus(null);
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {lang === 'ar' ? 'تلقائي' : 'Auto'}
                  </button>
                )}
              </div>

              {lanTestStatus && (
                <div
                  className={`p-2.5 rounded-lg text-xs font-semibold ${
                    lanTestStatus.ok
                      ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border border-rose-200 text-rose-700'
                  }`}
                >
                  {lanTestStatus.msg}
                </div>
              )}

              {lanHubInfo && lanHubInfo.lanUrls.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-[#06283D]">
                    {lang === 'ar'
                      ? 'عناوين هذا الخادم المكتشفة على الشبكة الداخلية:'
                      : 'Detected Local Wi-Fi URLs on this Hub:'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {lanHubInfo.lanUrls.map((entry) => (
                      <div
                        key={entry.url}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 text-[11px]"
                      >
                        <code dir="ltr" className="font-mono-tabular font-bold text-[#0B4F6C]">
                          {entry.url}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            setLanUrlInput(entry.url);
                            onChangeLanServerUrl?.(entry.url);
                          }}
                          className="px-2 py-0.5 rounded bg-sky-50 text-[#0284C7] font-bold hover:bg-sky-100 cursor-pointer"
                        >
                          {lang === 'ar' ? 'تطبيق' : 'Use'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (typeof navigator !== 'undefined' && navigator.clipboard) {
                              navigator.clipboard.writeText(entry.url);
                              setCopiedLanUrl(entry.url);
                              setTimeout(() => setCopiedLanUrl(null), 2000);
                            }
                          }}
                          className="p-1 text-slate-500 hover:text-[#0B4F6C] cursor-pointer"
                          title="Copy"
                        >
                          {copiedLanUrl === entry.url ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Mobile App / PWA & Android APK Readiness (Admin / Cashier Settings Only) */}
          <div className="bg-white border border-sky-100 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-[#0284C7]">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#06283D]">{t.apkReadinessTitle}</h3>
                <p className="text-xs text-slate-500">{t.apkReadinessSub}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
      )}

      {/* TAB 9: SHIFT Z-REPORT AUTOMATION */}
      {activeTab === 'shifts' && effectivePerms.shifts && (() => {
        const selectedShift =
          shifts.find((s) => s.id === selectedShiftId) || openShift || shifts[0] || null;
        const previewShift: ShiftReport | null = selectedShift
          ? selectedShift.status === 'open' && openShift && selectedShift.id === openShift.id
            ? {
                ...openShift,
                totalOrders: liveShiftMetrics.shiftOrders.length,
                totalConvertedEgp: liveShiftMetrics.totalConvertedEgp,
                totalsByCurrency: liveShiftMetrics.totalsByCurrency,
                totalsByPayment: liveShiftMetrics.totalsByPayment,
                expectedCashEgp: liveShiftMetrics.expectedCashEgp,
                closingCashEgp: closingCashInput,
                varianceEgp: Number((closingCashInput - liveShiftMetrics.expectedCashEgp).toFixed(2)),
              }
            : selectedShift
          : null;
        const liveVariance = openShift
          ? Number((closingCashInput - liveShiftMetrics.expectedCashEgp).toFixed(2))
          : 0;

        return (
          <div className="space-y-6">
            <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Open / Close Shift Control Card */}
              <div className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                  <h3 className="text-base font-bold text-[#06283D]">{t.tabShifts}</h3>
                  {openShift ? (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                      OPEN · {openShift.shiftNumber}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-600">
                      NO ACTIVE SHIFT
                    </span>
                  )}
                </div>

                {!openShift ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (busyShift) return;
                      setBusyShift(true);
                      try {
                        await onOpenShift(Math.max(0, Number(openingCashInput) || 0), openShiftNotes);
                        setOpenShiftNotes('');
                      } finally {
                        setBusyShift(false);
                      }
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="text-xs font-semibold text-[#06283D] block mb-1.5">
                        {t.openingCash}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        required
                        value={openingCashInput}
                        onChange={(e) => setOpeningCashInput(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-sky-200 text-sm font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#06283D] block mb-1.5">
                        {t.orderNotes}
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={openShiftNotes}
                        onChange={(e) => setOpenShiftNotes(e.target.value)}
                        placeholder="Morning / Evening Shift"
                        className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busyShift}
                      className="w-full min-h-[46px] rounded-xl bg-[#0B4F6C] text-white text-sm font-semibold hover:bg-[#06283D] cursor-pointer"
                    >
                      {t.openShift}
                    </button>
                  </form>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (busyShift) return;
                      setBusyShift(true);
                      try {
                        await onCloseShift(openShift, {
                          closingCashEgp: Math.max(0, Number(closingCashInput) || 0),
                          expectedCashEgp: liveShiftMetrics.expectedCashEgp,
                          varianceEgp: liveVariance,
                          totalOrders: liveShiftMetrics.shiftOrders.length,
                          totalConvertedEgp: liveShiftMetrics.totalConvertedEgp,
                          totalsByCurrency: liveShiftMetrics.totalsByCurrency,
                          totalsByPayment: liveShiftMetrics.totalsByPayment,
                          notes: closeShiftNotes.trim() || openShift.notes,
                        });
                        setCloseShiftNotes('');
                      } finally {
                        setBusyShift(false);
                      }
                    }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
                        <div className="text-slate-500">{t.openingCash}</div>
                        <div className="text-sm font-bold text-[#06283D] tabular-nums mt-0.5">
                          {formatMoney(openShift.openingCashEgp, 'EGP', lang)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F4FAFC] border border-sky-100">
                        <div className="text-slate-500">{t.expectedCash}</div>
                        <div className="text-sm font-bold text-[#0B4F6C] tabular-nums mt-0.5">
                          {formatMoney(liveShiftMetrics.expectedCashEgp, 'EGP', lang)}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-[#06283D] block mb-1.5">
                        {t.closingCash}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        required
                        value={closingCashInput}
                        onChange={(e) => setClosingCashInput(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3.5 rounded-xl border border-sky-200 text-sm font-bold tabular-nums"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs">
                      <span className="font-semibold text-[#06283D]">{t.cashVariance}</span>
                      <span
                        className={`font-bold tabular-nums ${
                          liveVariance === 0
                            ? 'text-emerald-700'
                            : liveVariance > 0
                              ? 'text-[#0284C7]'
                              : 'text-rose-700'
                        }`}
                      >
                        {liveVariance > 0 ? '+' : ''}
                        {formatMoney(liveVariance, 'EGP', lang)}
                      </span>
                    </div>

                    <input
                      type="text"
                      maxLength={240}
                      value={closeShiftNotes}
                      onChange={(e) => setCloseShiftNotes(e.target.value)}
                      placeholder={t.orderNotes}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
                    />

                    <button
                      type="submit"
                      disabled={busyShift}
                      className="w-full min-h-[46px] rounded-xl bg-[#06283D] text-white text-sm font-semibold hover:bg-[#0B4F6C] cursor-pointer"
                    >
                      {t.closeShift}
                    </button>
                  </form>
                )}
              </div>

              {/* Shift History List */}
              <div className="lg:col-span-7 bg-white border border-sky-100 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                  <h4 className="text-sm font-bold text-[#06283D]">Z-Reports ({shifts.length})</h4>
                  {previewShift && (
                    <button
                      type="button"
                      onClick={() => handlePrintShiftZReport(previewShift)}
                      className="min-h-[38px] px-4 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#06283D] cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.printZReport}</span>
                    </button>
                  )}
                </div>

                {shifts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No shifts recorded yet. Open your first cashier shift on the left.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[340px] overflow-y-auto pe-1">
                    {shifts.map((sh) => {
                      const active = previewShift?.id === sh.id;
                      return (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => setSelectedShiftId(sh.id)}
                          className={`w-full text-start p-3.5 rounded-xl border transition-colors flex flex-wrap items-center justify-between gap-3 cursor-pointer ${
                            active
                              ? 'border-[#0284C7] bg-sky-50'
                              : 'border-sky-100 bg-[#F4FAFC] hover:bg-sky-50/70'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-[#06283D] font-mono-tabular">
                              {sh.shiftNumber} · {sh.status.toUpperCase()}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {sh.openedBy}
                              {sh.closedBy ? ` → ${sh.closedBy}` : ''}
                            </div>
                          </div>
                          <div className="text-end text-xs">
                            <div className="font-bold text-[#0B4F6C] tabular-nums">
                              {formatMoney(
                                sh.status === 'open' && openShift?.id === sh.id
                                  ? liveShiftMetrics.totalConvertedEgp
                                  : sh.totalConvertedEgp,
                                'EGP',
                                lang
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {sh.status === 'open' && openShift?.id === sh.id
                                ? liveShiftMetrics.shiftOrders.length
                                : sh.totalOrders}{' '}
                              {t.ordersCount}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Formatted Printable Z-Report Preview */}
            {previewShift && (
              <div
                id="formatted-shift-print-area"
                className="bg-white border border-sky-100 rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-100 pb-4">
                  <div className="flex items-center gap-3">
                    <CoastalLogo palette={settings.logoPalette} logoUrl={settings.logoUrl} size={42} />
                    <div>
                      <h3 className="text-base font-bold text-[#06283D]">
                        {settings.cafeName} · {previewShift.shiftNumber}
                      </h3>
                      <div className="text-xs text-slate-500">
                        Z-Report ({previewShift.status.toUpperCase()}) · Opened by {previewShift.openedBy}
                        {previewShift.closedBy ? ` · Closed by ${previewShift.closedBy}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 font-mono-tabular text-end">
                    <div>
                      {previewShift.closedAtIso
                        ? new Date(previewShift.closedAtIso).toLocaleString()
                        : new Date().toLocaleString()}
                    </div>
                    <div>
                      {previewShift.totalOrders} {t.ordersCount}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-[#F4FAFC] border border-sky-100">
                    <div className="text-slate-500">{t.openingCash}</div>
                    <div className="text-base font-bold text-[#06283D] tabular-nums mt-1">
                      {formatMoney(previewShift.openingCashEgp, 'EGP', lang)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F4FAFC] border border-sky-100">
                    <div className="text-slate-500">{t.expectedCash}</div>
                    <div className="text-base font-bold text-[#0B4F6C] tabular-nums mt-1">
                      {formatMoney(previewShift.expectedCashEgp, 'EGP', lang)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F4FAFC] border border-sky-100">
                    <div className="text-slate-500">{t.closingCash}</div>
                    <div className="text-base font-bold text-[#06283D] tabular-nums mt-1">
                      {formatMoney(previewShift.closingCashEgp, 'EGP', lang)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F4FAFC] border border-sky-100">
                    <div className="text-slate-500">{t.cashVariance}</div>
                    <div className="text-base font-bold text-[#0284C7] tabular-nums mt-1">
                      {previewShift.varianceEgp > 0 ? '+' : ''}
                      {formatMoney(previewShift.varianceEgp, 'EGP', lang)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-sky-100 overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#F4FAFC] border-b border-sky-100 font-bold text-[#06283D]">
                      Currency Totals
                    </div>
                    <table className="w-full text-start text-xs border-collapse">
                      <tbody>
                        {(['EGP', 'EUR', 'USD'] as const).map((c) => (
                          <tr key={c} className="odd:bg-white even:bg-sky-50/85">
                            <td className="py-2 px-4 text-slate-600 font-medium">{c}</td>
                            <td className="py-2 px-4 text-end font-bold tabular-nums text-[#06283D]">
                              {formatMoney(previewShift.totalsByCurrency?.[c] || 0, c, lang)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="rounded-xl border border-sky-100 overflow-hidden">
                    <div className="px-4 py-2.5 bg-[#F4FAFC] border-b border-sky-100 font-bold text-[#06283D]">
                      {t.paymentMethodLabel} (EGP Eq.)
                    </div>
                    <table className="w-full text-start text-xs border-collapse">
                      <tbody>
                        {(['cash', 'card', 'apple_pay', 'instapay'] as const).map((pm) => (
                          <tr key={pm} className="odd:bg-white even:bg-sky-50/85">
                            <td className="py-2 px-4 text-slate-600 font-medium">{pm.toUpperCase()}</td>
                            <td className="py-2 px-4 text-end font-bold tabular-nums text-[#0B4F6C]">
                              {formatMoney(previewShift.totalsByPayment?.[pm] || 0, 'EGP', lang)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 10: EMPLOYEE ACCOUNTS, GRANULAR PERMISSIONS (RBAC) & AUDIT TRAIL */}
      {activeTab === 'staff_audit' && canManageStaff && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Create Employee Account / Edit Permissions Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanEmail = staffEmailInput.trim().toLowerCase();
                if (!cleanEmail || savingStaff) return;
                setSavingStaff(true);
                try {
                  const explicitUid = staffUidInput.trim();
                  const existingStaffByEmail = staffMembers.find(
                    (m) => m.email.toLowerCase() === cleanEmail
                  );
                  if (explicitUid || existingStaffByEmail) {
                    await onSaveStaffMember({
                      uid: explicitUid || existingStaffByEmail!.id,
                      email: cleanEmail,
                      displayName: staffNameInput.trim() || cleanEmail.split('@')[0],
                      role: staffRoleInput,
                      permissions: staffPermsInput,
                      active: staffActiveInput,
                    });
                  } else {
                    await onSaveStaffInvite({
                      id: editingInviteId || undefined,
                      email: cleanEmail,
                      displayName: staffNameInput.trim() || cleanEmail.split('@')[0],
                      role: staffRoleInput,
                      permissions: staffPermsInput,
                      active: staffActiveInput,
                    });
                  }
                  setStaffUidInput('');
                  setStaffNameInput('');
                  setStaffEmailInput('');
                  setEditingInviteId(null);
                  setStaffRoleInput('cashier');
                  setStaffPermsInput(getDefaultPermissionsForRole('cashier'));
                  setStaffActiveInput(true);
                } finally {
                  setSavingStaff(false);
                }
              }}
              className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#0284C7]" />
                  <h3 className="text-base font-bold text-[#06283D]">{t.createEmployeeTitle}</h3>
                </div>
                {(staffUidInput || editingInviteId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStaffUidInput('');
                      setStaffNameInput('');
                      setStaffEmailInput('');
                      setEditingInviteId(null);
                      setStaffRoleInput('cashier');
                      setStaffPermsInput(getDefaultPermissionsForRole('cashier'));
                      setStaffActiveInput(true);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {t.close}
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                placeholder={t.employeeName}
                value={staffNameInput}
                onChange={(e) => setStaffNameInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
              />

              <input
                type="email"
                required
                placeholder="Staff Google Email (example@gmail.com)"
                value={staffEmailInput}
                onChange={(e) => setStaffEmailInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-sky-200 text-xs"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={staffRoleInput}
                  onChange={(e) => {
                    const nextRole = e.target.value as StaffRole;
                    setStaffRoleInput(nextRole);
                    setStaffPermsInput(getDefaultPermissionsForRole(nextRole));
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-xs font-semibold"
                >
                  <option value="owner">{t.roleOwner}</option>
                  <option value="manager">{t.roleManager}</option>
                  <option value="cashier">{t.roleCashier}</option>
                  <option value="barista">{t.roleBarista}</option>
                </select>

                <label className="min-h-[42px] px-3 rounded-xl border border-sky-200 bg-[#F4FAFC] flex items-center justify-between text-xs font-semibold text-[#06283D] cursor-pointer">
                  <span>{t.accountActiveLabel}</span>
                  <input
                    type="checkbox"
                    checked={staffActiveInput}
                    onChange={(e) => setStaffActiveInput(e.target.checked)}
                    className="w-4 h-4 accent-[#0B4F6C]"
                  />
                </label>
              </div>

              <input
                type="text"
                placeholder="Firebase UID (Optional — auto-activates on Google Sign-In)"
                value={staffUidInput}
                onChange={(e) => setStaffUidInput(e.target.value)}
                className="w-full min-h-[38px] px-3.5 rounded-xl border border-sky-200 text-[11px] font-mono-tabular bg-slate-50/60"
              />

              {/* 12 Granular Permission Checkboxes */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#06283D]">
                  <KeyRound className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{t.permissionsLabel}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 bg-[#F4FAFC] border border-sky-100 rounded-xl p-3">
                  {ALL_PERMISSION_KEYS.map((permKey) => (
                    <label
                      key={permKey}
                      className="flex items-center gap-2 text-[11px] font-medium text-[#06283D] cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={staffPermsInput[permKey]}
                        onChange={(e) =>
                          setStaffPermsInput((prev) => ({
                            ...prev,
                            [permKey]: e.target.checked,
                          }))
                        }
                        className="w-3.5 h-3.5 accent-[#0B4F6C] shrink-0"
                      />
                      <span className="truncate">{permissionLabels[permKey]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingStaff}
                className="w-full min-h-[44px] rounded-xl bg-[#0B4F6C] text-white text-xs sm:text-sm font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </form>

            {/* Staff Directory & Created Employee Invites */}
            <div className="lg:col-span-7 space-y-4">
              {staffInvites.length > 0 && (
                <div className="bg-white border border-sky-100 rounded-2xl p-6 space-y-3">
                  <h4 className="text-sm font-bold text-[#06283D]">
                    {t.pendingInvitesTitle} ({staffInvites.length})
                  </h4>
                  <div className="divide-y divide-sky-100">
                    {staffInvites.map((inv) => {
                      const enabledKeys = ALL_PERMISSION_KEYS.filter((k) => inv.permissions?.[k]);
                      return (
                        <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#06283D]">{inv.displayName}</span>
                              <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0B4F6C]">
                                {roleLabels[inv.role]}
                              </span>
                              {!inv.active && (
                                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                                  Paused
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-600">{inv.email}</div>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {enabledKeys.map((k) => (
                                <span
                                  key={k}
                                  className="px-1.5 py-0.5 rounded bg-[#F4FAFC] border border-sky-100 text-[10px] text-[#05384C]"
                                >
                                  {permissionLabels[k]}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingInviteId(inv.id);
                                setStaffUidInput('');
                                setStaffNameInput(inv.displayName);
                                setStaffEmailInput(inv.email);
                                setStaffRoleInput(inv.role);
                                setStaffPermsInput(
                                  resolveEffectivePermissions(inv.role, inv.permissions)
                                );
                                setStaffActiveInput(inv.active);
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg border border-sky-200 bg-sky-50 text-[#0B4F6C] text-xs font-semibold hover:bg-sky-100 cursor-pointer"
                            >
                              {t.editPermissionsBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteStaffInvite(inv.id)}
                              className="min-h-[34px] min-w-[34px] rounded-lg border border-rose-200 text-rose-600 flex items-center justify-center hover:bg-rose-50 cursor-pointer"
                              aria-label={t.deleteItem}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-white border border-sky-100 rounded-2xl p-6 space-y-3">
                <h4 className="text-sm font-bold text-[#06283D]">
                  {t.staffRolesTitle} ({staffMembers.length})
                </h4>
                {staffMembers.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Owner account is active. Create employee accounts above using their Google Email & custom permissions.
                  </p>
                ) : (
                  <div className="divide-y divide-sky-100">
                    {staffMembers.map((st) => {
                      const perms = resolveEffectivePermissions(st.role, st.permissions);
                      const enabledKeys = ALL_PERMISSION_KEYS.filter((k) => perms[k]);
                      return (
                        <div key={st.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[#06283D]">
                                {st.displayName || st.email}
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0B4F6C]">
                                {roleLabels[st.role]}
                              </span>
                              {st.active === false && (
                                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                                  Disabled
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">{st.email}</div>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {enabledKeys.map((k) => (
                                <span
                                  key={k}
                                  className="px-1.5 py-0.5 rounded bg-[#F4FAFC] border border-sky-100 text-[10px] text-[#05384C]"
                                >
                                  {permissionLabels[k]}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingInviteId(null);
                                setStaffUidInput(st.id);
                                setStaffNameInput(st.displayName || st.email.split('@')[0]);
                                setStaffEmailInput(st.email);
                                setStaffRoleInput(st.role);
                                setStaffPermsInput(perms);
                                setStaffActiveInput(st.active !== false);
                              }}
                              className="min-h-[36px] px-3 rounded-lg border border-sky-200 bg-sky-50 text-[#0B4F6C] text-xs font-semibold hover:bg-sky-100 cursor-pointer"
                            >
                              {t.editPermissionsBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteStaffMember(st.id)}
                              className="min-h-[36px] min-w-[36px] rounded-lg border border-rose-200 text-rose-600 flex items-center justify-center hover:bg-rose-50 cursor-pointer"
                              aria-label={t.deleteItem}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Immutable Audit Trail */}
          <div className="bg-white border border-sky-100 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#0284C7]" />
                <h4 className="text-sm font-bold text-[#06283D]">
                  {t.auditLogTitle} ({auditLogs.length})
                </h4>
              </div>
              <input
                type="search"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="min-h-[38px] px-3.5 rounded-xl border border-sky-200 text-xs w-full sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-[#F4FAFC] border-b border-sky-100 text-slate-600">
                  <tr>
                    <th className="py-3 px-3 text-start font-semibold">Time</th>
                    <th className="py-3 px-3 text-start font-semibold">Staff</th>
                    <th className="py-3 px-3 text-start font-semibold">Action</th>
                    <th className="py-3 px-3 text-start font-semibold">Target</th>
                    <th className="py-3 px-3 text-start font-semibold">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-50">
                  {auditLogs
                    .filter((lg) => {
                      if (!auditSearch.trim()) return true;
                      const q = auditSearch.toLowerCase();
                      return (
                        lg.actorEmail.toLowerCase().includes(q) ||
                        lg.action.toLowerCase().includes(q) ||
                        lg.summary.toLowerCase().includes(q) ||
                        lg.targetId.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 60)
                    .map((lg) => (
                      <tr key={lg.id} className="hover:bg-sky-50/40">
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                          {new Date(getOrderTimestampMs(lg.createdAt)).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#06283D]">{lg.actorEmail}</div>
                          <div className="text-[10px] text-[#0284C7] uppercase">{lg.actorRole}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#0B4F6C]">
                          {lg.action}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular text-slate-600">
                          {lg.targetType}/{lg.targetId}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{lg.summary}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MENU ITEM EDITOR MODAL (5-Language + Photo Upload) */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingItem(true);
              try {
                await onSaveMenuItem(editingItem);
                setEditingItem(null);
              } finally {
                setSavingItem(false);
              }
            }}
            className="w-full max-w-2xl bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#06283D]">{t.editMenuItem}</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {t.close}
              </button>
            </div>

            {/* Live Image Preview + Upload */}
            <div className="flex flex-col sm:flex-row items-center gap-4 bg-[#F4FAFC] p-4 rounded-2xl border border-sky-100">
              <img
                src={resolveAssetUrl(editingItem.imageUrl)}
                alt="Preview"
                referrerPolicy="no-referrer"
                className="w-28 h-24 rounded-xl object-cover bg-sky-100 shrink-0"
              />
              <div className="flex-1 w-full space-y-2">
                <label className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#0284C7] text-white text-xs font-semibold cursor-pointer hover:bg-[#0369A1]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.uploadPhoto}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const dataUrl = await compressImageFileToDataUrl(file);
                      setEditingItem({ ...editingItem, imageUrl: dataUrl });
                    }}
                  />
                </label>
                <div className="flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="Or paste image URL..."
                    value={editingItem.imageUrl}
                    onChange={(e) => setEditingItem({ ...editingItem, imageUrl: e.target.value })}
                    className="w-full min-h-[36px] px-3 rounded-lg border border-sky-200 bg-white text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Category & Prices */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Category</label>
                <select
                  value={editingItem.categoryId}
                  onChange={(e) => setEditingItem({ ...editingItem, categoryId: e.target.value })}
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-sky-200 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getCategoryName(c, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Price USD ($)</label>
                <input
                  type="number"
                  step="0.05"
                  value={editingItem.priceUsd}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, priceUsd: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Price EGP</label>
                <input
                  type="number"
                  step="1"
                  value={editingItem.priceEgp}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, priceEgp: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Price EUR (€)</label>
                <input
                  type="number"
                  step="0.05"
                  value={editingItem.priceEur}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, priceEur: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs tabular-nums"
                />
              </div>
            </div>

            {/* 5-Language Names */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="الاسم بالعربية"
                value={editingItem.nameAr}
                onChange={(e) => setEditingItem({ ...editingItem, nameAr: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
              />
              <input
                type="text"
                required
                placeholder="English Name"
                value={editingItem.nameEn}
                onChange={(e) => setEditingItem({ ...editingItem, nameEn: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
              />
              <input
                type="text"
                placeholder="Nom Français (optional)"
                value={editingItem.nameFr}
                onChange={(e) => setEditingItem({ ...editingItem, nameFr: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
              />
              <input
                type="text"
                placeholder="Deutscher Name (optional)"
                value={editingItem.nameDe}
                onChange={(e) => setEditingItem({ ...editingItem, nameDe: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs"
              />
              <input
                type="text"
                placeholder="Название (RU - optional)"
                value={editingItem.nameRu}
                onChange={(e) => setEditingItem({ ...editingItem, nameRu: e.target.value })}
                className="min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs sm:col-span-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <textarea
                rows={2}
                placeholder="الوصف بالعربية"
                value={editingItem.descAr}
                onChange={(e) => setEditingItem({ ...editingItem, descAr: e.target.value })}
                className="p-2.5 rounded-xl border border-sky-200 text-xs"
              />
              <textarea
                rows={2}
                placeholder="English Description"
                value={editingItem.descEn}
                onChange={(e) => setEditingItem({ ...editingItem, descEn: e.target.value })}
                className="p-2.5 rounded-xl border border-sky-200 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-medium text-[#06283D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.available}
                    onChange={(e) => setEditingItem({ ...editingItem, available: e.target.checked })}
                  />
                  <span>Available in QR Menu</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingItem.featured)}
                    onChange={(e) => setEditingItem({ ...editingItem, featured: e.target.checked })}
                  />
                  <span>{t.featuredLabel} ({t.todaysOffersTitle})</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={savingItem}
                className="min-h-[44px] px-6 rounded-xl bg-[#0B4F6C] text-white text-sm font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QUICK PRICE EDITOR MODAL */}
      {quickPriceItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingItem(true);
              try {
                await onSaveMenuItem(quickPriceItem);
                setQuickPriceItem(null);
              } finally {
                setSavingItem(false);
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#06283D]">{t.editPrice}</h3>
                <p className="text-xs text-slate-500">{getItemName(quickPriceItem, lang)}</p>
              </div>
              <button
                type="button"
                onClick={() => setQuickPriceItem(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">EGP</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={quickPriceItem.priceEgp}
                  onChange={(e) =>
                    setQuickPriceItem({ ...quickPriceItem, priceEgp: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">EUR (€)</label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={quickPriceItem.priceEur}
                  onChange={(e) =>
                    setQuickPriceItem({ ...quickPriceItem, priceEur: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">USD ($)</label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={quickPriceItem.priceUsd}
                  onChange={(e) =>
                    setQuickPriceItem({ ...quickPriceItem, priceUsd: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-sky-200 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const usd = Number((quickPriceItem.priceEgp / (settings.rateEgpPerUsd || 50)).toFixed(2));
                const eurToEgp = (settings.rateEgpPerUsd || 50) / (settings.rateEurPerUsd || 0.925926);
                const eur = Number((quickPriceItem.priceEgp / Math.max(1, eurToEgp)).toFixed(2));
                setQuickPriceItem({ ...quickPriceItem, priceUsd: usd, priceEur: eur });
              }}
              className="w-full min-h-[38px] rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0B4F6C] hover:bg-sky-100 cursor-pointer"
            >
              Sync EUR & USD from EGP ({settings.rateEgpPerUsd} EGP/USD)
            </button>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickPriceItem(null)}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="min-h-[42px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INVOICE & PAST ORDER EDITOR MODAL */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (editingOrder.items.length === 0) return;
              setSavingOrder(true);
              try {
                const nextCreatedIso = orderDateInput
                  ? new Date(orderDateInput).toISOString()
                  : typeof editingOrder.createdAt === 'string'
                    ? editingOrder.createdAt
                    : new Date(getOrderTimestampMs(editingOrder.createdAt)).toISOString();
                const payloadOrder: CafeOrder = {
                  ...editingOrder,
                  createdAt: nextCreatedIso,
                };
                if (isNewPastOrder) {
                  await onSavePastOrder(payloadOrder, true);
                } else {
                  await onSavePastOrder(payloadOrder, false);
                }
                setEditingOrder(null);
                setIsNewPastOrder(false);
              } finally {
                setSavingOrder(false);
              }
            }}
            className="w-full max-w-2xl bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#06283D]">
                  {isNewPastOrder ? t.addPastOrder : t.editInvoice} · #{editingOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  {t.roomLabel} {editingOrder.tableNumber} · {editingOrder.customerAlias}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingOrder(null);
                  setIsNewPastOrder(false);
                }}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Date/Time, Room, Guest, Currency, Status, Payment */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">{t.orderDateTime}</label>
                <input
                  type="datetime-local"
                  value={orderDateInput}
                  onChange={(e) => setOrderDateInput(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-sky-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">{t.roomLabel}</label>
                <input
                  type="text"
                  required
                  value={editingOrder.tableNumber}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, tableNumber: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Guest</label>
                <input
                  type="text"
                  value={editingOrder.customerAlias}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, customerAlias: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Currency</label>
                <select
                  value={editingOrder.currency}
                  onChange={(e) =>
                    setEditingOrder(
                      recalculateOrderDraft(editingOrder, e.target.value as Currency)
                    )
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-semibold"
                >
                  <option value="EGP">EGP</option>
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Status</label>
                <select
                  value={editingOrder.status}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, status: e.target.value as OrderStatus })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-semibold"
                >
                  <option value="pending">{t.statusPending}</option>
                  <option value="preparing">{t.statusPreparing}</option>
                  <option value="ready">{t.statusReady}</option>
                  <option value="served">{t.statusServed}</option>
                  <option value="cancelled">{t.statusCancelled}</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">{t.paymentMethodLabel}</label>
                <select
                  value={editingOrder.paymentMethod}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      paymentMethod: e.target.value as PaymentMethod,
                    })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                >
                  <option value="card">Card</option>
                  <option value="apple_pay">Apple Pay</option>
                  <option value="instapay">InstaPay</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Payment Status</label>
                <select
                  value={editingOrder.paymentStatus}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      paymentStatus: e.target.value as PaymentStatus,
                    })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                >
                  <option value="paid">Paid</option>
                  <option value="pending_cash">Pending Cash</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>

            {/* Editable Invoice Line Items (Qty & Unit Price) */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-[#06283D]">Items & Unit Prices ({editingOrder.currency})</div>
              {editingOrder.items.map((line, idx) => (
                <div
                  key={`${line.itemId}_${idx}`}
                  className="grid grid-cols-12 gap-2 items-center bg-[#F4FAFC] border border-sky-100 rounded-xl p-2.5 text-xs"
                >
                  <input
                    type="text"
                    value={line.name}
                    onChange={(e) => {
                      const nextItems = editingOrder.items.map((x, i) =>
                        i === idx ? { ...x, name: e.target.value } : x
                      );
                      setEditingOrder(recalculateOrderDraft({ ...editingOrder, items: nextItems }));
                    }}
                    className="col-span-5 min-h-[36px] px-2.5 rounded-lg border border-sky-200 bg-white font-medium"
                  />
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={line.qty}
                    onChange={(e) => {
                      const nextQty = Math.min(99, Math.max(1, Number(e.target.value) || 1));
                      const nextItems = editingOrder.items.map((x, i) =>
                        i === idx ? { ...x, qty: nextQty } : x
                      );
                      setEditingOrder(recalculateOrderDraft({ ...editingOrder, items: nextItems }));
                    }}
                    className="col-span-2 min-h-[36px] px-2 rounded-lg border border-sky-200 bg-white text-center tabular-nums font-semibold"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={line.unitPrice}
                    onChange={(e) => {
                      const nextPrice = Math.max(0, Number(e.target.value) || 0);
                      const nextItems = editingOrder.items.map((x, i) =>
                        i === idx ? { ...x, unitPrice: nextPrice } : x
                      );
                      setEditingOrder(recalculateOrderDraft({ ...editingOrder, items: nextItems }));
                    }}
                    className="col-span-3 min-h-[36px] px-2 rounded-lg border border-sky-200 bg-white text-end tabular-nums font-bold text-[#0B4F6C]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextItems = editingOrder.items.filter((_, i) => i !== idx);
                      setEditingOrder(recalculateOrderDraft({ ...editingOrder, items: nextItems }));
                    }}
                    className="col-span-2 min-h-[36px] rounded-lg border border-rose-200 text-rose-600 flex items-center justify-center hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {/* Add Item from Catalog */}
              <div className="flex gap-2 pt-1">
                <select
                  value={addLineItemId}
                  onChange={(e) => setAddLineItemId(e.target.value)}
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-sky-200 text-xs bg-white"
                >
                  <option value="">+ {t.addMenuItem}...</option>
                  {items.map((m) => (
                    <option key={m.id} value={m.id}>
                      {getItemName(m, lang)} ({m.priceEgp} EGP)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const found = items.find((m) => m.id === addLineItemId);
                    if (!found) return;
                    const price =
                      editingOrder.currency === 'USD'
                        ? found.priceUsd
                        : editingOrder.currency === 'EUR'
                          ? found.priceEur
                          : found.priceEgp;
                    const nextItems: OrderItem[] = [
                      ...editingOrder.items,
                      { itemId: found.id, name: getItemName(found, lang), qty: 1, unitPrice: price },
                    ];
                    setEditingOrder(recalculateOrderDraft({ ...editingOrder, items: nextItems }));
                    setAddLineItemId('');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-[#0B4F6C] hover:bg-sky-100 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Notes + Calculated Summary */}
            <textarea
              rows={2}
              value={editingOrder.notes}
              onChange={(e) => setEditingOrder({ ...editingOrder, notes: e.target.value })}
              placeholder={t.orderNotes}
              className="w-full p-3 rounded-xl border border-sky-200 text-xs"
            />

            <div className="bg-[#F4FAFC] border border-sky-100 rounded-2xl p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{t.subtotal}</span>
                <span className="tabular-nums font-semibold">
                  {formatMoney(editingOrder.subtotal, editingOrder.currency, lang)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t.tax} ({settings.taxPercent}%)</span>
                <span className="tabular-nums">
                  {formatMoney(editingOrder.taxAmount, editingOrder.currency, lang)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{t.serviceFee} ({settings.serviceFeePercent}%)</span>
                <span className="tabular-nums">
                  {formatMoney(editingOrder.serviceAmount, editingOrder.currency, lang)}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-sky-200 text-sm font-bold text-[#06283D]">
                <span>{t.total}</span>
                <span className="tabular-nums">
                  {formatMoney(editingOrder.totalAmount, editingOrder.currency, lang)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingOrder(null);
                  setIsNewPastOrder(false);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingOrder || editingOrder.items.length === 0}
                className="min-h-[42px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] disabled:opacity-60 cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXPENSE EDITOR MODAL (ADD / EDIT CURRENT & PAST EXPENSES) */}
      {editingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editingExpense.title.trim()) return;
              setSavingExpense(true);
              try {
                await onSaveExpense(editingExpense, isNewExpense);
                setEditingExpense(null);
              } finally {
                setSavingExpense(false);
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#06283D]">
                {isNewExpense ? t.addExpense : t.editExpense}
              </h3>
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.expenseTitle}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editingExpense.title}
                  onChange={(e) => setEditingExpense({ ...editingExpense, title: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.expenseCategory}
                  </label>
                  <select
                    value={editingExpense.category}
                    onChange={(e) =>
                      setEditingExpense({
                        ...editingExpense,
                        category: e.target.value as ExpenseItem['category'],
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-semibold"
                  >
                    <option value="ingredients">{t.catIngredients}</option>
                    <option value="utilities">{t.catUtilities}</option>
                    <option value="salaries">{t.catSalaries}</option>
                    <option value="rent">{t.catRent}</option>
                    <option value="maintenance">{t.catMaintenance}</option>
                    <option value="other">{t.catOther}</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.expenseDate}
                  </label>
                  <input
                    type="date"
                    required
                    value={editingExpense.date}
                    onChange={(e) => setEditingExpense({ ...editingExpense, date: e.target.value })}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.expenseAmount}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={editingExpense.amount}
                    onChange={(e) =>
                      setEditingExpense({ ...editingExpense, amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Currency
                  </label>
                  <select
                    value={editingExpense.currency}
                    onChange={(e) =>
                      setEditingExpense({ ...editingExpense, currency: e.target.value as Currency })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-semibold"
                  >
                    <option value="EGP">EGP</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.expenseNotes}
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={editingExpense.notes}
                  onChange={(e) => setEditingExpense({ ...editingExpense, notes: e.target.value })}
                  className="w-full p-3 rounded-xl border border-sky-200"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingExpense}
                className="min-h-[40px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INVENTORY ITEM EDITOR MODAL */}
      {editingInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingInv(true);
              try {
                await onSaveInventoryItem(editingInv);
                setEditingInv(null);
              } finally {
                setSavingInv(false);
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#06283D]">{t.editInventoryItem}</h3>
              <button
                type="button"
                onClick={() => setEditingInv(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">SKU</label>
                <input
                  type="text"
                  required
                  value={editingInv.sku}
                  onChange={(e) => setEditingInv({ ...editingInv, sku: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-mono-tabular"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Unit</label>
                <input
                  type="text"
                  required
                  value={editingInv.unit}
                  onChange={(e) => setEditingInv({ ...editingInv, unit: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Name (EN)</label>
                <input
                  type="text"
                  required
                  value={editingInv.nameEn}
                  onChange={(e) => setEditingInv({ ...editingInv, nameEn: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">الاسم (AR)</label>
                <input
                  type="text"
                  required
                  value={editingInv.nameAr}
                  onChange={(e) => setEditingInv({ ...editingInv, nameAr: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Qty</label>
                <input
                  type="number"
                  min={0}
                  value={editingInv.quantity}
                  onChange={(e) => setEditingInv({ ...editingInv, quantity: Number(e.target.value) })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Min Threshold</label>
                <input
                  type="number"
                  min={0}
                  value={editingInv.minThreshold}
                  onChange={(e) =>
                    setEditingInv({ ...editingInv, minThreshold: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Cost USD ($)</label>
                <input
                  type="number"
                  min={0}
                  step="0.05"
                  value={editingInv.costPerUnitUsd}
                  onChange={(e) =>
                    setEditingInv({ ...editingInv, costPerUnitUsd: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Supplier</label>
                <input
                  type="text"
                  value={editingInv.supplier}
                  onChange={(e) => setEditingInv({ ...editingInv, supplier: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingInv(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingInv}
                className="min-h-[40px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CUSTODY EDITOR MODAL (ACTIVE & PAST CUSTODY) */}
      {editingCustody && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editingCustody.title.trim() || !editingCustody.holderName.trim()) return;
              setSavingCustody(true);
              try {
                await onSaveCustody(editingCustody, isNewCustody);
                setEditingCustody(null);
              } finally {
                setSavingCustody(false);
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#06283D]">
                {isNewCustody ? t.addCustody : t.editCustody}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCustody(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.custodyHolder}
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editingCustody.holderName}
                  onChange={(e) =>
                    setEditingCustody({ ...editingCustody, holderName: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.custodyTitle}
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editingCustody.title}
                  onChange={(e) =>
                    setEditingCustody({ ...editingCustody, title: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.custodyDate}
                  </label>
                  <input
                    type="date"
                    required
                    value={editingCustody.date}
                    onChange={(e) =>
                      setEditingCustody({ ...editingCustody, date: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.custodyStatus}
                  </label>
                  <select
                    value={editingCustody.status}
                    onChange={(e) =>
                      setEditingCustody({
                        ...editingCustody,
                        status: e.target.value as 'active' | 'settled',
                      })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-semibold"
                  >
                    <option value="active">{t.activeLabel}</option>
                    <option value="settled">{t.settledLabel}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.custodyAmount}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={editingCustody.amount}
                    onChange={(e) =>
                      setEditingCustody({ ...editingCustody, amount: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-sky-200 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    {t.custodySpent}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    required
                    value={editingCustody.spentAmount}
                    onChange={(e) =>
                      setEditingCustody({
                        ...editingCustody,
                        spentAmount: Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-sky-200 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Currency
                  </label>
                  <select
                    value={editingCustody.currency}
                    onChange={(e) =>
                      setEditingCustody({
                        ...editingCustody,
                        currency: e.target.value as Currency,
                      })
                    }
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-sky-200 font-semibold"
                  >
                    <option value="EGP">EGP</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F4FAFC] border border-sky-100 flex items-center justify-between text-xs">
                <span className="text-slate-600 font-semibold">{t.custodyRemaining}</span>
                <span className="font-bold text-[#0B4F6C] tabular-nums">
                  {formatMoney(
                    Number((editingCustody.amount - editingCustody.spentAmount).toFixed(2)),
                    editingCustody.currency,
                    lang
                  )}
                </span>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t.expenseNotes}
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={editingCustody.notes}
                  onChange={(e) =>
                    setEditingCustody({ ...editingCustody, notes: e.target.value })
                  }
                  className="w-full p-3 rounded-xl border border-sky-200"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCustody(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingCustody}
                className="min-h-[40px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* CATEGORY PHOTO & TITLE EDITOR MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingCategory(true);
              try {
                await onSaveCategory(editingCategory);
                setEditingCategory(null);
              } finally {
                setSavingCategory(false);
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#06283D]">
                {t.changeCategoryPhoto} · {getCategoryName(editingCategory, lang)}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-sky-50 border border-sky-100">
                <img
                  src={resolveAssetUrl(
                    editingCategory.imageUrl?.trim() ||
                      CATEGORY_THUMBNAILS[editingCategory.id] ||
                      '/freshly-images/ic_classic.webp'
                  )}
                  alt={getCategoryName(editingCategory, lang)}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 min-h-[38px] px-3.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold cursor-pointer hover:bg-[#0369A1]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.uploadPhoto}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const dataUrl = await compressImageFileToDataUrl(file);
                      setEditingCategory({ ...editingCategory, imageUrl: dataUrl });
                    }}
                  />
                </label>
                {editingCategory.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setEditingCategory({ ...editingCategory, imageUrl: '' })}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.resetCategoryPhoto}</span>
                  </button>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Image URL
                </label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={editingCategory.imageUrl || ''}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, imageUrl: e.target.value })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Name (AR)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editingCategory.nameAr}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, nameAr: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Name (EN)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editingCategory.nameEn}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, nameEn: e.target.value })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingCategory}
                className="min-h-[40px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT DEAL MODAL */}
      {editingDeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingDeal(true);
              try {
                await onSaveDeal(editingDeal);
                setEditingDeal(null);
              } finally {
                setSavingDeal(false);
              }
            }}
            className="w-full max-w-md bg-white rounded-3xl border border-sky-100 shadow-2xl p-6 space-y-4 my-auto max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#06283D]">{t.editDealBtn}</h3>
              <button
                type="button"
                onClick={() => setEditingDeal(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Deal Title (AR)</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editingDeal.titleAr}
                  onChange={(e) => setEditingDeal({ ...editingDeal, titleAr: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Deal Title (EN)</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editingDeal.titleEn}
                  onChange={(e) => setEditingDeal({ ...editingDeal, titleEn: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Promo Code</label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={editingDeal.promoCode}
                    onChange={(e) =>
                      setEditingDeal({ ...editingDeal, promoCode: e.target.value.toUpperCase() })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 font-mono-tabular uppercase"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Discount %</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={editingDeal.discountPercent}
                    onChange={(e) =>
                      setEditingDeal({ ...editingDeal, discountPercent: Number(e.target.value) })
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200 tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">{t.offerDateLabel}</label>
                  <input
                    type="date"
                    value={editingDeal.validDate || getTodayDateString()}
                    onChange={(e) => setEditingDeal({ ...editingDeal, validDate: e.target.value })}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-sky-200 font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Message (AR)</label>
                <input
                  type="text"
                  maxLength={240}
                  value={editingDeal.messageAr}
                  onChange={(e) => setEditingDeal({ ...editingDeal, messageAr: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Message (EN)</label>
                <input
                  type="text"
                  maxLength={240}
                  value={editingDeal.messageEn}
                  onChange={(e) => setEditingDeal({ ...editingDeal, messageEn: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-sky-200"
                />
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-[#06283D] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingDeal.active}
                  onChange={(e) => setEditingDeal({ ...editingDeal, active: e.target.checked })}
                  className="w-4 h-4 accent-[#0284C7]"
                />
                <span>{t.accountActiveLabel}</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDeal(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={savingDeal}
                className="min-h-[40px] px-5 rounded-xl bg-[#0B4F6C] text-white text-xs font-semibold hover:bg-[#06283D] cursor-pointer"
              >
                {t.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      <RoyalLagoonReconcileModal
        open={reconcileModalOpen}
        onClose={() => setReconcileModalOpen(false)}
        lang={lang}
        orders={orders}
        expenses={expenses}
        custodyRecords={custodyRecords}
        settings={settings}
        userEmail={userEmail || 'owner'}
        onBatchImportLedger={onBatchImportLedger}
      />
    </div>
  );
};
