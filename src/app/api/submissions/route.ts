import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabaseServer';
import { isStaffAuthenticated } from '@/lib/staffAuth';

export async function GET() {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: 'Staff authentication required.' },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ source: 'local-fallback', submissions: [] });
  }

  const { data, error } = await supabase
    .from('submissions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ source: 'supabase', submissions: data || [] });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const clientName = String(body?.clientName || '').trim().slice(0, 120);
    const phone = String(body?.phone || '').trim().slice(0, 40);
    const email = String(body?.email || '').trim().slice(0, 160);
    const companyName = body?.company ? String(body.company).trim().slice(0, 160) : null;
    const rawCount = Number(body?.stoneCount);
    const stoneCount = Number.isFinite(rawCount)
      ? Math.min(500, Math.max(1, Math.floor(rawCount)))
      : 1;
    const serviceTier = String(body?.serviceTier || 'Full Gemological Certificate')
      .trim()
      .slice(0, 160);
    const shippingMethod = String(body?.shippingMethod || 'walk-in')
      .trim()
      .slice(0, 60);
    const notes = body?.notes ? String(body.notes).trim().slice(0, 2000) : null;

    if (!clientName || !phone || !email) {
      return NextResponse.json(
        { error: 'clientName, phone, and email are required.' },
        { status: 400 }
      );
    }

    const voucherCode =
      String(body?.voucherCode || '').trim().slice(0, 40) ||
      `WTC-SUB-${Math.floor(100000 + Math.random() * 900000)}`;

    const supabase = getSupabaseAdmin();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json({ error: 'Service temporarily unavailable.' }, { status: 503 });
    }

    const { error } = await supabase.from('submissions').insert({
      voucher_code: voucherCode,
      client_name: clientName,
      company_name: companyName,
      phone,
      email,
      stone_count: stoneCount,
      service_tier: serviceTier,
      shipping_method: shippingMethod,
      notes,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      source: 'supabase',
      voucherCode,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Submission failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
