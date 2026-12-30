'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  X,
  Receipt,
  UserPlus,
  Users,
  CheckCircle2,
  Printer,
  Download,
  Send,
  Loader2,
  ExternalLink,
  Plus,
  Trash2,
} from 'lucide-react';
import { GemCertificate, LAB_CONTACT_INFO, getPublicVerifyUrl } from '@/lib/gemData';
import type { CustomerRecord } from '@/app/api/customers/route';
import type { InvoiceRecord } from '@/app/api/invoices/route';
import type { LabJobRecord } from '@/app/api/jobs/route';
import { getReportFee, getReportWeightBand, isLegacyPricingDate } from '@/lib/reportPricing';

export const REPORT_FEE_TIERS = [
  { id: 'sticker', label: 'Verbal Report (Gem Box Sticker)', priceLkr: 300 },
  { id: 'pvc', label: 'PVC Smart Card Report', priceLkr: 1200 },
  { id: 'a4', label: 'Detailed Report Certificate', priceLkr: 4500 },
  { id: 'advanced', label: 'Advanced Analytic Report (ED-XRF, UV-VIS, FTIR, Raman)', priceLkr: 30000 },
] as const;

export interface InvoiceStoneItem {
  id: string;
  stoneNumber: string;
  originalStoneNumber?: string;
  stoneForm: string;
  weight: string;
  color: string;
  tierId: string;
  feeLkr?: number;
}

function parseStoneSummaryToItems(
  inv: InvoiceRecord,
  fallbackTierId: string
): InvoiceStoneItem[] {
  if (Array.isArray(inv.line_items) && inv.line_items.length) return inv.line_items;
  const summary = (inv.stone_summary || '').trim();
  const chunks = summary.split(/;\s*(?=#\d+\s+)/).filter(Boolean);
  const items: InvoiceStoneItem[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const m = chunks[i].match(/^#\d+\s+([^:]+):\s*(.*)$/);
    if (!m) continue;
    const stoneNumber = m[1].trim();
    const rest = m[2].trim();
    const matchedTier = REPORT_FEE_TIERS.find((t) => rest.endsWith(` (${t.label})`));
    const bodyPart = matchedTier
      ? rest.slice(0, -(` (${matchedTier.label})`.length))
      : rest;
    const parts = bodyPart.split('|').map((p) => p.trim());
    items.push({
      id: `stone-${inv.invoice_number}-${i}-${Date.now()}`,
      stoneNumber,
      stoneForm: parts[0] || 'Cut & Polished',
      weight: parts[1] && parts[1] !== 'N/A' ? parts[1] : '',
      color: parts[2] && parts[2] !== 'N/A' ? parts[2] : '',
      tierId: matchedTier?.id || fallbackTierId,
      feeLkr: inv.quantity === 1 ? inv.unit_price_lkr : undefined,
    });
  }

  if (items.length > 0) return items;

  const singleTier =
    REPORT_FEE_TIERS.find((t) => t.label === inv.report_format)?.id || fallbackTierId;
  const weightMatch = summary.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  return [
    {
      id: `stone-${inv.invoice_number}-0-${Date.now()}`,
      stoneNumber: inv.report_number.split(',')[0]?.trim() || inv.invoice_number,
      stoneForm: 'Cut & Polished',
      weight: weightMatch ? weightMatch[2].trim() : '',
      color: weightMatch ? weightMatch[1].trim() : summary,
      tierId: singleTier,
      feeLkr: inv.unit_price_lkr,
    },
  ];
}

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificate: GemCertificate;
  defaultFormat?: 'sticker' | 'pvc' | 'a4' | 'advanced';
  activeJob?: LabJobRecord | null;
  intakeBatch?: LabJobRecord[];
  wassapiConfig?: { endpoint: string; key: string; deviceId: string };
  onSaved?: (msg: string) => void;
}

export default function InvoiceModal({
  isOpen,
  onClose,
  certificate,
  defaultFormat = 'pvc',
  activeJob = null,
  intakeBatch = [],
  wassapiConfig,
  onSaved,
}: InvoiceModalProps) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [savedInvoices, setSavedInvoices] = useState<InvoiceRecord[]>([]);
  const [selectedSavedInvNo, setSelectedSavedInvNo] = useState<string>('new');
  const [customerInvoiceContext, setCustomerInvoiceContext] = useState<string | null>(null);
  const [customerJobsLoading, setCustomerJobsLoading] = useState(false);
  const customerLookupVersion = useRef(0);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('new');
  const [customerName, setCustomerName] = useState(certificate.clientName || '');
  const [customerCompany, setCustomerCompany] = useState('');
  const [customerPhone, setCustomerPhone] = useState(certificate.clientPhone || '');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  const [stoneItems, setStoneItems] = useState<InvoiceStoneItem[]>([]);
  const [discountLkr, setDiscountLkr] = useState<number>(0);
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Test Paid' | 'Unpaid'>('Paid');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [notes, setNotes] = useState<string>('');
  const [estimatedCollection, setEstimatedCollection] = useState<string>('Same Day / 24 Hours');
  const [invoiceNumber, setInvoiceNumber] = useState<string>('');

  const [draftReady, setDraftReady] = useState(false);
  const [isInvoiceDraft, setIsInvoiceDraft] = useState(true);
  const [linkedReady, setLinkedReady] = useState(false);
  const lastSavedInvoice = useRef<string | null>(null);
  const lastDraftSnapshot = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [printingInvoice, setPrintingInvoice] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string; waUrl?: string } | null>(null);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  const intakeInvoiceNumber = intakeBatch[0]?.job_number.replace(/(-R[0-9A-F]{12})-\d{2}$/, '$1').replace(/^JOB-/, 'INV-');
  const linkedInvoiceNumber = customerInvoiceContext === null ? activeJob?.invoice_number : undefined;
  const invoiceDraftKey = 'wtc-invoice-draft:' + (customerInvoiceContext ?? (linkedInvoiceNumber || intakeInvoiceNumber || activeJob?.job_number || certificate.reportNumber));

  const applySavedInvoice = (inv: InvoiceRecord) => {
    setIsInvoiceDraft(false);
    lastDraftSnapshot.current = null;
    setSelectedSavedInvNo(inv.invoice_number);
    setInvoiceNumber(inv.invoice_number);
    setCustomerName(inv.customer_name || '');
    setCustomerCompany(inv.customer_company || '');
    setCustomerPhone(inv.customer_phone || '');
    setCustomerEmail(inv.customer_email || '');
    setSelectedCustomerId(inv.customer_id || 'new');
    setDiscountLkr(Math.max(0, Number(inv.discount_lkr) || 0));
    setPaymentStatus(inv.payment_status || 'Paid');
    setPaymentMethod(inv.payment_method || 'Cash');
    setNotes(inv.notes || '');
    setEstimatedCollection(inv.estimated_collection || 'Same Day / 24 Hours');
    setStoneItems(parseStoneSummaryToItems(inv, activeJob?.report_format || defaultFormat));
  };

  const resetToNewInvoice = () => {
    const tierId = activeJob?.report_format || defaultFormat;
    const suffix =
      certificate.reportNumber.replace(/[^0-9A-Z]/gi, '').slice(-6) ||
      String(Date.now()).slice(-6);
    const derivedInvNo = activeJob?.job_number
      ? activeJob.invoice_number || intakeInvoiceNumber || activeJob.job_number.replace(/^JOB-/i, 'INV-')
      : `INV-${suffix}`;
    setSelectedSavedInvNo('new');
    setInvoiceNumber(derivedInvNo);
    setCustomerName(activeJob?.customer_name || certificate.clientName || '');
    setCustomerPhone(activeJob?.customer_phone || certificate.clientPhone || '');
    setCustomerCompany(activeJob?.customer_company || '');
    setCustomerEmail('');
    setCustomerAddress('');
    setSelectedCustomerId(activeJob?.customer_id || 'new');
    setDiscountLkr(0);
    setPaymentStatus('Paid');
    setPaymentMethod('Cash');
    setNotes('');
    setEstimatedCollection('Same Day / 24 Hours');
    setStoneItems(intakeBatch.length ? intakeBatch.map((job) => ({
      id: job.job_number, stoneNumber: job.job_number, stoneForm: 'Cut & Polished',
      weight: job.approx_weight || '', color: job.stone_description, tierId: job.report_format,
    })) : [
      {
        id: activeJob?.job_number || 'pending:' + crypto.randomUUID().replace(/-/g, '').slice(0, 12),
        stoneNumber: activeJob?.job_number || '',
        stoneForm: 'Cut & Polished',
        weight: activeJob?.approx_weight || certificate.weight || '',
        color: activeJob?.stone_description || certificate.color || '',
        tierId,
      },
    ]);
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Preserve the existing workbench synchronization behavior.
    resetToNewInvoice();
    setLinkedReady(false);
    setCustomerInvoiceContext(null);
    setCustomerJobsLoading(false);
    setDraftReady(false);
    setIsInvoiceDraft(true);
    setShowPrintPreview(false);
    lastDraftSnapshot.current = null;
    lastSavedInvoice.current = null;
    setStatusMsg(null);

    const suffix =
      certificate.reportNumber.replace(/[^0-9A-Z]/gi, '').slice(-6) ||
      String(Date.now()).slice(-6);
    const derivedInvNo = activeJob?.job_number
      ? (activeJob.invoice_number || intakeInvoiceNumber || activeJob.job_number.replace(/^JOB-/i, 'INV-')).toUpperCase()
      : `INV-${suffix}`.toUpperCase();
    const jobNo = activeJob?.job_number?.trim().toUpperCase();
    const certNo = certificate.reportNumber.trim().toUpperCase();

    Promise.all([
      fetch('/api/customers', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch('/api/invoices', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      activeJob?.invoice_number
        ? fetch('/api/invoices?invoiceNumber=' + encodeURIComponent(activeJob.invoice_number), { cache: 'no-store' })
            .then((response) => response.json()).catch(() => null)
        : null,
    ]).then(([custData, invData, linkedData]) => {
      if (cancelled) return;
      setDraftReady(true);
      if (Array.isArray(custData?.customers)) {
        setCustomers(custData.customers);
      }
      if (activeJob?.invoice_number) {
        if (linkedData?.invoice) {
          setSavedInvoices([linkedData.invoice]);
          applySavedInvoice(linkedData.invoice);
          setLinkedReady(true);
          const lines = linkedData.invoice.line_items as InvoiceStoneItem[] | undefined;
          restoreLocalInvoiceDraft(invoiceDraftKey, linkedData.invoice.customer_id,
            lines?.some((line) => line.originalStoneNumber) ? lines.map((line) => line.stoneNumber) : undefined);
        } else {
          setStatusMsg({ ok: false, text: 'Could not load the linked invoice. Close and reopen to retry.' });
          restoreLocalInvoiceDraft();
        }
        return;
      }
      if (Array.isArray(invData?.invoices)) {
        const invs = invData.invoices as InvoiceRecord[];
        setSavedInvoices(invs);
        const matched = invs.find((inv) => {
          if (inv.invoice_number.toUpperCase() === derivedInvNo) return true;
          const parts = inv.report_number
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean);
          if (jobNo && parts.includes(jobNo)) return true;
          if (!jobNo && certNo && parts.includes(certNo)) return true;
          return false;
        });
        if (matched) {
          applySavedInvoice(matched);
        }
      }
      restoreLocalInvoiceDraft();
    });

    return () => {
      cancelled = true;
      customerLookupVersion.current += 1;
    };
  }, [
    isOpen,
    defaultFormat,
    activeJob?.job_number,
    activeJob?.invoice_number,
    intakeInvoiceNumber,
  ]);

  const getTier = (id: string) =>
    REPORT_FEE_TIERS.find((t) => t.id === id) || REPORT_FEE_TIERS[1];

  // Jobs/invoices from before 21 Nov 2026 keep their original flat fees (no re-pricing).
  const legacyPricing = useMemo(() => {
    if (customerInvoiceContext === null && activeJob?.received_at && isLegacyPricingDate(activeJob.received_at)) return true;
    if (selectedSavedInvNo !== 'new') {
      const inv = savedInvoices.find((i) => i.invoice_number === selectedSavedInvNo);
      if (inv?.issued_date && isLegacyPricingDate(inv.issued_date)) return true;
    }
    return false;
  }, [activeJob, customerInvoiceContext, selectedSavedInvNo, savedInvoices]);

  const getItemFee = (item: InvoiceStoneItem) =>
    item.feeLkr ?? getReportFee(item.tierId, item.weight, legacyPricing);

  const subtotalLkr = useMemo(
    () =>
      stoneItems.reduce((sum, item) => sum + (item.feeLkr ?? getReportFee(item.tierId, item.weight, legacyPricing)), 0),
    [stoneItems, legacyPricing]
  );
  const totalLkr = Math.max(0, subtotalLkr - Math.max(0, discountLkr));
  const issuedDate = new Date().toISOString().split('T')[0];

  const handleAddStoneItem = () => {
    const last = stoneItems[stoneItems.length - 1];
    setStoneItems((prev) => [
      ...prev,
      {
        id: 'pending:' + crypto.randomUUID().replace(/-/g, '').slice(0, 12),
        stoneNumber: '',
        stoneForm: last?.stoneForm || 'Cut & Polished',
        weight: '',
        color: last?.color || certificate.color || '',
        tierId: last?.tierId || defaultFormat,
      },
    ]);
  };

  const handleUpdateStoneItem = (id: string, patch: Partial<InvoiceStoneItem>) => {
    setStoneItems((prev) => prev.map((item) => {
      if (item.id !== id) return item;
      const changedPricing = patch.tierId !== undefined || patch.weight !== undefined;
      return { ...item, ...patch, feeLkr: changedPricing ? undefined : item.feeLkr };
    }));
  };

  const handleRemoveStoneItem = (id: string) => {
    if (stoneItems.length <= 1) return;
    setStoneItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSelectCustomer = async (id: string, retry = false) => {
    if (saving || (id === selectedCustomerId && !retry)) return;
    const found = customers.find((customer) => customer.id === id);
    if (!found && id !== 'new') return;
    if (!customerJobsLoading && draftReady && stoneItems.length && lastSavedInvoice.current !== invoiceChanges) keepInvoiceDraft();
    const version = ++customerLookupVersion.current;
    setCustomerJobsLoading(Boolean(found));
    setCustomerInvoiceContext('customer:' + id);
    lastSavedInvoice.current = null;
    lastDraftSnapshot.current = null;
    setIsInvoiceDraft(true);
    setSelectedSavedInvNo('new');
    setSavedInvoices([]);
    setSelectedCustomerId(id);
    setInvoiceNumber('');
    setCustomerName(found?.name || '');
    setCustomerCompany(found?.company || '');
    setCustomerPhone(found?.phone || '');
    setCustomerEmail(found?.email || '');
    setCustomerAddress(found?.address || '');
    setDiscountLkr(0);
    setPaymentStatus('Unpaid');
    setPaymentMethod('Cash');
    setNotes('');
    setEstimatedCollection('Same Day / 24 Hours');
    setStoneItems([]);
    setStatusMsg(null);
    if (!found) return;
    try {
      const response = await fetch('/api/jobs?customerId=' + encodeURIComponent(id), { cache: 'no-store' });
      const data = await response.json();
      if (version !== customerLookupVersion.current) return;
      if (!response.ok || !Array.isArray(data.jobs)) throw new Error('Could not load intake jobs.');
      const jobs = data.jobs as LabJobRecord[];
      if (!jobs.length) {
        setStatusMsg({ ok: true, text: 'This customer has no unbilled intake jobs.' });
        return;
      }
      const first = jobs[0].job_number;
      const number = first.replace(/(-R[0-9A-F]{12})-\d{2}$/, '$1').replace(/^JOB-/, 'INV-');
      const context = 'customer:' + id + ':' + number;
      setCustomerInvoiceContext(context);
      setInvoiceNumber(number);
      setStoneItems(jobs.map((job) => ({
        id: job.job_number, stoneNumber: job.job_number, stoneForm: 'Cut & Polished',
        weight: job.approx_weight || '', color: job.stone_description, tierId: job.report_format,
        feeLkr: job.fee_lkr > 0 ? job.fee_lkr : undefined,
      })));
      setStatusMsg({ ok: true, text: 'Loaded ' + jobs.length + ' unbilled intake ' + (jobs.length === 1 ? 'stone.' : 'stones.') });
      restoreLocalInvoiceDraft('wtc-invoice-draft:' + context, id, jobs.map((job) => job.job_number));
    } catch (error) {
      if (version === customerLookupVersion.current) setStatusMsg({ ok: false, text: error instanceof Error ? error.message : 'Could not load intake jobs.' });
    } finally {
      if (version === customerLookupVersion.current) setCustomerJobsLoading(false);
    }
  };
  const persistCustomerAndInvoice = async (): Promise<InvoiceRecord | null> => {
    if (customerJobsLoading || (linkedInvoiceNumber && !linkedReady)) return null;
    if (!stoneItems.length || !(linkedInvoiceNumber || invoiceNumber.trim())) {
      setStatusMsg({ ok: false, text: 'Add at least one stone and enter an invoice number.' });
      return null;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setStatusMsg({ ok: false, text: 'Customer Name and WhatsApp/Phone Number are required.' });
      return null;
    }

    keepInvoiceDraft();
    setSaving(true);
    setStatusMsg(null);
    try {
      let resolvedCustomerId: string | null =
        selectedCustomerId !== 'new' ? selectedCustomerId : null;

      // Save or update customer in Customer Database
      const custRes = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: resolvedCustomerId || undefined,
          name: customerName.trim(),
          company: customerCompany.trim(),
          phone: customerPhone.trim(),
          email: customerEmail.trim(),
          address: customerAddress.trim(),
        }),
      });
      const custData = await custRes.json();
      if (custRes.ok && custData?.customer?.id) {
        resolvedCustomerId = custData.customer.id;
        setSelectedCustomerId(custData.customer.id);
        setCustomers((prev) => {
          const filtered = prev.filter((p) => p.id !== custData.customer.id);
          return [custData.customer, ...filtered];
        });
      }

      const pending = stoneItems.filter((item) => item.id.startsWith('pending:'));
      let invoiceItems = stoneItems;
      let resolvedInvoiceNumber = linkedInvoiceNumber || invoiceNumber.trim().toUpperCase();
      if (pending.length) {
        if (pending.some((item) => !item.color.trim() || !item.weight.trim())) {
          setStatusMsg({ ok: false, text: 'Enter the colour and weight of every new stone.' });
          return null;
        }
        const intake = await fetch('/api/jobs', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receiptKey: pending[0].id.slice('pending:'.length),
            customer_id: resolvedCustomerId, customer_name: customerName.trim(),
            customer_company: customerCompany.trim(), customer_phone: customerPhone.trim(),
            stones: pending.map((item) => ({ color: item.color, weight: item.weight })),
          }),
        });
        const result = await intake.json();
        if (!intake.ok || result.jobs?.length !== pending.length) {
          setStatusMsg({ ok: false, text: result.error || 'Could not assign job numbers.' });
          return null;
        }
        const assigned = new Map(pending.map((item, index) => [item.id, result.jobs[index].job_number as string]));
        invoiceItems = stoneItems.map((item) => assigned.has(item.id)
          ? { ...item, id: assigned.get(item.id)!, stoneNumber: assigned.get(item.id)! } : item);
        if (!linkedInvoiceNumber && pending.length === stoneItems.length && selectedSavedInvNo === 'new') {
          resolvedInvoiceNumber = invoiceItems[0].stoneNumber.replace(/^JOB-/, 'INV-');
          setInvoiceNumber(resolvedInvoiceNumber);
        }
        setStoneItems(invoiceItems);
        try { localStorage.setItem(invoiceDraftKey, JSON.stringify({
          ...JSON.parse(invoiceChanges), stoneItems: invoiceItems, invoiceNumber: resolvedInvoiceNumber,
          selectedCustomerId: resolvedCustomerId || 'new',
        })); } catch { /* The assigned jobs remain saved in the queue. */ }
      }
      const stoneNumbersList = invoiceItems
        .map((s) => s.stoneNumber.trim().toUpperCase())
        .filter(Boolean)
        .join(', ');
      const stoneSummaryText = invoiceItems
        .map(
          (s, idx) =>
            `#${idx + 1} ${s.stoneNumber.trim().toUpperCase()}: ${s.stoneForm} | ${s.weight || 'N/A'} | ${s.color || 'N/A'} (${getTier(s.tierId).label})`
        )
        .join('; ');
      const formatLabel =
        invoiceItems.length === 1
          ? getTier(invoiceItems[0].tierId).label
          : `Multi-Stone (${invoiceItems.length} stones)`;

      const invoicePayload: InvoiceRecord = {
        invoice_number: resolvedInvoiceNumber,
        report_number: stoneNumbersList || activeJob?.job_number || certificate.reportNumber.trim().toUpperCase(),
        customer_id: resolvedCustomerId,
        customer_name: customerName.trim(),
        customer_company: customerCompany.trim() || null,
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim() || null,
        stone_summary: stoneSummaryText,
        report_format: formatLabel,
        unit_price_lkr:
          invoiceItems.length === 1 ? getItemFee(invoiceItems[0]) : subtotalLkr,
        quantity: Math.max(1, invoiceItems.length),
        discount_lkr: Math.max(0, discountLkr),
        total_lkr: totalLkr,
        payment_status: paymentStatus,
        payment_method: paymentMethod,
        notes: notes.trim() || null,
        estimated_collection: estimatedCollection,
        line_items: invoiceItems.map((item) => ({ ...item, feeLkr: getItemFee(item) })),
        issued_date: savedInvoices.find((invoice) => invoice.invoice_number === invoiceNumber)?.issued_date || issuedDate,
      };

      const invRes = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...invoicePayload,
          linked_job_number: linkedInvoiceNumber ? activeJob?.job_number : undefined,
        }),
      });
      const invData = await invRes.json();
      if (!invRes.ok || invData?.source !== 'supabase') {
        setStatusMsg({ ok: false, text: invData?.error || 'Failed to save invoice.' });
        return null;
      }

      const savedSnapshot = JSON.stringify({ ...JSON.parse(invoiceChanges), stoneItems: invoiceItems,
        invoiceNumber: resolvedInvoiceNumber, selectedCustomerId: resolvedCustomerId || 'new' });
      try {
        if ([invoiceChanges, savedSnapshot].includes(localStorage.getItem(invoiceDraftKey) || '')) localStorage.removeItem(invoiceDraftKey);
        if (sessionStorage.getItem(invoiceDraftKey) === invoiceChanges) sessionStorage.removeItem(invoiceDraftKey);
      } catch { /* Storage is optional once the invoice is saved. */ }
      lastSavedInvoice.current = savedSnapshot;
      lastDraftSnapshot.current = savedSnapshot;
      setIsInvoiceDraft(false);
      setSelectedSavedInvNo(invoicePayload.invoice_number);
      setSavedInvoices((prev) => [
        invoicePayload,
        ...prev.filter((i) => i.invoice_number !== invoicePayload.invoice_number),
      ]);

      setStatusMsg({
        ok: true,
        text: `Invoice ${invoicePayload.invoice_number} & ${stoneItems.length} ${
          stoneItems.length === 1 ? 'stone' : 'stones'
        } saved (${invData?.source === 'supabase' ? 'Supabase Cloud' : 'Local'}).`,
      });
      onSaved?.(`Invoice ${invoicePayload.invoice_number} saved (LKR ${totalLkr.toLocaleString()}).`);
      return invoicePayload;
    } catch {
      setStatusMsg({ ok: false, text: 'Network error saving invoice.' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const exportInvoicePngDataUrl = async (): Promise<string | null> => {
    if (typeof document === 'undefined') return null;
    if (!showPrintPreview) {
      setShowPrintPreview(true);
      await new Promise((r) => setTimeout(r, 250));
    }
    const target = document.getElementById('wtc-premium-invoice');
    if (!target) return null;
    return await toPng(target, {
      pixelRatio: 2.5,
      cacheBust: true,
      backgroundColor: '#FCFBF7',
    });
  };

  const handleSendWhatsAppInvoice = async () => {
    const saved = await persistCustomerAndInvoice();
    if (!saved) return;

    setSendingWa(true);
    try {
      const safeInv = (saved.invoice_number || 'WTC-Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
      let pngCopied = false;
      let pngDownloaded = false;

      try {
        const dataUrl = await exportInvoicePngDataUrl();
        if (dataUrl) {
          const link = document.createElement('a');
          link.download = `${safeInv}-Invoice.png`;
          link.href = dataUrl;
          link.click();
          pngDownloaded = true;

          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
            const blob = await (await fetch(dataUrl)).blob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            pngCopied = true;
          }
        }
      } catch {
        // Ignore clipboard/PNG error and continue WhatsApp dispatch
      }

      const verifyUrl = getPublicVerifyUrl(saved.report_number);
      const cleanPhone = saved.customer_phone.replace(/[^\d]/g, '');

      const invoiceText = [
        `*WTC GEM LAB — OFFICIAL INVOICE*`,
        `Invoice No: *${saved.invoice_number}*`,
        `Date: ${saved.issued_date}`,
        `Client: ${saved.customer_name}${saved.customer_company ? ` (${saved.customer_company})` : ''}`,
        `--------------------------------`,
        `Report No: *${saved.report_number}*`,
        `Item: ${saved.stone_summary}`,
        `Format: ${saved.report_format}`,
        `Qty: ${saved.quantity} × LKR ${saved.unit_price_lkr.toLocaleString()}`,
        saved.discount_lkr > 0 ? `Discount: -LKR ${saved.discount_lkr.toLocaleString()}` : null,
        `*Total: LKR ${saved.total_lkr.toLocaleString()}*`,
        `Status: *${saved.payment_status}* (${saved.payment_method})`,
        `--------------------------------`,
        `Verify Report Online: ${verifyUrl}`,
        LAB_CONTACT_INFO.address,
      ]
        .filter(Boolean)
        .join('\n');

      const waRes = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: saved.customer_phone,
          clientName: saved.customer_name,
          reportNumber: saved.report_number,
          variety: saved.stone_summary,
          weight: certificate.weight,
          reportFormat: saved.report_format,
          verifyUrl,
          customMessage: invoiceText,
          apiEndpoint: wassapiConfig?.endpoint,
          apiKey: wassapiConfig?.key,
          deviceId: wassapiConfig?.deviceId,
        }),
      });
      const waData = await waRes.json();
      const fallbackWaUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(invoiceText)}`;

      const pngHint = pngCopied
        ? `Invoice PNG (${safeInv}-Invoice.png) downloaded & copied to clipboard — press Ctrl+V in WhatsApp to send the image!`
        : pngDownloaded
        ? `Invoice PNG (${safeInv}-Invoice.png) downloaded — attach it in WhatsApp!`
        : '';

      setStatusMsg({
        ok: true,
        text:
          waData?.mode === 'wassapi-live'
            ? `Invoice ${saved.invoice_number} sent to ${saved.customer_phone} via Wassapi! ${pngHint}`
            : `Invoice ${saved.invoice_number} saved! ${pngHint || 'Click below to send via WhatsApp.'}`,
        waUrl: fallbackWaUrl,
      });
    } catch {
      const cleanPhone = saved.customer_phone.replace(/[^\d]/g, '');
      setStatusMsg({
        ok: true,
        text: `Invoice saved. Use WhatsApp link below to send:`,
        waUrl: `https://wa.me/${cleanPhone}`,
      });
    } finally {
      setSendingWa(false);
    }
  };

  const handleDownloadInvoicePng = async () => {
    if (typeof document === 'undefined' || downloadingPng) return;
    const target = document.getElementById('wtc-premium-invoice');
    if (!target) return;
    setDownloadingPng(true);
    try {
      let resolvedNo = invoiceNumber;
      if ((isInvoiceDraft || lastSavedInvoice.current !== invoiceChanges) && customerName.trim() && customerPhone.trim() && stoneItems.length > 0) {
        const saved = await persistCustomerAndInvoice();
        if (saved?.invoice_number) resolvedNo = saved.invoice_number;
      }
      const dataUrl = await toPng(target, {
        pixelRatio: 2.5,
        cacheBust: true,
        backgroundColor: '#FCFBF7'
      });
      const link = document.createElement('a');
      const safeInv = (resolvedNo || 'WTC-Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
      link.download = `${safeInv}-Invoice.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export invoice PNG:', err);
      alert('Could not export PNG. Please use Print Invoice instead.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handlePrintInvoiceClean = async () => {
    if (typeof document === 'undefined' || printingInvoice) return;
    const target = document.getElementById('wtc-premium-invoice');
    if (!target) {
      window.print();
      return;
    }

    setPrintingInvoice(true);
    try {
      let resolvedNo = invoiceNumber;
      if ((isInvoiceDraft || lastSavedInvoice.current !== invoiceChanges) && customerName.trim() && customerPhone.trim() && stoneItems.length > 0) {
        const saved = await persistCustomerAndInvoice();
        if (saved?.invoice_number) resolvedNo = saved.invoice_number;
      }
      const dataUrl = await toPng(target, {
        pixelRatio: 3,
        cacheBust: true,
        backgroundColor: '#FFFFFF',
      });
      const safeTitle = (resolvedNo || 'WTC-Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        iframe.remove();
        window.print();
        return;
      }

      doc.open();
      doc.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      background: #ffffff;
      display: flex;
      align-items: flex-start;
      justify-content: center;
    }
    img {
      display: block;
      width: 100%;
      max-width: 190mm;
      max-height: 277mm;
      height: auto;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <img id="inv-img" src="${dataUrl}" />
</body>
</html>`);
      doc.close();

      await new Promise<void>((resolve) => {
        const img = doc.getElementById('inv-img') as HTMLImageElement | null;
        if (!img || img.complete) {
          resolve();
          return;
        }
        img.onload = () => resolve();
        img.onerror = () => resolve();
      });

      const win = iframe.contentWindow;
      const cleanup = () => {
        try {
          iframe.remove();
        } catch {
          // Ignore cleanup errors
        }
      };
      win.addEventListener('afterprint', cleanup, { once: true });
      setTimeout(cleanup, 60000);

      win.focus();
      win.print();
    } catch (err) {
      console.error('Failed isolated invoice print:', err);
      window.print();
    } finally {
      setPrintingInvoice(false);
    }
  };

  const invoiceChanges = JSON.stringify({
    customerName, customerCompany, customerPhone, customerEmail, customerAddress,
    stoneItems, discountLkr, paymentStatus, paymentMethod, notes, estimatedCollection,
    invoiceNumber, selectedCustomerId,
  });
  function restoreLocalInvoiceDraft(key = invoiceDraftKey, customerId?: string | null, jobNumbers?: string[]) {
    try {
      const saved = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (!saved) return;
      const draft = JSON.parse(saved);
      if (!Array.isArray(draft.stoneItems) || (customerId && draft.selectedCustomerId !== customerId) ||
          (jobNumbers && (jobNumbers.length !== draft.stoneItems.filter((item: InvoiceStoneItem) => !item.id.startsWith('pending:')).length ||
            jobNumbers.some((number) => !draft.stoneItems.some((item: InvoiceStoneItem) => item.stoneNumber === number))))) return;
      localStorage.setItem(key, saved);
      sessionStorage.removeItem(key);
      setIsInvoiceDraft(true);
      setCustomerName(draft.customerName);
      setCustomerCompany(draft.customerCompany);
      setCustomerPhone(draft.customerPhone);
      setCustomerEmail(draft.customerEmail);
      setCustomerAddress(draft.customerAddress);
      setStoneItems(draft.stoneItems);
      setDiscountLkr(draft.discountLkr);
      setPaymentStatus(draft.paymentStatus);
      setPaymentMethod(draft.paymentMethod);
      setNotes(draft.notes);
      setEstimatedCollection(draft.estimatedCollection);
      setInvoiceNumber(draft.invoiceNumber);
      setSelectedCustomerId(draft.selectedCustomerId);
      setStatusMsg({ ok: true, text: 'Draft restored from this browser. Save Customer & Invoice when it is ready.' });
    } catch { /* A missing or invalid local draft can be ignored. */ }
  }
  function keepInvoiceDraft() {
    try { localStorage.setItem(invoiceDraftKey, invoiceChanges); return true; }
    catch { onSaved?.('This browser could not keep a local invoice draft.'); return false; }
  }
  useEffect(() => {
    if (!isOpen || !draftReady || saving || customerJobsLoading) return;
    if (lastDraftSnapshot.current === null) {
      lastDraftSnapshot.current = invoiceChanges;
      try {
        if (!localStorage.getItem(invoiceDraftKey) && selectedSavedInvNo !== 'new') {
          lastSavedInvoice.current = invoiceChanges;
        }
      } catch { /* Storage may be disabled in this browser. */ }
      return;
    }
    if (lastDraftSnapshot.current === invoiceChanges) return;
    lastDraftSnapshot.current = invoiceChanges;
    keepInvoiceDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Mark the persisted local edit as an invoice draft.
    setIsInvoiceDraft(true);
    // The serialized fields capture the full invoice draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, draftReady, saving, customerJobsLoading, invoiceChanges, invoiceDraftKey, selectedSavedInvNo]);
  if (!isOpen) return null;

  return (
    <div
      className={`${
        showPrintPreview ? '' : 'no-print '
      }fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto print:static print:block print:bg-white print:p-0 print:overflow-visible`}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col rounded-2xl bg-[#0B132B] border border-amber-500/40 shadow-2xl overflow-hidden print:block print:max-h-none print:shadow-none print:border-0 print:max-w-none print:bg-white print:overflow-visible">
        {/* Header */}
        <div className="no-print shrink-0 px-6 py-4 bg-[#070D1B] border-b border-amber-500/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-cinzel font-bold text-white">
                {linkedInvoiceNumber ? `Invoice ${linkedInvoiceNumber}` : 'Generate & Send Lab Invoice'}
              </h2>
              <p className="text-xs text-slate-400 font-mono">
                Report {certificate.reportNumber} &bull; {certificate.variety} ({certificate.weight})
              </p>
            </div>
          </div>
          <button
            aria-label="Close invoice"
            onClick={() => {
              if (draftReady && lastSavedInvoice.current !== invoiceChanges && stoneItems.length) keepInvoiceDraft();
              onClose();
            }}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 p-6 space-y-6 overflow-y-auto print:p-0 print:overflow-visible print:space-y-0">
          {showPrintPreview ? (
            <div className="space-y-4 print:space-y-0">
              <div
                id="wtc-premium-invoice"
                data-report-format="invoice"
                style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
                className="report-print-target relative rounded-2xl overflow-hidden bg-white text-[#0B1B3E] border-2 border-[#C89B3C] ring-1 ring-inset ring-[#0B1B3E]/10 shadow-2xl flex flex-col justify-between"
              >
                {/* Precision Corner Security Brackets */}
                <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-2.5 w-4 h-4 border-t-2 border-l-2 border-[#C89B3C]/80 z-20" />
                <span aria-hidden="true" className="pointer-events-none absolute top-2.5 right-2.5 w-4 h-4 border-t-2 border-r-2 border-[#C89B3C]/80 z-20" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 left-2.5 w-4 h-4 border-b-2 border-l-2 border-[#C89B3C]/80 z-20" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-2.5 w-4 h-4 border-b-2 border-r-2 border-[#C89B3C]/80 z-20" />

                {/* Subtle Centered Institutional Watermark */}
                <img
                  src="/brand/wtc_crest.png?v=3"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] opacity-[0.045]"
                />

                {/* Swiss/Luxury Stationery Header */}
                <div className="relative z-10 bg-white px-7 pt-6 pb-4 print:px-6 print:pt-5 print:pb-3">
                  <div className="flex flex-wrap print:flex-nowrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <img
                        src="/brand/wtc_crest.png?v=3"
                        alt="WTC Gem Lab"
                        className="h-16 sm:h-20 w-auto object-contain shrink-0"
                      />
                      <div>
                        <div className="text-[10px] font-mono tracking-[0.26em] text-[#9A701A] font-bold uppercase">
                          WTC &bull; Gemological Laboratory
                        </div>
                        <div className="text-2xl sm:text-3xl font-cinzel font-black tracking-wider text-[#0B1B3E] leading-tight mt-0.5">
                          WTC GEM LAB
                        </div>
                        <div className="text-[11px] text-slate-600 mt-1 max-w-md leading-snug">
                          {LAB_CONTACT_INFO.address}
                        </div>
                        <div className="text-[11px] font-mono font-semibold text-[#0B1B3E] mt-0.5">
                          076 848 9349 &bull; 077 342 9969 &bull; 077 577 3246
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="inline-block px-3.5 py-1 rounded-full border-2 border-[#C89B3C] bg-[#FDF8EC] text-[#0B1B3E] font-cinzel font-black text-[11px] tracking-widest uppercase">
                        {isInvoiceDraft ? 'Draft Invoice' : 'Official Invoice & Stone Receipt'}
                      </span>
                      <div className="text-base font-mono font-bold text-[#0B1B3E] mt-2">
                        {invoiceNumber}
                      </div>
                      <div className="text-[11px] font-mono text-slate-600">
                        Stones: <span className="font-bold text-[#9A701A]">{stoneItems.length}</span> &bull; Date: {issuedDate}
                      </div>
                    </div>
                  </div>

                  {/* Double-Hairline Metallic Gold & Navy Rule */}
                  <div className="mt-4 space-y-[3px]">
                    <div className="h-[2.5px] w-full bg-gradient-to-r from-[#9A701A] via-[#DFBE6F] to-[#9A701A]" />
                    <div className="h-[1px] w-full bg-[#0B1B3E]/25" />
                  </div>
                </div>

                {/* Body Content */}
                <div className="relative z-10 px-7 pb-6 pt-2 space-y-5 print:space-y-3.5 print:px-6 print:pb-4 flex-1">
                  {/* Billed To & Stone Tracking Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-[#FCFBF7] border border-slate-300/90 space-y-1">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#9A701A]">
                        Billed To / Client Details
                      </div>
                      <div className="text-base font-bold text-[#0B1B3E]">
                        {customerName || 'Walk-In Client'}
                      </div>
                      {customerCompany && (
                        <div className="font-semibold text-[#9A701A]">{customerCompany}</div>
                      )}
                      <div className="font-mono text-slate-700">{customerPhone}</div>
                      {customerEmail && <div className="text-slate-600">{customerEmail}</div>}
                      {customerAddress && <div className="text-slate-600">{customerAddress}</div>}
                    </div>

                    <div className="p-4 rounded-xl bg-[#FCFBF7] border border-[#C89B3C]/70 space-y-1.5 sm:text-right print:text-right">
                      <div className="flex sm:justify-end print:justify-end items-center gap-2">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#0B1B3E]">
                          Stone Track &amp; Payment Status
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black uppercase border ${
                            paymentStatus === 'Paid'
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                              : paymentStatus === 'Test Paid'
                              ? 'border-sky-600 bg-sky-50 text-sky-700'
                              : 'border-amber-600 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {paymentStatus}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-sm text-[#0B1B3E]">
                        {stoneItems.length === 1
                          ? `Stone No: ${stoneItems[0].stoneNumber}`
                          : `${stoneItems.length} Stones Registered`}
                      </div>
                      <div className="font-semibold text-slate-800">
                        {stoneItems.map((s) => s.stoneNumber).join(', ')}
                      </div>
                      <div className="text-slate-700">
                        Total Stones: <span className="font-mono font-semibold">{stoneItems.length}</span> &bull;{' '}
                        Method: <span className="font-semibold">{paymentMethod}</span>
                      </div>
                    </div>
                  </div>

                  {/* Ink-Saver Ivory & Gold Multi-Stone Itemized Table */}
                  <div className="rounded-xl overflow-hidden border border-[#C89B3C]/80">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#FAF5E8] text-[#0B1B3E] border-b-2 border-[#C89B3C]/80 text-left font-mono uppercase text-[10px]">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Stone Track No.</th>
                          <th className="py-2.5 px-3">Stone Form</th>
                          <th className="py-2.5 px-3">Weight</th>
                          <th className="py-2.5 px-3">Color</th>
                          <th className="py-2.5 px-3">Service Tier</th>
                          <th className="py-2.5 px-3 text-right">Fee (LKR)</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-slate-200">
                        {stoneItems.map((item, idx) => {
                          const tier = getTier(item.tierId);
                          return (
                            <tr key={item.id} className="even:bg-[#FCFBF7]">
                              <td className="py-2.5 px-3 font-mono text-slate-500">{idx + 1}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-[#0B1B3E]">
                                {item.stoneNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {item.stoneForm}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-700">
                                {item.weight || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                {item.color || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">{tier.label}</td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0B1B3E]">
                                {getItemFee(item).toLocaleString()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Intake Notes & Totals Summary */}
                  <div className="flex flex-col sm:flex-row print:flex-row sm:items-stretch print:items-stretch justify-between gap-4">
                    <div className="flex-1 p-4 rounded-xl bg-white border border-[#C89B3C]/60 text-xs flex flex-col justify-between space-y-2">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5 mb-2">
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#0B1B3E]">
                            Collection &amp; Online Verification
                          </span>
                          <span className="text-[10px] font-mono text-emerald-700 font-bold">
                            Est. Collection: {estimatedCollection}
                          </span>
                        </div>
                        {notes && (
                          <p className="text-[11px] italic text-slate-600 mt-1">
                            Note: {notes}
                          </p>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                        Present this receipt when collecting your stone(s) or verify online at{' '}
                        <span className="font-mono font-semibold text-[#0B1B3E]">
                          www.wtcgemlab.lk/verify
                        </span>
                      </p>
                    </div>

                    <div className="w-full sm:w-72 rounded-xl bg-[#FCFBF7] text-[#0B1B3E] p-4 border-2 border-[#C89B3C] space-y-2 text-xs flex flex-col justify-center">
                      <div className="flex justify-between text-slate-700">
                        <span>Subtotal ({stoneItems.length} {stoneItems.length === 1 ? 'stone' : 'stones'})</span>
                        <span className="font-mono tabular-nums">LKR {subtotalLkr.toLocaleString()}</span>
                      </div>
                      {discountLkr > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Discount</span>
                          <span className="font-mono tabular-nums">- LKR {discountLkr.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center border-t border-[#C89B3C]/60 pt-2">
                        <span className="font-cinzel font-bold text-[#0B1B3E] uppercase text-xs">
                          Total Payable (LKR)
                        </span>
                        <span className="text-xl font-mono font-black tabular-nums text-[#9A701A]">
                          LKR {totalLkr.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Single Custody Sign-Off: Client Stone Collection Only */}
                  <div className="p-4 rounded-xl bg-[#FCFBF7] border border-[#C89B3C]/80">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono font-bold uppercase text-[10px] tracking-wider text-[#0B1B3E]">
                        Client Stone Collection Sign-Off
                      </span>
                      <span className="text-[10.5px] font-mono text-slate-700">
                        Date Received: _____ / _____ / 2026
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 mb-3">
                      I confirm that I have received back all gemstone(s) listed on this invoice in full and in good order.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-8 pt-1">
                      <div>
                        <div className="h-10 border-b border-slate-500 mb-1.5" />
                        <div className="text-[10.5px] font-bold text-[#0B1B3E]">
                          Client Signature (Received Stone)
                        </div>
                      </div>
                      <div>
                        <div className="h-10 border-b border-slate-400 mb-1.5" />
                        <div className="text-[10.5px] font-semibold text-slate-700">
                          Client Name / NIC No.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Authoritative Stationery Footer */}
                <div className="relative z-10 bg-white px-7 pt-2 pb-4">
                  <div className="space-y-[2px] mb-2.5">
                    <div className="h-[1px] w-full bg-[#0B1B3E]/25" />
                    <div className="h-[2px] w-full bg-gradient-to-r from-[#9A701A] via-[#DFBE6F] to-[#9A701A]" />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#0B1B3E]">
                    <span className="font-bold tracking-[0.18em] text-[#9A701A] uppercase">
                      ANALYSE &bull; IDENTIFY &bull; ASSURE
                    </span>
                    <span>{LAB_CONTACT_INFO.email} &bull; {LAB_CONTACT_INFO.website}</span>
                  </div>
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPrintPreview(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                >
                  &larr; Back to Edit
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadInvoicePng}
                    disabled={downloadingPng}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-2 disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>{downloadingPng ? 'Exporting...' : 'Download Invoice PNG'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintInvoiceClean}
                    disabled={printingInvoice}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-bold flex items-center gap-2 shadow-lg disabled:opacity-60"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{printingInvoice ? 'Preparing Print...' : 'Print Invoice / Save PDF'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Saved Invoice Loader */}
              {savedInvoices.length > 0 && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-amber-300 font-bold uppercase flex items-center gap-1.5">
                    <Receipt className="w-4 h-4" />
                    <span>Load Saved Invoice ({savedInvoices.length})</span>
                  </span>
                  <select
                    value={selectedSavedInvNo}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'new') {
                        resetToNewInvoice();
                        return;
                      }
                      const found = savedInvoices.find((inv) => inv.invoice_number === val);
                      if (found) applySavedInvoice(found);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono focus:border-amber-400 focus:outline-none sm:max-w-md"
                  >
                    <option value="new">+ New Invoice</option>
                    {savedInvoices.map((inv) => (
                      <option key={inv.invoice_number} value={inv.invoice_number}>
                        {inv.invoice_number} — {inv.customer_name} ({inv.quantity || 1} stones • LKR{' '}
                        {Number(inv.total_lkr).toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Customer / Contact Picker */}
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-mono text-amber-400 uppercase flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    <span>Customer / Contact Directory</span>
                  </label>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => void handleSelectCustomer(e.target.value)}
                    disabled={saving}
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:border-amber-400 focus:outline-none"
                  >
                    <option value="new">+ New Customer / Contact</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.company ? `(${c.company})` : ''} — {c.phone}
                      </option>
                    ))}
                  </select>
                </div>

                {customerJobsLoading && <p role="status" className="text-xs text-slate-300">Loading customer intake jobs…</p>}
                {statusMsg?.text === 'Could not load intake jobs.' && (
                  <button type="button" onClick={() => void handleSelectCustomer(selectedCustomerId, true)} className="text-xs text-amber-300 underline">
                    Retry loading intake jobs
                  </button>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Customer Name *</label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Mohamed Rizwan"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Company / Jeweler</label>
                    <input
                      type="text"
                      value={customerCompany}
                      onChange={(e) => setCustomerCompany(e.target.value)}
                      placeholder="e.g. Ceylon Royal Gems"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">WhatsApp / Phone *</label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+94 77 123 4567"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Email (Optional)</label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="client@domain.com"
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Multi-Stone Line Items + Payment Details */}
              <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono text-amber-400 uppercase font-bold">
                    Stones Submitted on This Invoice ({stoneItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddStoneItem}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 font-bold text-xs flex items-center gap-1.5 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Stone</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {stoneItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                    >
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-400 font-mono mb-1">
                          #{idx + 1} Stone No. *
                        </label>
                        <input
                          type="text"
                          value={item.stoneNumber}
                          readOnly={item.id.startsWith('pending:')}
                          placeholder="Assigned on save"
                          onChange={(e) =>
                            handleUpdateStoneItem(item.id, { stoneNumber: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-mono font-bold text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] text-slate-400 font-mono mb-1">
                          Stone Form *
                        </label>
                        <select
                          value={item.stoneForm}
                          onChange={(e) =>
                            handleUpdateStoneItem(item.id, { stoneForm: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                        >
                          <option value="Cut & Polished">Cut &amp; Polished</option>
                          <option value="Rough">Rough</option>
                          <option value="Cabochon">Cabochon</option>
                          <option value="Mounted / Parcel">Mounted / Parcel</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-400 font-mono mb-1">
                          Weight *
                        </label>
                        <input
                          type="text"
                          value={item.weight}
                          onChange={(e) =>
                            handleUpdateStoneItem(item.id, { weight: e.target.value })
                          }
                          placeholder="2.40 ct"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-400 font-mono mb-1">
                          Color *
                        </label>
                        <input
                          type="text"
                          value={item.color}
                          onChange={(e) =>
                            handleUpdateStoneItem(item.id, { color: e.target.value })
                          }
                          placeholder="Royal Blue"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-slate-400 font-mono mb-1">
                          Report / Fee
                        </label>
                        <select
                          value={item.tierId}
                          onChange={(e) =>
                            handleUpdateStoneItem(item.id, { tierId: e.target.value })
                          }
                          className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-semibold text-xs"
                        >
                          {REPORT_FEE_TIERS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.id.toUpperCase()} — {getReportFee(t.id, item.weight, legacyPricing).toLocaleString()}
                            </option>
                          ))}
                        </select>
                        <div className="mt-1 text-[10px] font-mono text-emerald-300">
                          {legacyPricing ? 'Previous flat rate' : getReportWeightBand(item.tierId, item.weight)} → LKR{' '}
                          {getItemFee(item).toLocaleString()}
                        </div>
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          disabled={stoneItems.length <= 1}
                          onClick={() => handleRemoveStoneItem(item.id)}
                          title="Remove stone"
                          className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Invoice Number</label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      readOnly={Boolean(linkedInvoiceNumber)}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-amber-300 font-mono font-bold focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Discount (LKR)</label>
                    <input
                      type="number"
                      min={0}
                      value={discountLkr}
                      onChange={(e) => setDiscountLkr(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Payment Status</label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value as 'Paid' | 'Test Paid' | 'Unpaid')}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option value="Paid">Paid</option>
                      <option value="Test Paid">Test Paid</option>
                      <option value="Unpaid">Unpaid</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 font-mono mb-1">Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                    >
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                    </select>
                  </div>
                </div>

                <div className="text-xs">
                  <label className="block text-slate-400 font-mono mb-1">Est. Collection</label>
                  <input
                    type="text"
                    value={estimatedCollection}
                    onChange={(e) => setEstimatedCollection(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                  />
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <span className="text-slate-400 font-mono">
                    Total Invoice Amount ({stoneItems.length} {stoneItems.length === 1 ? 'stone' : 'stones'}):
                  </span>
                  <span className="text-2xl font-bold font-mono text-amber-400">
                    LKR {totalLkr.toLocaleString()}
                  </span>
                </div>
              </div>
            </>
          )}

          {statusMsg && (
            <div
              className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                statusMsg.ok
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-500/10 border-red-500/40 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMsg.text}</span>
              </div>
              {statusMsg.waUrl && (
                <a
                  href={statusMsg.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] text-slate-950 font-bold whitespace-nowrap"
                >
                  <span>Open WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {!showPrintPreview && (
          <div className="px-6 py-4 bg-[#070D1B] border-t border-amber-500/20 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowPrintPreview(true)}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2"
            >
              <Printer className="w-4 h-4" />
              <span>Preview / Print Invoice</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={saving || !draftReady || customerJobsLoading} onClick={() => {
                if (keepInvoiceDraft()) {
                  setIsInvoiceDraft(true);
                  setStatusMsg({ ok: true, text: 'Draft saved in this browser.' });
                }
              }} className="rounded-xl border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50">
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving || customerJobsLoading}
                onClick={persistCustomerAndInvoice}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                <span>Save Customer &amp; Invoice</span>
              </button>

              <button
                type="button"
                disabled={saving || sendingWa || customerJobsLoading}
                onClick={handleSendWhatsAppInvoice}
                className="px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-bold text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {sendingWa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Save &amp; Send via WhatsApp</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
