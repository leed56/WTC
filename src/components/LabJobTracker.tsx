'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  PackageCheck,
  Plus,
  Send,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Handshake,
  Loader2,
  ExternalLink,
  Trash2,
  Pencil,
  Check,
  X,
  Receipt,
  Printer,
} from 'lucide-react';
import type { CustomerRecord } from '@/app/api/customers/route';
import type { LabJobRecord, LabJobStatus } from '@/app/api/jobs/route';
import { REPORT_FEE_TIERS } from '@/components/InvoiceModal';
import { getReportFee, isLegacyPricingDate } from '@/lib/reportPricing';

const INTAKE_DRAFT_STORAGE_KEY = 'wtc_intake_form_draft_v1';

function intakeReceiptKey(job: LabJobRecord): string | null {
  if (/^INV-\d{2}-R[0-9A-F]{12}$/.test(job.invoice_number || '')) {
    return job.invoice_number!.replace(/^INV-/, 'JOB-');
  }
  if (/^726563[0-9a-f]{2}-0000-5000-8000-[0-9a-f]{12}$/i.test(job.id || '')) {
    return 'batch:' + job.id!.slice(-12);
  }
  return /^JOB-\d{2}-R[0-9A-F]{12}-\d{2}$/.test(job.job_number) ? job.job_number.slice(0, -3) : null;
}

function intakeReceiptNumber(first: LabJobRecord): string {
  if (/^INV-\d{2}-R[0-9A-F]{12}$/.test(first.invoice_number || '')) {
    return first.invoice_number!.replace(/^INV-/, 'REC-');
  }
  return first.job_number.replace(/(-R[0-9A-F]{12})-\d{2}$/, '$1').replace(/^JOB-/, 'REC-');
}
function printIntakeReceipt(jobs: LabJobRecord[]) {
  const first = jobs[0];
  if (!first) return;
  const escape = (value: string) => value.replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] || char);
  const receiptNo = intakeReceiptNumber(first);
  const date = first.received_at ? new Date(first.received_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' }) : '';
  const rows = jobs.map((job) => '<tr>' + [job.job_number, job.stone_description, job.approx_weight || '—']
    .map((value) => '<td>' + escape(value) + '</td>').join('') + '</tr>').join('');
  document.getElementById('wtc-intake-print')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'wtc-intake-print';
  frame.title = 'Print stone intake receipt';
  frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
  frame.onload = () => {
    frame.contentWindow?.addEventListener('afterprint', () => frame.remove(), { once: true });
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
  };
  frame.srcdoc = '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>' + escape(receiptNo) + '</title>' +
    '<style>@page{size:A4;margin:16mm}body{font:14px Arial,sans-serif;color:#14203a;margin:0}h1{font-size:25px;margin:14px 0 8px}header{border-bottom:2px solid #b38a34;margin-bottom:20px;padding-bottom:12px}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{text-align:left;padding:9px;border-bottom:1px solid #d8dde5}thead{display:table-header-group}tr{break-inside:avoid}td:last-child,th:last-child{text-align:right}.signatures{display:flex;justify-content:space-between;margin-top:36px}.signatures span{border-top:1px solid #778;padding-top:6px;width:42%}</style>' +
    '<header><strong>WTC GEM LAB</strong><h1>Stone Intake Receipt</h1>' + escape(receiptNo) + ' · ' + escape(date) + '</header>' +
    '<p>Received from <strong>' + escape(first.customer_name) + '</strong>' +
    (first.customer_company ? ' (' + escape(first.customer_company) + ')' : '') +
    (first.customer_phone ? ' &nbsp;|&nbsp; Phone / WhatsApp: <strong>' + escape(first.customer_phone) + '</strong>' : '') + '</p>' +
    '<table><thead><tr><th>Stone tracking number</th><th>Colour as received</th><th>Intake weight</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<p><strong>Total received: ' + jobs.length + (jobs.length === 1 ? ' stone' : ' stones') + '</strong></p>' +
    '<p>This receipt confirms the stones received for examination. Colour and weight are recorded at intake. Identification and report format will be confirmed after testing.</p>' +
    '<div class="signatures"><span>Received by</span><span>Customer signature</span></div></html>';
  document.body.append(frame);
}
interface LabJobTrackerProps {
  activeJobNumber: string | null;
  onSelectJobForScreening: (job: LabJobRecord) => void;
  onOpenInvoiceForJob?: (job: LabJobRecord, batch?: LabJobRecord[]) => void;
  onToast?: (msg: string) => void;
  refreshTrigger?: number;
}

export default function LabJobTracker({
  activeJobNumber,
  onSelectJobForScreening,
  onOpenInvoiceForJob,
  onToast,
  refreshTrigger = 0,
}: LabJobTrackerProps) {
  const [expanded, setExpanded] = useState(true);
  const [receiptMode, setReceiptMode] = useState(true);
  const [receiptPreview, setReceiptPreview] = useState<LabJobRecord[] | null>(null);
  const [editingReceipt, setEditingReceipt] = useState(false);
  const [receiptEditCustomer, setReceiptEditCustomer] = useState({ name: '', phone: '', company: '' });
  const [receiptEditRows, setReceiptEditRows] = useState<
    { job_number: string; stone_description: string; approx_weight: string }[]
  >([]);
  const [savingReceiptEdit, setSavingReceiptEdit] = useState(false);
  const receiptPreviewRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (receiptPreview) receiptPreviewRef.current?.scrollIntoView({ block: 'nearest' });
  }, [receiptPreview]);

  const startEditingReceipt = (batch: LabJobRecord[]) => {
    if (!batch.length) return;
    setReceiptEditCustomer({
      name: batch[0].customer_name || '',
      phone: batch[0].customer_phone || '',
      company: batch[0].customer_company || '',
    });
    setReceiptEditRows(
      batch.map((j) => ({
        job_number: j.job_number,
        stone_description: j.stone_description || '',
        approx_weight: j.approx_weight || '',
      }))
    );
    setEditingReceipt(true);
  };

  const handleSaveReceiptEdit = async () => {
    if (!receiptPreview?.length || !receiptEditCustomer.name.trim() || !receiptEditCustomer.phone.trim()) {
      onToast?.('Customer name and phone number are required.');
      return;
    }
    setSavingReceiptEdit(true);
    try {
      const updatedBatch: LabJobRecord[] = [];
      for (const job of receiptPreview) {
        const row = receiptEditRows.find((r) => r.job_number === job.job_number);
        const stoneDesc = (row?.stone_description ?? job.stone_description).trim() || job.stone_description;
        const approxWt = (row?.approx_weight ?? job.approx_weight ?? '').trim();
        const res = await fetch('/api/jobs', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            job_number: job.job_number,
            customer_name: receiptEditCustomer.name.trim(),
            customer_phone: receiptEditCustomer.phone.trim(),
            customer_company: receiptEditCustomer.company.trim() || null,
            stone_description: stoneDesc,
            approx_weight: approxWt || null,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `Failed to update ${job.job_number}`);
        }
        updatedBatch.push(
          data?.job || {
            ...job,
            customer_name: receiptEditCustomer.name.trim(),
            customer_phone: receiptEditCustomer.phone.trim(),
            customer_company: receiptEditCustomer.company.trim() || null,
            stone_description: stoneDesc,
            approx_weight: approxWt || null,
          }
        );
      }
      const byNo = new Map(updatedBatch.map((j) => [j.job_number, j]));
      setJobs((prev) => prev.map((j) => byNo.get(j.job_number) || j));
      setReceiptPreview(updatedBatch);
      setEditingReceipt(false);
      onToast?.('Intake receipt updated & saved to Supabase.');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not save intake receipt changes.');
    } finally {
      setSavingReceiptEdit(false);
    }
  };
  const [receiptStones, setReceiptStones] = useState([{ color: '', weight: '' }]);
  const receiptKey = useRef<string | null>(null);
  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [filterStatus, setFilterStatus] = useState<LabJobStatus | 'All'>('All');

  const [jobs, setJobs] = useState<LabJobRecord[]>([]);
  const [jobsLoadError, setJobsLoadError] = useState(false);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);

  const [selectedCustId, setSelectedCustId] = useState('new');
  const [custName, setCustName] = useState('');
  const [custCompany, setCustCompany] = useState('');
  const [custPhone, setCustPhone] = useState('+94 77 ');
  const [stoneDesc, setStoneDesc] = useState('');
  const [approxWeight, setApproxWeight] = useState('');
  const [formatId, setFormatId] = useState<'sticker' | 'pvc' | 'a4' | 'advanced'>('pvc');
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Test Paid' | 'Unpaid'>('Paid');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [saving, setSaving] = useState(false);
  const [intakeDraftHydrated, setIntakeDraftHydrated] = useState(false);
  const [waLink, setWaLink] = useState<{ label: string; url: string } | null>(null);
  const [editingJobNo, setEditingJobNo] = useState<string | null>(null);
  const lastJobEdit = useRef<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState<{
    customer_name: string;
    customer_phone: string;
    customer_company: string;
    stone_description: string;
    approx_weight: string;
    report_format: 'sticker' | 'pvc' | 'a4' | 'advanced';
  }>({
    customer_name: '',
    customer_phone: '',
    customer_company: '',
    stone_description: '',
    approx_weight: '',
    report_format: 'pvc',
  });

  const loadJobsAndCustomers = async () => {
    try {
      const [jRes, cRes] = await Promise.all([
        fetch('/api/jobs', { cache: 'no-store' }),
        fetch('/api/customers', { cache: 'no-store' }).catch(() => null),
      ]);
      const jData = await jRes.json();
      if (!jRes.ok || !Array.isArray(jData?.jobs)) throw new Error('Jobs unavailable');
      setJobs(jData.jobs);
      setJobsLoadError(false);
      const cData = await cRes?.json().catch(() => null);
      if (Array.isArray(cData?.customers)) setCustomers(cData.customers);
    } catch {
      setJobsLoadError(true);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Preserve the existing workbench synchronization behavior.
    loadJobsAndCustomers();
  }, [refreshTrigger]);

  // Restore saved Stone Intake draft on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(INTAKE_DRAFT_STORAGE_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          // eslint-disable-next-line react-hooks/set-state-in-effect -- Preserve the existing workbench synchronization behavior.
          if (typeof d.showIntakeForm === 'boolean') setShowIntakeForm(d.showIntakeForm);
          if (Array.isArray(d.receiptStones)) setReceiptStones(d.receiptStones);
          if (typeof d.receiptMode === 'boolean') setReceiptMode(d.receiptMode);
          if (typeof d.receiptKey === 'string') receiptKey.current = d.receiptKey;
          if (d.selectedCustId) setSelectedCustId(String(d.selectedCustId));
          if (d.custName !== undefined) setCustName(String(d.custName));
          if (d.custCompany !== undefined) setCustCompany(String(d.custCompany));
          if (d.custPhone !== undefined) setCustPhone(String(d.custPhone));
          if (d.stoneDesc !== undefined) setStoneDesc(String(d.stoneDesc));
          if (d.approxWeight !== undefined) setApproxWeight(String(d.approxWeight));
          if (
            d.formatId === 'sticker' ||
            d.formatId === 'pvc' ||
            d.formatId === 'a4' ||
            d.formatId === 'advanced'
          ) {
            setFormatId(d.formatId);
          }
          if (
            d.paymentStatus === 'Paid' ||
            d.paymentStatus === 'Test Paid' ||
            d.paymentStatus === 'Unpaid'
          ) {
            setPaymentStatus(d.paymentStatus);
          }
          if (d.paymentMethod) setPaymentMethod(String(d.paymentMethod));
        }
      } catch {
        // Ignore corrupt draft storage
      }
    }
    setIntakeDraftHydrated(true);
  }, []);

  // Auto-save Stone Intake form draft on changes
  useEffect(() => {
    if (!intakeDraftHydrated || typeof window === 'undefined') return;
    const hasData =
      showIntakeForm ||
      Boolean(custName.trim()) ||
      Boolean(custCompany.trim()) ||
      Boolean(stoneDesc.trim()) ||
      Boolean(approxWeight.trim());
    try {
      if (hasData) {
        localStorage.setItem(
          INTAKE_DRAFT_STORAGE_KEY,
          JSON.stringify({
            showIntakeForm, receiptMode, receiptStones, receiptKey: receiptKey.current,
            selectedCustId,
            custName,
            custCompany,
            custPhone,
            stoneDesc,
            approxWeight,
            formatId,
            paymentStatus,
            paymentMethod,
          })
        );
      } else {
        localStorage.removeItem(INTAKE_DRAFT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [
    intakeDraftHydrated,
    showIntakeForm,
    receiptMode,
    receiptStones,
    saving,
    selectedCustId,
    custName,
    custCompany,
    custPhone,
    stoneDesc,
    approxWeight,
    formatId,
    paymentStatus,
    paymentMethod,
  ]);

  // Warn before browser refresh / close while intake details are unsaved
  useEffect(() => {
    if (!showIntakeForm || (!custName.trim() && !stoneDesc.trim()) || typeof window === 'undefined') {
      return;
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [showIntakeForm, custName, stoneDesc]);

  const handleCustPick = (id: string) => {
    setSelectedCustId(id);
    if (id === 'new') return;
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustName(found.name || '');
      setCustCompany(found.company || '');
      setCustPhone(found.phone || '');
    }
  };

  const handleReceiptIntake = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      receiptKey.current ??= crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      const response = await fetch('/api/jobs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptKey: receiptKey.current, stones: receiptStones,
          customer_id: selectedCustId === 'new' ? null : selectedCustId,
          customer_name: custName, customer_phone: custPhone, customer_company: custCompany,
        }),
      });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.jobs)) throw new Error(data.error || 'Could not save the receipt.');
      const received = data.jobs as LabJobRecord[];
      const receivedNumbers = new Set(received.map((job) => job.job_number));
      setJobs((current) => [...received, ...current.filter((job) => !receivedNumbers.has(job.job_number))]);
      setFilterStatus('Received');
      setReceiptPreview(received);
      onToast?.('Intake saved. Your receipt is ready to print or save as PDF.');
      receiptKey.current = null;
      setReceiptStones([{ color: '', weight: '' }]);
      setSelectedCustId('new');
      setCustName('');
      setCustCompany('');
      setCustPhone('+94 77 ');
      setShowIntakeForm(false);
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : 'Could not save the receipt.');
    } finally { setSaving(false); }
  };
  const handleCreateIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custPhone.trim() || !stoneDesc.trim()) return;

    setSaving(true);
    try {
      receiptKey.current ??= crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      const baseTier = REPORT_FEE_TIERS.find((tier) => tier.id === formatId) || REPORT_FEE_TIERS[1];
      const fee = getReportFee(formatId, approxWeight);
      const headers = { 'Content-Type': 'application/json' };
      const receiptResponse = await fetch('/api/jobs', { method: 'POST', headers, body: JSON.stringify({
        receiptKey: receiptKey.current, customer_id: selectedCustId === 'new' ? null : selectedCustId,
        customer_name: custName, customer_phone: custPhone, customer_company: custCompany,
        stones: [{ color: stoneDesc, weight: approxWeight.trim() || '—' }],
      }) });
      const receipt = await receiptResponse.json();
      const job = receipt.jobs?.[0] as LabJobRecord | undefined;
      if (!receiptResponse.ok || !job) throw new Error(receipt.error || 'Intake could not be saved.');
      const invoiceNumber = job.invoice_number || job.job_number.replace(/^JOB-/, 'INV-');
      const invoiceResponse = await fetch('/api/invoices', { method: 'POST', headers, body: JSON.stringify({
        invoice_number: invoiceNumber, report_number: job.job_number,
        customer_id: job.customer_id, customer_name: job.customer_name,
        customer_phone: job.customer_phone, customer_company: job.customer_company,
        stone_summary: stoneDesc.trim(), report_format: baseTier.label, unit_price_lkr: fee, total_lkr: fee,
        quantity: 1, payment_status: paymentStatus, payment_method: paymentMethod,
        line_items: [{ id: job.job_number, stoneNumber: job.job_number, stoneForm: 'Cut & Polished',
          weight: approxWeight.trim(), color: stoneDesc.trim(), tierId: formatId, feeLkr: fee }],
      }) });
      const savedInvoice = await invoiceResponse.json();
      if (!invoiceResponse.ok) throw new Error('Job ' + job.job_number + ' was saved. Invoice: ' + (savedInvoice.error || 'Retry the same intake to finish.'));
      if (savedInvoice?.invoice) {
        const jData = { job };
        const tier = { ...baseTier, priceLkr: fee };
        setJobs((current) => [{ ...job, invoice_number: invoiceNumber, report_format: formatId, fee_lkr: fee },
          ...current.filter((entry) => entry.job_number !== job.job_number)]);
        const cleanPhone = custPhone.replace(/[^\d]/g, '');
        const msg = [
          `*WTC GEM LAB — INTAKE & OFFICIAL INVOICE*`,
          `Invoice No: *${invoiceNumber}*`,
          `Job No: *${jData.job.job_number}*`,
          `Client: ${custName.trim()}`,
          `Stone: ${stoneDesc.trim()}${approxWeight ? ` (${approxWeight})` : ''}`,
          `Service: ${tier.label}`,
          `*Total: LKR ${tier.priceLkr.toLocaleString()}*`,
          `Payment: *${paymentStatus}* (${paymentMethod})`,
          `--------------------------------`,
          `Status: *Received for Lab Screening*`,
          `We will send your official report once screening is complete.`,
          `World Trade Center, No 26, 5th Floor, Colombo 01`,
        ].join('\n');
        setWaLink({
          label: `Send Invoice WhatsApp (${invoiceNumber})`,
          url: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`,
        });
        onToast?.(
          `Intake ${jData.job.job_number} & Invoice ${invoiceNumber} (${paymentStatus}) saved!`
        );
        if (typeof window !== 'undefined') {
          localStorage.removeItem(INTAKE_DRAFT_STORAGE_KEY);
        }
        setSelectedCustId('new');
        setCustName('');
        setCustCompany('');
        setCustPhone('+94 77 ');
        setStoneDesc('');
        setApproxWeight('');
        receiptKey.current = null;
        setShowIntakeForm(false);
      }
    } catch (error) {
      onToast?.(error instanceof Error ? error.message : 'Intake could not be saved.');
      void loadJobsAndCustomers();
    } finally {
      setSaving(false);
    }
  };

  const handleHandoverAndNotify = async (job: LabJobRecord) => {
    const res = await fetch('/api/jobs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        job_number: job.job_number,
        status: 'Handed Over',
      }),
    });
    if (res.ok) {
      setJobs((prev) =>
        prev.map((j) =>
          j.job_number === job.job_number ? { ...j, status: 'Handed Over' } : j
        )
      );
      const cleanPhone = job.customer_phone.replace(/[^\d]/g, '');
      const verifyUrl = job.report_number
        ? `https://wtcgemlab.lk/verify?id=${encodeURIComponent(job.report_number)}`
        : 'https://wtcgemlab.lk/verify';
      const tier = REPORT_FEE_TIERS.find((t) => t.id === job.report_format);
      const handoverMsg = [
        `*WTC GEM LAB — SCREENING COMPLETE & HANDOVER*`,
        `Dear *${job.customer_name}*,`,
        `Your gemstone (*${job.stone_description}*) has completed screening and has been handed over.`,
        job.report_number ? `• *Report No:* ${job.report_number}` : null,
        `• *Job Ref:* ${job.job_number}`,
        `• *Format & Fee:* ${tier?.label || job.report_format} — LKR ${Number(job.fee_lkr).toLocaleString()}`,
        `• *Online Verification:* ${verifyUrl}`,
        `Thank you for trusting WTC Gem Lab, World Trade Center, Colombo 01.`,
      ]
        .filter(Boolean)
        .join('\n');

      setWaLink({
        label: `Send Handover WhatsApp (${job.customer_name})`,
        url: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(handoverMsg)}`,
      });
      onToast?.(`Job ${job.job_number} marked Handed Over! Click WhatsApp button to notify client.`);
    }
  };

  const handleDeleteJob = async (jobNumber: string) => {
    if (!confirm(`Delete intake job ${jobNumber}?`)) return;
    const res = await fetch(`/api/jobs?jobNumber=${encodeURIComponent(jobNumber)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setJobs((prev) => prev.filter((j) => j.job_number !== jobNumber));
      onToast?.(`Deleted job ${jobNumber}`);
    } else {
      const data = await res.json().catch(() => ({}));
      onToast?.(`Failed to delete ${jobNumber}: ${data?.error || 'Error'}`);
    }
  };

  const startEditJob = (job: LabJobRecord) => {
    lastJobEdit.current = null;
    setEditingJobNo(job.job_number);
    setEditForm({
      customer_name: job.customer_name || '',
      customer_phone: job.customer_phone || '',
      customer_company: job.customer_company || '',
      stone_description: job.stone_description || '',
      approx_weight: job.approx_weight || '',
      report_format:
        job.report_format === 'sticker' ||
        job.report_format === 'pvc' ||
        job.report_format === 'a4' ||
        job.report_format === 'advanced'
          ? job.report_format
          : 'pvc',
    });
  };

  const handleSaveEditJob = async (job: LabJobRecord, close = true) => {
    if (
      !editForm.customer_name.trim() ||
      !editForm.customer_phone.trim() ||
      !editForm.stone_description.trim()
    ) {
      return;
    }

    setSavingEdit(true);
    try {
      const baseEditTier =
        REPORT_FEE_TIERS.find((t) => t.id === editForm.report_format) || REPORT_FEE_TIERS[1];
      const legacyJob = isLegacyPricingDate(job.received_at);
      const tier = {
        ...baseEditTier,
        priceLkr:
          job.report_format === editForm.report_format &&
          (job.approx_weight || '').trim() === editForm.approx_weight.trim() && Number(job.fee_lkr) >= 0
            ? Number(job.fee_lkr)
            : getReportFee(editForm.report_format, editForm.approx_weight, legacyJob)
      };
      const res = await fetch('/api/jobs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_number: job.job_number,
          customer_name: editForm.customer_name.trim(),
          customer_phone: editForm.customer_phone.trim(),
          customer_company: editForm.customer_company.trim() || null,
          stone_description: editForm.stone_description.trim(),
          approx_weight: editForm.approx_weight.trim() || null,
          report_format: editForm.report_format,
          fee_lkr: tier.priceLkr,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const updatedJob: LabJobRecord = {
          ...job,
          ...(data?.job || {}),
          customer_name: editForm.customer_name.trim(),
          customer_phone: editForm.customer_phone.trim(),
          customer_company: editForm.customer_company.trim() || null,
          stone_description: editForm.stone_description.trim(),
          approx_weight: editForm.approx_weight.trim() || null,
          report_format: editForm.report_format,
          fee_lkr: tier.priceLkr,
          invoice_number:
            data?.job?.invoice_number ||
            job.invoice_number ||
            job.job_number.replace(/^JOB-/i, 'INV-'),
        };
        setJobs((prev) =>
          prev.map((j) => (j.job_number === job.job_number ? updatedJob : j))
        );
        if (close) setEditingJobNo(null);
        onToast?.(
          `Updated ${job.job_number} (${editForm.customer_name.trim()}) & synced invoice.`
        );
      } else {
        onToast?.(`Failed to update ${job.job_number}: ${data?.error || 'Error'}`);
      }
    } catch {
      onToast?.(`Unable to save ${job.job_number}. Try Save again.`);
    } finally {
      setSavingEdit(false);
    }
  };

  const jobEdit = JSON.stringify(editForm);
  const editedJob = jobs.find((job) => job.job_number === editingJobNo);
  useEffect(() => {
    if (!editedJob || savingEdit) return;
    if (lastJobEdit.current === null) {
      lastJobEdit.current = jobEdit;
      return;
    }
    if (lastJobEdit.current === jobEdit) return;
    const timer = window.setTimeout(() => {
      lastJobEdit.current = jobEdit;
      void handleSaveEditJob(editedJob, false);
    }, 650);
    return () => window.clearTimeout(timer);
    // jobEdit captures the entire edit form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editedJob, jobEdit, savingEdit]);

  const counts = {
    Received: jobs.filter((j) => j.status === 'Received').length,
    Screened: jobs.filter((j) => j.status === 'Screened').length,
    'Handed Over': jobs.filter((j) => j.status === 'Handed Over').length,
  };

  const visibleJobs = (
    filterStatus === 'All' ? jobs : jobs.filter((j) => j.status === filterStatus)
  )
    .slice()
    .sort((a, b) => a.job_number.localeCompare(b.job_number, undefined, { numeric: true }));

  const latestReceiptJob = jobs.reduce<LabJobRecord | null>((latest, job) => {
    if (!intakeReceiptKey(job)) return latest;
    return !latest || (job.received_at || '') > (latest.received_at || '') ? job : latest;
  }, null);
  const getReceiptBatch = (job: LabJobRecord) => {
    const key = intakeReceiptKey(job);
    return key ? jobs.filter((entry) => intakeReceiptKey(entry) === key)
      .sort((a, b) => a.job_number.localeCompare(b.job_number)) : undefined;
  };
  const openReceipt = (job: LabJobRecord) => setReceiptPreview(getReceiptBatch(job) || [job]);

  return (
    <div className="no-print rounded-2xl bg-[#0B132B] border border-amber-500/30 shadow-xl overflow-hidden">
      {/* Top Bar */}
      <div className="px-5 py-3.5 bg-[#070D1B] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PackageCheck className="w-5 h-5 text-amber-400" />
          <div>
            <h2 className="text-sm font-cinzel font-bold text-white">
              Lab Intake &rarr; Screening &rarr; Handover Queue
            </h2>
            <p className="text-[11px] font-mono text-slate-400">
              Received: <span className="text-amber-300 font-bold">{counts.Received}</span> &bull;{' '}
              Screened: <span className="text-emerald-300 font-bold">{counts.Screened}</span> &bull;{' '}
              Handed Over: <span className="text-sky-300 font-bold">{counts['Handed Over']}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {latestReceiptJob && (
            <button type="button" onClick={() => openReceipt(latestReceiptJob)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-amber-300">
              <Receipt className="h-3.5 w-3.5" /> Latest Intake Receipt
            </button>
          )}
          {waLink && (
            <a
              href={waLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 text-xs font-mono font-bold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{waLink.label}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setShowIntakeForm((v) => !v);
            }}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-mono font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Stone Received</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
            title="Toggle Queue"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {receiptPreview?.length ? (
        <section ref={receiptPreviewRef} aria-label="Saved intake receipt" className="m-4 rounded-xl border border-amber-500/40 bg-[#111d35] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-white">Stone Intake Receipt</h3>
              <p className="mt-1 text-xs text-slate-300">
                {intakeReceiptNumber(receiptPreview[0])}
                {' · '}{receiptPreview[0].customer_name}
                {receiptPreview[0].customer_phone ? ` · ${receiptPreview[0].customer_phone}` : ''}
                {' · '}{receiptPreview.length} {receiptPreview.length === 1 ? 'stone' : 'stones'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!editingReceipt ? (
                <>
                  <button
                    type="button"
                    onClick={() => startEditingReceipt(receiptPreview)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-amber-300"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() => printIntakeReceipt(receiptPreview)}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950"
                  >
                    <Printer className="h-4 w-4" /> Print / Save PDF
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={savingReceiptEdit}
                    onClick={() => void handleSaveReceiptEdit()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"
                  >
                    {savingReceiptEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    <span>Save Changes</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingReceiptEdit}
                    onClick={() => setEditingReceipt(false)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingReceipt(false);
                  setReceiptPreview(null);
                }}
                className="rounded-lg px-3 py-2 text-xs text-slate-200 hover:text-white"
              >
                Close receipt
              </button>
            </div>
          </div>

          {editingReceipt && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-slate-900/90 border border-slate-700/80 text-xs">
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  value={receiptEditCustomer.name}
                  onChange={(e) =>
                    setReceiptEditCustomer((prev) => ({ ...prev, name: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                  Phone / WhatsApp *
                </label>
                <input
                  type="text"
                  value={receiptEditCustomer.phone}
                  onChange={(e) =>
                    setReceiptEditCustomer((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                  Company (Optional)
                </label>
                <input
                  type="text"
                  value={receiptEditCustomer.company}
                  onChange={(e) =>
                    setReceiptEditCustomer((prev) => ({ ...prev, company: e.target.value }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-md bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-200">
              <thead className="text-slate-400">
                <tr>
                  <th className="pb-2">Stone tracking number</th>
                  <th className="pb-2">Colour</th>
                  <th className="pb-2 text-right">Intake weight</th>
                </tr>
              </thead>
              <tbody>
                {receiptPreview.map((job) => {
                  const editRow = receiptEditRows.find((r) => r.job_number === job.job_number);
                  return (
                    <tr key={job.job_number} className="border-t border-slate-700">
                      <td className="py-2 pr-3 font-mono">{job.job_number}</td>
                      <td className="py-1.5 pr-3">
                        {editingReceipt ? (
                          <input
                            type="text"
                            value={editRow?.stone_description ?? job.stone_description}
                            onChange={(e) =>
                              setReceiptEditRows((prev) =>
                                prev.map((r) =>
                                  r.job_number === job.job_number
                                    ? { ...r, stone_description: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white"
                          />
                        ) : (
                          job.stone_description
                        )}
                      </td>
                      <td className="py-1.5 text-right">
                        {editingReceipt ? (
                          <input
                            type="text"
                            value={editRow?.approx_weight ?? job.approx_weight ?? ''}
                            onChange={(e) =>
                              setReceiptEditRows((prev) =>
                                prev.map((r) =>
                                  r.job_number === job.job_number
                                    ? { ...r, approx_weight: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="w-28 ml-auto px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-right"
                          />
                        ) : (
                          job.approx_weight || '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {expanded && (
        <div className="p-5 space-y-4">
          {/* Quick Stone Intake Form */}
          {showIntakeForm && (
            <form
              onSubmit={receiptMode ? handleReceiptIntake : handleCreateIntake}
              className="p-4 rounded-xl bg-slate-900/90 border border-amber-500/30 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold text-amber-400 uppercase">
                  New Stone Intake (Received for Screening)
                </span>
                <select
                  value={selectedCustId}
                  onChange={(e) => handleCustPick(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="new">+ New Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.phone}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Customer Name *"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="WhatsApp / Phone * (+94...)"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
                <input
                  type="text"
                  placeholder="Company / Jeweler (Optional)"
                  value={custCompany}
                  onChange={(e) => setCustCompany(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <button type="button" disabled={saving} onClick={() => setReceiptMode((current) => !current)} className="text-amber-300 underline">
                {receiptMode ? 'Create intake with invoice instead' : 'Use receipt-only intake'}
              </button>
              {receiptMode ? (
                <div className="space-y-2">
                  {receiptStones.map((stone, index) => (
                    <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                      <input required value={stone.color} placeholder={'Stone ' + (index + 1) + ' colour'}
                        aria-label={'Stone ' + (index + 1) + ' colour'} className="rounded border border-slate-700 bg-slate-950 p-2"
                        onChange={(event) => setReceiptStones((rows) => rows.map((row, i) => i === index ? { ...row, color: event.target.value } : row))} />
                      <input required value={stone.weight} placeholder="Intake weight (e.g. 1.44 ct)"
                        aria-label={'Stone ' + (index + 1) + ' intake weight'} className="rounded border border-slate-700 bg-slate-950 p-2"
                        onChange={(event) => setReceiptStones((rows) => rows.map((row, i) => i === index ? { ...row, weight: event.target.value } : row))} />
                      <button type="button" disabled={saving || receiptStones.length === 1} aria-label="Remove stone"
                        onClick={() => setReceiptStones((rows) => rows.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  <button type="button" disabled={saving || receiptStones.length >= 50} className="text-amber-300"
                    onClick={() => setReceiptStones((rows) => [...rows, { color: '', weight: '' }])}>+ Add another stone</button>
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setShowIntakeForm(false)}>Close</button>
                    <button type="submit" disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white">
                      {saving ? 'Saving…' : 'Save & Open Intake Receipt'}
                    </button>
                  </div>
                </div>
              ) : <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Stone Description * (e.g. Blue Cushion)"
                  value={stoneDesc}
                  onChange={(e) => setStoneDesc(e.target.value)}
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                <input
                  type="text"
                  placeholder="Approx Weight (e.g. 2.40 ct)"
                  value={approxWeight}
                  onChange={(e) => setApproxWeight(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                />
                <select
                  value={formatId}
                  onChange={(e) => setFormatId(e.target.value as 'sticker' | 'pvc' | 'a4' | 'advanced')}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-amber-300 font-semibold"
                >
                  {REPORT_FEE_TIERS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} (LKR {getReportFee(t.id, approxWeight).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as 'Paid' | 'Test Paid' | 'Unpaid')}
                  className={`px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 font-semibold ${
                    paymentStatus === 'Paid'
                      ? 'text-emerald-300'
                      : paymentStatus === 'Test Paid'
                      ? 'text-sky-300'
                      : 'text-amber-300'
                  }`}
                >
                  <option value="Paid">Payment: Paid</option>
                  <option value="Test Paid">Payment: Test Paid</option>
                  <option value="Unpaid">Payment: Unpaid</option>
                </select>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="Cash">Method: Cash</option>
                  <option value="Card">Method: Card</option>
                  <option value="Bank Transfer">Method: Bank Transfer</option>
                </select>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowIntakeForm(false)}
                    className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>Save Intake &amp; Invoice</span>
                  </button>
                </div>
              </div>
              </>}
            </form>
          )}

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            {(['All', 'Received', 'Screened', 'Handed Over'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1 rounded-lg border transition ${
                  filterStatus === st
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Jobs List */}
          {jobsLoadError && (
            <p role="alert" className="px-4 py-3 text-sm text-amber-300">
              Could not load the latest jobs.{' '}
              <button type="button" className="underline" onClick={() => void loadJobsAndCustomers()}>Retry</button>
            </p>
          )}
          {visibleJobs.length === 0 ? (!jobsLoadError && (
            <p className="text-xs text-slate-400 font-mono py-3 text-center">
              No intake jobs in this view yet. Click &quot;Record Stone Received&quot; when a customer drops off a stone.
            </p>
          )) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleJobs.map((job) => {
                const isActive = activeJobNumber === job.job_number;
                const isEditing = editingJobNo === job.job_number;
                let draftCert: {
                  species?: string;
                  variety?: string;
                  weight?: string;
                  refractiveIndex?: string;
                } | null = job.draft_summary || null;
                if (job.notes?.startsWith('WTC_DRAFT_V1:')) {
                  try {
                    draftCert = JSON.parse(job.notes.slice('WTC_DRAFT_V1:'.length))?.certificate || null;
                  } catch {
                    draftCert = null;
                  }
                }
                if (!draftCert && typeof window !== 'undefined') {
                  try {
                    const localRaw = localStorage.getItem(
                      `wtc_job_workbench_v1_${job.job_number.trim().toUpperCase()}`
                    );
                    if (localRaw) {
                      draftCert = JSON.parse(localRaw)?.certificate || null;
                    }
                  } catch {
                    draftCert = null;
                  }
                }
                const hasSavedScreen = Boolean(draftCert);
                const rawWeight = (draftCert?.weight || job.approx_weight || '').trim();
                const displayWeight = rawWeight
                  ? /\b(?:ct|carats?|g|grams?)\b/i.test(rawWeight)
                    ? rawWeight.replace(/carats?/i, 'ct')
                    : `${rawWeight} ct`
                  : '';
                const formatBadge =
                  job.report_format === 'a4'
                    ? 'A4'
                    : job.report_format === 'sticker'
                    ? 'STICKER'
                    : job.report_format === 'advanced'
                    ? 'ADV'
                    : 'PVC';
                return (
                  <div
                    key={job.job_number}
                    className={`p-3.5 rounded-xl border text-xs space-y-2.5 transition ${
                      isActive
                        ? 'bg-amber-500/10 border-amber-400'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-amber-300">{job.job_number}</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            job.status === 'Received'
                              ? 'bg-amber-500/20 text-amber-300'
                              : job.status === 'Screened'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {job.status}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInvoiceForJob
                              ? onOpenInvoiceForJob(job, getReceiptBatch(job))
                              : onSelectJobForScreening(job)
                          }
                          title={job.invoice_number ? "Open / Print Invoice" : "Create Invoice"}
                          className="p-1 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                        {intakeReceiptKey(job) && (
                          <button type="button" title="Open Intake Receipt" aria-label="Open Intake Receipt"
                            className="p-1 text-slate-400 hover:text-amber-300" onClick={() => openReceipt(job)}>
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingJobNo(null) : startEditJob(job))}
                          title="Edit Customer & Stone Details"
                          className={`p-1 rounded-md transition ${
                            isEditing
                              ? 'text-amber-300 bg-amber-500/20'
                              : 'text-slate-400 hover:text-amber-300 hover:bg-amber-500/10'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job.job_number)}
                          title="Delete Job"
                          className="p-1 rounded-md text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          placeholder="Customer Name *"
                          value={editForm.customer_name}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, customer_name: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                        />
                        <input
                          type="text"
                          placeholder="WhatsApp / Phone *"
                          value={editForm.customer_phone}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, customer_phone: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-[11px]"
                        />
                        <input
                          type="text"
                          placeholder="Company / Jeweler (Optional)"
                          value={editForm.customer_company}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, customer_company: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            placeholder="Stone Description *"
                            value={editForm.stone_description}
                            onChange={(e) =>
                              setEditForm((prev) => ({
                                ...prev,
                                stone_description: e.target.value,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px]"
                          />
                          <input
                            type="text"
                            placeholder="Approx Weight"
                            value={editForm.approx_weight}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, approx_weight: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono text-[11px]"
                          />
                        </div>
                        <select
                          value={editForm.report_format}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              report_format: e.target.value as
                                | 'sticker'
                                | 'pvc'
                                | 'a4'
                                | 'advanced',
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-amber-300 font-semibold text-[11px]"
                        >
                          {REPORT_FEE_TIERS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label} (LKR {getReportFee(t.id, editForm.approx_weight, isLegacyPricingDate(job.received_at)).toLocaleString()})
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => { void handleSaveEditJob(job); }}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] inline-flex items-center gap-1"
                          >
                            <X className="w-3 h-3" />
                            <span>Close</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEditJob(job)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1"
                          >
                            {savingEdit ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Check className="w-3 h-3" />
                            )}
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className="font-semibold text-white">{job.stone_description}</span>
                            <div className="flex items-center gap-1">
                              {displayWeight && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-mono font-bold">
                                  {displayWeight}
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 text-[9px] font-mono font-bold">
                                {formatBadge}
                              </span>
                            </div>
                          </div>
                          {draftCert?.variety && (
                            <div className="text-[11px] text-emerald-300/90 font-medium truncate">
                              {draftCert.variety}
                              {draftCert.refractiveIndex ? ` • RI ${draftCert.refractiveIndex}` : ''}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-400">
                            {job.customer_name} &bull; {job.customer_phone}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {job.fee_lkr > 0 ? `LKR ${Number(job.fee_lkr).toLocaleString()}` : 'Service pending'}
                            {job.report_number ? ` • Report: ${job.report_number}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          {job.status === 'Received' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onSelectJobForScreening(job)}
                                className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold font-mono inline-flex items-center justify-center gap-1"
                              >
                                <span>{hasSavedScreen ? 'Resume Screening' : 'Screen Now'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleHandoverAndNotify(job)}
                                className="py-1.5 px-2.5 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold font-mono inline-flex items-center justify-center gap-1 shrink-0"
                                title="Mark stone handed over & prepare WhatsApp notice"
                              >
                                <Handshake className="w-3.5 h-3.5" />
                                <span>Handover</span>
                              </button>
                            </>
                          )}
                          {job.status === 'Screened' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onSelectJobForScreening(job)}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-500/40 text-amber-300 font-bold font-mono inline-flex items-center justify-center gap-1"
                              >
                                <span>Open Report</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleHandoverAndNotify(job)}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold font-mono inline-flex items-center justify-center gap-1"
                              >
                                <Handshake className="w-3.5 h-3.5" />
                                <span>Handover</span>
                              </button>
                            </>
                          )}
                          {job.status === 'Handed Over' && (
                            <button
                              type="button"
                              onClick={() => onSelectJobForScreening(job)}
                              className="w-full py-1.5 px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 font-bold font-mono inline-flex items-center justify-center gap-1"
                            >
                              <span>View / Reprint Report</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
