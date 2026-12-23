'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { LawyerBadge, LawyerPhoto, OUTCOMES, RatingText, RequestModal, feeText } from '@/components/dashboard/LawyerParts';
import { totalResolved } from '@/lib/lawyers';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { LawyerCase, LawyerDirectoryEntry, LawyerReview } from '@/types/database';

const CARD = 'bg-white rounded-lg border border-gray-200 p-6';

interface Loaded {
  lawyer: LawyerDirectoryEntry | null;
  cases: LawyerCase[];
  reviews: LawyerReview[];
  failed: boolean;
}

export default function LawyerProfilePage() {
  const user = useCurrentUser();
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Loaded | null>(null);
  const [contacting, setContacting] = useState(false);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('lawyer_directory').select('*').eq('user_id', id).maybeSingle(),
      supabase.from('lawyer_cases').select('*').eq('lawyer_id', id).order('year', { ascending: false }),
      supabase.from('lawyer_reviews').select('*').eq('lawyer_id', id).order('created_at', { ascending: false }).limit(50),
    ]).then(([lawyer, cases, reviews]) => setData({
      lawyer: lawyer.data,
      cases: cases.data ?? [],
      reviews: reviews.data ?? [],
      failed: Boolean(lawyer.error || cases.error || reviews.error),
    }));
  }, [user, id]);

  const lawyer = data?.lawyer;

  return (
    <DashboardShell role="client" user={user} title="Lawyer Profile" subtitle="Check their experience, past cases and reviews before you decide">
      <Link href="/client/lawyers" className="inline-block mb-4 text-sm font-medium text-black hover:underline">← All lawyers</Link>
      {!data && <Spinner />}
      {data?.failed && <ErrorNote>Could not load this profile. Please refresh the page.</ErrorNote>}
      {data && !data.failed && !lawyer && <EmptyState title="Lawyer not found">This profile is not available.</EmptyState>}
      {data && lawyer && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-6 min-w-0">
            <section className={`${CARD} flex flex-col sm:flex-row gap-5`}>
              <LawyerPhoto lawyer={lawyer} large />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-bold text-black">{lawyer.full_name}</h2>
                  <LawyerBadge lawyer={lawyer} />
                </div>
                {lawyer.headline && <p className="text-lg text-gray-800">{lawyer.headline}</p>}
                <p className="text-gray-600">{lawyer.location || 'Location not given'}</p>
                <RatingText lawyer={lawyer} />
                <button onClick={() => setContacting(true)} className="lg:hidden block w-full mt-4 bg-black text-white py-3 px-6 rounded-lg hover:bg-gray-800">Contact this lawyer</button>
              </div>
            </section>

            {lawyer.bio && (
              <section className={CARD}>
                <h3 className="text-lg font-bold text-black mb-3">About</h3>
                <p className="text-gray-800 whitespace-pre-wrap break-words">{lawyer.bio}</p>
              </section>
            )}

            <section className={CARD}>
              <h3 className="text-lg font-bold text-black mb-1">Case history</h3>
              <p className="text-sm text-gray-500 mb-4">Added by the lawyer. Legal Connect does not check these, and past results don&apos;t promise the same outcome for you.</p>
              {data.cases.length === 0 && <p className="text-gray-600">No cases added yet.</p>}
              <ul className="divide-y divide-gray-100">
                {data.cases.map(item => (
                  <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="font-semibold text-black break-words min-w-0">{item.title}</h4>
                      <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${OUTCOMES[item.outcome].style}`}>{OUTCOMES[item.outcome].label}</span>
                    </div>
                    <p className="text-sm text-gray-600">{[item.case_type, item.court, item.year].filter(Boolean).join(' · ')}</p>
                    {item.summary && <p className="text-gray-800 mt-2 whitespace-pre-wrap break-words">{item.summary}</p>}
                  </li>
                ))}
              </ul>
            </section>

            <section className={CARD}>
              <h3 className="text-lg font-bold text-black mb-4">Client reviews</h3>
              {data.reviews.length === 0 && <p className="text-gray-600">No reviews yet. Clients can review after a completed consultation.</p>}
              <ul className="space-y-4">
                {data.reviews.map(review => (
                  <li key={review.id}>
                    <p className="text-yellow-500" aria-label={`${review.rating} out of 5`}>{'★'.repeat(review.rating)}<span className="text-gray-300">{'★'.repeat(5 - review.rating)}</span></p>
                    {review.review && <p className="text-gray-800 whitespace-pre-wrap break-words">{review.review}</p>}
                    <p className="text-xs text-gray-500">{formatDate(review.created_at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <aside className={`${CARD} space-y-4 lg:sticky lg:top-6`}>
            <p><span className="text-3xl font-bold text-black">{feeText(lawyer.consultation_fee)}</span>{lawyer.consultation_fee !== null && <span className="text-gray-600"> per consultation</span>}</p>
            <button onClick={() => setContacting(true)} className="w-full bg-black text-white py-3 rounded-lg hover:bg-gray-800">Contact this lawyer</button>
            <dl className="space-y-3 text-sm border-t border-gray-200 pt-4">
              {([
                ['Experience', lawyer.years_of_experience === null ? null : `${lawyer.years_of_experience} years`],
                ['Cases resolved', String(totalResolved(lawyer))],
                ['Completed on Legal Connect', String(lawyer.completed_here)],
                ['Languages', lawyer.languages.join(', ')],
                ['Education', lawyer.education],
                ['Bar registration', lawyer.bar_registration_number],
              ] as const).filter(([, value]) => value).map(([label, value]) => (
                <div key={label}><dt className="text-gray-500">{label}</dt><dd className="font-medium text-black">{value}</dd></div>
              ))}
              {lawyer.specialization.length > 0 && (
                <div>
                  <dt className="text-gray-500 mb-2">Practice areas</dt>
                  <dd className="flex flex-wrap gap-2">
                    {lawyer.specialization.map(area => (
                      <span key={area} className="px-3 py-1 rounded-full bg-gray-100 text-black">{area}{lawyer.resolved_cases[area] ? ` · ${lawyer.resolved_cases[area]} resolved` : ''}</span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </aside>
        </div>
      )}
      {user && lawyer && contacting && (
        <RequestModal lawyer={lawyer} userId={user.id} area={lawyer.specialization[0]} onClose={() => setContacting(false)} />
      )}
    </DashboardShell>
  );
}
