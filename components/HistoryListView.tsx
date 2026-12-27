'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  Cloud,
  Copy,
  HardDrive,
  History,
  Loader2,
  Search,
  Star,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { getLanguageName, getToneLabel, SUPPORTED_LANGUAGES, TONE_OPTIONS } from '@/lib/languages';
import type { TranslationRecord } from '@/lib/types';
import { useTranslationsStore } from './TranslationsProvider';
import { useToast } from './ToastProvider';

interface HistoryListViewProps {
  mode: 'history' | 'favourites';
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recent';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function HistoryListView({ mode }: HistoryListViewProps) {
  const router = useRouter();
  const {
    records,
    loadingRecords,
    storageMode,
    localPendingSyncCount,
    toggleFavourite,
    deleteRecord,
    clearAllRecords,
    setReopenDraft,
    syncLocalToCloud,
  } = useTranslationsStore();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [toneFilter, setToneFilter] = useState<string>('all');
  const [langFilter, setLangFilter] = useState<string>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const isFavouritesMode = mode === 'favourites';

  const baseRecords = useMemo(
    () => (isFavouritesMode ? records.filter((r) => r.isFavourite) : records),
    [isFavouritesMode, records]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseRecords.filter((rec) => {
      if (toneFilter !== 'all' && rec.tone !== toneFilter) return false;
      if (
        langFilter !== 'all' &&
        rec.targetLang.toLowerCase() !== langFilter.toLowerCase() &&
        (rec.detectedSourceLang ?? rec.sourceLang).toLowerCase() !== langFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        rec.sourceText.toLowerCase().includes(q) ||
        rec.translatedText.toLowerCase().includes(q) ||
        getLanguageName(rec.detectedSourceLang ?? rec.sourceLang).toLowerCase().includes(q) ||
        getLanguageName(rec.targetLang).toLowerCase().includes(q)
      );
    });
  }, [baseRecords, query, toneFilter, langFilter]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied translation to clipboard', 'success');
    } catch {
      showToast('Could not access clipboard.', 'error');
    }
  };

  const handleReopen = (record: TranslationRecord) => {
    setReopenDraft(record);
    router.push('/');
  };

  const handleConfirmClear = async () => {
    setClearing(true);
    await clearAllRecords();
    setClearing(false);
    setConfirmClearOpen(false);
  };

  const handleSyncLocal = async () => {
    setSyncing(true);
    await syncLocalToCloud();
    setSyncing(false);
  };

  const hasActiveFilters = query.trim().length > 0 || toneFilter !== 'all' || langFilter !== 'all';

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {isFavouritesMode ? 'Favourites' : 'Translation History'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isFavouritesMode
              ? 'Bookmarked translations saved for quick reuse.'
              : 'Search, filter, reopen, or manage your past translations.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {storageMode === 'firebase' ? (
              <Cloud className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{storageMode === 'firebase' ? 'Firebase Cloud Sync' : 'Local Storage fallback'}</span>
          </div>

          {!isFavouritesMode && records.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:border-red-200 hover:bg-red-50 dark:border-slate-700 dark:bg-[#131A2D] dark:text-red-400 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear history
            </button>
          )}
        </div>
      </div>

      {/* Sync Banner when signed in and local records exist */}
      {storageMode === 'firebase' && localPendingSyncCount > 0 && (
        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-indigo-500/30 dark:bg-indigo-950/30">
          <div className="text-sm text-indigo-950 dark:text-indigo-100">
            You have <strong className="tabular-nums">{localPendingSyncCount}</strong> translation
            {localPendingSyncCount === 1 ? '' : 's'} stored locally on this device. Sync them to Firebase so they stay available everywhere.
          </div>
          <button
            type="button"
            onClick={() => void handleSyncLocal()}
            disabled={syncing}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {syncing ? 'Syncing...' : 'Sync to cloud'}
          </button>
        </div>
      )}

      {/* Search & Filters */}
      {baseRecords.length > 0 && (
        <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${isFavouritesMode ? 'favourites' : 'history'} by text or language...`}
              aria-label="Search translations"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/80 dark:bg-[#131A2D] dark:text-slate-100"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            aria-label="Filter by language"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/80 dark:bg-[#131A2D] dark:text-slate-200"
          >
            <option value="all">All languages</option>
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.name}
              </option>
            ))}
          </select>

          <select
            value={toneFilter}
            onChange={(e) => setToneFilter(e.target.value)}
            aria-label="Filter by tone"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700/80 dark:bg-[#131A2D] dark:text-slate-200"
          >
            <option value="all">All tones</option>
            {TONE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Records List */}
      {loadingRecords ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131A2D]"
            >
              <div className="h-3.5 w-40 rounded bg-slate-200/80 animate-pulse dark:bg-slate-800" />
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="h-10 rounded bg-slate-100 animate-pulse dark:bg-slate-800/70" />
                <div className="h-10 rounded bg-slate-100 animate-pulse dark:bg-slate-800/70" />
              </div>
            </div>
          ))}
        </div>
      ) : baseRecords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-[#131A2D]">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            {isFavouritesMode ? (
              <Star className="h-6 w-6" aria-hidden="true" />
            ) : (
              <History className="h-6 w-6" aria-hidden="true" />
            )}
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {isFavouritesMode ? 'No favourites saved yet' : 'No translation history yet'}
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {isFavouritesMode
              ? 'Tap the star icon on any translation in the workspace or history to keep it handy here.'
              : 'Completed translations are automatically saved here so you can search, revisit, and reuse them anytime.'}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
          >
            Open Translator
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-[#131A2D]">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No translations match your current filters.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setToneFilter('all');
                setLangFilter('all');
              }}
              className="mt-3 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#131A2D]">
          {filtered.map((record) => {
            const sourceName = getLanguageName(record.detectedSourceLang ?? record.sourceLang);
            const targetName = getLanguageName(record.targetLang);

            return (
              <article
                key={record.id}
                className="p-4 sm:p-5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                {/* Quiet unboxed metadata row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {sourceName} → {targetName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{getToneLabel(record.tone)}</span>
                    {record.usedGrammarFix && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Grammar checked</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatTimestamp(record.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleReopen(record)}
                      title="Reopen in Translator"
                      aria-label="Reopen in Translator"
                      className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/15 transition-colors"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Reopen
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(record.translatedText)}
                      title="Copy translation"
                      aria-label="Copy translation"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFavourite(record.id)}
                      title={record.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
                      aria-label={record.isFavourite ? 'Remove from favourites' : 'Add to favourites'}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                        record.isFavourite
                          ? 'text-amber-500 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${record.isFavourite ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteRecord(record.id)}
                      title="Delete translation"
                      aria-label="Delete translation"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:text-slate-500 dark:hover:bg-red-500/10 dark:hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Source & Translation side-by-side */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-6">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {record.sourceText}
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-50">
                    {record.translatedText}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Confirm Clear History Modal */}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-history-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-[#131A2D]">
            <h2
              id="clear-history-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Clear all translation history?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              This will permanently remove all <strong className="tabular-nums">{records.length}</strong> saved translations (including favourites) from{' '}
              {storageMode === 'firebase' ? 'your Firebase cloud history' : 'Local Storage'}. This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                disabled={clearing}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClear()}
                disabled={clearing}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors disabled:opacity-60"
              >
                {clearing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Clear all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
