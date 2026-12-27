export type ToneId = 'neutral' | 'formal' | 'casual' | 'professional' | 'friendly';

export type ProviderId = 'gemini' | 'google-translate' | 'google-translate+gemini';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  speechLocale: string;
  dir?: 'ltr' | 'rtl';
}

export interface ToneOption {
  id: ToneId;
  label: string;
  description: string;
}

export const MAX_TEXT_LENGTH = 5000;
export const MAX_TRANSLATED_LENGTH = 10000;

export const AUTO_DETECT_OPTION: LanguageOption = {
  code: 'auto',
  name: 'Auto Detect',
  nativeName: 'Detect language automatically',
  speechLocale: 'en-US',
};

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', speechLocale: 'en-US' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechLocale: 'te-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', speechLocale: 'ml-IN' },
  { code: 'fr', name: 'French', nativeName: 'Français', speechLocale: 'fr-FR' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', speechLocale: 'es-ES' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', speechLocale: 'de-DE' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', speechLocale: 'ja-JP' },
  { code: 'zh-CN', name: 'Chinese (Simplified)', nativeName: '简体中文', speechLocale: 'zh-CN' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', speechLocale: 'ko-KR' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', speechLocale: 'pt-BR' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', speechLocale: 'it-IT' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', speechLocale: 'ar-SA', dir: 'rtl' },
];

export const TONE_OPTIONS: ToneOption[] = [
  { id: 'neutral', label: 'Neutral', description: 'Balanced, natural, everyday phrasing' },
  { id: 'formal', label: 'Formal', description: 'Polite, respectful, and structured' },
  { id: 'casual', label: 'Casual', description: 'Relaxed, conversational, and concise' },
  { id: 'professional', label: 'Professional', description: 'Clear, polished, business-ready' },
  { id: 'friendly', label: 'Friendly', description: 'Warm, approachable, and inviting' },
];

const LANGUAGE_MAP = new Map<string, LanguageOption>(
  [AUTO_DETECT_OPTION, ...SUPPORTED_LANGUAGES].map((lang) => [lang.code.toLowerCase(), lang])
);

export function getLanguageByCode(code: string | undefined | null): LanguageOption | undefined {
  if (!code) return undefined;
  const exact = LANGUAGE_MAP.get(code.toLowerCase());
  if (exact) return exact;
  // Handle Google Translate returning base codes like "zh" for "zh-CN"
  const base = code.toLowerCase().split('-')[0];
  return SUPPORTED_LANGUAGES.find((lang) => lang.code.toLowerCase().split('-')[0] === base);
}

export function getLanguageName(code: string | undefined | null): string {
  if (!code) return 'Unknown';
  const found = getLanguageByCode(code);
  return found ? found.name : code.toUpperCase();
}

export function getSpeechLocale(code: string | undefined | null): string {
  if (!code || code === 'auto') return 'en-US';
  return getLanguageByCode(code)?.speechLocale ?? code;
}

export function getLanguageDir(code: string | undefined | null): 'ltr' | 'rtl' {
  return getLanguageByCode(code)?.dir ?? 'ltr';
}

export function getToneLabel(tone: ToneId): string {
  return TONE_OPTIONS.find((t) => t.id === tone)?.label ?? 'Neutral';
}
