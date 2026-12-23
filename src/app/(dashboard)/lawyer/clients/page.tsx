'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { ConsultationDetails } from '@/types/database';

export default function LawyerClientsPage() {
  const user = useCurrentUser();
  const [items, setItems] = useState<ConsultationDetails[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('consultation_details')
      .select('*')
      .eq('lawyer_id', user.id)
      .in('status', ['accepted', 'completed'])
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        setFailed(Boolean(error));
        setItems(data ?? []);
      });
  }, [user]);

  const clients = new Map<string, ConsultationDetails[]>();
  items?.forEach(item => clients.set(item.client_id, [...(clients.get(item.client_id) ?? []), item]));

  return (
    <DashboardShell role="lawyer" user={user} title="Clients" subtitle="People whose requests you have accepted">
      {failed && <ErrorNote>Could not load your clients. Please refresh the page.</ErrorNote>}
      {!items && <Spinner />}
      {items && !failed && clients.size === 0 && <EmptyState title="No clients yet">Accept a request to see the client here.</EmptyState>}
      <div className="grid gap-4 md:grid-cols-2">
        {[...clients.entries()].map(([id, cases]) => (
          <div key={id} className="bg-white border border-gray-200 rounded-lg p-5">
            <h2 className="font-bold text-lg text-black mb-3">{cases[0].client_name}</h2>
            <ul className="space-y-2">
              {cases.map(item => (
                <li key={item.id} className="flex justify-between gap-4 text-sm">
                  <span className="text-gray-700">{item.case_type || 'Consultation'} · {formatDate(item.created_at)} · {item.status}</span>
                  <Link href={`/lawyer/cases?id=${item.id}`} className="font-medium text-black hover:underline">Open</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </DashboardShell>
  );
}
