'use client';

import { useEffect, useState } from 'react';
import { PRACTICE_AREAS } from '@/lib/lawyers';
import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/utils';
import type { LawyerProfile } from '@/types/database';
import { ErrorNote, Spinner } from './DashboardShell';

const INPUT = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black';

export function LawyerDetailsForm({ userId }: { userId: string }) {
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({ bar: '', specialization: [] as string[], years: '', languages: '', fee: '', location: '', bio: '', headline: '', education: '' });

  useEffect(() => {
    supabase.from('lawyer_profiles').select('*').eq('user_id', userId).maybeSingle<LawyerProfile>().then(({ data }) => {
      if (data) {
        setStatus(data.verification_status);
        setForm({
          bar: data.bar_registration_number ?? '',
          specialization: data.specialization ?? [],
          years: data.years_of_experience?.toString() ?? '',
          languages: (data.languages ?? []).join(', '),
          fee: data.consultation_fee?.toString() ?? '',
          location: data.location ?? '',
          bio: data.bio ?? '',
          headline: data.headline ?? '',
          education: data.education ?? '',
        });
      }
      setLoaded(true);
    });
  }, [userId]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setResult(null);
    const { data, error } = await supabase
      .from('lawyer_profiles')
      .update({
        bar_registration_number: form.bar.trim() || null,
        specialization: form.specialization,
        years_of_experience: form.years === '' ? null : Number(form.years),
        languages: form.languages.split(',').map(l => l.trim()).filter(Boolean),
        consultation_fee: form.fee === '' ? null : Number(form.fee),
        location: form.location.trim() || null,
        bio: form.bio.trim() || null,
        headline: form.headline.trim() || null,
        education: form.education.trim() || null,
      })
      .eq('user_id', userId)
      .select('verification_status')
      .single();
    if (data) setStatus(data.verification_status);
    setResult(error ? { ok: false, text: errorMessage(error, 'Could not save. Please try again.') } : { ok: true, text: 'Professional details saved.' });
    setSaving(false);
  };

  const field = (key: 'bar' | 'years' | 'languages' | 'fee' | 'location' | 'headline' | 'education', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={key} className="block text-sm font-medium text-gray-700 mb-2">{label}</label>
      <input id={key} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} className={INPUT} {...props} />
    </div>
  );

  if (!loaded) return <Spinner />;

  return (
    <form onSubmit={save} className="max-w-2xl bg-white rounded-lg border border-gray-200 p-6 space-y-4 mb-8">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-black">Professional details</h2>
        <span className="text-sm text-gray-600">Verification: <strong className="capitalize text-black">{status || 'pending'}</strong></span>
      </div>
      {field('headline', 'Headline', { maxLength: 160, placeholder: 'Divorce and child custody lawyer' })}
      {field('bar', 'Bar Council registration number', { maxLength: 50 })}
      <p className="text-xs text-gray-500 -mt-2">Changing this number means you must be verified again.</p>
      <fieldset>
        <legend className="block text-sm font-medium text-gray-700 mb-2">Practice areas</legend>
        <div className="grid grid-cols-2 gap-2">
          {PRACTICE_AREAS.map(area => (
            <label key={area} className="flex items-center gap-2 text-sm text-gray-900">
              <input
                type="checkbox"
                checked={form.specialization.includes(area)}
                onChange={e => setForm({ ...form, specialization: e.target.checked ? [...form.specialization, area] : form.specialization.filter(s => s !== area) })}
              />
              {area}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid md:grid-cols-2 gap-4">
        {field('years', 'Years of experience', { type: 'number', min: 0, max: 80 })}
        {field('fee', 'Consultation fee (₹)', { type: 'number', min: 0, max: 9999999, step: 1 })}
        {field('location', 'City', { maxLength: 100 })}
        {field('languages', 'Languages, separated by commas')}
      </div>
      {field('education', 'Education', { maxLength: 300 })}
      <div>
        <label htmlFor="bio" className="block text-sm font-medium text-gray-700 mb-2">About you</label>
        <textarea id="bio" rows={4} maxLength={5000} value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} className={INPUT} />
      </div>
      {result && (result.ok ? <p role="status" className="text-sm text-green-700">{result.text}</p> : <ErrorNote>{result.text}</ErrorNote>)}
      <button disabled={saving} className="w-full bg-black text-white py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50">
        {saving ? 'Saving...' : 'Save professional details'}
      </button>
    </form>
  );
}
