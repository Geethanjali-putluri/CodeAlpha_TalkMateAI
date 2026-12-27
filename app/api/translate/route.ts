import { NextRequest, NextResponse } from 'next/server';
import { getLanguageName } from '@/lib/languages';
import {
  createGeminiClient,
  GEMINI_MODEL,
  geminiMissingKeyResponse,
  handleGeminiRouteError,
  withTimeout,
} from '@/lib/server/gemini';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { translateRequestSchema } from '@/lib/server/validation';

const REQUEST_TIMEOUT_MS = 30_000;

/**
 * POST /api/translate
 * Translates text and optionally detects the source language via the Gemini API
 * (@google/genai Interactions API, server-side only, store: false).
 */
export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req, 'translate', 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many translation requests. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
        code: 'RATE_LIMITED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.', code: 'INVALID_JSON' },
      { status: 400 }
    );
  }

  const parsed = translateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid translation request.';
    return NextResponse.json(
      { error: firstIssue, code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  const { text, sourceLang, targetLang } = parsed.data;

  const ai = createGeminiClient();
  if (!ai) {
    return geminiMissingKeyResponse('Translation');
  }

  if (sourceLang !== 'auto' && sourceLang.toLowerCase() === targetLang.toLowerCase()) {
    return NextResponse.json({
      translatedText: text,
      detectedSourceLang: sourceLang,
      sourceLang,
      targetLang,
      provider: 'gemini',
    });
  }

  try {
    const sourceInstruction =
      sourceLang === 'auto'
        ? 'Automatically detect the source language of the input text and return its BCP-47/ISO language code (for example: en, te, hi, ta, kn, ml, fr, es, de, ja, zh-CN, ko, pt, it, ar).'
        : `The source language is ${getLanguageName(sourceLang)} (${sourceLang}).`;
    const targetName = getLanguageName(targetLang);

    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are an accurate, natural multilingual translator. Translate the user text faithfully into the target language while preserving meaning, formatting, line breaks, names, and numbers. Do not add commentary or explanations inside translatedText. Return strict JSON matching the schema.',
        input: [
          sourceInstruction,
          `Target language: ${targetName} (${targetLang})`,
          '',
          'Text to translate:',
          text,
        ].join('\n'),
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translatedText: {
                type: 'string',
                description: 'The faithful translation in the target language, preserving formatting.',
              },
              detectedSourceLang: {
                type: 'string',
                description: 'Short ISO/BCP-47 language code of the source text (e.g. en, te, hi, fr, ja, zh-CN).',
              },
            },
            required: ['translatedText', 'detectedSourceLang'],
          },
        },
      }),
      REQUEST_TIMEOUT_MS
    );

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return NextResponse.json(
        {
          error: 'No translation was returned for this text. Please try again.',
          code: 'EMPTY_TRANSLATION',
        },
        { status: 502 }
      );
    }

    const result = JSON.parse(raw) as {
      translatedText?: string;
      detectedSourceLang?: string;
    };

    const translatedText =
      typeof result.translatedText === 'string' ? result.translatedText.trim() : '';

    if (!translatedText) {
      return NextResponse.json(
        {
          error: 'No translation was returned for this text. Please try again.',
          code: 'EMPTY_TRANSLATION',
        },
        { status: 502 }
      );
    }

    const rawDetected =
      typeof result.detectedSourceLang === 'string' ? result.detectedSourceLang.trim() : '';
    const safeDetected = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(rawDetected)
      ? rawDetected
      : sourceLang !== 'auto'
        ? sourceLang
        : undefined;

    return NextResponse.json({
      translatedText,
      detectedSourceLang: safeDetected,
      sourceLang,
      targetLang,
      provider: 'gemini',
    });
  } catch (error) {
    return handleGeminiRouteError(
      error,
      'Unable to translate text with Gemini right now. Please try again.'
    );
  }
}
