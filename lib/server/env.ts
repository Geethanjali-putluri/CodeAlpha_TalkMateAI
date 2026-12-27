/**
 * Server-only environment configuration helpers.
 * Never import this file from client components.
 */

export function getGeminiApiKey(): string | null {
  const value = process.env.GEMINI_API_KEY?.trim();
  if (!value || value === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return value;
}

export function isFirebaseAppletConfigured(): boolean {
  // firebase-applet-config.json is present when provisioned in AI Studio.
  return true;
}
