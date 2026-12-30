import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabaseServer';
import { isStaffAuthenticated } from '@/lib/staffAuth';

function nextIntakeSerialStart(numbers: string[], year: string, count: number): number {
  const used = numbers.map((number) => number.match(new RegExp(`^(JOB|WTC)-${year}-(\\d{4})$`)))
    .filter((match) => match !== null);
  const serials = new Set(used.map((match) => Number(match[2])));
  // Existing 1000-series jobs are kept separate until the original intake series fills up.
  let next = Math.max(0, ...used.filter((match) => match[1] === 'JOB' && Number(match[2]) < 1000)
    .map((match) => Number(match[2]))) + 1;
  while (next + count - 1 < 1000) {
    const conflict = Array.from({ length: count }, (_, index) => next + index).find((serial) => serials.has(serial));
    if (conflict === undefined) return next;
    next = conflict + 1;
  }
  return Math.max(999, ...serials) + 1;
}

export type LabJobStatus = 'Received' | 'Screened' | 'Handed Over';

export interface LabJobRecord {
  id?: string;
  job_number: string;
  customer_id?: string | null;
  customer_name: string;
  customer_company?: string | null;
  customer_phone: string;
  stone_description: string;
  approx_weight?: string | null;
  report_format: 'sticker' | 'pvc' | 'a4' | 'advanced';
  fee_lkr: number;
  status: LabJobStatus;
  report_number?: string | null;
  invoice_number?: string | null;
  notes?: string | null;
  draft_summary?: { variety?: string; weight?: string; refractiveIndex?: string } | null;
  received_at?: string;
  screened_at?: string | null;
  handed_over_at?: string | null;
}

export async function GET(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Job storage unavailable.' }, { status: 503 });
  }

  const jobNumber = req.nextUrl.searchParams.get('jobNumber')?.trim().toUpperCase();
  if (jobNumber) {
    const { data, error } = await supabase.from('lab_jobs').select('*').eq('job_number', jobNumber).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (data) return NextResponse.json({ job: data });
    if (/^JOB-\d{2}-R[0-9A-F]{12}-\d{2}$/.test(jobNumber)) {
      const invoiceNumber = jobNumber.slice(0, -3).replace(/^JOB-/, 'INV-');
      const invoice = await supabase.from('invoices').select('*').eq('invoice_number', invoiceNumber).maybeSingle();
      if (invoice.error) return NextResponse.json({ error: 'Could not look up the old tracking number.' }, { status: 500 });
      const prefix = 'WTC_INVOICE_DETAILS_V1:';
      let items = invoice.data?.line_items;
      if (!Array.isArray(items) && invoice.data?.notes?.startsWith(prefix)) {
        try { items = JSON.parse(invoice.data.notes.slice(prefix.length)).line_items; }
        catch { items = null; }
      }
      const target = Array.isArray(items) ? items.find((item) => item.originalStoneNumber === jobNumber)?.stoneNumber : null;
      if (typeof target === 'string') {
        const moved = await supabase.from('lab_jobs').select('*').eq('job_number', target)
          .eq('invoice_number', invoiceNumber).maybeSingle();
        if (moved.error) return NextResponse.json({ error: 'Could not open the renumbered job.' }, { status: 500 });
        return NextResponse.json({ job: moved.data });
      }
    }
    return NextResponse.json({ job: null });
  }

  const columns = 'id,job_number,customer_id,customer_name,customer_company,customer_phone,stone_description,approx_weight,report_format,fee_lkr,status,report_number,invoice_number,received_at,screened_at,handed_over_at';
  const customerId = req.nextUrl.searchParams.get('customerId')?.trim();
  if (customerId) {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(customerId)) {
      return NextResponse.json({ error: 'Invalid customer ID.' }, { status: 400 });
    }
    const { data, error } = await supabase.from('lab_jobs').select(columns)
      .eq('customer_id', customerId).is('invoice_number', null).order('job_number');
    if (error) return NextResponse.json({ error: 'Could not load the customer’s intake jobs.' }, { status: 500 });
    return NextResponse.json({ jobs: data || [] });
  }
  const listJobs = (fields: string) => supabase.from('lab_jobs').select(fields)
    .order('received_at', { ascending: false }).order('job_number', { ascending: false }).limit(200);
  let { data, error } = await listJobs(`${columns},draft_summary`);
  if (error?.code === '42703' && error.message.includes('draft_summary')) {
    ({ data, error } = await listJobs(columns));
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ source: 'supabase', jobs: data || [] });
}

export async function POST(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as LabJobRecord & {
      receiptKey?: string;
      stones?: { color: string; weight: string }[];
    };
    const customerName = String(body?.customer_name || '').trim();
    const customerPhone = String(body?.customer_phone || '').trim();
    const stoneDesc = String(body?.stone_description || '').trim();
    if (body.receiptKey) {
      if (!/^[0-9A-F]{12}$/i.test(body.receiptKey) || !customerName || !customerPhone ||
          !Array.isArray(body.stones) || body.stones.length < 1 || body.stones.length > 50 ||
          body.stones.some((stone) => typeof stone?.color !== 'string' || !stone.color.trim() ||
            typeof stone.weight !== 'string' || !stone.weight.trim())) {
        return NextResponse.json({ error: 'Enter a customer and the colour and weight of every stone.' }, { status: 400 });
      }
      const supabase = getSupabaseAdmin();
      if (!supabase) return NextResponse.json({ error: 'Job storage unavailable.' }, { status: 503 });
      let customerId = body.customer_id || null;
      if (!customerId) {
        const { data: contacts, error } = await supabase.from('customers')
          .select('id,name').eq('phone', customerPhone).order('created_at', { ascending: true });
        if (error) return NextResponse.json({ error: 'Could not check the customer directory.' }, { status: 500 });
        customerId = contacts.find((contact) => contact.name.trim().toLowerCase() === customerName.toLowerCase())?.id || null;
        if (!customerId) {
          const { data: contact, error: createError } = await supabase.from('customers').insert({
            name: customerName,
            phone: customerPhone,
            company: body.customer_company?.trim() || null,
          }).select('id').single();
          if (createError) return NextResponse.json({ error: 'Could not save the customer in the directory.' }, { status: 500 });
          customerId = contact.id;
        }
      }
      const year = new Intl.DateTimeFormat('en', { year: '2-digit', timeZone: 'Asia/Colombo' }).format(new Date());
      const receiptKey = body.receiptKey.toLowerCase();
      const previousReceipt = await supabase.from('lab_jobs').select('*')
        .like('job_number', `JOB-${year}-R${receiptKey.toUpperCase()}-%`).order('job_number');
      if (previousReceipt.error) return NextResponse.json({ error: 'Could not check earlier receipt jobs.' }, { status: 500 });
      if (previousReceipt.data.length) {
        if (previousReceipt.data.length === body.stones.length && previousReceipt.data.every((job) => job.customer_phone === customerPhone)) {
          return NextResponse.json({ jobs: previousReceipt.data });
        }
        return NextResponse.json({ error: 'This receipt already has saved jobs. Reopen it from the queue.' }, { status: 409 });
      }
      const rows = body.stones.map((stone, index) => ({
        id: `726563${(index + 1).toString(16).padStart(2, '0')}-0000-5000-8000-${receiptKey}`,
        customer_id: customerId,
        customer_name: customerName,
        customer_company: body.customer_company?.trim() || null,
        customer_phone: customerPhone,
        stone_description: stone.color.trim().slice(0, 160),
        approx_weight: stone.weight.trim().slice(0, 60),
        fee_lkr: 0,
        status: 'Received',
      }));
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const prior = await supabase.from('lab_jobs').select('*').in('id', rows.map((row) => row.id)).order('job_number');
        if (prior.error) return NextResponse.json({ error: 'Could not verify the receipt.' }, { status: 500 });
        if (prior.data.length) {
          if (prior.data.length === rows.length && prior.data.every((job) => job.customer_phone === customerPhone)) {
            return NextResponse.json({ jobs: prior.data }, { status: 200 });
          }
          return NextResponse.json({ error: 'This receipt already has saved jobs. Reopen it from the queue.' }, { status: 409 });
        }
        const [existing, issued] = await Promise.all([
          supabase.from('lab_jobs').select('job_number,report_number').like('job_number', `JOB-${year}-____`).limit(10000),
          supabase.from('certificates').select('report_number').like('report_number', `WTC-${year}-____`).limit(10000),
        ]);
        if (existing.error || issued.error) return NextResponse.json({ error: 'Could not check available job numbers.' }, { status: 500 });
        const used = [...existing.data.flatMap((job) => [job.job_number, job.report_number || '']), ...issued.data.map((cert) => cert.report_number)];
        const start = nextIntakeSerialStart(used, year, rows.length);
        if (start + rows.length - 1 > 9999) return NextResponse.json({ error: 'This year’s job number range is full.' }, { status: 409 });
        const created = await supabase.from('lab_jobs').insert(rows.map((row, index) => ({
          ...row, job_number: `JOB-${year}-${String(start + index).padStart(4, '0')}`,
        }))).select('*').order('job_number');
        if (!created.error) return NextResponse.json({ jobs: created.data }, { status: 201 });
        if (created.error.code !== '23505') return NextResponse.json({ error: created.error.message }, { status: 500 });
      }
      return NextResponse.json({ error: 'Job numbers are busy. Retry this receipt.' }, { status: 409 });
    }

    if (!customerName || !customerPhone || !stoneDesc) {
      return NextResponse.json(
        { error: 'customer_name, customer_phone, and stone_description are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const jobNumber = String(body.job_number || '').trim().toUpperCase();
    if (!supabase) {
      return NextResponse.json({ error: 'Job storage unavailable.' }, { status: 503 });
    }

    const jobFields = {
      customer_id:
        body.customer_id && !String(body.customer_id).startsWith('local-')
          ? body.customer_id
          : null,
      customer_name: customerName,
      customer_company: body.customer_company?.trim() || null,
      customer_phone: customerPhone,
      stone_description: stoneDesc,
      approx_weight: body.approx_weight?.trim() || null,
      report_format: body.report_format || 'pvc',
      fee_lkr: Number(body.fee_lkr) || 1200,
      invoice_number: body.invoice_number?.trim().toUpperCase() || null,
      notes: body.notes?.trim() || null,
    };

    if (!jobNumber) {
      const intake = body as LabJobRecord & { payment_status?: string; payment_method?: string };
      const { data, error } = await supabase.rpc('create_lab_intake', {
        details: { ...jobFields, payment_status: intake.payment_status, payment_method: intake.payment_method },
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, source: 'supabase', job: data }, { status: 201 });
    }

    const { data: existing, error: lookupError } = await supabase
      .from('lab_jobs')
      .select('id, invoice_number')
      .eq('job_number', jobNumber)
      .maybeSingle();

    if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 });
    if (existing?.invoice_number && jobFields.invoice_number && existing.invoice_number !== jobFields.invoice_number) {
      return NextResponse.json({ error: 'This job is already linked to another invoice.' }, { status: 409 });
    }
    const { data, error } = existing
      ? await supabase
          .from('lab_jobs')
          .update({
            ...jobFields,
            invoice_number: jobFields.invoice_number || existing.invoice_number || null,
          })
          .eq('job_number', jobNumber)
          .select('*')
          .single()
      : await supabase
          .from('lab_jobs')
          .insert({
            job_number: jobNumber,
            ...jobFields,
            status: 'Received',
          })
          .select('*')
          .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, source: 'supabase', job: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create job';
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
    const jobNumber = String(body?.job_number || '').trim().toUpperCase();

    if (!jobNumber) {
      return NextResponse.json(
        { error: 'Valid job_number is required.' },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};

    if (body?.status !== undefined) {
      const status = body.status as LabJobStatus;
      if (!['Received', 'Screened', 'Handed Over'].includes(status)) {
        return NextResponse.json(
          { error: 'Valid status is required.' },
          { status: 400 }
        );
      }
      updates.status = status;
      if (status === 'Screened') updates.screened_at = new Date().toISOString();
      if (status === 'Handed Over') updates.handed_over_at = new Date().toISOString();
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
    if (typeof body?.stone_description === 'string' && body.stone_description.trim()) {
      updates.stone_description = body.stone_description.trim();
    }
    if (body?.approx_weight !== undefined) {
      updates.approx_weight = body.approx_weight ? String(body.approx_weight).trim() : null;
    }
    if (['sticker', 'pvc', 'a4', 'advanced'].includes(body?.report_format)) {
      updates.report_format = body.report_format;
    }
    if (body?.fee_lkr !== undefined && !Number.isNaN(Number(body.fee_lkr))) {
      updates.fee_lkr = Number(body.fee_lkr);
    }
    if (body?.report_number) {
      updates.report_number = String(body.report_number).trim().toUpperCase();
    }
    if (body?.invoice_number) {
      updates.invoice_number = String(body.invoice_number).trim().toUpperCase();
    }
    if (body?.notes !== undefined) {
      updates.notes = typeof body.notes === 'string' ? body.notes : null;
      if (typeof updates.notes === 'string' && updates.notes.startsWith('WTC_DRAFT_V1:')) {
        const draft = JSON.parse(updates.notes.slice('WTC_DRAFT_V1:'.length));
        if (draft?.certificate) {
          const { variety, weight, refractiveIndex } = draft.certificate;
          updates.draft_summary = { variety, weight, refractiveIndex };
        }
      } else {
        updates.draft_summary = null;
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid fields supplied to update.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json({ error: 'Job storage unavailable.' }, { status: 503 });
    }

    const updateJob = (fields: Record<string, unknown>) => supabase.from('lab_jobs')
      .update(fields).eq('job_number', jobNumber).select('*').single();
    let { data, error } = await updateJob(updates);
    if ('draft_summary' in updates && error?.message.includes('draft_summary') &&
      (error.code === 'PGRST204' || error.code === '42703')) {
      delete updates.draft_summary;
      ({ data, error } = await updateJob(updates));
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, source: 'supabase', job: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update job';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: 'Staff authentication required.' }, { status: 401 });
  }

  const jobNumber = req.nextUrl.searchParams.get('jobNumber')?.trim().toUpperCase();
  if (!jobNumber) {
    return NextResponse.json({ error: 'jobNumber is required.' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ success: true, source: 'local-fallback' });
  }

  const { error } = await supabase
    .from('lab_jobs')
    .delete()
    .eq('job_number', jobNumber);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, source: 'supabase' });
}
