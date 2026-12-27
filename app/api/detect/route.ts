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
import { detectRequestSchema } from '@/lib/server/validation';

const REQUEST_TIMEOUT_MS = 25_000;

/**
 * POST /api/detect
 * Detects the language of input text using the Gemini API
 * (@google/genai Interactions API, server-side only, store: false).
 */
export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req, 'detect', 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many language detection requests. Please wait ${rate.retryAfterSeconds} seconds.`,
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

  const parsed = detectRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid detection request.';
    return NextResponse.json(
      { error: firstIssue, code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  const ai = createGeminiClient();
  if (!ai) {
    return geminiMissingKeyResponse('Language detection');
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a language identification service. Identify the primary language of the user text and return its short ISO/BCP-47 language code (for example: en, te, hi, ta, kn, ml, fr, es, de, ja, zh-CN, ko, pt, it, ar) and a confidence score between 0 and 1. Return strict JSON matching the schema.',
        input: parsed.data.text,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              language: {
                type: 'string',
                description: 'Short ISO/BCP-47 language code (e.g. en, te, hi, fr, ja, zh-CN).',
              },
              confidence: {
                type: 'number',
                description: 'Estimated confidence score between 0 and 1.',
              },
            },
            required: ['language', 'confidence'],
          },
        },
      }),
      REQUEST_TIMEOUT_MS
    );

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return NextResponse.json(
        { error: 'Could not determine the language for this text.', code: 'DETECT_EMPTY' },
        { status: 502 }
      );
    }

    const result = JSON.parse(raw) as {
      language?: string;
      confidence?: number;
    };

    const lang = typeof result.language === 'string' ? result.language.trim() : '';
    if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(lang)) {
      return NextResponse.json(
        { error: 'Could not determine the language for this text.', code: 'DETECT_EMPTY' },
        { status: 502 }
      );
    }

    const confidence =
      typeof result.confidence === 'number'
        ? Math.min(1, Math.max(0, result.confidence))
        : undefined;

    return NextResponse.json({
      language: lang,
      confidence,
      languageName: getLanguageName(lang),
    });
  } catch (error) {
    return handleGeminiRouteError(
      error,
      'Unable to detect language with Gemini right now. Please try again.'
    );
  }
}
