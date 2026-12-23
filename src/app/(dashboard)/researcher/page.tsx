'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { ResearchDocument } from '@/types/database';

export default function ResearcherDashboard() {
  const user = useCurrentUser();
  const [recent, setRecent] = useState<ResearchDocument[] | null>(null);
  const [counts, setCounts] = useState({ all: 0, mine: 0 });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('research_documents').select('*', { count: 'exact' }).order('created_at', { ascending: false }).limit(5),
      supabase.from('research_documents').select('id', { count: 'exact', head: true }).eq('uploaded_by', user.id),
    ]).then(([all, mine]) => {
      setFailed(Boolean(all.error));
      setRecent(all.data ?? []);
      setCounts({ all: all.count ?? 0, mine: mine.count ?? 0 });
    });
  }, [user]);

  return (
    <DashboardShell role="researcher" user={user} title="Researcher Dashboard" subtitle="A shared library and tools for legal research">
      {!recent ? <Spinner /> : (
        <div className="space-y-8">
          {failed && <ErrorNote>Could not load the library. Please refresh the page.</ErrorNote>}
          <section className="grid grid-cols-2 gap-4">
            {[['Documents in library', counts.all], ['Added by you', counts.mine]].map(([label, value]) => (
              <div key={label} className="bg-white border border-gray-200 rounded-lg p-4">
                <p className="text-gray-600 text-sm">{label}</p>
                <p className="text-3xl font-bold text-black mt-1">{value}</p>
              </div>
            ))}
          </section>
          <section className="grid md:grid-cols-2 gap-4">
            <Link href="/researcher/library" className="bg-black text-white p-6 rounded-lg hover:bg-gray-800">
              <h2 className="font-semibold text-lg">Document Library</h2>
              <p className="text-gray-300 text-sm">Search, read and add judgments and papers</p>
            </Link>
            <Link href="/researcher/tools" className="border-2 border-black text-black bg-white p-6 rounded-lg hover:bg-gray-50">
              <h2 className="font-semibold text-lg">Text Analyser</h2>
              <p className="text-gray-600 text-sm">Pull dates, sections, courts and amounts out of any text</p>
            </Link>
          </section>
          <section>
            <h2 className="text-xl font-bold text-black mb-4">Recently added</h2>
            {recent.length === 0 ? <EmptyState title="The library is empty">Add the first document.</EmptyState> : (
              <ul className="bg-white border border-gray-200 rounded-lg divide-y divide-gray-100">
                {recent.map(doc => (
                  <li key={doc.id} className="p-4 flex justify-between gap-4">
                    <span className="text-gray-900">{doc.title}</span>
                    <span className="text-sm text-gray-500 shrink-0">{formatDate(doc.created_at)}</span>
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
