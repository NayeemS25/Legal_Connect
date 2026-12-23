'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { ConsultationDetails, VerificationStatus } from '@/types/database';

const VERIFICATION: Record<VerificationStatus, { text: string; style: string }> = {
  verified: { text: 'You are verified. Clients can find you and send requests.', style: 'bg-green-50 border-green-200 text-green-800' },
  pending: { text: 'Your bar registration is waiting to be checked. Clients cannot find you yet.', style: 'bg-yellow-50 border-yellow-200 text-yellow-800' },
  rejected: { text: 'Your bar registration could not be verified. Please check your details.', style: 'bg-red-50 border-red-200 text-red-800' },
};

export default function LawyerDashboard() {
  const user = useCurrentUser();
  const [items, setItems] = useState<ConsultationDetails[] | null>(null);
  const [verification, setVerification] = useState<VerificationStatus | null>(null);
  const [ratings, setRatings] = useState<number[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('consultation_details').select('*').eq('lawyer_id', user.id).order('created_at', { ascending: false }),
      supabase.from('lawyer_profiles').select('verification_status').eq('user_id', user.id).maybeSingle(),
      supabase.from('ratings').select('rating').eq('lawyer_id', user.id),
    ]).then(([consultations, profile, rated]) => {
      setFailed(Boolean(consultations.error));
      setItems(consultations.data ?? []);
      setVerification(profile.data?.verification_status ?? null);
      setRatings(rated.data?.map(r => r.rating) ?? []);
    });
  }, [user]);

  const count = (status: string) => items?.filter(i => i.status === status).length ?? 0;
  const pending = items?.filter(i => i.status === 'pending') ?? [];
  const stats = [
    { label: 'New requests', value: count('pending') },
    { label: 'Active cases', value: count('accepted') },
    { label: 'Completed', value: count('completed') },
    { label: 'Average rating', value: ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '—' },
  ];

  return (
    <DashboardShell role="lawyer" user={user} title="Lawyer Dashboard" subtitle="Your requests and cases at a glance">
      {!items ? <Spinner /> : (
        <div className="space-y-8">
          {failed && <ErrorNote>Some information could not be loaded. Please refresh the page.</ErrorNote>}
          {verification && (
            <p className={`border rounded-lg px-4 py-3 text-sm ${VERIFICATION[verification].style}`}>
              {VERIFICATION[verification].text}{' '}
              <Link href="/lawyer/profile" className="font-semibold underline">Edit profile</Link>
            </p>
          )}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map(stat => (
              <div key={stat.label} className="bg-white border border-gray-200 rounded-lg p-4">
                <p className="text-gray-600 text-sm">{stat.label}</p>
                <p className="text-3xl font-bold text-black mt-1">{stat.value}</p>
              </div>
            ))}
          </section>
          <section>
            <h2 className="text-xl font-bold text-black mb-4">Requests waiting for you</h2>
            {pending.length === 0 ? <EmptyState title="No new requests">New client requests will appear here.</EmptyState> : (
              <ul className="space-y-3">
                {pending.slice(0, 5).map(item => (
                  <li key={item.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{item.client_name}</p>
                      <p className="text-sm text-gray-600 truncate">{item.case_type || 'Consultation'} · {formatDate(item.created_at)}{item.message && ` · ${item.message}`}</p>
                    </div>
                    <Link href={`/lawyer/cases?id=${item.id}`} className="shrink-0 bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 text-sm">Review request</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </DashboardShell>
  );
}
