import { DEFAULT_PREFERENCES, type TranslationRecord, type UserPreferences } from '@/lib/types';

const HISTORY_KEY = 'talkmate_translations_v1';
const PREFS_KEY = 'talkmate_preferences_v1';
const MAX_LOCAL_RECORDS = 150;

export function loadLocalTranslations(): TranslationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TranslationRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as TranslationRecord).id === 'string' &&
        typeof (item as TranslationRecord).sourceText === 'string' &&
        typeof (item as TranslationRecord).translatedText === 'string'
    );
  } catch {
    return [];
  }
}

export function saveLocalTranslations(records: TranslationRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, MAX_LOCAL_RECORDS)));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

export function clearLocalTranslations(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function loadLocalPreferences(): UserPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      defaultSourceLang:
        typeof parsed.defaultSourceLang === 'string'
          ? parsed.defaultSourceLang
          : DEFAULT_PREFERENCES.defaultSourceLang,
      defaultTargetLang:
        typeof parsed.defaultTargetLang === 'string'
          ? parsed.defaultTargetLang
          : DEFAULT_PREFERENCES.defaultTargetLang,
      defaultTone: parsed.defaultTone ?? DEFAULT_PREFERENCES.defaultTone,
      speechRate:
        typeof parsed.speechRate === 'number' && parsed.speechRate >= 0.7 && parsed.speechRate <= 1.5
          ? parsed.speechRate
          : DEFAULT_PREFERENCES.speechRate,
      autoReadAloud:
        typeof parsed.autoReadAloud === 'boolean'
          ? parsed.autoReadAloud
          : DEFAULT_PREFERENCES.autoReadAloud,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}
