import { NextResponse } from 'next/server';
import { getGeminiApiKey, isFirebaseAppletConfigured } from '@/lib/server/env';

export const dynamic = 'force-dynamic';

/**
 * Reports boolean configuration state only — never returns keys, prefixes, or secrets.
 */
export async function GET() {
  const geminiConfigured = Boolean(getGeminiApiKey());
  return NextResponse.json(
    {
      geminiConfigured,
      firebaseConfigured: isFirebaseAppletConfigured(),
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
