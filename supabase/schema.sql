-- WTC Gem Lab — Supabase Database Schema
-- Run this in your Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

-- 1. Gemstone Certificates Table
create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  report_number text unique not null,
  issue_date text not null,
  stone_type text not null check (stone_type in ('Natural', 'Heated', 'Synthetic', 'Treated')),
  species text not null,
  variety text not null,
  security_hash text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_certificates_report_number
  on public.certificates (report_number);

-- 2. Client Stone Submission Vouchers (/submission)
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  voucher_code text unique not null,
  client_name text not null,
  company_name text,
  phone text not null,
  email text not null,
  stone_count integer not null default 1,
  service_tier text not null,
  shipping_method text not null,
  notes text,
  status text not null default 'Pending',
  created_at timestamptz not null default now()
);

-- 3. Public Contact Inquiries (/contact)
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  subject text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.certificates enable row level security;
alter table public.submissions enable row level security;
alter table public.contact_messages enable row level security;

-- Public read-only access for online report verification (/verify)
drop policy if exists "Public can read certificates" on public.certificates;
revoke select on public.certificates from anon, authenticated;

-- 4. Customers / Contacts Directory (Local Staff Portal)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  phone text not null,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_phone on public.customers (phone);

-- 5. Invoices (Local Staff Portal)
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  report_number text not null,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_company text,
  customer_phone text not null,
  customer_email text,
  stone_summary text not null,
  report_format text not null,
  unit_price_lkr integer not null default 1200,
  quantity integer not null default 1,
  discount_lkr integer not null default 0,
  total_lkr integer not null default 1200,
  payment_status text not null default 'Unpaid' check (payment_status in ('Paid', 'Test Paid', 'Unpaid')),
  payment_method text not null default 'Cash',
  notes text,
  issued_date text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_invoices_report_number on public.invoices (report_number);

alter table public.customers enable row level security;
alter table public.invoices enable row level security;

-- 6. Lab Job Lifecycle Tracker (Intake -> Screening -> Handover)
create table if not exists public.lab_jobs (
  id uuid primary key default gen_random_uuid(),
  job_number text unique not null,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_company text,
  customer_phone text not null,
  stone_description text not null,
  approx_weight text,
  report_format text not null default 'pvc',
  fee_lkr integer not null default 1200,
  status text not null default 'Received' check (status in ('Received', 'Screened', 'Handed Over')),
  report_number text,
  invoice_number text,
  notes text,
  received_at timestamptz not null default now(),
  screened_at timestamptz,
  handed_over_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_lab_jobs_status on public.lab_jobs (status);
alter table public.lab_jobs enable row level security;

-- Restore deterministic links for earlier intake rows where both records exist.
update public.lab_jobs as job
set invoice_number = invoice.invoice_number
from public.invoices as invoice
where job.invoice_number is null
  and invoice.invoice_number = regexp_replace(job.job_number, '^JOB-', 'INV-')
  and invoice.report_number = job.job_number;

-- Allocate intake numbers and create the job and invoice in one transaction.
create or replace function public.create_lab_intake(details jsonb)
returns public.lab_jobs
language plpgsql
set search_path = ''
as $$
declare
  year_code text := to_char(now() at time zone 'Asia/Colombo', 'YY');
  next_number integer;
  suffix text;
  job public.lab_jobs;
begin
  perform pg_advisory_xact_lock(892631, year_code::integer);
  select greatest(1000, coalesce(max(substring(identifier from 8)::integer), 0)) + 1
    into next_number
    from (
      select job_number as identifier from public.lab_jobs
      union all select invoice_number from public.invoices
    ) as identifiers
    where identifier ~ ('^(JOB|INV)-' || year_code || '-[1-8][0-9]{3}$');
  if next_number >= 9000 then raise exception 'Intake number range exhausted'; end if;
  suffix := year_code || '-' || next_number;
  insert into public.lab_jobs (
    job_number, invoice_number, customer_id, customer_name, customer_company,
    customer_phone, stone_description, approx_weight, report_format, fee_lkr, notes
  ) values (
    'JOB-' || suffix, 'INV-' || suffix, (details->>'customer_id')::uuid,
    details->>'customer_name', details->>'customer_company', details->>'customer_phone',
    details->>'stone_description', details->>'approx_weight', details->>'report_format',
    (details->>'fee_lkr')::integer, details->>'notes'
  ) returning * into job;

  insert into public.invoices (
    invoice_number, report_number, customer_id, customer_name, customer_company,
    customer_phone, stone_summary, report_format, unit_price_lkr, total_lkr,
    payment_status, payment_method, issued_date
  ) values (
    job.invoice_number, job.job_number, job.customer_id, job.customer_name,
    job.customer_company, job.customer_phone,
    job.stone_description || coalesce(' (' || job.approx_weight || ')', ''),
    job.report_format, job.fee_lkr, job.fee_lkr,
    coalesce(details->>'payment_status', 'Unpaid'),
    coalesce(details->>'payment_method', 'Cash'),
    to_char(now() at time zone 'Asia/Colombo', 'YYYY-MM-DD')
  );
  return job;
end;
$$;

revoke execute on function public.create_lab_intake(jsonb) from public, anon, authenticated;
grant execute on function public.create_lab_intake(jsonb) to service_role;

alter table public.invoices add column if not exists estimated_collection text;
alter table public.invoices add column if not exists line_items jsonb;

-- Keep shared fields in sync in the same transaction as job edits.
create or replace function public.sync_lab_job_details()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.customer_name, new.customer_phone, new.customer_company, new.stone_description,
      new.approx_weight, new.report_format, new.fee_lkr)
     is not distinct from
     (old.customer_name, old.customer_phone, old.customer_company, old.stone_description,
      old.approx_weight, old.report_format, old.fee_lkr) then
    return new;
  end if;

  update public.invoices set
    customer_name = new.customer_name,
    customer_phone = new.customer_phone,
    customer_company = new.customer_company,
    stone_summary = case when quantity = 1 and
      (new.stone_description, new.approx_weight) is distinct from
      (old.stone_description, old.approx_weight)
      then new.stone_description || coalesce(' (' || new.approx_weight || ')', '')
      else stone_summary end,
    report_format = case when quantity = 1 and new.report_format is distinct from old.report_format
      then new.report_format else report_format end,
    line_items = case when quantity = 1 and jsonb_typeof(line_items) = 'array'
      and jsonb_array_length(line_items) = 1 then
        jsonb_build_array(
          (line_items->0)
          || case when new.stone_description is distinct from old.stone_description
            then jsonb_build_object('color', new.stone_description) else '{}'::jsonb end
          || case when new.approx_weight is distinct from old.approx_weight
            then jsonb_build_object('weight', coalesce(new.approx_weight, '')) else '{}'::jsonb end
          || case when new.report_format is distinct from old.report_format
            then jsonb_build_object('tierId', new.report_format) else '{}'::jsonb end
          || case when new.fee_lkr is distinct from old.fee_lkr
            then jsonb_build_object('feeLkr', new.fee_lkr) else '{}'::jsonb end
        )
      else line_items end,
    unit_price_lkr = case when quantity = 1 and new.fee_lkr is distinct from old.fee_lkr
      then new.fee_lkr else unit_price_lkr end,
    total_lkr = case when quantity = 1 and new.fee_lkr is distinct from old.fee_lkr
      then greatest(0, new.fee_lkr - discount_lkr) else total_lkr end
  where invoice_number = coalesce(new.invoice_number, regexp_replace(new.job_number, '^JOB-', 'INV-'));

  if (new.customer_name, new.customer_phone, new.customer_company) is distinct from
     (old.customer_name, old.customer_phone, old.customer_company) then
    update public.customers set name = new.customer_name, phone = new.customer_phone,
      company = new.customer_company, updated_at = now()
    where id = new.customer_id;
  end if;
  return new;
end;
$$;

drop trigger if exists sync_lab_job_details on public.lab_jobs;
create trigger sync_lab_job_details after update on public.lab_jobs
for each row execute function public.sync_lab_job_details();



create or replace function public.save_linked_invoice(job_identifier text, details jsonb)
returns public.invoices
language plpgsql
set search_path = ''
as $$
declare
  job public.lab_jobs;
  fields public.invoices := jsonb_populate_record(null::public.invoices, details);
  saved public.invoices;
  previous_items jsonb;
  item jsonb := fields.line_items->0;
begin
  select * into strict job from public.lab_jobs
    where job_number = job_identifier for update;
  if job.invoice_number is null or job.invoice_number <> fields.invoice_number then
    raise exception 'Invoice does not match this job';
  end if;

  select line_items into strict previous_items from public.invoices
    where invoice_number = job.invoice_number;
  update public.lab_jobs set
    customer_id = fields.customer_id,
    customer_name = fields.customer_name,
    customer_company = fields.customer_company,
    customer_phone = fields.customer_phone,
    approx_weight = case when fields.quantity = 1 and item ? 'weight'
      then nullif(item->>'weight', '') else approx_weight end,
    report_format = case when fields.quantity = 1 and item->>'tierId' in ('sticker','pvc','a4','advanced')
      then item->>'tierId' else report_format end,
    stone_description = case when fields.quantity = 1 and previous_items is not null
      and item->>'color' is distinct from previous_items->0->>'color'
      then coalesce(nullif(item->>'color', ''), stone_description) else stone_description end,
    fee_lkr = case when fields.quantity = 1 then fields.unit_price_lkr else fee_lkr end
  where id = job.id;

  update public.invoices set
    customer_id = fields.customer_id,
    customer_name = fields.customer_name,
    customer_company = fields.customer_company,
    customer_phone = fields.customer_phone,
    customer_email = fields.customer_email,
    stone_summary = fields.stone_summary,
    report_format = fields.report_format,
    unit_price_lkr = fields.unit_price_lkr,
    quantity = fields.quantity,
    discount_lkr = fields.discount_lkr,
    total_lkr = fields.total_lkr,
    payment_status = fields.payment_status,
    payment_method = fields.payment_method,
    estimated_collection = fields.estimated_collection,
    line_items = fields.line_items,
    notes = fields.notes
  where invoice_number = job.invoice_number
  returning * into strict saved;
  return saved;
end;
$$;

revoke execute on function public.save_linked_invoice(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_linked_invoice(text, jsonb) to service_role;

create table if not exists public.staff_login_limit (
  id boolean primary key default true check (id),
  window_started timestamptz not null,
  attempts integer not null
);
alter table public.staff_login_limit enable row level security;
revoke all on public.staff_login_limit from anon, authenticated;

create or replace function public.consume_staff_login_attempt()
returns boolean
language sql
set search_path = ''
as $$
  insert into public.staff_login_limit as limiter (id, window_started, attempts)
  values (true, now(), 1)
  on conflict (id) do update set
    window_started = case when limiter.window_started <= now() - interval '15 minutes'
      then now() else limiter.window_started end,
    attempts = case when limiter.window_started <= now() - interval '15 minutes'
      then 1 else least(limiter.attempts + 1, 21) end
  returning attempts <= 20;
$$;
revoke execute on function public.consume_staff_login_attempt() from public, anon, authenticated;
grant execute on function public.consume_staff_login_attempt() to service_role;
grant select, insert, update on public.staff_login_limit to service_role;

alter table public.lab_jobs add column if not exists draft_summary jsonb;

-- A delayed autosave must not replace a more recent workbench draft.
create or replace function public.keep_latest_lab_job_draft()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  saved_at bigint;
  incoming_at bigint;
begin
  if new.notes is distinct from old.notes
     and new.notes like 'WTC_DRAFT_V1:%' and old.notes like 'WTC_DRAFT_V1:%' then
    saved_at := substring(old.notes from '"updatedAt":([0-9]{1,16})')::bigint;
    incoming_at := substring(new.notes from '"updatedAt":([0-9]{1,16})')::bigint;
    if saved_at is not null and (incoming_at is null or incoming_at < saved_at) then
      new.notes := old.notes;
      new.draft_summary := old.draft_summary;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists keep_latest_lab_job_draft on public.lab_jobs;
create trigger keep_latest_lab_job_draft before update of notes on public.lab_jobs
for each row execute function public.keep_latest_lab_job_draft();
