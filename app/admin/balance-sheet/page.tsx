'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, Download, FileText, Plus, Printer, Save, Trash2, X } from 'lucide-react';

type AccountSide = 'asset' | 'liability' | 'equity';

type BalanceSheetReport = {
  id: number;
  as_of_date: string;
  notes: string;
  assets_total: string;
  inventory_assets_total: string;
  liabilities_total: string;
  equity_total: string;
  liabilities_and_equity: string;
  is_balanced: boolean;
};

type BalanceSheetItem = {
  id: number;
  side: AccountSide;
  group: string;
  name: string;
  amount: string;
  notes: string;
  position: number;
};

type ItemForm = {
  side: AccountSide;
  group: string;
  name: string;
  amount: string;
  notes: string;
};

const API_ROOT = '/loans/accounting/balance-sheet';
const EMPTY_ITEM_FORM: ItemForm = {
  side: 'asset',
  group: 'Current assets',
  name: '',
  amount: '',
  notes: '',
};
const SIDE_LABELS: Record<AccountSide, string> = {
  asset: 'Assets',
  liability: 'Liabilities',
  equity: 'Equity',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isReport(value: unknown): value is BalanceSheetReport {
  return isRecord(value)
    && typeof value.id === 'number'
    && typeof value.as_of_date === 'string'
    && typeof value.notes === 'string'
    && ['assets_total', 'inventory_assets_total', 'liabilities_total', 'equity_total', 'liabilities_and_equity']
      .every((field) => typeof value[field] === 'string' || typeof value[field] === 'number')
    && typeof value.is_balanced === 'boolean';
}

function isItem(value: unknown): value is BalanceSheetItem {
  return isRecord(value)
    && typeof value.id === 'number'
    && (value.side === 'asset' || value.side === 'liability' || value.side === 'equity')
    && typeof value.group === 'string'
    && typeof value.name === 'string'
    && (typeof value.amount === 'string' || typeof value.amount === 'number')
    && typeof value.notes === 'string'
    && typeof value.position === 'number';
}

function money(value: string | number): string {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'KES 0.00';
}

function dateToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function BalanceSheetContent() {
  const [reports, setReports] = useState<BalanceSheetReport[]>([]);
  const [reportId, setReportId] = useState<number | null>(null);
  const [items, setItems] = useState<BalanceSheetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showNewReport, setShowNewReport] = useState(false);
  const [showItemForm, setShowItemForm] = useState(false);
  const [newReportDate, setNewReportDate] = useState(dateToday());
  const [newReportNotes, setNewReportNotes] = useState('');
  const [itemForm, setItemForm] = useState<ItemForm>(EMPTY_ITEM_FORM);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);

  const activeReport = useMemo(
    () => reports.find((report) => report.id === reportId) ?? null,
    [reportId, reports],
  );
  const totals = useMemo(() => {
    const total = (side: AccountSide) => items
      .filter((item) => item.side === side)
      .reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100;
    const inventoryAssets = activeReport ? Number(activeReport.inventory_assets_total) : 0;
    const assets = total('asset') + (Number.isFinite(inventoryAssets) ? inventoryAssets : 0);
    const liabilities = total('liability');
    const equity = total('equity');
    return {
      assets,
      liabilities,
      equity,
      liabilitiesAndEquity: liabilities + equity,
      difference: assets - liabilities - equity,
    };
  }, [activeReport, items]);

  const loadReports = useCallback(async (preferredId?: number) => {
    setLoading(true);
    setError('');
    try {
      const payload = await client.get(`${API_ROOT}/reports/`);
      if (!Array.isArray(payload) || !payload.every(isReport)) {
        throw new Error('The balance-sheet API returned an invalid report list.');
      }
      setReports(payload);
      setReportId((current) => {
        if (preferredId && payload.some((report) => report.id === preferredId)) return preferredId;
        if (current && payload.some((report) => report.id === current)) return current;
        return payload[0]?.id ?? null;
      });
    } catch (loadError) {
      console.error('Unable to load balance-sheet reports.', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load balance-sheet reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  function startNewReport() {
    setError('');
    setNotice('');
    setShowNewReport(true);
  }

  function startNewItem() {
    setEditingItemId(null);
    setItemForm(EMPTY_ITEM_FORM);
    setError('');
    setNotice('');
    setShowItemForm(true);
  }

  function closeItemForm() {
    setShowItemForm(false);
    setEditingItemId(null);
    setItemForm(EMPTY_ITEM_FORM);
    setError('');
  }

  useEffect(() => {
    let active = true;
    if (reportId === null) {
      setItems([]);
      return () => {
        active = false;
      };
    }

    setError('');
    client.get(`${API_ROOT}/reports/${reportId}/items/`)
      .then((payload: unknown) => {
        if (!Array.isArray(payload) || !payload.every(isItem)) {
          throw new Error('The balance-sheet API returned invalid items.');
        }
        if (active) setItems(payload);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load balance-sheet items.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load balance-sheet items.');
      });

    return () => {
      active = false;
    };
  }, [reportId]);

  async function createReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = await client.post(`${API_ROOT}/reports/`, {
        as_of_date: newReportDate,
        notes: newReportNotes.trim(),
      });
      if (!isReport(payload)) throw new Error('The balance-sheet API returned an invalid report.');
      setReports((current) => [payload, ...current].sort((a, b) => b.as_of_date.localeCompare(a.as_of_date)));
      setReportId(payload.id);
      setItems([]);
      setShowNewReport(false);
      setNewReportNotes('');
      setNotice('Balance-sheet report created.');
    } catch (saveError) {
      console.error('Unable to create balance-sheet report.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to create report.');
    } finally {
      setSaving(false);
    }
  }

  async function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reportId || saving) return;
    const amount = Number(itemForm.amount);
    if (!itemForm.name.trim() || !Number.isFinite(amount)) {
      setError('Enter an item name and a valid amount.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      side: itemForm.side,
      group: itemForm.group.trim(),
      name: itemForm.name.trim(),
      amount: amount.toFixed(2),
      notes: itemForm.notes.trim(),
    };
    try {
      const saved = editingItemId
        ? await client.patch(`${API_ROOT}/items/${editingItemId}/`, payload)
        : await client.post(`${API_ROOT}/reports/${reportId}/items/`, payload);
      if (!isItem(saved)) throw new Error('The balance-sheet API returned an invalid item.');
      setItems((current) => editingItemId
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [...current, saved]);
      setItemForm(EMPTY_ITEM_FORM);
      setEditingItemId(null);
      setShowItemForm(false);
      setNotice(editingItemId ? 'Balance-sheet item updated.' : 'Balance-sheet item added.');
    } catch (saveError) {
      console.error('Unable to save balance-sheet item.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item: BalanceSheetItem) {
    if (saving || !window.confirm(`Remove "${item.name}" from this report?`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await client.delete(`${API_ROOT}/items/${item.id}/`);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (editingItemId === item.id) {
        setEditingItemId(null);
        setItemForm(EMPTY_ITEM_FORM);
        setShowItemForm(false);
      }
      setNotice('Balance-sheet item removed.');
    } catch (deleteError) {
      console.error('Unable to remove balance-sheet item.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove item.');
    } finally {
      setSaving(false);
    }
  }

  function editItem(item: BalanceSheetItem) {
    setEditingItemId(item.id);
    setItemForm({
      side: item.side,
      group: item.group,
      name: item.name,
      amount: item.amount,
      notes: item.notes,
    });
    setError('');
    setNotice('');
    setShowItemForm(true);
  }

  function downloadCsv() {
    if (!activeReport) return;
    const rows = [
      ['Balance sheet as of', activeReport.as_of_date],
      ['Side', 'Group', 'Item', 'Amount (KES)', 'Notes'],
      ['Assets', 'Tracked company assets', 'Company inventory', activeReport.inventory_assets_total, 'Current value from company inventory'],
      ...items.map((item) => [
        SIDE_LABELS[item.side],
        item.group,
        item.name,
        item.amount,
        item.notes,
      ]),
      [],
      ['Assets total', totals.assets.toFixed(2)],
      ['Liabilities total', totals.liabilities.toFixed(2)],
      ['Equity total', totals.equity.toFixed(2)],
      ['Liabilities and equity', totals.liabilitiesAndEquity.toFixed(2)],
      ['Difference', totals.difference.toFixed(2)],
    ];
    const csv = rows.map((row) => row.map((field) => `"${String(field ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `wildwash-balance-sheet-${activeReport.as_of_date}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const groupedItems = (side: AccountSide) => {
    const selected = items.filter((item) => item.side === side);
    const groups = new Map<string, BalanceSheetItem[]>();
    for (const item of selected) {
      const group = item.group.trim() || SIDE_LABELS[side];
      groups.set(group, [...(groups.get(group) ?? []), item]);
    }
    return [...groups.entries()];
  };

  function renderSide(side: AccountSide) {
    const groups = groupedItems(side);
    const inventoryAssets = Number(activeReport?.inventory_assets_total ?? 0);
    const sideTotal = side === 'asset' ? totals.assets : side === 'liability' ? totals.liabilities : totals.equity;
    return (
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="border-b border-slate-100 px-5 py-4 text-lg font-bold dark:border-slate-800">{SIDE_LABELS[side]}</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {groups.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No items added.</p>
          ) : groups.map(([group, groupItems]) => (
            <div key={group} className="p-4">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{group}</h3>
              <ul className="space-y-2">
                {groupItems.map((item) => (
                  <li key={item.id} className="flex items-start gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{item.name}</p>
                      {item.notes && <p className="mt-0.5 text-xs text-slate-500">{item.notes}</p>}
                    </div>
                    <span className="whitespace-nowrap font-medium">{money(item.amount)}</span>
                    <button type="button" onClick={() => editItem(item)} className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-red-600 print:hidden" aria-label={`Edit ${item.name}`}>Edit</button>
                    <button type="button" onClick={() => void deleteItem(item)} disabled={saving} className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 print:hidden" aria-label={`Delete ${item.name}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-slate-100 pt-2 text-right text-xs font-semibold dark:border-slate-800">
                Subtotal: {money(groupItems.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100)}
              </p>
            </div>
          ))}
          {side === 'asset' && (
            <div className="p-4">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Tracked company assets</h3>
              <div className="flex items-start gap-2 text-sm">
                <Link href="/admin/inventory" className="min-w-0 flex-1 font-medium text-red-600 hover:underline dark:text-red-400">
                  Company inventory
                  <span className="mt-0.5 block text-xs text-slate-500">Current value of tracked machines and other assets</span>
                </Link>
                <span className="whitespace-nowrap font-medium">{money(inventoryAssets)}</span>
              </div>
            </div>
          )}
        </div>
        <div className="flex justify-between border-t border-slate-200 px-5 py-4 font-bold dark:border-slate-700">
          <span>Total {SIDE_LABELS[side].toLowerCase()}</span>
          <span>{money(sideTotal)}</span>
        </div>
      </section>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
            <ArrowLeft className="h-4 w-4" /> Admin dashboard
          </Link>
          <div className="flex flex-wrap gap-2">
            {activeReport && <>
              <button type="button" onClick={downloadCsv} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                <Download className="h-4 w-4" /> Export CSV
              </button>
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
            </>}
            {activeReport && (
              <button type="button" onClick={startNewItem} aria-label="Add balance-sheet item" title="Add balance-sheet item" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white hover:bg-red-700">
                <Plus className="h-5 w-5" />
              </button>
            )}
            <button type="button" onClick={startNewReport} aria-label="Create new balance-sheet report" title="Create new report" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white hover:bg-red-700">
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        <header className="mb-6">
          <p className="text-sm font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">WildWash accounting</p>
          <h1 className="mt-1 text-3xl font-extrabold">Balance sheet</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Record company assets, liabilities, and owner equity as of a date. Tracked company inventory is included automatically in the assets total.
          </p>
        </header>

        {error && !showNewReport && !showItemForm && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</div>}

        {showNewReport && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4 print:hidden">
            <form onSubmit={createReport} role="dialog" aria-modal="true" aria-labelledby="new-report-title" className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-2xl sm:rounded-2xl sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="new-report-title" className="text-lg font-bold">New balance-sheet report</h2>
                <button type="button" onClick={() => { setShowNewReport(false); setError(''); }} aria-label="Close new report form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  As of date
                  <input required type="date" value={newReportDate} onChange={(event) => setNewReportDate(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
                </label>
                <label className="text-sm font-medium">
                  Report notes (optional)
                  <input value={newReportNotes} onChange={(event) => setNewReportNotes(event.target.value)} maxLength={2000} placeholder="e.g. Financial year-end position" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
                </label>
              </div>
              <div className="mt-5 flex justify-end">
                <button disabled={saving} className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{saving ? 'Creating…' : 'Create report'}</button>
              </div>
            </form>
          </div>
        )}

        {reports.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">
            <label htmlFor="balance-report" className="text-sm font-semibold">Report date</label>
            <select id="balance-report" value={reportId ?? ''} onChange={(event) => setReportId(Number(event.target.value))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
              {reports.map((report) => <option key={report.id} value={report.id}>{report.as_of_date}{report.notes ? ` — ${report.notes}` : ''}</option>)}
            </select>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">Loading balance-sheet reports…</div>
        ) : !activeReport ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <FileText className="mx-auto h-10 w-10 text-slate-400" />
            <h2 className="mt-3 text-lg font-bold">Start a balance-sheet report</h2>
            <p className="mt-1 text-sm text-slate-500">Create a dated report, then add accounts under assets, liabilities, and equity.</p>
          </div>
        ) : (
          <>
            <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 print:border-0 print:p-0 print:shadow-none">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Statement of financial position</p>
                  <h2 className="mt-1 text-xl font-bold">As of {new Date(`${activeReport.as_of_date}T00:00:00`).toLocaleDateString()}</h2>
                  {activeReport.notes && <p className="mt-1 text-sm text-slate-500">{activeReport.notes}</p>}
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><p className="text-slate-500">Assets</p><p className="font-bold">{money(totals.assets)}</p></div>
                  <div><p className="text-slate-500">Liabilities</p><p className="font-bold">{money(totals.liabilities)}</p></div>
                  <div><p className="text-slate-500">Equity</p><p className="font-bold">{money(totals.equity)}</p></div>
                  <div><p className="text-slate-500">Liabilities + equity</p><p className="font-bold">{money(totals.liabilitiesAndEquity)}</p></div>
                </div>
              </div>
              <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-semibold ${Math.abs(totals.difference) < 0.005 ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200' : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'}`}>
                {Math.abs(totals.difference) < 0.005
                  ? 'Balanced: Assets equal liabilities plus equity.'
                  : `Not balanced: Assets differ from liabilities plus equity by ${money(totals.difference)}.`}
              </div>
            </section>

            {showItemForm && (
              <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4 print:hidden">
                <form onSubmit={saveItem} role="dialog" aria-modal="true" aria-labelledby="balance-item-title" className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-3xl sm:rounded-2xl sm:p-6">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      <h2 id="balance-item-title" className="text-lg font-bold">{editingItemId ? 'Edit balance-sheet item' : 'Add balance-sheet item'}</h2>
                      <p className="mt-1 text-xs text-slate-500">Enter individual balances; negative amounts are supported for contra-accounts or negative equity.</p>
                    </div>
                    <button type="button" onClick={closeItemForm} aria-label="Close balance-sheet item form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-medium">
                      Side
                      <select value={itemForm.side} onChange={(event) => setItemForm((current) => ({ ...current, side: event.target.value as AccountSide }))} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
                        <option value="asset">Assets</option><option value="liability">Liabilities</option><option value="equity">Equity</option>
                      </select>
                    </label>
                    <label className="text-sm font-medium">
                      Group / category
                      <input value={itemForm.group} onChange={(event) => setItemForm((current) => ({ ...current, group: event.target.value }))} maxLength={100} placeholder="Cash, current assets, loans…" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                    <label className="text-sm font-medium sm:col-span-2">
                      Account / item
                      <input required value={itemForm.name} onChange={(event) => setItemForm((current) => ({ ...current, name: event.target.value }))} maxLength={150} placeholder="Cash in bank, equipment, loan payable…" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                    <label className="text-sm font-medium">
                      Amount (KES)
                      <input required type="number" step="0.01" value={itemForm.amount} onChange={(event) => setItemForm((current) => ({ ...current, amount: event.target.value }))} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                    <label className="text-sm font-medium">
                      Notes (optional)
                      <input value={itemForm.notes} onChange={(event) => setItemForm((current) => ({ ...current, notes: event.target.value }))} maxLength={255} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                  </div>
                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button type="button" onClick={closeItemForm} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold dark:border-slate-700">Cancel</button>
                    <button disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white disabled:opacity-50">
                      {editingItemId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      {saving ? 'Saving…' : editingItemId ? 'Save changes' : 'Add item'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2 print:grid-cols-2">
              {renderSide('asset')}
              <div className="space-y-5">
                {renderSide('liability')}
                {renderSide('equity')}
                <section className="rounded-2xl border-2 border-slate-300 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex justify-between font-bold"><span>Total liabilities and equity</span><span>{money(totals.liabilitiesAndEquity)}</span></div>
                  <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm dark:border-slate-700"><span>Net assets / equity check</span><span>{money(totals.difference)}</span></div>
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

export default function BalanceSheetPage() {
  return (
    <RouteGuard requireAdmin>
      <BalanceSheetContent />
    </RouteGuard>
  );
}
