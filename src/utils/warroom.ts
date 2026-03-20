// Copy-paste this into your Vercel app to send events to War Room
// utils/warroom.ts

const WARROOM_URL = process.env.NEXT_PUBLIC_WARROOM_URL || 'http://localhost:3000';
const WARROOM_SECRET = process.env.WARROOM_INGEST_SECRET || '';

export const reportToWarRoom = async (
  service: string,
  level: 'CRITICAL' | 'ERROR' | 'WARN' | 'INFO',
  message: string,
  metadata?: Record<string, unknown>
) => {
  try {
    await fetch(`${WARROOM_URL}/api/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-warroom-secret': WARROOM_SECRET,
      },
      body: JSON.stringify({ service, level, message, metadata }),
    });
  } catch {
    // Never break your app if War Room is down
  }
};
