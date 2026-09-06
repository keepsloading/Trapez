# Sorts Me

[![CI](https://github.com/keepsloading/SortsMe/actions/workflows/ci.yml/badge.svg)](https://github.com/keepsloading/SortsMe/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20Web-00011B.svg)](android/)
[![Privacy](https://img.shields.io/badge/Privacy-100%25%20On--Device%20(Zero%20Telemetry)-success.svg)](#privacy--security-guarantees)

**Sorts Me** is a privacy-first, 100% offline, on-device financial ledger and daily spending tracker for Android and Web. It automatically captures, parses, deduplicates, and categorizes bank SMS and payment app notifications (Google Pay, PhonePe, Paytm, CRED, HDFC, SBI, ICICI, etc.) with **zero network transmission** and **zero data leaves your device**.

Designed with a wireframe dark geometry language featuring directional trapezium containers.

---

## Key Features

- **100% Offline & Private:** Operates entirely locally. No accounts, no servers, no analytics, no network permissions required for ledger processing.
- **Automated Notification Parsing:** Background `NotificationListenerService` captures financial transactions in real time with millisecond latency.
- **Intelligent Deduplication:** Uses SHA-256 content hashes and 15-minute fuzzy matching to merge duplicate bank SMS and payment app notifications (e.g. Bank SMS + Google Pay) without double-counting.
- **Multi-Currency & Travel Ready:** Supports INR (₹), USD ($), EUR (€), and GBP (£). Detects country/timezone changes and launches a seamless **3-step Country Change flow** that preserves historical transaction currencies while setting or converting new balances and daily budgets.
- **Contextual UPI Filter:** UPI filtering is automatically enabled for India (₹) and gracefully hidden for global regions.
- **Adaptive Time Greeting:** Empathetic greetings adapted to your circadian rhythms (`Up Late, {name}?`, `Up Early, {name}?`, `Morning`, `Afternoon`, `Evening`).
- **Directional Trapezium Design Language:**
  - **▽ Inverted Trapezium (Top Wide → Bottom Narrows):** Display & Information (headers, summary cards, gauge container).
  - **⌂ Upright Trapezium (Top Narrow → Bottom Wide):** Action & Affordance (buttons, filters, search, navigation dock).
- **Export Reports:** Instant on-device export to formatted CSV and Excel (.xls) spreadsheets with multi-currency tracking.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Android System Layer                     │
│  NotificationListenerService (SmsReceiver / Bank / UPI Apps)│
└──────────────────────────────┬──────────────────────────────┘
                               │ (Android StatusBarNotification)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│             Native Transaction Engine (Kotlin)              │
│  • Content Hash Idempotency (SHA-256)                       │
│  • Financial Regex Parsers (GPay, PhonePe, Paytm, Bank SMS) │
│  • Deduplication Engine (UPI Ref ID / Fuzzy 15-min Window)   │
│  • Local SQLite Database Storage (SortsMeDbHelper)          │
└──────────────────────────────┬──────────────────────────────┘
                               │ (Bidirectional Android JS Bridge)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│             Sorts-Me Web Core (React 19 + Vite)             │
│  • Strict Integer Paise / Minor-Unit Math                   │
│  • Local IndexedDB Fallback / Sync                          │
│  • Directional Trapezium UI / SVG Wireframe Gauge           │
│  • 3-Step Country Change & Multi-Currency Engine            │
└─────────────────────────────────────────────────────────────┘
```

---

## Directory Structure

```
SortsMe/
├── .github/
│   ├── workflows/ci.yml       # Automated GitHub Actions CI workflow
│   ├── ISSUE_TEMPLATE/        # Bug report and feature request templates
│   └── pull_request_template.md
├── android/                   # Native Android wrapper & offline engine
│   ├── app/src/main/
│   │   ├── java/com/example/sortsme/
│   │   │   ├── SortsMeNotificationListener.kt  # Notification listener service
│   │   │   ├── bridge/AndroidSortsMeBridge.kt  # Native JS bridge
│   │   │   ├── db/SortsMeDbHelper.kt           # Local SQLite database
│   │   │   └── engine/NativeTransactionEngine.kt# Kotlin ingestion pipeline
│   │   ├── assets/dist/public/                 # Bundled offline web assets
│   │   └── AndroidManifest.xml
│   └── build.gradle.kts
├── artifacts/sorts-me/        # Frontend web application (React + Vite + Tailwind)
│   ├── src/
│   │   ├── components/        # App shell, custom navbar, SVG icons
│   │   ├── engine/            # Ledger, parsers, bridge, currency, dedup, db
│   │   │   ├── __tests__/     # 14 automated unit tests
│   │   │   ├── currency.ts    # Multi-currency conversion & offline exchange rates
│   │   │   ├── ledger.ts      # TransactionLedger & balance calculation
│   │   │   ├── parsers/       # App & bank SMS parser registry
│   │   │   └── dedup.ts       # Idempotency and fuzzy merge engine
│   │   ├── pages/             # Home, History, Edit, Onboarding, Country-Change
│   │   └── lib/               # Export utilities (CSV & Excel XML)
│   └── package.json
├── icons/                     # Brand vectors and icon components
├── DESIGN.md                  # Design system specification and trapezium conventions
├── LICENSE                    # Apache 2.0 License
└── README.md
```

---

## Getting Started

### Web Application

```bash
# 1. Navigate to web directory
cd artifacts/sorts-me

# 2. Install dependencies
npm install

# 3. Run automated tests (14 passing tests)
npm test

# 4. Start local development server
npm run dev
```

Visit `http://localhost:3000` in your browser.

### Android Application

```bash
# Build debug APK locally
cd android
./gradlew assembleDebug
```

The APK will be generated at `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Privacy & Security Guarantees

1. **Zero External API Calls:** No financial data, amounts, or notification texts are ever transmitted over the network.
2. **On-Device Storage Only:** Transactions are stored strictly in local Android SQLite or browser IndexedDB.
3. **Pausable Listener:** Android Notification Listener can be disabled at any time from system settings.
4. **Clean Exports:** Exports to CSV or Excel remain on-device and trigger standard Android share/save dialogs without cloud upload.

---

## License

This project is licensed under the [Apache 2.0 License](LICENSE).
