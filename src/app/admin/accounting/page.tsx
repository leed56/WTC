'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import StaffAuthGate from '@/components/StaffAuthGate';
import type { InvoiceRecord } from '@/app/api/invoices/route';
import type { LabJobRecord } from '@/app/api/jobs/route';
import type { LabExpenseRecord } from '@/app/api/expenses/route';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Gem,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  AlertCircle,
} from 'lucide-react';

type PeriodPreset =
  | 'today'
  | 'week'
  | 'month'
  | 'lastMonth'
  | 'ytd'
  | 'all'
  | 'custom';

type LedgerTab = 'all' | 'income' | 'expenses' | 'unpaid' | 'vip';

const EXPENSE_CATEGORIES = [
  'PVC Cards & Ink',
  'Rent & Utilities',
  'Staff & Salaries',
  'Gemologist Fees',
  'Lab Equipment & Supplies',
  'Marketing & Ads',
  'Courier & Delivery',
  'Miscellaneous',
] as const;

function formatLkr(amount: number): string {
  const rounded = Math.round(amount || 0);
  return `LKR ${rounded.toLocaleString('en-US')}`;
}

function getIsoDateOffset(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function normalizeFormatBucket(formatText?: string | null): string {
  const s = String(formatText || '').toLowerCase();
  if (s.includes('advanced') || s.includes('xrf') || s.includes('raman') || s.includes('origin')) {
    return 'Advanced Analytic Report';
  }
  if (s.includes('detailed') || s.includes('a4') || s.includes('certificate')) {
    return 'Detailed Certificate';
  }
  if (s.includes('sticker') || s.includes('verbal')) {
    return 'Verbal Report (Sticker)';
  }
  if (s.includes('pvc') || s.includes('smart card') || s.includes('card')) {
    return 'PVC Smart Card Report';
  }
  return 'Verbal Report (Sticker)';
}

export default function OwnerAccountingPage() {
  const [todayIso, setTodayIso] = useState<string>('');
  const [period, setPeriod] = useState<PeriodPreset>('all');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [jobs, setJobs] = useState<LabJobRecord[]>([]);
  const [expenses, setExpenses] = useState<LabExpenseRecord[]>([]);
  const [expenseTableReady, setExpenseTableReady] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);

  // Quick Expense Form State
  const [expDate, setExpDate] = useState<string>('');
  const [expCategory, setExpCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [expDesc, setExpDesc] = useState<string>('');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expMethod, setExpMethod] = useState<string>('Cash');
  const [savingExpense, setSavingExpense] = useState<boolean>(false);

  // Ledger Tabs & Search
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [hoveredBucket, setHoveredBucket] = useState<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [invRes, jobRes, expRes] = await Promise.all([
        fetch('/api/invoices', { cache: 'no-store' }),
        fetch('/api/jobs', { cache: 'no-store' }),
        fetch('/api/expenses', { cache: 'no-store' }),
      ]);
      const [invData, jobData, expData] = await Promise.all([
        invRes.json().catch(() => ({})),
        jobRes.json().catch(() => ({})),
        expRes.json().catch(() => ({})),
      ]);
      if (Array.isArray(invData?.invoices)) setInvoices(invData.invoices);
      if (Array.isArray(jobData?.jobs)) setJobs(jobData.jobs);
      if (Array.isArray(expData?.expenses)) setExpenses(expData.expenses);
      setExpenseTableReady(expData?.tableReady !== false);
    } catch {
      showToast('Failed to refresh accounting data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const nowIso = new Date().toISOString().slice(0, 10);
    setTodayIso(nowIso);
    setExpDate(nowIso);
    setCustomStart(nowIso.slice(0, 8) + '01');
    setCustomEnd(nowIso);
    void fetchAllData();
  }, []);

  // Compute active date window [startDate, endDate]
  const dateRange = useMemo<{ start: string | null; end: string | null; label: string }>(() => {
    if (!todayIso || period === 'all') {
      return { start: null, end: null, label: 'All Time' };
    }
    if (period === 'today') {
      return { start: todayIso, end: todayIso, label: `Today (${todayIso})` };
    }
    if (period === 'week') {
      return {
        start: getIsoDateOffset(todayIso, -6),
        end: todayIso,
        label: 'Last 7 Days',
      };
    }
    if (period === 'month') {
      return {
        start: `${todayIso.slice(0, 7)}-01`,
        end: todayIso,
        label: `This Month (${todayIso.slice(0, 7)})`,
      };
    }
    if (period === 'lastMonth') {
      const [y, m] = todayIso.split('-').map(Number);
      const firstPrev = new Date(Date.UTC(y, m - 2, 1));
      const lastPrev = new Date(Date.UTC(y, m - 1, 0));
      return {
        start: firstPrev.toISOString().slice(0, 10),
        end: lastPrev.toISOString().slice(0, 10),
        label: `Last Month (${firstPrev.toISOString().slice(0, 7)})`,
      };
    }
    if (period === 'ytd') {
      return {
        start: `${todayIso.slice(0, 4)}-01-01`,
        end: todayIso,
        label: `Year to Date (${todayIso.slice(0, 4)})`,
      };
    }
    return {
      start: customStart || null,
      end: customEnd || null,
      label: `${customStart || 'Start'} → ${customEnd || 'Now'}`,
    };
  }, [todayIso, period, customStart, customEnd]);

  const inRange = (dateStr?: string | null): boolean => {
    const d = String(dateStr || '').slice(0, 10);
    if (!d) return period === 'all';
    if (dateRange.start && d < dateRange.start) return false;
    if (dateRange.end && d > dateRange.end) return false;
    return true;
  };

  const filteredInvoices = useMemo(
    () => invoices.filter((inv) => inRange(inv.issued_date || inv.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoices, dateRange]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((exp) => inRange(exp.expense_date || exp.created_at)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses, dateRange]
  );

  // Executive KPIs
  const kpis = useMemo(() => {
    let paidRevenue = 0;
    let paidCount = 0;
    let unpaidReceivables = 0;
    let unpaidCount = 0;
    let cashIn = 0;
    let bankIn = 0;
    let cardIn = 0;
    let stonesBilled = 0;

    for (const inv of filteredInvoices) {
      const amt = Number(inv.total_lkr) || 0;
      const qty = Math.max(1, Number(inv.quantity) || 1);
      stonesBilled += qty;
      if (inv.payment_status === 'Paid') {
        paidRevenue += amt;
        paidCount += 1;
        const m = String(inv.payment_method || 'Cash').toLowerCase();
        if (m.includes('bank') || m.includes('transfer')) bankIn += amt;
        else if (m.includes('card')) cardIn += amt;
        else cashIn += amt;
      } else {
        unpaidReceivables += amt;
        unpaidCount += 1;
      }
    }

    const totalExpenses = filteredExpenses.reduce(
      (sum, e) => sum + (Number(e.amount_lkr) || 0),
      0
    );
    const netProfit = paidRevenue - totalExpenses;
    const netMarginPct = paidRevenue > 0 ? Math.round((netProfit / paidRevenue) * 100) : 0;
    const avgPerStone = stonesBilled > 0 ? Math.round(paidRevenue / stonesBilled) : 0;

    // Today's Cash-Drawer Closing (independent of selected global period)
    let todayCashIn = 0;
    let todayBankCardIn = 0;
    let todayCashOut = 0;
    if (todayIso) {
      for (const inv of invoices) {
        if (String(inv.issued_date || '').slice(0, 10) !== todayIso) continue;
        if (inv.payment_status !== 'Paid') continue;
        const amt = Number(inv.total_lkr) || 0;
        const m = String(inv.payment_method || 'Cash').toLowerCase();
        if (m.includes('bank') || m.includes('transfer') || m.includes('card')) {
          todayBankCardIn += amt;
        } else {
          todayCashIn += amt;
        }
      }
      for (const exp of expenses) {
        if (String(exp.expense_date || '').slice(0, 10) !== todayIso) continue;
        const m = String(exp.payment_method || 'Cash').toLowerCase();
        if (m.includes('cash')) todayCashOut += Number(exp.amount_lkr) || 0;
      }
    }

    return {
      paidRevenue,
      paidCount,
      unpaidReceivables,
      unpaidCount,
      totalExpenses,
      expenseCount: filteredExpenses.length,
      netProfit,
      netMarginPct,
      cashIn,
      bankIn,
      cardIn,
      stonesBilled,
      avgPerStone,
      todayCashIn,
      todayCashOut,
      todayExpectedDrawer: todayCashIn - todayCashOut,
      todayBankCardIn,
    };
  }, [filteredInvoices, filteredExpenses, invoices, expenses, todayIso]);

  // Revenue Breakdown by Report Format (line-item accurate for Multi-Stone invoices)
  const formatMix = useMemo(() => {
    const buckets: Record<string, { label: string; lkr: number; stones: number }> = {
      'PVC Smart Card Report': { label: 'PVC Smart Card Report', lkr: 0, stones: 0 },
      'Verbal Report (Sticker)': { label: 'Verbal Report (Sticker)', lkr: 0, stones: 0 },
      'Detailed Certificate': { label: 'Detailed Certificate', lkr: 0, stones: 0 },
      'Advanced Analytic Report': { label: 'Advanced Analytic Report', lkr: 0, stones: 0 },
    };
    for (const inv of filteredInvoices) {
      const invTotal = Number(inv.total_lkr) || 0;
      const lineItems = Array.isArray(inv.line_items) ? inv.line_items : [];

      if (lineItems.length > 0) {
        const grossSum = lineItems.reduce((sum, li) => sum + (Number(li.feeLkr) || 0), 0);
        for (const li of lineItems) {
          const key = normalizeFormatBucket(li.tierId || inv.report_format);
          if (!buckets[key]) buckets[key] = { label: key, lkr: 0, stones: 0 };
          const itemShare =
            grossSum > 0
              ? invTotal * ((Number(li.feeLkr) || 0) / grossSum)
              : invTotal / lineItems.length;
          buckets[key].lkr += itemShare;
          buckets[key].stones += 1;
        }
      } else {
        const rawFmt = String(inv.report_format || '');
        const formatSource = rawFmt.toLowerCase().includes('multi-stone')
          ? inv.stone_summary || rawFmt
          : rawFmt;
        const key = normalizeFormatBucket(formatSource);
        if (!buckets[key]) buckets[key] = { label: key, lkr: 0, stones: 0 };
        buckets[key].lkr += invTotal;
        buckets[key].stones += Math.max(1, Number(inv.quantity) || 1);
      }
    }
    const list = Object.values(buckets)
      .map((b) => ({ ...b, lkr: Math.round(b.lkr) }))
      .sort((a, b) => b.lkr - a.lkr);
    const total = list.reduce((s, b) => s + b.lkr, 0) || 1;
    return list.map((b) => ({ ...b, pct: Math.round((b.lkr / total) * 100) }));
  }, [filteredInvoices]);

  // Daily / Monthly Chart Series
  const chartSeries = useMemo(() => {
    const groupByMonth = period === 'ytd' || period === 'all';
    const map = new Map<string, { key: string; income: number; expense: number }>();

    for (const inv of filteredInvoices) {
      if (inv.payment_status !== 'Paid') continue;
      const d = String(inv.issued_date || inv.created_at || '').slice(0, groupByMonth ? 7 : 10);
      if (!d) continue;
      const entry = map.get(d) || { key: d, income: 0, expense: 0 };
      entry.income += Number(inv.total_lkr) || 0;
      map.set(d, entry);
    }
    for (const exp of filteredExpenses) {
      const d = String(exp.expense_date || exp.created_at || '').slice(0, groupByMonth ? 7 : 10);
      if (!d) continue;
      const entry = map.get(d) || { key: d, income: 0, expense: 0 };
      entry.expense += Number(exp.amount_lkr) || 0;
      map.set(d, entry);
    }

    const sorted = Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    return sorted.slice(-14);
  }, [filteredInvoices, filteredExpenses, period]);

  // VIP Client Summary
  const vipClients = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; paidLkr: number; unpaidLkr: number; stones: number; invoices: number }
    >();
    for (const inv of filteredInvoices) {
      const key = `${(inv.customer_name || '').trim().toLowerCase()}|${(inv.customer_phone || '').replace(/\D/g, '').slice(-9)}`;
      const curr = map.get(key) || {
        name: inv.customer_name || 'Walk-in Client',
        phone: inv.customer_phone || '',
        paidLkr: 0,
        unpaidLkr: 0,
        stones: 0,
        invoices: 0,
      };
      const amt = Number(inv.total_lkr) || 0;
      if (inv.payment_status === 'Paid') curr.paidLkr += amt;
      else curr.unpaidLkr += amt;
      curr.stones += Math.max(1, Number(inv.quantity) || 1);
      curr.invoices += 1;
      map.set(key, curr);
    }
    return Array.from(map.values()).sort((a, b) => b.paidLkr + b.unpaidLkr - (a.paidLkr + a.unpaidLkr));
  }, [filteredInvoices]);

  // Unified Chronological Ledger Rows
  const ledgerRows = useMemo(() => {
    type Row = {
      id: string;
      type: 'income' | 'expense';
      date: string;
      createdAt: string;
      ref: string;
      partyOrCategory: string;
      subtitle: string;
      method: string;
      status: string;
      amountLkr: number;
      rawInvoice?: InvoiceRecord;
      rawExpense?: LabExpenseRecord;
    };

    const rows: Row[] = [];
    if (ledgerTab === 'all' || ledgerTab === 'income' || ledgerTab === 'unpaid') {
      for (const inv of filteredInvoices) {
        if (ledgerTab === 'unpaid' && inv.payment_status === 'Paid') continue;
        rows.push({
          id: `inv-${inv.invoice_number}`,
          type: 'income',
          date: inv.issued_date || String(inv.created_at || '').slice(0, 10),
          createdAt: inv.created_at || inv.issued_date || '',
          ref: inv.invoice_number,
          partyOrCategory: inv.customer_name,
          subtitle: `${inv.report_format} • ${inv.quantity || 1} stone${(inv.quantity || 1) > 1 ? 's' : ''}`,
          method: inv.payment_method || 'Cash',
          status: inv.payment_status,
          amountLkr: Number(inv.total_lkr) || 0,
          rawInvoice: inv,
        });
      }
    }
    if (ledgerTab === 'all' || ledgerTab === 'expenses') {
      for (const exp of filteredExpenses) {
        rows.push({
          id: `exp-${exp.id}`,
          type: 'expense',
          date: exp.expense_date,
          createdAt: exp.created_at || exp.expense_date,
          ref: exp.category,
          partyOrCategory: exp.description,
          subtitle: exp.notes || exp.category,
          method: exp.payment_method || 'Cash',
          status: 'Expense',
          amountLkr: Number(exp.amount_lkr) || 0,
          rawExpense: exp,
        });
      }
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? rows.filter((r) =>
          `${r.ref} ${r.partyOrCategory} ${r.subtitle} ${r.method} ${r.date}`
            .toLowerCase()
            .includes(q)
        )
      : rows;

    return filtered.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [filteredInvoices, filteredExpenses, ledgerTab, searchQuery]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(expAmount);
    if (!expDesc.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast('Please enter an expense description and valid LKR amount.');
      return;
    }
    setSavingExpense(true);
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expense_date: expDate || todayIso,
          category: expCategory,
          description: expDesc.trim(),
          amount_lkr: amt,
          payment_method: expMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || 'Could not save expense.');
        if (data?.tableMissing) setExpenseTableReady(false);
        return;
      }
      setExpenses((prev) => [data.expense, ...prev]);
      setExpDesc('');
      setExpAmount('');
      setExpenseTableReady(true);
      showToast(`Expense recorded: ${expCategory} (${formatLkr(amt)}).`);
    } catch {
      showToast('Network error saving expense.');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Delete this expense entry from the accounting ledger?')) return;
    try {
      const res = await fetch(`/api/expenses?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('Failed to delete expense.');
        return;
      }
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      showToast('Expense entry deleted.');
    } catch {
      showToast('Network error deleting expense.');
    }
  };

  const handleMarkInvoicePaid = async (inv: InvoiceRecord) => {
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...inv, payment_status: 'Paid' }),
      });
      if (!res.ok) {
        showToast('Could not update invoice status.');
        return;
      }
      setInvoices((prev) =>
        prev.map((item) =>
          item.invoice_number === inv.invoice_number
            ? { ...item, payment_status: 'Paid' }
            : item
        )
      );
      showToast(`Marked ${inv.invoice_number} (${inv.customer_name}) as Paid.`);
    } catch {
      showToast('Network error updating invoice.');
    }
  };

  const handleExportCsv = () => {
    const escapeCell = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'Date',
      'Type',
      'Reference / Category',
      'Client / Description',
      'Details',
      'Payment Method',
      'Status',
      'Income (LKR)',
      'Expense (LKR)',
    ];
    const lines = [header.join(',')];
    for (const r of ledgerRows) {
      lines.push(
        [
          r.date,
          r.type === 'income' ? 'INCOME' : 'EXPENSE',
          r.ref,
          r.partyOrCategory,
          r.subtitle,
          r.method,
          r.status,
          r.type === 'income' ? r.amountLkr : 0,
          r.type === 'expense' ? r.amountLkr : 0,
        ]
          .map(escapeCell)
          .join(',')
      );
    }
    lines.push('');
    lines.push(
      ['SUMMARY', dateRange.label, '', 'Collected Revenue', '', '', '', kpis.paidRevenue, 0]
        .map(escapeCell)
        .join(',')
    );
    lines.push(
      ['SUMMARY', dateRange.label, '', 'Operating Expenses', '', '', '', 0, kpis.totalExpenses]
        .map(escapeCell)
        .join(',')
    );
    lines.push(
      ['SUMMARY', dateRange.label, '', 'Net Profit', '', '', '', kpis.netProfit, '']
        .map(escapeCell)
        .join(',')
    );

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WTC_Gem_Lab_Accounting_${todayIso || 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Accountant-ready CSV exported.');
  };

  const maxChartVal = Math.max(
    1000,
    ...chartSeries.map((c) => Math.max(c.income, c.expense))
  );

  return (
    <StaffAuthGate portalTitle="WTC Gem Lab — Owner Accounting Suite">
      <div className="min-h-screen bg-[#0B1120] text-slate-100 font-inter pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
          {/* Toast Banner */}
          {toast && (
            <div className="no-print fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#0C1939] border border-[#C9A243] text-[#F5D77A] text-xs font-mono shadow-2xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{toast}</span>
            </div>
          )}

          {/* Top Executive Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div className="space-y-1">
              <div className="no-print flex items-center gap-2 text-xs font-mono text-slate-400">
                <Link
                  href="/staff-lab"
                  className="inline-flex items-center gap-1 hover:text-[#F5D77A] transition"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Staff Lab</span>
                </Link>
                <span>/</span>
                <Link href="/admin" className="hover:text-[#F5D77A] transition">
                  Admin Console
                </Link>
                <span>/</span>
                <span className="text-[#C9A243]">Owner Accounting</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-cinzel font-bold text-white tracking-wide">
                WTC GEM LAB &bull;{' '}
                <span className="text-[#E8C974]">Owner Financial Suite</span>
              </h1>
              <p className="text-xs text-slate-400">
                Single-view executive P&amp;L, receivables, cash-drawer reconciliation &amp; operating expenses &bull; Period:{' '}
                <strong className="text-slate-200">{dateRange.label}</strong>
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fetchAllData}
                disabled={loading}
                className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-mono inline-flex items-center gap-1.5 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-xl bg-[#0C1939] hover:bg-[#132554] border border-[#C9A243]/60 text-[#F5D77A] text-xs font-mono font-bold inline-flex items-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Accountant CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#C9A243] to-[#E5C158] hover:from-[#d4ad4d] hover:to-[#efd070] text-slate-950 text-xs font-mono font-bold inline-flex items-center gap-1.5 shadow-lg transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print P&amp;L Statement</span>
              </button>
            </div>
          </div>

          {/* Global Period Filter Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-[#0C1939]/70 border border-slate-800 rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: '7 Days' },
                  { id: 'month', label: 'This Month' },
                  { id: 'lastMonth', label: 'Last Month' },
                  { id: 'ytd', label: 'Year to Date' },
                  { id: 'all', label: 'All Time' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: PeriodPreset; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition ${
                    period === p.id
                      ? 'bg-[#C9A243] text-slate-950 shadow'
                      : 'bg-slate-950/70 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {period === 'custom' && (
              <div className="flex items-center gap-2 text-xs font-mono">
                <Calendar className="w-3.5 h-3.5 text-[#C9A243]" />
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            )}
          </div>

          {/* BAND 1: 6 Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
            {/* 1. Collected Revenue */}
            <div className="rounded-2xl bg-[#0C1939] border border-emerald-500/35 p-5 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                  Collected Revenue (Paid)
                </span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {formatLkr(kpis.paidRevenue)}
              </div>
              <div className="text-[11px] text-slate-400">
                {kpis.paidCount} paid invoice{kpis.paidCount === 1 ? '' : 's'} settled
              </div>
            </div>

            {/* 2. Unpaid Receivables */}
            <button
              type="button"
              onClick={() => setLedgerTab('unpaid')}
              className="text-left rounded-2xl bg-[#0C1939] border border-amber-500/35 hover:border-amber-400 p-5 space-y-2 shadow-xl transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                  Unpaid Receivables (Due)
                </span>
                <Wallet className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-amber-200">
                {formatLkr(kpis.unpaidReceivables)}
              </div>
              <div className="text-[11px] text-slate-400">
                {kpis.unpaidCount} pending invoice{kpis.unpaidCount === 1 ? '' : 's'} &bull; Click to review
              </div>
            </button>

            {/* 3. Operating Expenses */}
            <div className="rounded-2xl bg-[#0C1939] border border-rose-500/35 p-5 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-rose-300">
                  Operating Expenses
                </span>
                <TrendingDown className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-white">
                {formatLkr(kpis.totalExpenses)}
              </div>
              <div className="text-[11px] text-slate-400">
                {kpis.expenseCount} expense record{kpis.expenseCount === 1 ? '' : 's'}
              </div>
            </div>

            {/* 4. Net Profit */}
            <div className="rounded-2xl bg-gradient-to-br from-[#0C1939] to-[#132654] border border-[#C9A243]/60 p-5 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#F5D77A]">
                  Net Profit (Surplus)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    kpis.netProfit >= 0
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {kpis.netMarginPct}% Margin
                </span>
              </div>
              <div
                className={`text-2xl sm:text-3xl font-extrabold ${
                  kpis.netProfit >= 0 ? 'text-[#F5D77A]' : 'text-rose-300'
                }`}
              >
                {formatLkr(kpis.netProfit)}
              </div>
              <div className="text-[11px] text-slate-400">
                Collected Revenue minus Operating Expenses
              </div>
            </div>

            {/* 5. Cash vs Bank / Card Split */}
            <div className="rounded-2xl bg-[#0C1939] border border-slate-700/80 p-5 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-sky-300">
                  Payment Settlement Split
                </span>
                <Banknote className="w-4 h-4 text-sky-400" />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">Cash</span>
                  <span className="font-bold text-white">
                    {kpis.cashIn.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Bank</span>
                  <span className="font-bold text-sky-300">
                    {kpis.bankIn.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Card</span>
                  <span className="font-bold text-purple-300">
                    {kpis.cardIn.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">All figures in LKR (Paid invoices)</div>
            </div>

            {/* 6. Stones Billed & Average Ticket */}
            <div className="rounded-2xl bg-[#0C1939] border border-slate-700/80 p-5 space-y-2 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-purple-300">
                  Stones Billed &amp; Avg Fee
                </span>
                <Gem className="w-4 h-4 text-purple-400" />
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-extrabold text-white">
                  {kpis.stonesBilled}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  stones &bull; Avg {formatLkr(kpis.avgPerStone)}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Total lab queue jobs on record: {jobs.length}
              </div>
            </div>
          </div>

          {/* BAND 2: Revenue vs Expenses Chart + Format Mix */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 7 cols: Revenue vs Expenses SVG Chart */}
            <div className="lg:col-span-7 rounded-2xl bg-[#0C1939]/90 border border-slate-800 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-cinzel font-bold text-sm sm:text-base text-white">
                    Revenue vs. Operating Expenses
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {period === 'ytd' || period === 'all' ? 'Monthly' : 'Daily'} cashflow trend (LKR)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                    Income
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-300">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
                    Expenses
                  </span>
                </div>
              </div>

              {chartSeries.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs font-mono text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  No paid transactions or expenses in this period yet.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="h-48 flex items-end gap-2 pt-4 px-2 border-b border-slate-800">
                    {chartSeries.map((pt, idx) => {
                      const incH = Math.max(4, Math.round((pt.income / maxChartVal) * 100));
                      const expH = pt.expense > 0 ? Math.max(4, Math.round((pt.expense / maxChartVal) * 100)) : 0;
                      return (
                        <div
                          key={pt.key}
                          onMouseEnter={() => setHoveredBucket(idx)}
                          onMouseLeave={() => setHoveredBucket(null)}
                          className="flex-1 h-full flex flex-col justify-end items-center gap-1 group cursor-pointer"
                        >
                          <div className="w-full flex-1 flex items-end justify-center gap-1">
                            <div
                              style={{ height: `${pt.income > 0 ? incH : 0}%` }}
                              className="w-full max-w-[20px] rounded-t bg-gradient-to-t from-emerald-600 to-emerald-400 group-hover:brightness-110 transition-all"
                              title={`Income: ${formatLkr(pt.income)}`}
                            />
                            {expH > 0 && (
                              <div
                                style={{ height: `${expH}%` }}
                                className="w-full max-w-[20px] rounded-t bg-gradient-to-t from-rose-600 to-rose-400 group-hover:brightness-110 transition-all"
                                title={`Expense: ${formatLkr(pt.expense)}`}
                              />
                            )}
                          </div>
                          <span className="text-[9.5px] font-mono text-slate-400 truncate max-w-full">
                            {pt.key.slice(-5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="h-5 text-[11px] font-mono text-slate-300 flex items-center justify-between">
                    {hoveredBucket !== null && chartSeries[hoveredBucket] ? (
                      <>
                        <span className="text-[#F5D77A] font-bold">
                          {chartSeries[hoveredBucket].key}
                        </span>
                        <span>
                          Income: <strong className="text-emerald-300">{formatLkr(chartSeries[hoveredBucket].income)}</strong> &bull; Expenses:{' '}
                          <strong className="text-rose-300">{formatLkr(chartSeries[hoveredBucket].expense)}</strong> &bull; Net:{' '}
                          <strong className="text-white">
                            {formatLkr(chartSeries[hoveredBucket].income - chartSeries[hoveredBucket].expense)}
                          </strong>
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-500">Hover any bar to inspect exact LKR figures.</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right 5 cols: Revenue Mix by Official Report Format */}
            <div className="lg:col-span-5 rounded-2xl bg-[#0C1939]/90 border border-slate-800 p-5 space-y-4 tabular-nums">
              <div>
                <h2 className="font-cinzel font-bold text-sm sm:text-base text-white">
                  Revenue by Report Format
                </h2>
                <p className="text-[11px] text-slate-400">
                  Distribution across Sticker, PVC Card, Detailed Certificate &amp; Advanced
                </p>
              </div>
              <div className="space-y-3.5">
                {formatMix.map((b) => (
                  <div key={b.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">{b.label}</span>
                      <span className="font-mono text-[#F5D77A] font-bold">
                        {formatLkr(b.lkr)} <span className="text-slate-400 font-normal">({b.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#B08A36] to-[#F5D77A]"
                        style={{ width: `${Math.max(2, b.pct)}%` }}
                      />
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {b.stones} stone{b.stones === 1 ? '' : 's'} billed
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* BAND 3: Daily Cash-Drawer Closing + 1-Step Operating Expense Logger */}
          <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 5 cols: Today's Cash Drawer Reconciliation */}
            <div className="lg:col-span-5 rounded-2xl bg-[#0C1939] border border-[#C9A243]/45 p-5 space-y-3 tabular-nums">
              <div className="flex items-center justify-between">
                <h2 className="font-cinzel font-bold text-sm sm:text-base text-[#F5D77A]">
                  Today&apos;s Cash-Drawer Closing
                </h2>
                <span className="text-[10.5px] font-mono text-slate-400">{todayIso || '—'}</span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-300">Cash Collected Today</span>
                  <span className="font-mono font-bold text-emerald-300">
                    + {formatLkr(kpis.todayCashIn)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-800">
                  <span className="text-slate-300">Cash Expenses Today</span>
                  <span className="font-mono font-bold text-rose-300">
                    - {formatLkr(kpis.todayCashOut)}
                  </span>
                </div>
                <div className="flex justify-between py-2 rounded-xl bg-slate-950/80 px-3 border border-[#C9A243]/50">
                  <span className="font-bold text-white">Expected Cash in Drawer</span>
                  <span className="font-mono font-extrabold text-[#F5D77A] text-sm">
                    {formatLkr(kpis.todayExpectedDrawer)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-sky-400" />
                    Bank / Card Deposits Today
                  </span>
                  <span className="font-mono font-semibold text-sky-300">
                    {formatLkr(kpis.todayBankCardIn)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right 7 cols: Quick Add Operating Expense */}
            <form
              onSubmit={handleAddExpense}
              className="lg:col-span-7 rounded-2xl bg-[#0C1939] border border-slate-800 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-cinzel font-bold text-sm sm:text-base text-white">
                  Record Lab Operating Expense
                </h2>
                {!expenseTableReady && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-mono">
                    <AlertCircle className="w-3 h-3" />
                    Run supabase/lab_expenses.sql once in Supabase SQL Editor
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-mono text-slate-400 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-mono text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-mono text-slate-400 mb-1">
                    Paid Via
                  </label>
                  <select
                    value={expMethod}
                    onChange={(e) => setExpMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6">
                  <input
                    type="text"
                    required
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Description (e.g. Epson L8050 Cyan/Black Ink, 200 Blank PVC Cards)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="number"
                    required
                    min="1"
                    step="any"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="Amount (LKR)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={savingExpense}
                    className="w-full h-full px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-mono font-bold text-xs inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    {savingExpense ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Add Expense</span>
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* BAND 4: Unified Chronological Financial Ledger & VIP Clients */}
          <div className="rounded-2xl bg-[#0C1939]/90 border border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="no-print flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Transactions' },
                    { id: 'income', label: `Invoices (${filteredInvoices.length})` },
                    { id: 'expenses', label: `Expenses (${filteredExpenses.length})` },
                    { id: 'unpaid', label: `Unpaid (${kpis.unpaidCount})` },
                    { id: 'vip', label: `Top Clients (${vipClients.length})` },
                  ] as Array<{ id: LedgerTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLedgerTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition ${
                      ledgerTab === tab.id
                        ? 'bg-[#C9A243] text-slate-950 font-bold'
                        : 'bg-slate-950/80 text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {ledgerTab !== 'vip' && (
                <div className="no-print relative min-w-[230px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search client, invoice, category..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-[#C9A243] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {ledgerTab === 'vip' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10.5px] font-mono uppercase text-slate-400">
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Client Name</th>
                      <th className="py-2.5 px-3">Phone</th>
                      <th className="py-2.5 px-3 text-right">Invoices</th>
                      <th className="py-2.5 px-3 text-right">Stones</th>
                      <th className="py-2.5 px-3 text-right">Paid (LKR)</th>
                      <th className="py-2.5 px-3 text-right">Due (LKR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {vipClients.map((c, idx) => (
                      <tr key={`${c.name}-${idx}`} className="hover:bg-slate-900/50">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 px-3 font-semibold text-white inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#C9A243]" />
                          {c.name}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">{c.phone}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{c.invoices}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{c.stones}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-300">
                          {formatLkr(c.paidLkr)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-300">
                          {c.unpaidLkr > 0 ? formatLkr(c.unpaidLkr) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10.5px] font-mono uppercase text-slate-400">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Ref / Category</th>
                      <th className="py-2.5 px-3">Client / Description</th>
                      <th className="py-2.5 px-3">Method</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Amount (LKR)</th>
                      <th className="no-print py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {ledgerRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500 font-mono">
                          No matching financial records found for this filter.
                        </td>
                      </tr>
                    ) : (
                      ledgerRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-900/50">
                          <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                            {row.date}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#F5D77A] whitespace-nowrap">
                            {row.ref}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-white">{row.partyOrCategory}</div>
                            <div className="text-[10.5px] text-slate-400">{row.subtitle}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <CreditCard className="w-3 h-3 text-slate-500" />
                              {row.method}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                row.type === 'expense'
                                  ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                                  : row.status === 'Paid'
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                              }`}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap ${
                              row.type === 'expense' ? 'text-rose-300' : 'text-emerald-300'
                            }`}
                          >
                            {row.type === 'expense' ? '- ' : '+ '}
                            {formatLkr(row.amountLkr)}
                          </td>
                          <td className="no-print py-2.5 px-3 text-right whitespace-nowrap">
                            {row.rawInvoice && row.rawInvoice.payment_status !== 'Paid' && (
                              <button
                                type="button"
                                onClick={() => handleMarkInvoicePaid(row.rawInvoice!)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[10px] font-bold"
                              >
                                Mark Paid
                              </button>
                            )}
                            {row.rawExpense && (
                              <button
                                type="button"
                                onClick={() => handleDeleteExpense(row.rawExpense!.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10"
                                title="Delete expense"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </StaffAuthGate>
  );
}
