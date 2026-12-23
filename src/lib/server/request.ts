import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const RATE_WINDOW_MS = 60_000;

// Held in memory, so each server instance counts separately. That is enough to
// stop accidental floods; use a shared store if you need a strict limit.
const requestLog = new Map<string, number[]>();

function isRateLimited(key: string, limit: number) {
  const cutoff = Date.now() - RATE_WINDOW_MS;
  if (requestLog.size > 1_000) {
    for (const [id, times] of requestLog) {
      if (times[times.length - 1] <= cutoff) requestLog.delete(id);
    }
  }
  const recent = (requestLog.get(key) ?? []).filter((time) => time > cutoff);
  const limited = recent.length >= limit;
  if (!limited) recent.push(Date.now());
  requestLog.set(key, recent);
  return limited;
}

/** An error whose message is safe to show to the user. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function failure(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

/**
 * Checks the sign-in token, rate limit and body size, then parses the body.
 * `db` acts as the signed-in user, so Row Level Security still applies.
 */
export async function readRequest(request: Request, name: string, limit: number, maxBytes = 64 * 1024) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new UserError('Please sign in first.', 401);

  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    },
  );
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) throw new UserError('Your session has expired. Please sign in again.', 401);

  if (isRateLimited(`${name}:${user.id}`, limit)) {
    throw new UserError('Too many requests. Please wait a minute and try again.', 429);
  }

  const raw = await request.text();
  if (raw.length > maxBytes) throw new UserError('That text is too long.', 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new UserError('Invalid request.');
  }
  if (!body || typeof body !== 'object') throw new UserError('Invalid request.');
  return { db, user, body };
}

export function handleError(error: unknown) {
  if (error instanceof UserError) return failure(error.message, error.status);
  console.error(error);
  return failure('Something went wrong. Please try again.', 500);
}
