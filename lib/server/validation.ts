import { z } from 'zod';
import { MAX_TEXT_LENGTH, MAX_TRANSLATED_LENGTH } from '@/lib/languages';

const langCodeRegex = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/;

export const toneSchema = z.enum(['neutral', 'formal', 'casual', 'professional', 'friendly']);

export const sourceLangSchema = z
  .string()
  .trim()
  .refine((val) => val === 'auto' || langCodeRegex.test(val), {
    message: 'Invalid source language code.',
  });

export const targetLangSchema = z
  .string()
  .trim()
  .refine((val) => langCodeRegex.test(val), {
    message: 'Invalid target language code.',
  });

export const translateRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Please enter text to translate.')
    .max(MAX_TEXT_LENGTH, `Text cannot exceed ${MAX_TEXT_LENGTH.toLocaleString()} characters.`),
  sourceLang: sourceLangSchema.default('auto'),
  targetLang: targetLangSchema,
});

export const detectRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Please enter text to detect.')
    .max(MAX_TEXT_LENGTH, `Text cannot exceed ${MAX_TEXT_LENGTH.toLocaleString()} characters.`),
});

export const refineGrammarSchema = z.object({
  mode: z.literal('grammar'),
  text: z
    .string()
    .trim()
    .min(1, 'Please enter text to check.')
    .max(MAX_TEXT_LENGTH, `Text cannot exceed ${MAX_TEXT_LENGTH.toLocaleString()} characters.`),
  sourceLang: sourceLangSchema.default('auto'),
});

export const refineToneSchema = z.object({
  mode: z.literal('tone'),
  originalText: z
    .string()
    .trim()
    .min(1, 'Original text is required.')
    .max(MAX_TEXT_LENGTH, `Original text cannot exceed ${MAX_TEXT_LENGTH.toLocaleString()} characters.`),
  translatedText: z
    .string()
    .trim()
    .min(1, 'Translated text is required.')
    .max(MAX_TRANSLATED_LENGTH, `Translated text cannot exceed ${MAX_TRANSLATED_LENGTH.toLocaleString()} characters.`),
  sourceLang: sourceLangSchema.default('auto'),
  targetLang: targetLangSchema,
  tone: toneSchema,
});

export const refineRequestSchema = z.discriminatedUnion('mode', [
  refineGrammarSchema,
  refineToneSchema,
]);

export const ttsRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Please provide text to speak.')
    .max(2000, 'Audio playback supports up to 2,000 characters at a time.'),
  lang: targetLangSchema,
});

/**
 * Decode common HTML entities if an upstream API ever escapes plain text characters.
 * Pure string replacement — no DOM parsing or HTML injection.
 */
export function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}
