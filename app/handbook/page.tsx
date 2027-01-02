'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { hasUserRole } from '@/lib/userRoles';
import type { RootState } from '@/redux/store';

type HandbookEntry = {
  id: number;
  category: string;
  title: string;
  summary: string;
  content: string;
  display_order: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
};

type Acknowledgement =
  | { acknowledged: false; handbook_version: string }
  | {
      acknowledged: true;
      signature_name: string;
      handbook_version: string;
      signed_at: string;
    };

type EntryDraft = {
  category: string;
  title: string;
  summary: string;
  content: string;
  display_order: string;
  is_published: boolean;
};

const EMPTY_DRAFT: EntryDraft = {
  category: '',
  title: '',
  summary: '',
  content: '',
  display_order: '0',
  is_published: false,
};

function isHandbookEntry(value: unknown): value is HandbookEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.id === 'number'
    && typeof entry.category === 'string'
    && typeof entry.title === 'string'
    && typeof entry.summary === 'string'
    && typeof entry.content === 'string'
    && typeof entry.display_order === 'number'
    && typeof entry.is_published === 'boolean'
    && typeof entry.created_at === 'string'
    && typeof entry.updated_at === 'string';
}

function isAcknowledgement(value: unknown): value is Acknowledgement {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (record.acknowledged === false && typeof record.handbook_version === 'string')
    || (
      record.acknowledged === true
      && typeof record.signature_name === 'string'
      && typeof record.handbook_version === 'string'
      && typeof record.signed_at === 'string'
    );
}

function isAdmin(user: RootState['auth']['user']) {
  return user?.is_superuser === true
    || hasUserRole(user?.role, user?.roles, 'admin');
}

function getContentBlocks(content: string): Array<{ type: 'paragraph' | 'list'; lines: string[] }> {
  const blocks: Array<{ type: 'paragraph' | 'list'; lines: string[] }> = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', lines: paragraph });
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ type: 'list', lines: list });
    list = [];
  };

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      flushParagraph();
      list.push(line.slice(2));
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

function EntryContent({ content }: { content: string }) {
  const blocks = getContentBlocks(content);
  if (blocks.length === 0) {
    return <p className="text-sm italic text-slate-500">This section does not have any procedure details yet.</p>;
  }
  return (
    <div className="space-y-4 text-[15px] leading-7 text-slate-700 dark:text-slate-300">
      {blocks.map((block, index) => block.type === 'list' ? (
        <ul key={index} className="list-disc space-y-2 pl-6">
          {block.lines.map((line, lineIndex) => <li key={lineIndex}>{line}</li>)}
        </ul>
      ) : (
        <p key={index}>{block.lines.join(' ')}</p>
      ))}
    </div>
  );
}

function Handbook() {
  const user = useSelector((state: RootState) => state.auth.user);
  const admin = isAdmin(user);
  const [entries, setEntries] = useState<HandbookEntry[]>([]);
  const [acknowledgement, setAcknowledgement] = useState<Acknowledgement | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [showDrafts, setShowDrafts] = useState(true);
  const [manageOpen, setManageOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<EntryDraft>(EMPTY_DRAFT);
  const [signatureName, setSignatureName] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const refresh = useCallback(async () => {
    const [entriesResponse, acknowledgementResponse] = await Promise.all([
      client.get('/users/handbook/'),
      client.get('/users/employee-handbook/acknowledgement/'),
    ]);
    if (!Array.isArray(entriesResponse) || !entriesResponse.every(isHandbookEntry)) {
      throw new Error('The handbook service returned an invalid response.');
    }
    if (!isAcknowledgement(acknowledgementResponse)) {
      throw new Error('The acknowledgement service returned an invalid response.');
    }
    setEntries(entriesResponse);
    setAcknowledgement(acknowledgementResponse);
    setActiveId((current) => current && entriesResponse.some((entry) => entry.id === current && (showDrafts || entry.is_published))
      ? current
      : (entriesResponse.find((entry) => showDrafts || entry.is_published)?.id ?? null));
  }, [showDrafts]);

  useEffect(() => {
    const profileName = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
    setSignatureName(profileName || user?.username || '');
  }, [user]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refresh()
      .catch((loadError: unknown) => {
        console.error('Unable to load the staff handbook.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load the handbook.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);

  const visibleEntries = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return entries.filter((entry) => {
      if (!showDrafts && !entry.is_published) return false;
      if (!normalizedQuery) return true;
      return [entry.category, entry.title, entry.summary, entry.content]
        .some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
    });
  }, [entries, query, showDrafts]);

  const groupedEntries = useMemo(() => {
    const groups = new Map<string, HandbookEntry[]>();
    visibleEntries.forEach((entry) => {
      const group = groups.get(entry.category) ?? [];
      group.push(entry);
      groups.set(entry.category, group);
    });
    return Array.from(groups.entries());
  }, [visibleEntries]);
  const activeEntry = visibleEntries.find((entry) => entry.id === activeId) ?? null;

  function startEditing(entry?: HandbookEntry) {
    setEditingId(entry?.id ?? null);
    setDraft(entry ? {
      category: entry.category,
      title: entry.title,
      summary: entry.summary,
      content: entry.content,
      display_order: String(entry.display_order),
      is_published: entry.is_published,
    } : EMPTY_DRAFT);
    setError('');
    setSuccess('');
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    const payload = {
      category: draft.category.trim(),
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      content: draft.content.trim(),
      display_order: Number(draft.display_order),
      is_published: draft.is_published,
    };
    try {
      if (editingId === null) {
        await client.post('/users/handbook/', payload);
      } else {
        await client.patch(`/users/handbook/${editingId}/`, payload);
      }
      await refresh();
      const savedMessage = editingId === null ? 'Section added.' : 'Section updated.';
      startEditing();
      setSuccess(savedMessage);
    } catch (saveError: unknown) {
      console.error('Unable to save handbook section.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this section.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(entry: HandbookEntry) {
    if (!window.confirm(`Delete "${entry.title}"? This cannot be undone.`)) return;
    setError('');
    setSuccess('');
    try {
      await client.delete(`/users/handbook/${entry.id}/`);
      await refresh();
      if (editingId === entry.id) startEditing();
      setSuccess('Section deleted.');
    } catch (deleteError: unknown) {
      console.error('Unable to delete handbook section.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this section.');
    }
  }

  async function signHandbook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!consent) {
      setError('Confirm that you have read and agree to follow the current handbook before signing.');
      return;
    }
    setSaving(true);
    try {
      const response: unknown = await client.post(
        '/users/employee-handbook/acknowledgement/',
        {
          signature_name: signatureName.trim(),
          handbook_version: acknowledgement?.handbook_version,
        },
      );
      if (!isAcknowledgement(response) || !response.acknowledged) {
        throw new Error('The service did not confirm your handbook signature.');
      }
      setAcknowledgement(response);
      setSuccess('Your signature has been recorded.');
    } catch (signError: unknown) {
      console.error('Unable to record handbook signature.', signError);
      if (signError instanceof Error && signError.message.includes('published handbook changed')) {
        try {
          await refresh();
          setError('The handbook changed while you were reviewing it. The page has refreshed; please review the current version and sign again.');
          return;
        } catch (refreshError: unknown) {
          console.error('Unable to refresh the handbook after a version conflict.', refreshError);
        }
      }
      setError(signError instanceof Error ? signError.message : 'Unable to record your signature.');
    } finally {
      setSaving(false);
    }
  }

  const displayedError = error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200" role="alert">{error}</p>;
  const displayedSuccess = success && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" role="status">{success}</p>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-7xl">
        <header className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-red-950 p-6 text-white shadow-lg sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-3xl">
              <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-red-300">
                <BookOpen className="h-4 w-4" aria-hidden="true" /> Wild Wash · Team guide
              </p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">How we work</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">
                Find the rules, procedures and practical guidance for doing great work at Wild Wash.
                Use search or browse by topic. The guide is updated as our processes evolve.
              </p>
            </div>
            {admin && (
              <button
                type="button"
                onClick={() => setManageOpen((value) => !value)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                {manageOpen ? 'Close editor' : 'Manage handbook'}
                <ChevronDown className={`h-4 w-4 transition-transform ${manageOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="block text-xl font-bold">{entries.filter((entry) => entry.is_published).length}</span>
              <span className="text-slate-300">Published sections</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="block text-xl font-bold">{new Set(entries.filter((entry) => entry.is_published).map((entry) => entry.category)).size}</span>
              <span className="text-slate-300">Topics to explore</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <span className="block text-xl font-bold">{acknowledgement?.acknowledged ? 'Signed' : 'Review'}</span>
              <span className="text-slate-300">Current handbook status</span>
            </div>
          </div>
        </header>

        {manageOpen && admin && (
          <section className="mt-6 rounded-2xl border border-red-200 bg-white p-5 shadow-sm dark:border-red-950 dark:bg-slate-900 sm:p-7" aria-labelledby="manage-heading">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">Admin workspace</p>
                <h2 id="manage-heading" className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">Manage handbook sections</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                  Add a policy, procedure or clause as its own section. Drafts are visible to admins only;
                  publishing content updates the handbook version and asks staff to sign again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startEditing()}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" /> New section
              </button>
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
              <form className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5" onSubmit={saveEntry}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-bold text-slate-900 dark:text-white">{editingId === null ? 'Add a section' : 'Edit section'}</h3>
                  {editingId !== null && <span className="text-xs text-slate-500">Section #{editingId}</span>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Topic / category</span>
                    <input required maxLength={100} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} placeholder="e.g. Customer service" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Section title</span>
                    <input required maxLength={200} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. Handling customer complaints" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                  </label>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Short description <span className="font-normal text-slate-500">(optional)</span></span>
                  <input maxLength={300} value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} placeholder="A short overview to help staff choose the right section" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Procedure or clause</span>
                  <textarea required rows={10} value={draft.content} onChange={(event) => setDraft({ ...draft, content: event.target.value })} placeholder={'Write clear instructions in plain text.\n\nUse a blank line to start a new paragraph.\nStart a line with - to make a bullet point.'} className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
                  <span className="mt-1.5 block text-xs text-slate-500">Plain text is supported. Separate paragraphs with a blank line; start lines with “- ” for bullets.</span>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                      <span>Order</span>
                      <input type="number" min={0} value={draft.display_order} onChange={(event) => setDraft({ ...draft, display_order: event.target.value })} className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                    <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                      <input type="checkbox" checked={draft.is_published} onChange={(event) => setDraft({ ...draft, is_published: event.target.checked })} className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500" />
                      Publish to staff
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    {editingId !== null && <button type="button" onClick={() => startEditing()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>}
                    <button type="submit" disabled={saving} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{saving ? 'Saving…' : editingId === null ? 'Add section' : 'Save changes'}</button>
                  </div>
                </div>
              </form>

              <div>
                <h3 className="mb-3 font-bold text-slate-900 dark:text-white">Existing sections ({entries.length})</h3>
                <div className="max-h-[42rem] space-y-2 overflow-y-auto pr-1">
                  {entries.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                      <button type="button" onClick={() => startEditing(entry)} className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-xs font-semibold uppercase tracking-wide text-slate-500">{entry.category}</span>
                        <span className="mt-1 block truncate text-sm font-semibold text-slate-900 dark:text-white">{entry.title}</span>
                        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${entry.is_published ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>{entry.is_published ? 'Published' : 'Draft'}</span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={() => startEditing(entry)} aria-label={`Edit ${entry.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => deleteEntry(entry)} aria-label={`Delete ${entry.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </div>
                  ))}
                  {entries.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">No sections yet. Add the first topic to get started.</p>}
                </div>
              </div>
            </div>
            {(displayedError || displayedSuccess) && <div className="mt-4 space-y-2">{displayedError}{displayedSuccess}</div>}
          </section>
        )}

        {loading ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900" role="status">Loading the handbook…</div>
        ) : (
          <>
            <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <aside className="self-start rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-5">
                <label className="relative block">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search handbook" aria-label="Search handbook" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-red-950" />
                </label>
                {admin && (
                  <label className="mt-3 flex items-center gap-2 px-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={showDrafts} onChange={(event) => setShowDrafts(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500" />
                    Include drafts
                  </label>
                )}
                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Browse topics</p>
                  <nav aria-label="Handbook contents" className="max-h-[60vh] space-y-4 overflow-y-auto">
                    {groupedEntries.map(([category, group]) => (
                      <div key={category}>
                        <p className="px-2 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{category}</p>
                        {group.map((entry) => (
                          <button key={entry.id} type="button" onClick={() => setActiveId(entry.id)} className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors ${activeId === entry.id ? 'bg-red-50 font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                            <ChevronRight className={`h-4 w-4 shrink-0 ${activeId === entry.id ? 'text-red-600' : 'text-slate-400'}`} aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                            {!entry.is_published && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">DRAFT</span>}
                          </button>
                        ))}
                      </div>
                    ))}
                    {visibleEntries.length === 0 && (
                      <p className="px-2 py-5 text-sm text-slate-500">{query ? 'No topics match your search.' : 'No published handbook sections yet.'}</p>
                    )}
                  </nav>
                </div>
              </aside>

              <div className="min-w-0 space-y-5">
                {displayedError && <div>{displayedError}</div>}
                {displayedSuccess && <div>{displayedSuccess}</div>}
                {activeEntry ? (
                  <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                      <span>{activeEntry.category}</span>
                      {!activeEntry.is_published && <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Draft preview</span>}
                    </div>
                    <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{activeEntry.title}</h2>
                    {activeEntry.summary && <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-300">{activeEntry.summary}</p>}
                    <div className="my-6 border-t border-slate-100 dark:border-slate-800" />
                    <EntryContent content={activeEntry.content} />
                    <p className="mt-8 border-t border-slate-100 pt-4 text-xs text-slate-400 dark:border-slate-800">Updated {new Date(activeEntry.updated_at).toLocaleDateString()}</p>
                  </article>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
                    <BookOpen className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
                    <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">Choose a topic to get started</h2>
                    <p className="mt-1 text-sm text-slate-500">Browse the topics or search for a word or phrase.</p>
                  </div>
                )}

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-7" aria-labelledby="acknowledgement-heading">
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-red-50 p-2.5 text-red-600 dark:bg-red-950/50 dark:text-red-300"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></div>
                    <div className="min-w-0 flex-1">
                      <h2 id="acknowledgement-heading" className="text-lg font-bold text-slate-900 dark:text-white">Employee acknowledgement</h2>
                      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">Confirm that you have read and understood the current published rules and procedures.</p>
                      {acknowledgement?.acknowledged ? (
                        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                          <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" aria-hidden="true" /> Current handbook signed</p>
                          <p className="mt-1">Signed by {acknowledgement.signature_name} on {new Date(acknowledgement.signed_at).toLocaleString()}.</p>
                        </div>
                      ) : (
                        <form className="mt-4 space-y-4" onSubmit={signHandbook}>
                          <label className="block max-w-md">
                            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Full name (electronic signature)</span>
                            <input required maxLength={150} autoComplete="name" value={signatureName} onChange={(event) => setSignatureName(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white" placeholder="Type your full name" />
                          </label>
                          <label className="flex items-start gap-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
                            <input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500" />
                            <span>I have read and understood the published handbook and agree to follow it. I intend my typed name to be my electronic signature.</span>
                          </label>
                          <button disabled={saving || !signatureName.trim() || !acknowledgement} type="submit" className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">{saving ? 'Recording…' : 'Sign current handbook'}</button>
                        </form>
                      )}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}

        <footer className="py-8 text-center text-xs text-slate-400">Wild Wash · Professionalism. Reliability. Quality Service.</footer>
      </div>
    </main>
  );
}

export default function HandbookPage() {
  return (
    <RouteGuard requireStaff>
      <Handbook />
    </RouteGuard>
  );
}
