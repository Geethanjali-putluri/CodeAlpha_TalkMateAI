'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearUserTranslations,
  createUserTranslation,
  deleteUserTranslation,
  getUserPreferences,
  listUserTranslations,
  saveUserPreferences,
  toggleUserFavourite,
  updateUserTranslationTone,
} from '@/lib/storage/firestore';
import {
  clearLocalTranslations,
  loadLocalPreferences,
  loadLocalTranslations,
  saveLocalPreferences,
  saveLocalTranslations,
} from '@/lib/storage/local';
import type { ProviderId, ToneId } from '@/lib/languages';
import {
  DEFAULT_PREFERENCES,
  type HealthStatus,
  type StorageMode,
  type TranslationRecord,
  type UserPreferences,
} from '@/lib/types';
import { useFirebaseAuth } from './FirebaseProvider';
import { useToast } from './ToastProvider';

interface SaveTranslationInput {
  sourceText: string;
  translatedText: string;
  correctedSourceText?: string;
  sourceLang: string;
  detectedSourceLang?: string;
  targetLang: string;
  tone: ToneId;
  isFavourite?: boolean;
  usedGrammarFix: boolean;
  usedToneRefinement: boolean;
  provider: ProviderId;
}

interface TranslationsContextValue {
  records: TranslationRecord[];
  preferences: UserPreferences;
  storageMode: StorageMode;
  loadingRecords: boolean;
  health: HealthStatus | null;
  healthLoading: boolean;
  reopenDraft: TranslationRecord | null;
  localPendingSyncCount: number;
  refreshHealth: () => Promise<void>;
  saveTranslation: (input: SaveTranslationInput) => Promise<TranslationRecord>;
  toggleFavourite: (id: string) => Promise<void>;
  updateRecordTone: (
    id: string,
    payload: {
      translatedText: string;
      tone: ToneId;
      usedToneRefinement: boolean;
      provider: ProviderId;
    }
  ) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
  clearAllRecords: () => Promise<void>;
  updatePreferences: (next: UserPreferences) => Promise<void>;
  setReopenDraft: (record: TranslationRecord | null) => void;
  syncLocalToCloud: () => Promise<number>;
}

const TranslationsContext = createContext<TranslationsContextValue | null>(null);

function makeRecordId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `tx_${Date.now()}_${rand}`;
}

export function TranslationsProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useFirebaseAuth();
  const { showToast } = useToast();

  const uid = user && user.emailVerified ? user.uid : null;
  const storageMode: StorageMode = uid ? 'firebase' : 'local';

  const [records, setRecords] = useState<TranslationRecord[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [reopenDraft, setReopenDraft] = useState<TranslationRecord | null>(null);
  const [localPendingSyncCount, setLocalPendingSyncCount] = useState(0);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as HealthStatus;
        setHealth(data);
      }
    } catch {
      setHealth(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/health', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<HealthStatus>) : null))
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setHealthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setHealth(null);
        setHealthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    async function load() {
      setLoadingRecords(true);
      if (uid) {
        try {
          const [cloudRecords, cloudPrefs] = await Promise.all([
            listUserTranslations(uid),
            getUserPreferences(uid),
          ]);
          if (cancelled) return;
          setRecords(cloudRecords);
          setPreferences(cloudPrefs ?? loadLocalPreferences());
          const localOnes = loadLocalTranslations();
          setLocalPendingSyncCount(localOnes.length);
        } catch {
          if (cancelled) return;
          showToast('Could not load cloud history. Showing local storage.', 'error');
          setRecords(loadLocalTranslations());
          setPreferences(loadLocalPreferences());
        } finally {
          if (!cancelled) setLoadingRecords(false);
        }
      } else {
        setRecords(loadLocalTranslations());
        setPreferences(loadLocalPreferences());
        setLocalPendingSyncCount(0);
        setLoadingRecords(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, showToast]);

  const saveTranslation = useCallback(
    async (input: SaveTranslationInput): Promise<TranslationRecord> => {
      const nowIso = new Date().toISOString();
      const id = makeRecordId();
      const record: TranslationRecord = {
        id,
        ownerId: uid ?? undefined,
        sourceText: input.sourceText,
        translatedText: input.translatedText,
        correctedSourceText: input.correctedSourceText,
        sourceLang: input.sourceLang,
        detectedSourceLang: input.detectedSourceLang,
        targetLang: input.targetLang,
        tone: input.tone,
        isFavourite: Boolean(input.isFavourite),
        usedGrammarFix: input.usedGrammarFix,
        usedToneRefinement: input.usedToneRefinement,
        provider: input.provider,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setRecords((prev) => {
        const next = [record, ...prev];
        if (!uid) saveLocalTranslations(next);
        return next;
      });

      if (uid) {
        try {
          await createUserTranslation(uid, {
            id,
            sourceText: record.sourceText,
            translatedText: record.translatedText,
            correctedSourceText: record.correctedSourceText,
            sourceLang: record.sourceLang,
            detectedSourceLang: record.detectedSourceLang,
            targetLang: record.targetLang,
            tone: record.tone,
            isFavourite: record.isFavourite,
            usedGrammarFix: record.usedGrammarFix,
            usedToneRefinement: record.usedToneRefinement,
            provider: record.provider,
          });
        } catch {
          showToast('Saved locally for now — cloud sync failed.', 'error');
        }
      }

      return record;
    },
    [uid, showToast]
  );

  const toggleFavourite = useCallback(
    async (id: string) => {
      const target = records.find((rec) => rec.id === id);
      if (!target) return;
      const nextFav = !target.isFavourite;

      setRecords((prev) => {
        const next = prev.map((rec) =>
          rec.id === id
            ? { ...rec, isFavourite: nextFav, updatedAt: new Date().toISOString() }
            : rec
        );
        if (!uid) saveLocalTranslations(next);
        return next;
      });

      if (uid) {
        try {
          await toggleUserFavourite(uid, id, nextFav);
        } catch {
          showToast('Could not update favourite in cloud storage.', 'error');
        }
      }
      showToast(nextFav ? 'Added to favourites' : 'Removed from favourites', 'success');
    },
    [records, uid, showToast]
  );

  const updateRecordTone = useCallback(
    async (
      id: string,
      payload: {
        translatedText: string;
        tone: ToneId;
        usedToneRefinement: boolean;
        provider: ProviderId;
      }
    ) => {
      setRecords((prev) => {
        const next = prev.map((rec) =>
          rec.id === id
            ? {
                ...rec,
                translatedText: payload.translatedText,
                tone: payload.tone,
                usedToneRefinement: payload.usedToneRefinement,
                provider: payload.provider,
                updatedAt: new Date().toISOString(),
              }
            : rec
        );
        if (!uid) saveLocalTranslations(next);
        return next;
      });

      if (uid) {
        try {
          await updateUserTranslationTone(uid, id, payload);
        } catch {
          showToast('Could not sync refined translation to cloud.', 'error');
        }
      }
    },
    [uid, showToast]
  );

  const deleteRecord = useCallback(
    async (id: string) => {
      setRecords((prev) => {
        const next = prev.filter((rec) => rec.id !== id);
        if (!uid) saveLocalTranslations(next);
        return next;
      });

      if (uid) {
        try {
          await deleteUserTranslation(uid, id);
        } catch {
          showToast('Could not delete record from cloud storage.', 'error');
        }
      }
      showToast('Translation deleted', 'info');
    },
    [uid, showToast]
  );

  const clearAllRecords = useCallback(async () => {
    const ids = records.map((r) => r.id);
    setRecords([]);
    if (uid) {
      try {
        if (ids.length > 0) {
          await clearUserTranslations(uid, ids);
        }
      } catch {
        showToast('Could not clear all cloud records.', 'error');
      }
    } else {
      clearLocalTranslations();
    }
    showToast('Translation history cleared', 'info');
  }, [records, uid, showToast]);

  const updatePreferences = useCallback(
    async (next: UserPreferences) => {
      setPreferences(next);
      saveLocalPreferences(next);
      if (uid) {
        try {
          await saveUserPreferences(uid, next);
        } catch {
          showToast('Saved locally — could not sync preferences to cloud.', 'error');
          return;
        }
      }
      showToast('Preferences saved', 'success');
    },
    [uid, showToast]
  );

  const syncLocalToCloud = useCallback(async () => {
    if (!uid) return 0;
    const localItems = loadLocalTranslations();
    if (localItems.length === 0) {
      setLocalPendingSyncCount(0);
      return 0;
    }

    let synced = 0;
    for (const item of localItems) {
      const safeId = /^[a-zA-Z0-9_\-]{1,128}$/.test(item.id) ? item.id : makeRecordId();
      try {
        await createUserTranslation(uid, {
          id: safeId,
          sourceText: item.sourceText,
          translatedText: item.translatedText,
          correctedSourceText: item.correctedSourceText,
          sourceLang: item.sourceLang,
          detectedSourceLang: item.detectedSourceLang,
          targetLang: item.targetLang,
          tone: item.tone,
          isFavourite: item.isFavourite,
          usedGrammarFix: item.usedGrammarFix,
          usedToneRefinement: item.usedToneRefinement,
          provider: item.provider,
        });
        synced += 1;
      } catch {
        // Continue syncing remaining items
      }
    }

    clearLocalTranslations();
    setLocalPendingSyncCount(0);
    const updated = await listUserTranslations(uid);
    setRecords(updated);
    showToast(`Synced ${synced} local translation${synced === 1 ? '' : 's'} to Firebase`, 'success');
    return synced;
  }, [uid, showToast]);

  return (
    <TranslationsContext.Provider
      value={{
        records,
        preferences,
        storageMode,
        loadingRecords,
        health,
        healthLoading,
        reopenDraft,
        localPendingSyncCount,
        refreshHealth,
        saveTranslation,
        toggleFavourite,
        updateRecordTone,
        deleteRecord,
        clearAllRecords,
        updatePreferences,
        setReopenDraft,
        syncLocalToCloud,
      }}
    >
      {children}
    </TranslationsContext.Provider>
  );
}

export function useTranslationsStore() {
  const ctx = useContext(TranslationsContext);
  if (!ctx) throw new Error('useTranslationsStore must be used within TranslationsProvider');
  return ctx;
}
