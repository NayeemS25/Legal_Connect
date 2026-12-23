'use client';

import { useCallback, useEffect, useState } from 'react';
import { PRACTICE_AREAS } from '@/lib/lawyers';
import { supabase } from '@/lib/supabase';
import type { CaseOutcome, LawyerCase } from '@/types/database';
import { ErrorNote, Spinner } from './DashboardShell';
import { OUTCOMES } from './LawyerParts';

const INPUT = 'mt-2 w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black bg-white';
const LABEL = 'block text-sm font-medium text-gray-700';
const THIS_YEAR = new Date().getFullYear();

/** Lets a lawyer list past cases, shown on their public profile. */
export function CaseHistory({ userId }: { userId: string }) {
  const [cases, setCases] = useState<LawyerCase[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('lawyer_cases').select('*').eq('lawyer_id', userId).order('year', { ascending: false });
    if (error) setError('Could not load your cases. Please refresh the page.');
    setCases(data ?? []);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    setSaving(true);
    setError(null);
    const { error } = await supabase.from('lawyer_cases').insert({
      lawyer_id: userId,
      title: text('title'),
      case_type: text('case_type'),
      outcome: text('outcome') as CaseOutcome,
      court: text('court') || null,
      year: Number(text('year')),
      summary: text('summary') || null,
    });
    if (error) setError('The case was not saved. Please check the details and try again.');
    else {
      setAdding(false);
      await load();
    }
    setSaving(false);
  };

  const remove = async (item: LawyerCase) => {
    if (!confirm(`Remove "${item.title}" from your profile?`)) return;
    setError(null);
    const { error } = await supabase.from('lawyer_cases').delete().eq('id', item.id);
    if (error) setError('The case was not removed. Please try again.');
    else await load();
  };

  return (
    <section className="max-w-2xl bg-white rounded-lg border border-gray-200 p-6 space-y-4 mb-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-black">Case history</h2>
        <button type="button" onClick={() => setAdding(!adding)} className="shrink-0 border-2 border-black text-black px-4 py-1.5 rounded-lg hover:bg-gray-50 text-sm font-medium">
          {adding ? 'Cancel' : 'Add case'}
        </button>
      </div>
      <p className="text-sm text-gray-600">Clients see this on your profile, and it helps them find you. List only real cases, and never include client names or confidential details.</p>
      {error && <ErrorNote>{error}</ErrorNote>}

      {adding && (
        <form onSubmit={add} className="grid sm:grid-cols-2 gap-4 border-t border-gray-200 pt-4">
          <label className={`${LABEL} sm:col-span-2`}>Case, in a few words<input name="title" required minLength={5} maxLength={160} placeholder="Mutual consent divorce with shared custody" className={INPUT} /></label>
          <label className={LABEL}>Type<select name="case_type" className={INPUT}>{PRACTICE_AREAS.map(area => <option key={area}>{area}</option>)}</select></label>
          <label className={LABEL}>Result<select name="outcome" className={INPUT}>{Object.entries(OUTCOMES).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className={LABEL}>Court (optional)<input name="court" maxLength={120} className={INPUT} /></label>
          <label className={LABEL}>Year<input name="year" type="number" required min={1950} max={THIS_YEAR} defaultValue={THIS_YEAR} className={INPUT} /></label>
          <label className={`${LABEL} sm:col-span-2`}>What you did (optional)<textarea name="summary" rows={3} maxLength={1000} className={INPUT} /></label>
          <button disabled={saving} className="sm:col-span-2 bg-black text-white py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50">{saving ? 'Saving...' : 'Save case'}</button>
        </form>
      )}

      {!cases && <Spinner />}
      {cases?.length === 0 && !adding && <p className="text-gray-600">No cases yet.</p>}
      <ul className="divide-y divide-gray-100">
        {cases?.map(item => (
          <li key={item.id} className="py-3 flex justify-between gap-4">
            <div className="min-w-0">
              <p className="font-medium text-black break-words">{item.title}</p>
              <p className="text-sm text-gray-600">{[item.case_type, item.court, item.year, OUTCOMES[item.outcome].label].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" onClick={() => remove(item)} aria-label={`Remove ${item.title}`} className="shrink-0 text-sm font-medium text-red-600 hover:underline">Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
