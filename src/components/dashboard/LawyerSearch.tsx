'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { COMMON_NEEDS, searchLawyers, totalResolved } from '@/lib/lawyers';
import { supabase } from '@/lib/supabase';
import type { LawyerDirectoryEntry } from '@/types/database';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from './DashboardShell';
import { LawyerBadge, LawyerPhoto, RatingText, RequestModal, feeText } from './LawyerParts';

const SELECT = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black bg-white';

type Sort = 'match' | 'experience' | 'fee' | 'rating';
const SORTS: Record<Exclude<Sort, 'match'>, (a: LawyerDirectoryEntry, b: LawyerDirectoryEntry) => number> = {
  experience: (a, b) => (b.years_of_experience ?? 0) - (a.years_of_experience ?? 0),
  fee: (a, b) => (a.consultation_fee ?? Infinity) - (b.consultation_fee ?? Infinity) || 0,
  rating: (a, b) => b.average_rating - a.average_rating,
};

export function LawyerSearch() {
  const user = useCurrentUser();
  const router = useRouter();
  const query = useSearchParams().get('q') ?? '';
  const [lawyers, setLawyers] = useState<LawyerDirectoryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [city, setCity] = useState('');
  const [language, setLanguage] = useState('');
  const [sort, setSort] = useState<Sort>('match');
  const [contacting, setContacting] = useState<LawyerDirectoryEntry | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from('lawyer_directory').select('*').then(({ data, error }) => {
      setFailed(Boolean(error));
      setLawyers(data ?? []);
    });
  }, [user]);

  const { areas, results } = useMemo(() => searchLawyers(lawyers ?? [], query), [lawyers, query]);
  const visible = results.filter(l => (!city || l.location === city) && (!language || l.languages.includes(language)));
  if (sort !== 'match') visible.sort(SORTS[sort]);

  const options = (values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => Boolean(v)))].sort();
  const search = (text: string) => router.push(text.trim() ? `/client/lawyers?q=${encodeURIComponent(text.trim())}` : '/client/lawyers', { scroll: false });

  return (
    <DashboardShell role="client" user={user} title="Find a Lawyer" subtitle="Tell us what you need. We show lawyers who have handled cases like yours.">
      <section className="bg-white rounded-lg border border-gray-200 p-4 md:p-6 mb-6 space-y-4">
        <form
          key={query}
          role="search"
          onSubmit={e => {
            e.preventDefault();
            search(String(new FormData(e.currentTarget).get('q') ?? ''));
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            name="q"
            type="search"
            aria-label="What do you need help with?"
            defaultValue={query}
            maxLength={300}
            placeholder="For example: divorce lawyer in Mumbai"
            className={`${SELECT} py-3 text-lg`}
          />
          <button className="shrink-0 bg-black text-white px-8 py-3 rounded-lg hover:bg-gray-800">Search</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {COMMON_NEEDS.map(need => (
            <button
              key={need}
              onClick={() => search(need)}
              className={`px-3 py-1.5 rounded-full border text-sm ${query === need ? 'bg-black text-white border-black' : 'border-gray-300 text-gray-800 hover:border-black'}`}
            >
              {need}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select aria-label="City" value={city} onChange={e => setCity(e.target.value)} className={SELECT}>
            <option value="">All cities</option>
            {options((lawyers ?? []).map(l => l.location)).map(v => <option key={v}>{v}</option>)}
          </select>
          <select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)} className={SELECT}>
            <option value="">All languages</option>
            {options((lawyers ?? []).flatMap(l => l.languages)).map(v => <option key={v}>{v}</option>)}
          </select>
          <select aria-label="Sort by" value={sort} onChange={e => setSort(e.target.value as Sort)} className={SELECT}>
            <option value="match">Best match first</option>
            <option value="rating">Highest rated</option>
            <option value="experience">Most experienced</option>
            <option value="fee">Lowest fee</option>
          </select>
        </div>
      </section>

      {failed && <ErrorNote>Could not load lawyers. Please refresh the page.</ErrorNote>}
      {!lawyers && <Spinner />}
      {lawyers && !failed && (
        <>
          <p role="status" className="text-gray-700 mb-4">
            <strong className="text-black">{visible.length}</strong> {visible.length === 1 ? 'lawyer' : 'lawyers'}
            {areas.length > 0 && <> for <strong className="text-black">{areas.join(', ')}</strong></>}
          </p>
          {visible.length === 0 && (
            <EmptyState title="No lawyers found">
              {lawyers.length === 0 ? 'No verified lawyers have joined yet. Please check back soon.' : (
                <button onClick={() => { setCity(''); setLanguage(''); search(''); }} className="text-black font-medium hover:underline">Show all lawyers</button>
              )}
            </EmptyState>
          )}
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {visible.map(lawyer => {
              const matched = areas.reduce((sum, area) => sum + (lawyer.resolved_cases[area] ?? 0), 0);
              const resolved = matched || totalResolved(lawyer);
              return (
                <li key={lawyer.id} className="bg-white rounded-lg border border-gray-200 p-6 flex flex-col">
                  <div className="flex items-start gap-4">
                    <LawyerPhoto lawyer={lawyer} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-black"><Link href={`/client/lawyers/${lawyer.user_id}`} className="hover:underline">{lawyer.full_name}</Link></h2>
                        <LawyerBadge lawyer={lawyer} />
                      </div>
                      <p className="text-gray-800">{lawyer.headline || lawyer.specialization.join(', ') || 'Lawyer'}</p>
                      <p className="text-sm text-gray-600">{[lawyer.location, lawyer.languages.join(', ')].filter(Boolean).join(' · ')}</p>
                      <RatingText lawyer={lawyer} />
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-2 my-4 py-4 border-y border-gray-200 text-center">
                    <div className="flex flex-col-reverse"><dt className="text-xs text-gray-600">{matched ? 'Similar cases resolved' : 'Cases resolved'}</dt><dd className="text-xl font-bold text-black">{resolved}</dd></div>
                    <div className="flex flex-col-reverse"><dt className="text-xs text-gray-600">Years of experience</dt><dd className="text-xl font-bold text-black">{lawyer.years_of_experience ?? '—'}</dd></div>
                    <div className="flex flex-col-reverse"><dt className="text-xs text-gray-600">Consultation fee</dt><dd className="text-xl font-bold text-black">{feeText(lawyer.consultation_fee)}</dd></div>
                  </dl>
                  <div className="flex gap-3 mt-auto">
                    <Link href={`/client/lawyers/${lawyer.user_id}`} className="flex-1 text-center py-2 border-2 border-black text-black rounded-lg hover:bg-gray-50">View profile</Link>
                    <button onClick={() => setContacting(lawyer)} className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800">Contact</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {user && contacting && (
        <RequestModal lawyer={contacting} userId={user.id} area={areas[0]} onClose={() => setContacting(null)} />
      )}
    </DashboardShell>
  );
}
