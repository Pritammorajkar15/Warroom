import { createHmac, randomBytes } from 'crypto';

const SECRET = process.env.INTEGRATIONS_OAUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'fallback-secret';
const TTL_MS = 10 * 60 * 1000; // 10 minutes

export function createState(userId: string): string {
  const ts = Date.now().toString(36);
  const nonce = randomBytes(8).toString('hex');
  const payload = `${userId}:${ts}:${nonce}`;
  const sig = createHmac('sha256', SECRET).update(payload).digest('hex').slice(0, 16);
  return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifyState(state: string): { userId: string } | null {
  try {
    const decoded = Buffer.from(state, 'base64url').toString();
    const [payload, sig] = decoded.split(':');
    if (!payload || !sig) return null;
    const expectedSig = createHmac('sha256', SECRET).update(payload).digest('hex').slice(0, 16);
    if (sig !== expectedSig) return null;
    const [userId, ts] = payload.split(':');
    if (!userId || !ts) return null;
    const age = Date.now() - parseInt(ts, 36);
    if (age < 0 || age > TTL_MS) return null;
    return { userId };
  } catch {
    return null;
  }
}
