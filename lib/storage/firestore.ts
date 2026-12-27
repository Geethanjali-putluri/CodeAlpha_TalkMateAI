'use client';

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MAX_TEXT_LENGTH, MAX_TRANSLATED_LENGTH, type ProviderId, type ToneId } from '@/lib/languages';
import { DEFAULT_PREFERENCES, type TranslationRecord, type UserPreferences } from '@/lib/types';
import { db } from '@/lib/firebase/client';
import { handleFirestoreError, OperationType } from '@/lib/firebase/errors';

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function sanitizeLangCode(code: string, fallback: string): string {
  const cleaned = code.replace(/[^a-zA-Z\-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export interface CreateTranslationInput {
  id: string;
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
}

function buildCreatePayload(uid: string, input: CreateTranslationInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    sourceText: input.sourceText.slice(0, MAX_TEXT_LENGTH),
    translatedText: input.translatedText.slice(0, MAX_TRANSLATED_LENGTH),
    sourceLang: sanitizeLangCode(input.sourceLang, 'auto'),
    targetLang: sanitizeLangCode(input.targetLang, 'en'),
    tone: input.tone,
    isFavourite: Boolean(input.isFavourite),
    usedGrammarFix: Boolean(input.usedGrammarFix),
    usedToneRefinement: Boolean(input.usedToneRefinement),
    provider: input.provider,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.correctedSourceText && input.correctedSourceText.trim().length > 0) {
    payload.correctedSourceText = input.correctedSourceText.slice(0, MAX_TEXT_LENGTH);
  }
  if (input.detectedSourceLang && /^[a-zA-Z\-]{1,16}$/.test(input.detectedSourceLang)) {
    payload.detectedSourceLang = input.detectedSourceLang;
  }
  return payload;
}

export async function listUserTranslations(uid: string): Promise<TranslationRecord[]> {
  const path = `users/${uid}/translations`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        sourceText: String(data.sourceText ?? ''),
        translatedText: String(data.translatedText ?? ''),
        correctedSourceText:
          typeof data.correctedSourceText === 'string' ? data.correctedSourceText : undefined,
        sourceLang: String(data.sourceLang ?? 'auto'),
        detectedSourceLang:
          typeof data.detectedSourceLang === 'string' ? data.detectedSourceLang : undefined,
        targetLang: String(data.targetLang ?? 'en'),
        tone: (data.tone as ToneId) ?? 'neutral',
        isFavourite: Boolean(data.isFavourite),
        usedGrammarFix: Boolean(data.usedGrammarFix),
        usedToneRefinement: Boolean(data.usedToneRefinement),
        provider: (data.provider as ProviderId) ?? 'gemini',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserTranslation(
  uid: string,
  input: CreateTranslationInput
): Promise<void> {
  const path = `users/${uid}/translations/${input.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'translations', input.id), buildCreatePayload(uid, input));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleUserFavourite(
  uid: string,
  translationId: string,
  isFavourite: boolean
): Promise<void> {
  const path = `users/${uid}/translations/${translationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'translations', translationId), {
      isFavourite: Boolean(isFavourite),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserTranslationTone(
  uid: string,
  translationId: string,
  payload: {
    translatedText: string;
    tone: ToneId;
    usedToneRefinement: boolean;
    provider: ProviderId;
  }
): Promise<void> {
  const path = `users/${uid}/translations/${translationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'translations', translationId), {
      translatedText: payload.translatedText.slice(0, MAX_TRANSLATED_LENGTH),
      tone: payload.tone,
      usedToneRefinement: payload.usedToneRefinement,
      provider: payload.provider,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserTranslation(uid: string, translationId: string): Promise<void> {
  const path = `users/${uid}/translations/${translationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'translations', translationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearUserTranslations(uid: string, ids: string[]): Promise<void> {
  const path = `users/${uid}/translations`;
  try {
    // Firestore batch writes support up to 500 operations; chunk safely at 400.
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + 400)) {
        batch.delete(doc(db, 'users', uid, 'translations', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getUserPreferences(uid: string): Promise<UserPreferences | null> {
  const path = `users/${uid}/preferences/default`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'default'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      defaultSourceLang:
        typeof data.defaultSourceLang === 'string'
          ? data.defaultSourceLang
          : DEFAULT_PREFERENCES.defaultSourceLang,
      defaultTargetLang:
        typeof data.defaultTargetLang === 'string'
          ? data.defaultTargetLang
          : DEFAULT_PREFERENCES.defaultTargetLang,
      defaultTone: (data.defaultTone as ToneId) ?? DEFAULT_PREFERENCES.defaultTone,
      speechRate:
        typeof data.speechRate === 'number' && data.speechRate >= 0.7 && data.speechRate <= 1.5
          ? data.speechRate
          : DEFAULT_PREFERENCES.speechRate,
      autoReadAloud:
        typeof data.autoReadAloud === 'boolean'
          ? data.autoReadAloud
          : DEFAULT_PREFERENCES.autoReadAloud,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(uid: string, prefs: UserPreferences): Promise<void> {
  const path = `users/${uid}/preferences/default`;
  const clampedRate = Math.min(1.5, Math.max(0.7, Number(prefs.speechRate.toFixed(2))));
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', 'default'), {
      ownerId: uid,
      defaultSourceLang: sanitizeLangCode(prefs.defaultSourceLang, 'auto'),
      defaultTargetLang: sanitizeLangCode(prefs.defaultTargetLang, 'en'),
      defaultTone: prefs.defaultTone,
      speechRate: clampedRate,
      autoReadAloud: Boolean(prefs.autoReadAloud),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
