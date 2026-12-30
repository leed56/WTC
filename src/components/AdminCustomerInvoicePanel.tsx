'use client';

import React, { useEffect, useState } from 'react';
import { Users, Receipt, PackageCheck, Plus, Trash2, CheckCircle2, Clock, Pencil, Check, X } from 'lucide-react';
import type { CustomerRecord } from '@/app/api/customers/route';
import type { InvoiceRecord } from '@/app/api/invoices/route';
import type { LabJobRecord } from '@/app/api/jobs/route';

export default function AdminCustomerInvoicePanel() {
  const [activeTab, setActiveTab] = useState<'invoices' | 'jobs' | 'customers'>('invoices');
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [jobs, setJobs] = useState<LabJobRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [newCust, setNewCust] = useState({ name: '', company: '', phone: '', email: '' });
  const [adding, setAdding] = useState(false);
  const [editingCustId, setEditingCustId] = useState<string | null>(null);
  const [editingInvNo, setEditingInvNo] = useState<string | null>(null);
  const [invEditForm, setInvEditForm] = useState({ customer_name: '', customer_phone: '' });
  const [editingJobNo, setEditingJobNo] = useState<string | null>(null);
  const [jobEditForm, setJobEditForm] = useState({
    stone_description: '',
    customer_name: '',
    customer_phone: '',
  });

  const loadData = async () => {
    try {
      const [invRes, jobRes, custRes] = await Promise.all([
        fetch('/api/invoices', { cache: 'no-store' }),
        fetch('/api/jobs', { cache: 'no-store' }),
        fetch('/api/customers', { cache: 'no-store' }),
      ]);
      const invData = await invRes.json();
      const jobData = await jobRes.json();
      const custData = await custRes.json();
      if (Array.isArray(invData?.invoices)) setInvoices(invData.invoices);
      if (Array.isArray(jobData?.jobs)) setJobs(jobData.jobs);
      if (Array.isArray(custData?.customers)) setCustomers(custData.customers);
    } catch {
      // Ignore network errors
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Preserve the existing workbench synchronization behavior.
    loadData();
  }, []);

  const togglePaymentStatus = async (inv: InvoiceRecord) => {
    const nextStatus: InvoiceRecord['payment_status'] =
      inv.payment_status === 'Paid'
        ? 'Test Paid'
        : inv.payment_status === 'Test Paid'
        ? 'Unpaid'
        : 'Paid';
    const res = await fetch('/api/invoices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoice_number: inv.invoice_number,
        payment_status: nextStatus,
      }),
    });
    if (res.ok) {
      setInvoices((prev) =>
        prev.map((p) =>
          p.invoice_number === inv.invoice_number
            ? { ...p, payment_status: nextStatus }
            : p
        )
      );
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCust.name.trim() || !newCust.phone.trim()) return;
    setAdding(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingCustId ? { id: editingCustId, ...newCust } : newCust
        ),
      });
      const data = await res.json();
      if (res.ok && data?.customer) {
        if (editingCustId) {
          setCustomers((prev) =>
            prev.map((c) => (c.id === editingCustId ? data.customer : c))
          );
          setEditingCustId(null);
        } else {
          setCustomers((prev) => [data.customer, ...prev]);
        }
        setNewCust({ name: '', company: '', phone: '', email: '' });
      }
    } finally {
      setAdding(false);
    }
  };

  const handleSaveInvoiceEdit = async (invoiceNumber: string) => {
    if (!invEditForm.customer_name.trim() || !invEditForm.customer_phone.trim()) return;
    const res = await fetch('/api/invoices', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoice_number: invoiceNumber,
        customer_name: invEditForm.customer_name.trim(),
        customer_phone: invEditForm.customer_phone.trim(),
      }),
    });
    if (res.ok) {
      setInvoices((prev) =>
        prev.map((p) =>
          p.invoice_number === invoiceNumber
            ? {
                ...p,
                customer_name: invEditForm.customer_name.trim(),
                customer_phone: invEditForm.customer_phone.trim(),
              }
            : p
        )
      );
      setEditingInvNo(null);
    }
  };

  const handleSaveJobEdit = async (jobNumber: string) => {
    if (
      !jobEditForm.stone_description.trim() ||
      !jobEditForm.customer_name.trim() ||
      !jobEditForm.customer_phone.trim()
    ) {
      return;
    }
    const res = await fetch('/api/jobs', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        job_number: jobNumber,
        stone_description: jobEditForm.stone_description.trim(),
        customer_name: jobEditForm.customer_name.trim(),
        customer_phone: jobEditForm.customer_phone.trim(),
      }),
    });
    if (res.ok) {
      setEditingJobNo(null);
      await loadData();
    }
  };

  const handleDeleteInvoice = async (invoiceNumber: string) => {
    if (!confirm(`Delete test invoice ${invoiceNumber}?`)) return;
    const res = await fetch(`/api/invoices?invoiceNumber=${encodeURIComponent(invoiceNumber)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setInvoices((prev) => prev.filter((i) => i.invoice_number !== invoiceNumber));
    }
  };

  const handleDeleteJob = async (jobNumber: string) => {
    if (!confirm(`Delete intake job ${jobNumber}?`)) return;
    const res = await fetch(`/api/jobs?jobNumber=${encodeURIComponent(jobNumber)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setJobs((prev) => prev.filter((j) => j.job_number !== jobNumber));
    }
  };

  const handleDeleteCustomer = async (id?: string) => {
    if (!id) return;
    await fetch(`/api/customers?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    setCustomers((prev) => prev.filter((c) => c.id !== id));
  };

  const q = search.toLowerCase();
  const filteredInvoices = invoices.filter(
    (i) =>
      i.invoice_number.toLowerCase().includes(q) ||
      i.report_number.toLowerCase().includes(q) ||
      i.customer_name.toLowerCase().includes(q) ||
      i.customer_phone.toLowerCase().includes(q)
  );
  const filteredJobs = jobs.filter(
    (j) =>
      j.job_number.toLowerCase().includes(q) ||
      j.stone_description.toLowerCase().includes(q) ||
      j.customer_name.toLowerCase().includes(q) ||
      j.customer_phone.toLowerCase().includes(q) ||
      (j.report_number || '').toLowerCase().includes(q)
  );
  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.company || '').toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q)
  );

  return (
    <div className="mt-12 rounded-2xl bg-slate-900/70 border border-slate-800 p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('invoices')}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold flex items-center gap-2 transition ${
              activeTab === 'invoices'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Invoices ({invoices.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('jobs')}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold flex items-center gap-2 transition ${
              activeTab === 'jobs'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <PackageCheck className="w-4 h-4" />
            <span>Intake Jobs ({jobs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold flex items-center gap-2 transition ${
              activeTab === 'customers'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Customers &amp; Contacts ({customers.length})</span>
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice, report, customer, phone..."
          className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-amber-400 focus:outline-none sm:w-72"
        />
      </div>

      {activeTab === 'invoices' ? (
        <div className="overflow-x-auto">
          {filteredInvoices.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center font-mono">
              No invoices recorded yet. Issue a report in Staff Lab and click &quot;Generate Invoice&quot;.
            </p>
          ) : (
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-amber-400">
                  <th className="py-2.5 px-3">Invoice No</th>
                  <th className="py-2.5 px-3">Report No</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3 text-right">Total (LKR)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-300">
                {filteredInvoices.map((inv) => {
                  const isEditingInv = editingInvNo === inv.invoice_number;
                  return (
                    <tr key={inv.invoice_number} className="hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-white">{inv.invoice_number}</td>
                      <td className="py-3 px-3 text-amber-300">{inv.report_number}</td>
                      <td className="py-3 px-3">
                        {isEditingInv ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              value={invEditForm.customer_name}
                              onChange={(e) =>
                                setInvEditForm((prev) => ({
                                  ...prev,
                                  customer_name: e.target.value,
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[11px]"
                              placeholder="Customer Name"
                            />
                            <input
                              type="text"
                              value={invEditForm.customer_phone}
                              onChange={(e) =>
                                setInvEditForm((prev) => ({
                                  ...prev,
                                  customer_phone: e.target.value,
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[11px]"
                              placeholder="Phone"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="text-white">{inv.customer_name}</div>
                            <div className="text-[11px] text-slate-400">{inv.customer_phone}</div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-3">{inv.report_format}</td>
                      <td className="py-3 px-3 text-right font-bold text-amber-300">
                        LKR {Number(inv.total_lkr).toLocaleString()}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => togglePaymentStatus(inv)}
                          title="Click to cycle: Paid → Test Paid → Unpaid"
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            inv.payment_status === 'Paid'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                              : inv.payment_status === 'Test Paid'
                              ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                              : 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          {inv.payment_status === 'Paid' || inv.payment_status === 'Test Paid' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{inv.payment_status}</span>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isEditingInv ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSaveInvoiceEdit(inv.invoice_number)}
                                title="Save Invoice"
                                className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 transition"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingInvNo(null)}
                                title="Cancel"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingInvNo(inv.invoice_number);
                                  setInvEditForm({
                                    customer_name: inv.customer_name || '',
                                    customer_phone: inv.customer_phone || '',
                                  });
                                }}
                                title="Edit Customer Name & Phone"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteInvoice(inv.invoice_number)}
                                title="Delete Invoice"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : activeTab === 'jobs' ? (
        <div className="overflow-x-auto">
          {filteredJobs.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center font-mono">
              No intake jobs recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-amber-400">
                  <th className="py-2.5 px-3">Job No</th>
                  <th className="py-2.5 px-3">Stone</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3 text-right">Fee (LKR)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Report No</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-300">
                {filteredJobs.map((job) => {
                  const isEditingJob = editingJobNo === job.job_number;
                  return (
                    <tr key={job.job_number} className="hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-amber-300">{job.job_number}</td>
                      <td className="py-3 px-3 text-white">
                        {isEditingJob ? (
                          <input
                            type="text"
                            value={jobEditForm.stone_description}
                            onChange={(e) =>
                              setJobEditForm((prev) => ({
                                ...prev,
                                stone_description: e.target.value,
                              }))
                            }
                            className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[11px]"
                            placeholder="Stone Description"
                          />
                        ) : (
                          job.stone_description
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {isEditingJob ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              value={jobEditForm.customer_name}
                              onChange={(e) =>
                                setJobEditForm((prev) => ({
                                  ...prev,
                                  customer_name: e.target.value,
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[11px]"
                              placeholder="Customer Name"
                            />
                            <input
                              type="text"
                              value={jobEditForm.customer_phone}
                              onChange={(e) =>
                                setJobEditForm((prev) => ({
                                  ...prev,
                                  customer_phone: e.target.value,
                                }))
                              }
                              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white text-[11px]"
                              placeholder="Phone"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="text-white">{job.customer_name}</div>
                            <div className="text-[11px] text-slate-400">{job.customer_phone}</div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-3 uppercase">{job.report_format}</td>
                      <td className="py-3 px-3 text-right font-bold text-amber-300">
                        LKR {Number(job.fee_lkr).toLocaleString()}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            job.status === 'Received'
                              ? 'bg-amber-500/20 text-amber-300'
                              : job.status === 'Screened'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {job.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-300">{job.report_number || '—'}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isEditingJob ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSaveJobEdit(job.job_number)}
                                title="Save Job & Sync Invoice"
                                className="p-1.5 rounded-lg text-emerald-400 hover:bg-emerald-500/15 transition"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingJobNo(null)}
                                title="Cancel"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingJobNo(job.job_number);
                                  setJobEditForm({
                                    stone_description: job.stone_description || '',
                                    customer_name: job.customer_name || '',
                                    customer_phone: job.customer_phone || '',
                                  });
                                }}
                                title="Edit Customer & Stone Details"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteJob(job.job_number)}
                                title="Delete Job"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <form onSubmit={handleAddCustomer} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
            <input
              type="text"
              required
              placeholder="Contact Name *"
              value={newCust.name}
              onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="text"
              placeholder="Company / Jeweler"
              value={newCust.company}
              onChange={(e) => setNewCust({ ...newCust, company: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="text"
              required
              placeholder="WhatsApp / Phone *"
              value={newCust.phone}
              onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <input
              type="email"
              placeholder="Email"
              value={newCust.email}
              onChange={(e) => setNewCust({ ...newCust, email: e.target.value })}
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={adding}
                className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center justify-center gap-1.5"
              >
                {editingCustId ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Update Contact</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Add Contact</span>
                  </>
                )}
              </button>
              {editingCustId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustId(null);
                    setNewCust({ name: '', company: '', phone: '', email: '' });
                  }}
                  title="Cancel Edit"
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto">
            {filteredCustomers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center font-mono">
                No contacts saved yet.
              </p>
            ) : (
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-800 text-amber-400">
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  {filteredCustomers.map((c) => (
                    <tr key={c.id || c.phone} className="hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-bold text-white">{c.name}</td>
                      <td className="py-3 px-3">{c.company || '—'}</td>
                      <td className="py-3 px-3 text-amber-300">{c.phone}</td>
                      <td className="py-3 px-3">{c.email || '—'}</td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {c.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCustId(c.id || null);
                                setNewCust({
                                  name: c.name || '',
                                  company: c.company || '',
                                  phone: c.phone || '',
                                  email: c.email || '',
                                });
                              }}
                              title="Edit Contact"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(c.id)}
                            title="Delete Contact"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
