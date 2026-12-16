'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, MessageSquareText, X } from 'lucide-react';

type TemplateCategory = 'reminder' | 'rating';

type ScheduleMessageTemplate = {
  id: number;
  name: string;
  category: TemplateCategory;
  message: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

function isScheduleMessageTemplate(value: unknown): value is ScheduleMessageTemplate {
  if (!value || typeof value !== 'object') return false;
  const template = value as Record<string, unknown>;
  return typeof template.id === 'number'
    && typeof template.name === 'string'
    && (template.category === 'reminder' || template.category === 'rating')
    && typeof template.message === 'string'
    && typeof template.is_active === 'boolean'
    && typeof template.created_at === 'string'
    && typeof template.updated_at === 'string';
}

function ScheduleTemplateManager() {
  const [templates, setTemplates] = useState<ScheduleMessageTemplate[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('reminder');
  const [message, setMessage] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    client.get('/orders/scheduled/message-templates/')
      .then((response: unknown) => {
        if (!Array.isArray(response) || !response.every(isScheduleMessageTemplate)) {
          throw new Error('The schedule templates API returned an invalid response.');
        }
        if (active) setTemplates(response);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load schedule message templates.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load templates.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function resetForm() {
    setEditingId(null);
    setName('');
    setCategory('reminder');
    setMessage('');
    setIsActive(true);
  }

  function editTemplate(template: ScheduleMessageTemplate) {
    setEditingId(template.id);
    setName(template.name);
    setCategory(template.category);
    setMessage(template.message);
    setIsActive(template.is_active);
    setError('');
    setSuccess('');
  }

  async function submitTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        name: name.trim(),
        category,
        message: message.trim(),
        is_active: isActive,
      };
      const response: unknown = editingId === null
        ? await client.post('/orders/scheduled/message-templates/', payload)
        : await client.patch(`/orders/scheduled/message-templates/${editingId}/`, payload);
      if (!isScheduleMessageTemplate(response)) {
        throw new Error('The schedule templates API returned an invalid response.');
      }
      const saved = response;
      setTemplates((current) => {
        const next = editingId === null
          ? [...current, saved]
          : current.map((template) => template.id === saved.id ? saved : template);
        return next.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
      });
      setSuccess(editingId === null ? 'Template created.' : 'Template updated.');
      resetForm();
    } catch (saveError) {
      console.error('Unable to save schedule message template.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this template.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteTemplate(template: ScheduleMessageTemplate) {
    if (saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await client.delete(`/orders/scheduled/message-templates/${template.id}/`);
      setTemplates((current) => current.filter((item) => item.id !== template.id));
      if (editingId === template.id) resetForm();
      setSuccess(`${template.name} deleted. It has been removed from schedules that used it.`);
    } catch (deleteError) {
      console.error('Unable to delete schedule message template.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this template.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/schedule" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
          <ArrowLeft className="h-4 w-4" /> Back to schedule
        </Link>
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">SMS message templates</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create reusable text for schedule reminders and rating requests. Select a template on an order and it will be included whenever that SMS is sent.
          </p>
        </header>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {success && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{success}</div>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <form onSubmit={submitTemplate} className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-semibold text-slate-900 dark:text-white">{editingId === null ? 'Create a template' : 'Edit template'}</h2>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Template name</span>
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Friendly rating follow-up"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Message type</span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as TemplateCategory)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="reminder">Schedule reminder</option>
                <option value="rating">Rating request</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Message text</span>
              <textarea
                required
                maxLength={1200}
                rows={5}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Add the extra message you want included in the SMS."
                className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                Available placeholders: {'{{customer}}'}, {'{{service}}'}, {'{{date}}'}, {'{{time}}'}, {'{{location}}'}, {'{{reference}}'}. {message.length}/1200
              </span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              Active and available for selection
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={saving || loading} className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                {saving ? 'Saving…' : editingId === null ? 'Create template' : 'Save template'}
              </button>
              {editingId !== null && (
                <button type="button" onClick={resetForm} className="rounded-xl border border-slate-200 px-3 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <section aria-label="Saved SMS templates" className="space-y-3">
            {loading ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading templates…</p>
            ) : templates.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
                <MessageSquareText className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                <p className="font-semibold text-slate-800 dark:text-slate-200">No templates yet</p>
                <p className="mt-1 text-sm text-slate-500">Create a template to make sending these messages quicker.</p>
              </div>
            ) : templates.map((template) => (
              <article key={template.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-900 dark:text-white">{template.name}</h2>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {template.category === 'rating' ? 'Rating request' : 'Reminder'}
                      </span>
                      {!template.is_active && <span className="text-xs text-amber-700 dark:text-amber-400">Inactive</span>}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">{template.message}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => editTemplate(template)} className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30">
                      Edit
                    </button>
                    <button type="button" onClick={() => deleteTemplate(template)} disabled={saving} aria-label={`Delete ${template.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/30">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

export default function ScheduleTemplatesPage() {
  return (
    <RouteGuard requireAdmin>
      <ScheduleTemplateManager />
    </RouteGuard>
  );
}
