'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import { ArrowLeft, Users, X } from 'lucide-react';

type StaffOption = {
  id: number;
  name: string;
  roles: string[];
  staff_type: string;
};

type ScheduleTeam = {
  id: number;
  name: string;
  members: number[];
  member_details: StaffOption[];
};

function isStaffOption(value: unknown): value is StaffOption {
  if (!value || typeof value !== 'object') return false;
  const staff = value as Record<string, unknown>;
  return typeof staff.id === 'number'
    && typeof staff.name === 'string'
    && Array.isArray(staff.roles)
    && staff.roles.every((role) => typeof role === 'string')
    && typeof staff.staff_type === 'string';
}

function isScheduleTeam(value: unknown): value is ScheduleTeam {
  if (!value || typeof value !== 'object') return false;
  const team = value as Record<string, unknown>;
  return typeof team.id === 'number'
    && typeof team.name === 'string'
    && Array.isArray(team.members)
    && team.members.every((id) => typeof id === 'number')
    && Array.isArray(team.member_details)
    && team.member_details.every(isStaffOption);
}

function ScheduleTeamManager() {
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [teams, setTeams] = useState<ScheduleTeam[]>([]);
  const [name, setName] = useState('');
  const [members, setMembers] = useState<number[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      client.get('/orders/scheduled/assignees/'),
      client.get('/orders/scheduled/teams/'),
    ])
      .then(([staffResponse, teamResponse]: [unknown, unknown]) => {
        if (
          !Array.isArray(staffResponse)
          || !staffResponse.every(isStaffOption)
          || !Array.isArray(teamResponse)
          || !teamResponse.every(isScheduleTeam)
        ) {
          throw new Error('The schedule team API returned an invalid response.');
        }
        if (!active) return;
        setStaff(staffResponse);
        setTeams(teamResponse);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load schedule teams.', loadError);
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load teams.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function startEditing(team: ScheduleTeam) {
    setEditingId(team.id);
    setName(team.name);
    setMembers(team.members);
    setError('');
    setSuccess('');
  }

  function resetForm() {
    setEditingId(null);
    setName('');
    setMembers([]);
  }

  async function submitTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = { name: name.trim(), members };
      const savedResponse: unknown = editingId === null
        ? await client.post('/orders/scheduled/teams/', payload)
        : await client.patch(`/orders/scheduled/teams/${editingId}/`, payload);
      if (!isScheduleTeam(savedResponse)) {
        throw new Error('The schedule team API returned an invalid response.');
      }
      const saved = savedResponse;
      setTeams((current) => editingId === null
        ? [...current, saved].sort((a, b) => a.name.localeCompare(b.name))
        : current.map((team) => team.id === saved.id ? saved : team).sort((a, b) => a.name.localeCompare(b.name)));
      setSuccess(editingId === null ? 'Team created.' : 'Team updated.');
      resetForm();
    } catch (saveError) {
      console.error('Unable to save schedule team.', saveError);
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this team.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteTeam(team: ScheduleTeam) {
    if (saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await client.delete(`/orders/scheduled/teams/${team.id}/`);
      setTeams((current) => current.filter((item) => item.id !== team.id));
      if (editingId === team.id) resetForm();
      setSuccess(`${team.name} deleted.`);
    } catch (deleteError) {
      console.error('Unable to delete schedule team.', deleteError);
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete this team.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <Link href="/schedule" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-red-600 dark:text-slate-300">
          <ArrowLeft className="h-4 w-4" /> Back to schedule
        </Link>
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Schedule teams</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Add staff to teams, then assign a scheduled order to a team. Every team member can see that order.
          </p>
        </header>

        {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {success && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{success}</div>}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <form onSubmit={submitTeam} className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 font-semibold text-slate-900 dark:text-white">{editingId === null ? 'Create a team' : 'Edit team'}</h2>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Team name</span>
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Juja delivery team"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <fieldset className="mt-4">
              <legend className="mb-2 text-sm font-medium">Team members</legend>
              <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                {staff.length === 0 ? (
                  <p className="text-sm text-slate-500">No active staff accounts found.</p>
                ) : staff.map((person) => (
                  <label key={person.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={members.includes(person.id)}
                      onChange={(event) => setMembers((current) => event.target.checked
                        ? [...current, person.id]
                        : current.filter((id) => id !== person.id))}
                      className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                    />
                    <span>{person.name}</span>
                    <span className="text-xs capitalize text-slate-500">{person.roles.join(', ')}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 flex gap-2">
              <button type="submit" disabled={saving || loading} className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                {saving ? 'Saving…' : editingId === null ? 'Create team' : 'Save team'}
              </button>
              {editingId !== null && (
                <button type="button" onClick={resetForm} className="rounded-xl border border-slate-200 px-3 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <section aria-label="Existing teams" className="space-y-3">
            {loading ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading teams…</p>
            ) : teams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
                <Users className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                <p className="font-semibold text-slate-800 dark:text-slate-200">No teams yet</p>
                <p className="mt-1 text-sm text-slate-500">Create a team to assign visits to a group of staff.</p>
              </div>
            ) : teams.map((team) => (
              <article key={team.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold text-slate-900 dark:text-white">{team.name}</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {team.member_details.length
                        ? team.member_details.map((person) => person.name).join(', ')
                        : 'No members assigned'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => startEditing(team)} className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30">
                      Edit
                    </button>
                    <button type="button" onClick={() => deleteTeam(team)} disabled={saving} aria-label={`Delete ${team.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/30">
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

export default function ScheduleTeamsPage() {
  return (
    <RouteGuard requireAdmin>
      <ScheduleTeamManager />
    </RouteGuard>
  );
}
