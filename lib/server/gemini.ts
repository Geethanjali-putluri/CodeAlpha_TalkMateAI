import { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'next/server';
import { getGeminiApiKey } from './env';

/**
 * Shared server-side Gemini client using the Interactions API.
 * Strictly server-only — never imported into browser bundles.
 */
export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_REFINEMENT_MODEL = GEMINI_MODEL;
export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// Audio/TTS endpoints require v1beta (speech_config and speech_metadata are served on v1beta).
let cachedAudioClient: GoogleGenAI | null = null;
let cachedAudioKey: string | null = null;

export function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  if (!cachedAudioClient || cachedAudioKey !== apiKey) {
    cachedAudioKey = apiKey;
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioClient;
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('REQUEST_TIMEOUT')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function geminiMissingKeyResponse(feature: string) {
  return NextResponse.json(
    {
      error: `${feature} requires GEMINI_API_KEY to be configured on the server.`,
      code: 'GEMINI_NOT_CONFIGURED',
      setupHint:
        'Check that GEMINI_API_KEY is configured in Settings > Secrets (or .env.local when running locally) and try again.',
    },
    { status: 503 }
  );
}

export function handleGeminiRouteError(error: unknown, fallbackMessage: string) {
  if (error instanceof Error && error.message === 'REQUEST_TIMEOUT') {
    return NextResponse.json(
      { error: 'The request timed out. Please try again with shorter text.', code: 'GEMINI_TIMEOUT' },
      { status: 504 }
    );
  }

  const message = error instanceof Error ? error.message : String(error);
  if (
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID') ||
    message.includes('403') ||
    message.includes('401')
  ) {
    return NextResponse.json(
      {
        error:
          'Gemini API key appears invalid or lacks permission. Please check GEMINI_API_KEY in Settings > Secrets.',
        code: 'GEMINI_AUTH_ERROR',
      },
      { status: 502 }
    );
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return NextResponse.json(
      {
        error:
          'Gemini API quota reached. Please wait a moment or check your billing-enabled key in Settings > Secrets.',
        code: 'GEMINI_QUOTA_EXCEEDED',
      },
      { status: 429 }
    );
  }

  return NextResponse.json(
    { error: fallbackMessage, code: 'GEMINI_UPSTREAM_ERROR' },
    { status: 502 }
  );
}
