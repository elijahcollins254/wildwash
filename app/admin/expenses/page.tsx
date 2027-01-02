'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, Download, Pencil, Plus, Receipt, Search, Trash2, X } from 'lucide-react';

type ExpenseRecord = {
  id: number;
  expense_date: string;
  category: string;
  description: string;
  amount: string | number;
  vendor: string;
  payment_method: string;
  reference: string;
  notes: string;
  created_at: string;
};

type ExpenseForm = Omit<ExpenseRecord, 'id' | 'created_at'>;

const API_ROOT = '/loans/accounting/expenses';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isExpenseRecord(value: unknown): value is ExpenseRecord {
  return isRecord(value)
    && typeof value.id === 'number'
    && typeof value.expense_date === 'string'
    && typeof value.category === 'string'
    && typeof value.description === 'string'
    && (typeof value.amount === 'string' || typeof value.amount === 'number')
    && typeof value.vendor === 'string'
    && typeof value.payment_method === 'string'
    && typeof value.reference === 'string'
    && typeof value.notes === 'string'
    && typeof value.created_at === 'string';
}

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function emptyForm(): ExpenseForm {
  return {
    expense_date: today(),
    category: '',
    description: '',
    amount: '',
    vendor: '',
    payment_method: '',
    reference: '',
    notes: '',
  };
}

function money(value: string | number): string {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'KES 0.00';
}

function formatDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function ExpensesContent() {
  const [records, setRecords] = useState<ExpenseRecord[]>([]);
  const [form, setForm] = useState<ExpenseForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload: unknown = await client.get(`${API_ROOT}/`);
      if (!Array.isArray(payload) || !payload.every(isExpenseRecord)) {
        throw new Error('The expenses API returned an invalid record list.');
      }
      setRecords(payload);
    } catch (loadError) {
      console.error('Unable to load expenses.', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load expenses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const categories = useMemo(
    () => [...new Set(records.map((record) => record.category.trim()).filter(Boolean))].sort(),
    [records],
  );
  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const matchesQuery = !query
        || [record.description, record.category, record.vendor, record.reference, record.notes]
          .some((value) => value.toLowerCase().includes(query));
      return matchesQuery
        && (!categoryFilter || record.category === categoryFilter)
        && (!dateFrom || record.expense_date >= dateFrom)
        && (!dateTo || record.expense_date <= dateTo);
    });
  }, [categoryFilter, dateFrom, dateTo, records, search]);

  const totals = useMemo(() => {
    const sum = (items: ExpenseRecord[]) => items.reduce(
      (total, record) => total + Math.round(Number(record.amount) * 100),
      0,
    ) / 100;
    const month = today().slice(0, 7);
    return {
      all: sum(records),
      thisMonth: sum(records.filter((record) => record.expense_date.startsWith(month))),
      count: records.length,
    };
  }, [records]);

  function startNewExpense() {
    setEditingId(null);
    setForm(emptyForm());
    setError('');
    setNotice('');
    setShowForm(true);
  }

  function startEditing(record: ExpenseRecord) {
    setEditingId(record.id);
    setForm({
      expense_date: record.expense_date,
      category: record.category,
      description: record.description,
      amount: String(record.amount),
      vendor: record.vendor,
      payment_method: record.payment_method,
      reference: record.reference,
      notes: record.notes,
    });
    setError('');
    setNotice('');
    setShowForm(true);
  }

  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const amount = Number(form.amount);
    if (!form.category.trim() || !form.description.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Enter a category, description, and amount greater than zero.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      ...form,
      category: form.category.trim(),
      description: form.description.trim(),
      amount: amount.toFixed(2),
      vendor: form.vendor.trim(),
      payment_method: form.payment_method.trim(),
      reference: form.reference.trim(),
      notes: form.notes.trim(),
    };
    try {
      const saved: unknown = editingId
        ? await client.patch(`${API_ROOT}/${editingId}/`, payload)
        : await client.post(`${API_ROOT}/`, payload);
      if (!isExpenseRecord(saved)) throw new Error('The expenses API returned an invalid record.');
      setRecords((current) => editingId
        ? current.map((record) => record.id === saved.id ? saved : record)
        : [saved, ...current]);
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm());
      setNotice(editingId ? 'Expense updated.' : 'Expense added.');
    } catch (saveError) {
      console.error('Unable to save expense.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save expense.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpense(record: ExpenseRecord) {
    if (saving || !window.confirm(`Delete "${record.description}"?`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await client.delete(`${API_ROOT}/${record.id}/`);
      setRecords((current) => current.filter((entry) => entry.id !== record.id));
      if (editingId === record.id) {
        setEditingId(null);
        setShowForm(false);
        setForm(emptyForm());
      }
      setNotice('Expense deleted.');
    } catch (deleteError) {
      console.error('Unable to delete expense.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete expense.');
    } finally {
      setSaving(false);
    }
  }

  function downloadCsv() {
    const rows = [
      ['Date', 'Category', 'Description', 'Amount (KES)', 'Vendor', 'Payment method', 'Reference', 'Notes'],
      ...filteredRecords.map((record) => [
        record.expense_date,
        record.category,
        record.description,
        record.amount,
        record.vendor,
        record.payment_method,
        record.reference,
        record.notes,
      ]),
    ];
    const csv = rows.map((row) => row.map((field) => `"${String(field ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `wildwash-expenses-${today()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
            <ArrowLeft className="h-4 w-4" /> Admin dashboard
          </Link>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={downloadCsv} disabled={filteredRecords.length === 0} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900">
              <Download className="h-4 w-4" /> Export CSV
            </button>
            <button type="button" onClick={startNewExpense} aria-label="Add expense" title="Add expense" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white hover:bg-red-700">
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        <header className="mb-6">
          <p className="text-sm font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">WildWash accounting</p>
          <h1 className="mt-1 text-3xl font-extrabold">Costs &amp; expenses</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Keep business spending in one place. Add and categorize costs, review monthly totals, and export your filtered list.
          </p>
        </header>

        {error && !showForm && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</div>}

        <section className="mb-5 grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Total expenses', value: money(totals.all), icon: <Receipt className="h-5 w-5" /> },
            { label: 'This month', value: money(totals.thisMonth), icon: <span className="text-lg font-bold">KES</span> },
            { label: 'Recorded expenses', value: totals.count.toLocaleString(), icon: <span className="text-lg font-bold">#</span> },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-500">{stat.icon}{stat.label}</div>
              <p className="mt-2 text-2xl font-extrabold">{stat.value}</p>
            </div>
          ))}
        </section>

        {showForm && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4">
          <form onSubmit={saveExpense} role="dialog" aria-modal="true" aria-labelledby="expense-form-title" className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-3xl sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="expense-form-title" className="text-lg font-bold">{editingId ? 'Edit expense' : 'Add an expense'}</h2>
              <button type="button" onClick={() => { setShowForm(false); setError(''); }} aria-label="Close expense form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-sm font-medium">Date
                <input required type="date" value={form.expense_date} onChange={(event) => setForm({ ...form, expense_date: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Category
                <input required maxLength={100} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="e.g. Supplies, Utilities" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Description
                <input required maxLength={255} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What was purchased?" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Amount (KES)
                <input required min="0.01" step="0.01" type="number" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Vendor / payee
                <input maxLength={150} value={form.vendor} onChange={(event) => setForm({ ...form, vendor: event.target.value })} placeholder="Optional" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Payment method
                <input maxLength={50} value={form.payment_method} onChange={(event) => setForm({ ...form, payment_method: event.target.value })} placeholder="Cash, M-Pesa, bank…" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Receipt / reference
                <input maxLength={100} value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} placeholder="Optional" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium sm:col-span-2 lg:col-span-1">Notes
                <input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Optional details" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button disabled={saving} className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50">{saving ? 'Saving…' : editingId ? 'Save changes' : 'Add expense'}</button>
              <button type="button" onClick={() => { setShowForm(false); setError(''); }} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold dark:border-slate-700">Cancel</button>
            </div>
          </form>
          </div>
        )}

        <section className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative sm:col-span-2">
            <span className="sr-only">Search expenses</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search expenses, vendors, references…" className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="sr-only" htmlFor="expense-category">Filter by category</label>
          <select id="expense-category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
            <option value="">All categories</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <div className="flex gap-2 lg:col-span-4">
            <label className="flex-1 text-xs font-medium text-slate-500">From
              <input aria-label="Filter from date" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </label>
            <label className="flex-1 text-xs font-medium text-slate-500">To
              <input aria-label="Filter to date" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </label>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading expenses…</p>
          ) : filteredRecords.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-400" />
              <h2 className="mt-3 text-lg font-bold">{records.length ? 'No matching expenses' : 'No expenses recorded yet'}</h2>
              <p className="mt-1 text-sm text-slate-500">{records.length ? 'Adjust your search or filters.' : 'Start tracking costs by adding your first expense.'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Expense</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Vendor / method</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3 text-right">Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRecords.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">{formatDate(record.expense_date)}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{record.description}</p>
                        {(record.reference || record.notes) && <p className="mt-0.5 text-xs text-slate-500">{[record.reference, record.notes].filter(Boolean).join(' · ')}</p>}
                      </td>
                      <td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium dark:bg-slate-800">{record.category}</span></td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{[record.vendor, record.payment_method].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold">{money(record.amount)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => startEditing(record)} aria-label={`Edit ${record.description}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"><Pencil className="h-4 w-4" /></button>
                          <button type="button" onClick={() => void deleteExpense(record)} disabled={saving} aria-label={`Delete ${record.description}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-between border-t border-slate-100 px-4 py-3 text-sm font-semibold dark:border-slate-800">
                <span>{filteredRecords.length} {filteredRecords.length === 1 ? 'expense' : 'expenses'}</span>
                <span>Filtered total: {money(filteredRecords.reduce((sum, record) => sum + Math.round(Number(record.amount) * 100), 0) / 100)}</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function ExpensesPage() {
  return (
    <RouteGuard requireAdmin>
      <ExpensesContent />
    </RouteGuard>
  );
}
