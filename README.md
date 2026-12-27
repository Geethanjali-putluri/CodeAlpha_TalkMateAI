# TalkMate AI

**Speak any language, connect with everyone.**

TalkMate AI is a full-stack, responsive multilingual translation and communication assistant built with Next.js (App Router), React, TypeScript, Tailwind CSS, Node.js API routes, the Gemini API (`@google/genai`), and Firebase (Firestore + Google Auth).

## Which Features Work Immediately vs. Require Credentials

| Feature | Works Immediately? | Required Configuration |
| :--- | :---: | :--- |
| Responsive UI, Light/Dark mode, Searchable Language Picker | Yes | None |
| Browser Voice Input (Speech Recognition) | Yes (supported browsers) | None (Chrome/Edge/Safari support varies by language) |
| Read Aloud (Speech Synthesis, Play/Stop) | Yes | None |
| Translation History & Favourites (Local Storage fallback) | Yes | None (automatically labelled as Local Storage when signed out) |
| Cloud Sync History & Favourites across devices | Yes (Firebase provisioned) | Sign in with Google inside the app |
| Live Translation, Auto-Detection, Grammar Check & Tone Adjustment | Requires credential | `GEMINI_API_KEY` (server-side env / Settings > Secrets) |

> **Important:** TalkMate AI never uses hardcoded or fake translations. If `GEMINI_API_KEY` is missing, the app clearly informs you and shows setup guidance rather than pretending a request succeeded.

## Project Structure

```text
├── app/
│   ├── api/
│   │   ├── health/route.ts        # Reports live server configuration status (boolean flags only)
│   │   ├── translate/route.ts     # Gemini translation + auto language detection endpoint
│   │   ├── detect/route.ts        # Gemini language detection endpoint
│   │   └── refine/route.ts        # Gemini grammar correction & tone adjustment endpoint
│   ├── history/page.tsx           # Searchable, filterable Translation History view
│   ├── favourites/page.tsx        # Bookmarked Favourites view
│   ├── settings/page.tsx          # Service status, voice/defaults preferences, storage mode
│   ├── layout.tsx                 # Root layout, fonts, Theme + Firebase + Store providers
│   ├── globals.css                # Tailwind CSS v4 + @custom-variant dark configuration
│   └── page.tsx                   # Primary Translator Workspace
├── components/
│   ├── AppShell.tsx               # Collapsible sidebar + top bar + mobile drawer
│   ├── TalkMateLogo.tsx           # Overlapping speech-bubbles brand mark
│   ├── TranslatorWorkspace.tsx    # Side-by-side input/output workspace, voice, tone, grammar
│   ├── LanguageSelector.tsx       # Searchable language dropdown with Auto Detect support
│   ├── HistoryListView.tsx        # Shared list, search, filter, actions for History & Favourites
│   ├── SettingsView.tsx           # Live connection diagnostics & user defaults
│   ├── ToastProvider.tsx          # Subtle toast confirmation notifications
│   ├── ThemeProvider.tsx          # Light/dark theme state synced with localStorage
│   ├── FirebaseProvider.tsx       # Firebase Auth readiness gate + Google sign-in
│   └── TranslationsProvider.tsx   # Unified History/Favourites/Preferences store (Firestore + fallback)
├── lib/
│   ├── languages.ts               # Supported languages, BCP-47 voice locales, tone presets
│   ├── types.ts                   # Shared TypeScript interfaces
│   ├── server/
│   │   ├── env.ts                 # Server-only secret validation helper
│   │   ├── gemini.ts              # Shared @google/genai client, timeout, and error helpers
│   │   ├── rateLimit.ts           # Lightweight per-IP sliding-window rate limiter
│   │   └── validation.ts          # Zod schemas for translate, detect, and refine routes
│   ├── firebase/
│   │   ├── client.ts              # Browser-safe Firebase app/auth/firestore initializer
│   │   └── errors.ts              # Canonical OperationType & handleFirestoreError
│   └── storage/
│       ├── local.ts               # Clearly labelled localStorage fallback
│       └── firestore.ts           # Owner-scoped Firestore CRUD using serverTimestamp()
├── firebase-blueprint.json        # Intermediate data schema blueprint
├── firestore.rules                # Production Firestore security rules
└── .env.example                   # Placeholder environment variable names (no secrets)
```

## Step-by-Step Setup

### 1. Run Locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### 2. Configure Gemini API

1. In Google AI Studio, open **Settings > Secrets** (or generate an API key in AI Studio for local development).
2. Set `GEMINI_API_KEY` in your server environment (`.env.local` locally or **Settings > Secrets** in AI Studio).
3. All translation, automatic language detection, grammar correction, and tone adjustment requests run strictly server-side using `@google/genai` (`ai.interactions.create`, model `gemini-helium`, `store: false`).

### 3. Configure Firebase (Firestore & Google Authentication)

1. In this workspace, Firebase is already provisioned via `firebase-applet-config.json`.
2. For your own Firebase project:
   - Create a project in the [Firebase Console](https://console.firebase.google.com/).
   - Enable **Authentication > Sign-in method > Google**.
   - Create a **Cloud Firestore** database.
   - Deploy `firestore.rules` to protect `/users/{userId}/translations` and `/users/{userId}/preferences`.
3. Never commit `.env`, `.env.local`, `serviceAccountKey.json`, or private API keys to GitHub. `.gitignore` already excludes them.

## Security Safeguards

- All Gemini API calls run exclusively in server-side Next.js Route Handlers.
- All endpoints validate payloads with Zod, enforce per-IP rate limiting, apply request timeouts, and sanitize upstream errors.
- Firestore rules strictly isolate all records by authenticated, email-verified user ID, enforce field allowlists and size caps, and validate server timestamps.
- Please review and test `firestore.rules` before sharing your deployment broadly.
