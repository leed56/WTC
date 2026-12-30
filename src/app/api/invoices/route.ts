import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabaseServer';
import { isStaffAuthenticated } from '@/lib/staffAuth';
import type { InvoiceStoneItem } from '@/components/InvoiceModal';

export type PaymentStatus = 'Paid' | 'Test Paid' | 'Unpaid';

const normalizePaymentStatus = (val: unknown): PaymentStatus =>
  val === 'Paid' ? 'Paid' : val === 'Test Paid' ? 'Test Paid' : 'Unpaid';

export interface InvoiceRecord {
  id?: string;
  invoice_number: string;
  report_number: string;
  customer_id?: string | null;
  customer_name: string;
  customer_company?: string | null;
  customer_phone: string;
  customer_email?: string | null;
  stone_summary: string;
  report_format: string;
  unit_price_lkr: number;
  quantity: number;
  discount_lkr: number;
  total_lkr: number;
  payment_status: PaymentStatus;
  payment_method: string;
  notes?: string | null;
  issued_date: string;
  estimated_collection?: string | null;
  line_items?: InvoiceStoneItem[] | null;
  created_at?: string;
}

const LEGACY_INVOICE_DETAILS = 'WTC_INVOICE_DETAILS_V1:';

function restoreInvoiceDetails(invoice: InvoiceRecord): InvoiceRecord {
  if (!invoice.notes?.startsWith(LEGACY_INVOICE_DETAILS)) return invoice;
  try {
    const details = JSON.parse(invoice.notes.slice(LEGACY_INVOICE_DETAILS.length));
    return { ...invoice, notes: details.notes, line_items: details.line_items, estimated_collection: details.estimated_collection };
  } catch {
    return invoice;
  }
}

export async function GET(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Invoice storage unavailable.' }, { status: 503 });
  }

  const invoiceNumber = req.nextUrl.searchParams.get('invoiceNumber')?.trim().toUpperCase();
  if (invoiceNumber) {
    const { data, error } = await supabase.from('invoices').select('*')
      .eq('invoice_number', invoiceNumber).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ invoice: data ? restoreInvoiceDetails(data) : null });
  }

  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .order('issued_date', { ascending: false })
    .order('created_at', { ascending: false })
    .order('invoice_number', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ source: 'supabase', invoices: (data || []).map(restoreInvoiceDetails) });
}

export async function POST(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as InvoiceRecord & { linked_job_number?: string };
    if (!body?.invoice_number || !body?.report_number || !body?.customer_name || !body?.customer_phone) {
      return NextResponse.json(
        { error: 'invoice_number, report_number, customer_name, and customer_phone are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json({ error: 'Invoice storage unavailable.' }, { status: 503 });
    }

    const row = {
      invoice_number: body.invoice_number.trim().toUpperCase(),
      report_number: body.report_number.trim().toUpperCase(),
      customer_id: body.customer_id && !String(body.customer_id).startsWith('local-') ? body.customer_id : null,
      customer_name: body.customer_name.trim(),
      customer_company: body.customer_company?.trim() || null,
      customer_phone: body.customer_phone.trim(),
      customer_email: body.customer_email?.trim() || null,
      stone_summary: body.stone_summary.trim(),
      report_format: body.report_format,
      unit_price_lkr: Number(body.unit_price_lkr) || 0,
      quantity: Math.max(1, Number(body.quantity) || 1),
      discount_lkr: Math.max(0, Number(body.discount_lkr) || 0),
      total_lkr: Math.max(0, Number(body.total_lkr) || 0),
      payment_status: normalizePaymentStatus(body.payment_status),
      payment_method: body.payment_method || 'Cash',
      notes: body.notes?.trim() || null,
      estimated_collection: body.estimated_collection?.trim() || null,
      line_items: Array.isArray(body.line_items) ? body.line_items : null,
      issued_date: body.issued_date || new Date().toISOString().split('T')[0],
    };

    const items = row.line_items || [];
    const existingInvoice = await supabase.from('invoices').select('*')
      .eq('invoice_number', row.invoice_number).maybeSingle();
    if (existingInvoice.error) return NextResponse.json({ error: 'Could not check the invoice number.' }, { status: 500 });
    const owner = existingInvoice.data;
    const samePhone = owner?.customer_phone?.replace(/\D/g, '') === row.customer_phone.replace(/\D/g, '');
    if (owner && (owner.customer_id && row.customer_id ? owner.customer_id !== row.customer_id : !samePhone)) {
      return NextResponse.json({ error: 'That invoice number belongs to another customer.' }, { status: 409 });
    }
    const jobNumbers = items.map((item) => item.stoneNumber?.trim().toUpperCase());
    const oldNumbers = owner ? restoreInvoiceDetails(owner).line_items?.map((item) => item.originalStoneNumber) || [] : [];
    if (jobNumbers.some((number) => oldNumbers.includes(number))) {
      return NextResponse.json({ error: 'This draft uses old tracking numbers. Reopen the saved invoice to load the current jobs.' }, { status: 409 });
    }
    if (jobNumbers.some((number) => !number) || new Set(jobNumbers).size !== items.length) {
      return NextResponse.json({ error: 'Enter a different stone number for every invoice row.' }, { status: 400 });
    }
    const lookupNumbers = [...new Set([...jobNumbers, ...(body.linked_job_number ? [body.linked_job_number] : [])])];
    const existingJobs = lookupNumbers.length ? await supabase.from('lab_jobs')
      .select('job_number,invoice_number,stone_description,customer_id').in('job_number', lookupNumbers) : { data: [], error: null };
    if (existingJobs.error) return NextResponse.json({ error: existingJobs.error.message }, { status: 500 });
    if (body.linked_job_number && !existingJobs.data?.some((job) => job.job_number === body.linked_job_number && job.invoice_number === row.invoice_number)) {
      return NextResponse.json({ error: 'This invoice is no longer linked to the selected job.' }, { status: 409 });
    }
    const conflict = existingJobs.data?.find((job) => job.invoice_number && job.invoice_number !== row.invoice_number);
    if (conflict) return NextResponse.json({ error: 'Stone ' + conflict.job_number + ' belongs to another invoice. Enter a different stone number.' }, { status: 409 });
    const customerConflict = existingJobs.data?.find((job) => job.customer_id && row.customer_id && job.customer_id !== row.customer_id);
    if (customerConflict) return NextResponse.json({ error: 'Stone ' + customerConflict.job_number + ' belongs to another customer.' }, { status: 409 });

    const saveInvoice = (fields: Record<string, unknown>) => supabase.from('invoices')
      .upsert(fields, { onConflict: 'invoice_number' }).select('*').single();
    let { data, error } = await saveInvoice(row);
    if (error?.code === 'PGRST204' && /line_items|estimated_collection/.test(error.message)) {
      const { line_items, estimated_collection, notes, ...legacy } = row;
      ({ data, error } = await saveInvoice({ ...legacy, notes: LEGACY_INVOICE_DETAILS + JSON.stringify({ notes, line_items, estimated_collection }) }));
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const invoicesJobs = new Map((existingJobs.data || []).map((job) => [job.job_number, job]));
    for (const [index, item] of items.entries()) {
      const jobNumber = jobNumbers[index];
      const current = invoicesJobs.get(jobNumber);
      const fields = {
        invoice_number: row.invoice_number, customer_id: row.customer_id,
        customer_name: row.customer_name, customer_company: row.customer_company, customer_phone: row.customer_phone,
        stone_description: current?.stone_description || [item.color, item.stoneForm].filter(Boolean).join(' · ') || 'Gemstone',
        approx_weight: item.weight?.trim() || null, report_format: item.tierId || 'pvc',
        fee_lkr: Math.max(0, Number(item.feeLkr) || 0),
      };
      const result = current
        ? await supabase.from('lab_jobs').update(fields).eq('job_number', jobNumber)
            .filter('invoice_number', current.invoice_number ? 'eq' : 'is', current.invoice_number || 'null').select('job_number').maybeSingle()
        : await supabase.from('lab_jobs').insert({ ...fields, job_number: jobNumber }).select('job_number').single();
      if (result.error || !result.data) return NextResponse.json({ error: 'Invoice saved, but job ' + jobNumber + ' could not sync. Retry Save to complete syncing.' }, { status: 409 });
    }
    return NextResponse.json({ success: true, source: 'supabase', invoice: restoreInvoiceDetails(data) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to save invoice';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const invoiceNumber = String(body?.invoice_number || '').trim().toUpperCase();

    if (!invoiceNumber) {
      return NextResponse.json({ error: 'invoice_number is required.' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (body?.payment_status !== undefined) {
      updates.payment_status = normalizePaymentStatus(body.payment_status);
    }
    if (typeof body?.customer_name === 'string' && body.customer_name.trim()) {
      updates.customer_name = body.customer_name.trim();
    }
    if (typeof body?.customer_phone === 'string' && body.customer_phone.trim()) {
      updates.customer_phone = body.customer_phone.trim();
    }
    if (body?.customer_company !== undefined) {
      updates.customer_company = body.customer_company ? String(body.customer_company).trim() : null;
    }
    if (typeof body?.stone_summary === 'string' && body.stone_summary.trim()) {
      updates.stone_summary = body.stone_summary.trim();
    }
    if (typeof body?.report_format === 'string' && body.report_format.trim()) {
      updates.report_format = body.report_format.trim();
    }
    if (body?.total_lkr !== undefined && !Number.isNaN(Number(body.total_lkr))) {
      const total = Math.max(0, Number(body.total_lkr) || 0);
      updates.total_lkr = total;
      updates.unit_price_lkr = total;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid fields supplied to update.' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json({
        success: true,
        source: 'local-fallback',
        invoice: { invoice_number: invoiceNumber, ...updates },
      });
    }

    const { data, error } = await supabase
      .from('invoices')
      .update(updates)
      .eq('invoice_number', invoiceNumber)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true, source: 'supabase', invoice: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update invoice';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const invoiceNumber = req.nextUrl.searchParams.get('invoiceNumber')?.trim().toUpperCase();
  if (!invoiceNumber) {
    return NextResponse.json({ error: 'invoiceNumber is required.' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ success: true, source: 'local-fallback' });
  }

  const { error } = await supabase
    .from('invoices')
    .delete()
    .eq('invoice_number', invoiceNumber);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, source: 'supabase' });
}
