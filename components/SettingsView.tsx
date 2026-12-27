'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { AUTO_DETECT_OPTION, SUPPORTED_LANGUAGES, TONE_OPTIONS, type ToneId } from '@/lib/languages';
import type { UserPreferences } from '@/lib/types';
import { useTranslationsStore } from './TranslationsProvider';
import { useFirebaseAuth } from './FirebaseProvider';
import { useToast } from './ToastProvider';

export function SettingsView() {
  const {
    health,
    healthLoading,
    refreshHealth,
    storageMode,
    preferences,
    updatePreferences,
    localPendingSyncCount,
    syncLocalToCloud,
  } = useTranslationsStore();
  const { user, signInWithGoogle, logOut, authError } = useFirebaseAuth();
  const { showToast } = useToast();

  const [edits, setEdits] = useState<Partial<UserPreferences> | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const draftPrefs: UserPreferences = edits ? { ...preferences, ...edits } : preferences;

  const setDraftPrefs = (updater: (prev: UserPreferences) => UserPreferences) => {
    setEdits((prevEdits) => {
      const base = prevEdits ? { ...preferences, ...prevEdits } : preferences;
      return updater(base);
    });
  };

  const dirty =
    draftPrefs.defaultSourceLang !== preferences.defaultSourceLang ||
    draftPrefs.defaultTargetLang !== preferences.defaultTargetLang ||
    draftPrefs.defaultTone !== preferences.defaultTone ||
    draftPrefs.speechRate !== preferences.speechRate ||
    draftPrefs.autoReadAloud !== preferences.autoReadAloud;

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    await updatePreferences(draftPrefs);
    setEdits(null);
    setSavingPrefs(false);
  };

  const handleTestVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Speech synthesis is not supported in this browser.', 'error');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      'Hello! TalkMate AI voice playback is configured at your selected speed.'
    );
    utterance.rate = draftPrefs.speechRate;
    window.speechSynthesis.speak(utterance);
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    const ok = await signInWithGoogle();
    setAuthBusy(false);
    if (ok) {
      showToast('Signed in with Google — Firebase cloud sync is active', 'success');
    } else if (authError) {
      showToast(authError, 'error');
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    await logOut();
    setAuthBusy(false);
    showToast('Signed out — switched to Local Storage fallback', 'info');
  };

  const handleSync = async () => {
    setSyncing(true);
    await syncLocalToCloud();
    setSyncing(false);
  };

  const services = [
    {
      name: 'Gemini API (@google/genai)',
      purpose:
        'Powers language translation, automatic language detection, grammar correction, and tone adjustment (/api/translate, /api/detect, /api/refine).',
      configured: Boolean(health?.geminiConfigured),
      envHint: 'GEMINI_API_KEY',
      worksWithoutKey: false,
    },
    {
      name: 'Firebase Firestore & Auth',
      purpose: 'Cross-device persistence for translation history, favourites, and preferences.',
      configured: Boolean(health?.firebaseConfigured),
      envHint: 'firebase-applet-config.json',
      worksWithoutKey: true,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Monitor live service connections, manage storage sync, and choose workspace defaults.
        </p>
      </div>

      {/* Backend Service Status */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131A2D]">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Service connections
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              API credentials stay strictly on the server environment and are never sent to the browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshHealth()}
            disabled={healthLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {services.map((service) => (
            <div
              key={service.name}
              className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {service.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {service.purpose}
                </p>
                <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                  Environment variable: {service.envHint}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 shrink-0 text-xs font-medium">
                {healthLoading ? (
                  <span className="text-slate-400">Checking...</span>
                ) : service.configured ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-700 dark:text-emerald-400">Connected</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span className="text-amber-700 dark:text-amber-400">Setup required</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400 leading-relaxed">
          Configure missing server credentials in <strong className="font-medium text-slate-800 dark:text-slate-200">Settings &gt; Secrets</strong> (or <code className="font-mono">.env.local</code> for local development) and see <code className="font-mono">README.md</code> for step-by-step instructions. Voice input, speech playback, UI preferences, and Local Storage history work immediately without external keys.
        </div>
      </section>

      {/* Storage & Cloud Sync */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131A2D]">
        <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Storage and account
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Choose where TalkMate AI saves your translation history and favourites.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              {storageMode === 'firebase' ? (
                <Cloud className="mt-0.5 h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              ) : (
                <HardDrive className="mt-0.5 h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {storageMode === 'firebase' ? 'Firebase Cloud Sync active' : 'Local Storage fallback active'}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {user
                    ? `Signed in as ${user.displayName || user.email}. Records are strictly isolated to your account.`
                    : 'Translations are currently stored only in this browser. Sign in with Google to sync to Firestore.'}
                </p>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {authBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Sign in with Google
              </button>
            )}
          </div>

          {storageMode === 'firebase' && localPendingSyncCount > 0 && (
            <div className="flex flex-col gap-2 rounded-xl bg-indigo-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:bg-indigo-950/30">
              <span className="text-xs text-indigo-900 dark:text-indigo-200">
                <strong className="tabular-nums">{localPendingSyncCount}</strong> local translation
                {localPendingSyncCount === 1 ? '' : 's'} ready to move to Firebase.
              </span>
              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={syncing}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {syncing ? 'Syncing...' : 'Sync now'}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Workspace Defaults */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131A2D]">
        <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Workspace defaults
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Choose your preferred starting languages, tone, and speech playback speed.
          </p>
        </div>

        <div className="p-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Default source language
            </span>
            <select
              value={draftPrefs.defaultSourceLang}
              onChange={(e) =>
                setDraftPrefs((prev) => ({ ...prev, defaultSourceLang: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value={AUTO_DETECT_OPTION.code}>{AUTO_DETECT_OPTION.name}</option>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Default target language
            </span>
            <select
              value={draftPrefs.defaultTargetLang}
              onChange={(e) =>
                setDraftPrefs((prev) => ({ ...prev, defaultTargetLang: e.target.value }))
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Default tone
            </span>
            <select
              value={draftPrefs.defaultTone}
              onChange={(e) =>
                setDraftPrefs((prev) => ({ ...prev, defaultTone: e.target.value as ToneId }))
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {TONE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} — {opt.description}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Speech playback speed
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {draftPrefs.speechRate.toFixed(1)}x
              </span>
            </div>
            <div className="flex items-center gap-3 pt-1.5">
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.1}
                value={draftPrefs.speechRate}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({ ...prev, speechRate: Number(e.target.value) }))
                }
                aria-label="Speech playback speed"
                className="flex-1 accent-indigo-600"
              />
              <button
                type="button"
                onClick={handleTestVoice}
                title="Test playback speed"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Test
              </button>
            </div>
          </div>

          <div className="sm:col-span-2 flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="space-y-0.5 min-w-0">
              <p id="auto-read-aloud-label" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Auto Read Aloud
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically play translated audio after each translation finishes.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draftPrefs.autoReadAloud}
              aria-labelledby="auto-read-aloud-label"
              onClick={() =>
                setDraftPrefs((prev) => ({ ...prev, autoReadAloud: !prev.autoReadAloud }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#131A2D] ${
                draftPrefs.autoReadAloud
                  ? 'bg-indigo-600'
                  : 'bg-slate-200 dark:bg-slate-700'
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform ${
                  draftPrefs.autoReadAloud ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
          {dirty && (
            <button
              type="button"
              onClick={() => setEdits(null)}
              className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSavePrefs()}
            disabled={!dirty || savingPrefs}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            {savingPrefs && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            Save preferences
          </button>
        </div>
      </section>
    </div>
  );
}
