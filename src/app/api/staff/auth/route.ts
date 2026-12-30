import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';
import {
  STAFF_COOKIE_NAME,
  createStaffSessionToken,
  getExpectedStaffPin,
  isStaffAuthenticated,
} from '@/lib/staffAuth';

let localLoginWindow = { startedAt: 0, attempts: 0 };

function consumeLocalLoginAttempt() {
  const now = Date.now();
  if (now - localLoginWindow.startedAt >= 15 * 60 * 1000) {
    localLoginWindow = { startedAt: now, attempts: 0 };
  }
  if (localLoginWindow.attempts >= 20) return false;
  localLoginWindow.attempts += 1;
  return true;
}

export async function GET() {
  const authenticated = await isStaffAuthenticated();
  return NextResponse.json({
    authenticated,

  });
}

export async function POST(req: NextRequest) {
  if (!getExpectedStaffPin() || !process.env.STAFF_SESSION_SECRET?.trim()) {
    return NextResponse.json({ error: 'Staff authentication unavailable.' }, { status: 503 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ error: 'Staff authentication unavailable.' }, { status: 503 });
  const attempt = await supabase.rpc('consume_staff_login_attempt');
  const localCompatibility = process.env.WTC_LOCAL_STAFF_SERVER === 'true' && attempt.error?.code === 'PGRST202';
  if (attempt.error && !localCompatibility) {
    return NextResponse.json({ error: 'Staff authentication unavailable.' }, { status: 503 });
  }
  if (!(localCompatibility ? consumeLocalLoginAttempt() : attempt.data)) {
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
  }
  try {
    const body = await req.json();
    const pin = String(body?.pin || '').trim();
    const expected = getExpectedStaffPin();

    if (!pin || pin !== expected) {
      return NextResponse.json(
        { error: 'Invalid Staff Access PIN.' },
        { status: 401 }
      );
    }

    const token = createStaffSessionToken();
    const res = NextResponse.json({ authenticated: true });
    res.cookies.set(STAFF_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 hours
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.delete(STAFF_COOKIE_NAME);
  return res;
}
