import { NextRequest, NextResponse } from 'next/server';
import { getLanguageName, getSpeechLocale } from '@/lib/languages';
import {
  GEMINI_TTS_MODEL,
  geminiMissingKeyResponse,
  getAudioGeminiClient,
  handleGeminiRouteError,
  withTimeout,
} from '@/lib/server/gemini';
import { checkRateLimit } from '@/lib/server/rateLimit';
import { ttsRequestSchema } from '@/lib/server/validation';

const TTS_TIMEOUT_MS = 30_000;

/**
 * POST /api/tts
 * Server-side text-to-speech fallback powered by Gemini TTS (gemini-3.8-flash-lite-tts on v1beta).
 * Returns a complete audio/wav file (24kHz mono 16-bit PCM with RIFF header).
 */
export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req, 'tts', 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many audio playback requests. Please wait ${rate.retryAfterSeconds} seconds.`,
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

  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid speech request.';
    return NextResponse.json(
      { error: firstIssue, code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  const audioAi = getAudioGeminiClient();
  if (!audioAi) {
    return geminiMissingKeyResponse('Server-side text-to-speech');
  }

  const { text, lang } = parsed.data;
  const speechLocale = getSpeechLocale(lang);
  const languageName = getLanguageName(lang);

  try {
    const interaction = await withTimeout(
      audioAi.interactions.create({
        model: GEMINI_TTS_MODEL,
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: `Clear, natural, native ${languageName} pronunciation`,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: speechLocale,
              voice: 'Kore',
            },
          ],
        },
        store: false,
      }),
      TTS_TIMEOUT_MS
    );

    const base64Audio = interaction.output_audio?.data;
    if (!base64Audio) {
      return NextResponse.json(
        {
          error: `Could not generate ${languageName} audio right now. Please try again.`,
          code: 'TTS_EMPTY',
        },
        { status: 502 }
      );
    }

    const wavBuffer = Buffer.from(base64Audio, 'base64');
    return new NextResponse(wavBuffer, {
      status: 200,
      headers: {
        'Content-Type': interaction.output_audio?.mime_type || 'audio/wav',
        'Content-Length': String(wavBuffer.byteLength),
        'Cache-Control': 'no-store',
        'X-TTS-Locale': speechLocale,
      },
    });
  } catch (error) {
    return handleGeminiRouteError(
      error,
      `Unable to generate ${languageName} speech audio right now. Please try again.`
    );
  }
}
