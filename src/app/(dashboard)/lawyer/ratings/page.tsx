'use client';

import { useEffect, useState } from 'react';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { Rating } from '@/types/database';

export default function LawyerRatingsPage() {
  const user = useCurrentUser();
  const [ratings, setRatings] = useState<Rating[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from('ratings').select('*').eq('lawyer_id', user.id).order('created_at', { ascending: false }).then(({ data, error }) => {
      setFailed(Boolean(error));
      setRatings(data ?? []);
    });
  }, [user]);

  const average = ratings?.length ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length : 0;

  return (
    <DashboardShell role="lawyer" user={user} title="Ratings" subtitle="What clients said after completed consultations">
      {failed && <ErrorNote>Could not load your ratings. Please refresh the page.</ErrorNote>}
      {!ratings && <Spinner />}
      {ratings && !failed && ratings.length === 0 && <EmptyState title="No ratings yet">Clients can rate you once a consultation is completed.</EmptyState>}
      {ratings && ratings.length > 0 && (
        <>
          <p className="text-4xl font-bold text-black mb-6">
            {average.toFixed(1)} <span className="text-base font-normal text-gray-600">out of 5, from {ratings.length} {ratings.length === 1 ? 'rating' : 'ratings'}</span>
          </p>
          <ul className="space-y-4">
            {ratings.map(rating => (
              <li key={rating.id} className="bg-white border border-gray-200 rounded-lg p-5">
                <p className="text-yellow-500 text-lg" aria-label={`${rating.rating} out of 5`}>{'★'.repeat(rating.rating)}<span className="text-gray-300">{'★'.repeat(5 - rating.rating)}</span></p>
                {rating.review && <p className="text-gray-800 mt-2 whitespace-pre-wrap">{rating.review}</p>}
                <p className="text-xs text-gray-500 mt-2">{formatDate(rating.created_at)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </DashboardShell>
  );
}
