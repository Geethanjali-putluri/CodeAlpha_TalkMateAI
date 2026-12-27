import type { ProviderId, ToneId } from './languages';

export type StorageMode = 'firebase' | 'local';

export interface TranslationRecord {
  id: string;
  ownerId?: string;
  sourceText: string;
  translatedText: string;
  correctedSourceText?: string;
  sourceLang: string;
  detectedSourceLang?: string;
  targetLang: string;
  tone: ToneId;
  isFavourite: boolean;
  usedGrammarFix: boolean;
  usedToneRefinement: boolean;
  provider: ProviderId;
  createdAt: string; // ISO string for UI serialization
  updatedAt: string;
}

export interface UserPreferences {
  defaultSourceLang: string;
  defaultTargetLang: string;
  defaultTone: ToneId;
  speechRate: number;
  autoReadAloud: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultSourceLang: 'auto',
  defaultTargetLang: 'te',
  defaultTone: 'neutral',
  speechRate: 1.0,
  autoReadAloud: true,
};

export interface HealthStatus {
  geminiConfigured: boolean;
  firebaseConfigured: boolean;
  checkedAt: string;
}

export interface ApiErrorBody {
  error: string;
  code: string;
  setupHint?: string;
}

export interface TranslateApiResponse {
  translatedText: string;
  detectedSourceLang?: string;
  targetLang: string;
  sourceLang: string;
  provider: 'gemini';
}

export interface DetectApiResponse {
  language: string;
  confidence?: number;
  languageName: string;
}

export interface GrammarRefineResponse {
  mode: 'grammar';
  correctedText: string;
  changed: boolean;
  notes: string;
}

export interface ToneRefineResponse {
  mode: 'tone';
  refinedText: string;
  appliedTone: ToneId;
  notes: string;
}
