import { NextRequest, NextResponse } from 'next/server';
import { getLanguageName, getToneLabel } from '@/lib/languages';
import {
  createGeminiClient,
  GEMINI_MODEL,
  geminiMissingKeyResponse,
  handleGeminiRouteError,
  withTimeout,
} from '@/lib/server/gemini';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { refineRequestSchema } from '@/lib/server/validation';

const GEMINI_TIMEOUT_MS = 30_000;

/**
 * POST /api/refine
 * Server-side Gemini endpoint using @google/genai Interactions API (store: false).
 * Supports two modes:
 *  - "grammar": suggests grammar/spelling/clarity improvements without mutating original input.
 *  - "tone": adapts translated text to the selected tone while strictly preserving original meaning.
 */
export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req, 'refine', 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many AI refinement requests. Please wait ${rate.retryAfterSeconds} seconds.`,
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

  const parsed = refineRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid AI refinement request.';
    return NextResponse.json(
      { error: firstIssue, code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  const ai = createGeminiClient();
  if (!ai) {
    return geminiMissingKeyResponse('Grammar correction and tone adjustment');
  }

  try {
    if (parsed.data.mode === 'grammar') {
      const { text, sourceLang } = parsed.data;
      const languageHint = sourceLang === 'auto' ? 'the detected language of the text' : getLanguageName(sourceLang);

      const interaction = await withTimeout(
        ai.interactions.create({
          model: GEMINI_MODEL,
          system_instruction:
            'You are a precise multilingual editor. Fix only grammar, spelling, punctuation, and clear phrasing issues in the user text while keeping the exact original language, intent, and meaning. Do not translate the text. Return strict JSON matching the schema.',
          input: `Language: ${languageHint}\n\nText to check:\n${text}`,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                correctedText: {
                  type: 'string',
                  description: 'The grammar-corrected text in the same language. Return the original text unchanged if no fixes are needed.',
                },
                changed: {
                  type: 'boolean',
                  description: 'True if any grammar, spelling, or clarity change was made.',
                },
                notes: {
                  type: 'string',
                  description: 'A brief one-sentence summary in English of what was improved, or "No grammar issues found."',
                },
              },
              required: ['correctedText', 'changed', 'notes'],
            },
          },
        }),
        GEMINI_TIMEOUT_MS
      );

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return NextResponse.json(
          { error: 'Gemini returned an empty response. Please try again.', code: 'GEMINI_EMPTY' },
          { status: 502 }
        );
      }

      const result = JSON.parse(raw) as {
        correctedText?: string;
        changed?: boolean;
        notes?: string;
      };

      const correctedText =
        typeof result.correctedText === 'string' && result.correctedText.trim()
          ? result.correctedText.trim()
          : text;

      return NextResponse.json({
        mode: 'grammar',
        correctedText,
        changed: Boolean(result.changed) && correctedText !== text,
        notes:
          typeof result.notes === 'string' && result.notes.trim()
            ? result.notes.trim()
            : correctedText === text
              ? 'No grammar issues found.'
              : 'Suggested minor grammar and clarity improvements.',
      });
    }

    // Tone adjustment mode
    const { originalText, translatedText, sourceLang, targetLang, tone } = parsed.data;
    const toneLabel = getToneLabel(tone);
    const targetName = getLanguageName(targetLang);
    const sourceName = sourceLang === 'auto' ? 'the original language' : getLanguageName(sourceLang);

    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are an expert multilingual communication specialist. Adjust the translated text to match the requested tone while strictly preserving the exact factual meaning and intent of the original source message. Keep the output strictly in the target language. Return strict JSON matching the schema.',
        input: [
          `Source language: ${sourceName}`,
          `Original message: ${originalText}`,
          `Target language: ${targetName}`,
          `Current translation: ${translatedText}`,
          `Requested tone: ${toneLabel}`,
        ].join('\n'),
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              refinedText: {
                type: 'string',
                description: 'The translation rewritten in the requested tone in the target language, preserving original meaning.',
              },
              notes: {
                type: 'string',
                description: 'A short one-sentence note in English explaining the tone adjustment made.',
              },
            },
            required: ['refinedText', 'notes'],
          },
        },
      }),
      GEMINI_TIMEOUT_MS
    );

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return NextResponse.json(
        { error: 'Gemini returned an empty response. Please try again.', code: 'GEMINI_EMPTY' },
        { status: 502 }
      );
    }

    const result = JSON.parse(raw) as {
      refinedText?: string;
      notes?: string;
    };

    const refinedText =
      typeof result.refinedText === 'string' && result.refinedText.trim()
        ? result.refinedText.trim()
        : translatedText;

    return NextResponse.json({
      mode: 'tone',
      refinedText,
      appliedTone: tone,
      notes:
        typeof result.notes === 'string' && result.notes.trim()
          ? result.notes.trim()
          : `Adjusted phrasing to a ${toneLabel.toLowerCase()} tone while preserving meaning.`,
    });
  } catch (error) {
    return handleGeminiRouteError(
      error,
      'Unable to refine text with Gemini right now. Please try again.'
    );
  }
}
