import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabaseServer';
import { isStaffAuthenticated } from '@/lib/staffAuth';

export interface LabExpenseRecord {
  id: string;
  expense_date: string;
  category: string;
  description: string;
  amount_lkr: number;
  payment_method: string;
  notes?: string | null;
  created_at?: string;
}

export async function GET() {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ source: 'local-fallback', expenses: [], tableReady: false });
  }

  const { data, error } = await supabase
    .from('lab_expenses')
    .select('*')
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    // Graceful degradation if lab_expenses table hasn't been created in Supabase yet
    if (error.code === '42P01' || error.code === 'PGRST205' || /lab_expenses/i.test(error.message)) {
      return NextResponse.json({
        source: 'table-missing',
        tableReady: false,
        expenses: [],
        hint: 'Run supabase/lab_expenses.sql in Supabase SQL Editor to enable cloud expense storage.',
      });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    source: 'supabase',
    tableReady: true,
    expenses: (data || []).map((row) => ({
      ...row,
      amount_lkr: Number(row.amount_lkr) || 0,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Expense storage unavailable.' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const expense_date = String(body?.expense_date || '').trim() || new Date().toISOString().split('T')[0];
    const category = String(body?.category || 'Miscellaneous').trim();
    const description = String(body?.description || '').trim();
    const amount_lkr = Number(body?.amount_lkr);
    const payment_method = String(body?.payment_method || 'Cash').trim();
    const notes = body?.notes ? String(body.notes).trim() : null;

    if (!description || !Number.isFinite(amount_lkr) || amount_lkr <= 0) {
      return NextResponse.json(
        { error: 'Description and a positive amount (LKR) are required.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('lab_expenses')
      .insert({
        expense_date,
        category,
        description,
        amount_lkr,
        payment_method,
        notes,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          {
            error:
              'The lab_expenses table is not created in Supabase yet. Run supabase/lab_expenses.sql in Supabase SQL Editor.',
            tableMissing: true,
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      expense: { ...data, amount_lkr: Number(data.amount_lkr) || 0 },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid expense payload.' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Expense id is required.' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Expense storage unavailable.' }, { status: 503 });
  }

  const { error } = await supabase.from('lab_expenses').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
