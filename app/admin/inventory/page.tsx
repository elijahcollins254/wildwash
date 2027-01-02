'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, Boxes, Pencil, Plus, Search, Trash2, X } from 'lucide-react';

type AssetCondition = 'excellent' | 'good' | 'fair' | 'poor' | 'needs_repair';

type CompanyAsset = {
  id: number;
  name: string;
  category: string;
  acquired_date: string | null;
  value: string | number;
  condition: AssetCondition;
  notes: string;
  created_at: string;
  updated_at: string;
};

type AssetForm = {
  name: string;
  category: string;
  acquired_date: string;
  value: string;
  condition: AssetCondition;
  notes: string;
};

const API_ROOT = '/loans/accounting/assets';
const CONDITIONS: { value: AssetCondition; label: string }[] = [
  { value: 'excellent', label: 'Excellent' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
  { value: 'needs_repair', label: 'Needs repair' },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isCompanyAsset(value: unknown): value is CompanyAsset {
  return isRecord(value)
    && typeof value.id === 'number'
    && typeof value.name === 'string'
    && typeof value.category === 'string'
    && (typeof value.acquired_date === 'string' || value.acquired_date === null)
    && (typeof value.value === 'string' || typeof value.value === 'number')
    && CONDITIONS.some((condition) => condition.value === value.condition)
    && typeof value.notes === 'string'
    && typeof value.created_at === 'string'
    && typeof value.updated_at === 'string';
}

function today(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function emptyForm(): AssetForm {
  return {
    name: '',
    category: '',
    acquired_date: '',
    value: '',
    condition: 'good',
    notes: '',
  };
}

function money(value: string | number): string {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'KES 0.00';
}

function conditionLabel(condition: AssetCondition): string {
  return CONDITIONS.find((option) => option.value === condition)?.label ?? condition;
}

function conditionStyle(condition: AssetCondition): string {
  if (condition === 'excellent' || condition === 'good') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300';
  }
  if (condition === 'fair') {
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300';
  }
  return 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300';
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function InventoryContent() {
  const [assets, setAssets] = useState<CompanyAsset[]>([]);
  const [form, setForm] = useState<AssetForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState<AssetCondition | ''>('');

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload: unknown = await client.get(`${API_ROOT}/`);
      if (!Array.isArray(payload) || !payload.every(isCompanyAsset)) {
        throw new Error('The inventory API returned an invalid asset list.');
      }
      setAssets(payload);
    } catch (loadError) {
      console.error('Unable to load company inventory.', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load company inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const filteredAssets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchesQuery = !query
        || [asset.name, asset.category, asset.notes].some((value) => value.toLowerCase().includes(query));
      return matchesQuery && (!conditionFilter || asset.condition === conditionFilter);
    });
  }, [assets, conditionFilter, search]);

  const totals = useMemo(() => ({
    value: assets.reduce((sum, asset) => sum + Math.round(Number(asset.value) * 100), 0) / 100,
    count: assets.length,
    attention: assets.filter((asset) => asset.condition === 'poor' || asset.condition === 'needs_repair').length,
  }), [assets]);

  function startNewAsset() {
    setEditingId(null);
    setForm(emptyForm());
    setError('');
    setNotice('');
    setShowForm(true);
  }

  function startEditing(asset: CompanyAsset) {
    setEditingId(asset.id);
    setForm({
      name: asset.name,
      category: asset.category,
      acquired_date: asset.acquired_date ?? '',
      value: String(asset.value),
      condition: asset.condition,
      notes: asset.notes,
    });
    setError('');
    setNotice('');
    setShowForm(true);
  }

  async function saveAsset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const value = Number(form.value);
    if (!form.name.trim() || !form.category.trim() || !Number.isFinite(value) || value <= 0) {
      setError('Enter an asset name, category, and value greater than zero.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      ...form,
      name: form.name.trim(),
      category: form.category.trim(),
      acquired_date: form.acquired_date || null,
      value: value.toFixed(2),
      notes: form.notes.trim(),
    };
    try {
      const saved: unknown = editingId
        ? await client.patch(`${API_ROOT}/${editingId}/`, payload)
        : await client.post(`${API_ROOT}/`, payload);
      if (!isCompanyAsset(saved)) throw new Error('The inventory API returned an invalid asset.');
      setAssets((current) => editingId
        ? current.map((asset) => asset.id === saved.id ? saved : asset)
        : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)));
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm());
      setNotice(editingId ? 'Company asset updated.' : 'Company asset added.');
    } catch (saveError) {
      console.error('Unable to save company asset.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save company asset.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteAsset(asset: CompanyAsset) {
    if (saving || !window.confirm(`Remove "${asset.name}" from company inventory?`)) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await client.delete(`${API_ROOT}/${asset.id}/`);
      setAssets((current) => current.filter((entry) => entry.id !== asset.id));
      if (editingId === asset.id) {
        setEditingId(null);
        setShowForm(false);
        setForm(emptyForm());
      }
      setNotice('Company asset removed.');
    } catch (deleteError) {
      console.error('Unable to remove company asset.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove company asset.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
            <ArrowLeft className="h-4 w-4" /> Admin dashboard
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/balance-sheet" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
              Balance sheet
            </Link>
            <button type="button" onClick={startNewAsset} aria-label="Add company asset" title="Add company asset" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-600 text-white hover:bg-red-700">
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        <header className="mb-6">
          <p className="text-sm font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">WildWash accounting</p>
          <h1 className="mt-1 text-3xl font-extrabold">Company inventory</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
            Track company machines and other assets, their current value, and condition. Inventory value is included automatically in the balance-sheet assets total.
          </p>
        </header>

        {error && !showForm && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</div>}

        <section className="mb-5 grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Inventory value', value: money(totals.value) },
            { label: 'Tracked assets', value: totals.count.toLocaleString() },
            { label: 'Needs attention', value: totals.attention.toLocaleString() },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-medium text-slate-500">{stat.label}</p>
              <p className="mt-2 text-2xl font-extrabold">{stat.value}</p>
            </div>
          ))}
        </section>

        {showForm && (
          <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4">
          <form onSubmit={saveAsset} role="dialog" aria-modal="true" aria-labelledby="asset-form-title" className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-3xl sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="asset-form-title" className="text-lg font-bold">{editingId ? 'Edit company asset' : 'Add a company asset'}</h2>
              <button type="button" onClick={() => { setShowForm(false); setError(''); }} aria-label="Close asset form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm font-medium">Asset name
                <input required maxLength={150} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Commercial washer" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Category
                <input required maxLength={100} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="e.g. Machines, Vehicles" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Current value (KES)
                <input required min="0.01" step="0.01" type="number" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Condition
                <select value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value as AssetCondition })} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950">
                  {CONDITIONS.map((condition) => <option key={condition.value} value={condition.value}>{condition.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Acquired date (optional)
                <input type="date" max={today()} value={form.acquired_date} onChange={(event) => setForm({ ...form, acquired_date: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="text-sm font-medium">Notes (optional)
                <input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Serial number, location, or other details" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950" />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                {editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add asset'}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setError(''); }} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold dark:border-slate-700">Cancel</button>
            </div>
          </form>
          </div>
        )}

        <section className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2">
          <label className="relative">
            <span className="sr-only">Search company assets</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, category, or notes…" className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label>
            <span className="sr-only">Filter by condition</span>
            <select value={conditionFilter} onChange={(event) => setConditionFilter(event.target.value as AssetCondition | '')} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="">All conditions</option>
              {CONDITIONS.map((condition) => <option key={condition.value} value={condition.value}>{condition.label}</option>)}
            </select>
          </label>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading company inventory…</p>
          ) : filteredAssets.length === 0 ? (
            <div className="p-10 text-center">
              <Boxes className="mx-auto h-10 w-10 text-slate-400" />
              <h2 className="mt-3 text-lg font-bold">{assets.length ? 'No matching assets' : 'No company assets recorded yet'}</h2>
              <p className="mt-1 text-sm text-slate-500">{assets.length ? 'Adjust your search or condition filter.' : 'Add machines and other company property to start tracking their value.'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950">
                  <tr>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-4 py-3">Acquired</th>
                    <th className="px-4 py-3">Condition</th>
                    <th className="px-4 py-3 text-right">Current value</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAssets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{asset.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{asset.category}{asset.notes ? ` · ${asset.notes}` : ''}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">{formatDate(asset.acquired_date)}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${conditionStyle(asset.condition)}`}>{conditionLabel(asset.condition)}</span></td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold">{money(asset.value)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => startEditing(asset)} aria-label={`Edit ${asset.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"><Pencil className="h-4 w-4" /></button>
                          <button type="button" onClick={() => void deleteAsset(asset)} disabled={saving} aria-label={`Remove ${asset.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-between border-t border-slate-100 px-4 py-3 text-sm font-semibold dark:border-slate-800">
                <span>{filteredAssets.length} {filteredAssets.length === 1 ? 'asset' : 'assets'}</span>
                <span>Inventory value: {money(filteredAssets.reduce((sum, asset) => sum + Math.round(Number(asset.value) * 100), 0) / 100)}</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function InventoryPage() {
  return (
    <RouteGuard requireAdmin>
      <InventoryContent />
    </RouteGuard>
  );
}
