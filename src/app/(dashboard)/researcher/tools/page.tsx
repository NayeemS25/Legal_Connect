'use client';

import { useState } from 'react';
import { DashboardShell, ErrorNote, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { postJson } from '@/lib/api';
import { FACT_LABELS, type ExtractedFacts } from '@/lib/extract';
import { errorMessage } from '@/lib/utils';

export default function ResearchToolsPage() {
  const user = useCurrentUser();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ facts: ExtractedFacts; summary: string | null } | null>(null);

  const analyse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await postJson<{ facts: ExtractedFacts; summary: string | null }>('/api/analyze', { text }));
    } catch (cause) {
      setError(errorMessage(cause, 'The text could not be analysed.'));
    } finally {
      setBusy(false);
    }
  };

  const found = result ? (Object.keys(FACT_LABELS) as (keyof ExtractedFacts)[]).filter(key => result.facts[key].length) : [];

  return (
    <DashboardShell role="researcher" user={user} title="Text Analyser" subtitle="Paste a judgment, notice or contract to pull out the key facts">
      <form onSubmit={analyse} className="space-y-4 mb-8">
        <textarea
          aria-label="Text to analyse"
          rows={12}
          maxLength={100_000}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Paste text here..."
          className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black bg-white"
        />
        <button disabled={busy || text.trim().length < 20} className="bg-black text-white px-6 py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50">
          {busy ? 'Analysing...' : 'Analyse text'}
        </button>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}
      {result && (
        <div className="bg-white border border-gray-200 rounded-lg p-6 space-y-5">
          {result.summary && <div><h2 className="font-semibold text-black mb-2">AI summary</h2><p className="text-gray-800 whitespace-pre-wrap">{result.summary}</p></div>}
          {found.length === 0 && <p className="text-gray-600">No dates, amounts, sections or courts were recognised.</p>}
          {found.map(key => (
            <div key={key}>
              <h2 className="font-semibold text-black mb-2">{FACT_LABELS[key]}</h2>
              <ul className="list-disc pl-5 text-gray-800 space-y-1">{result.facts[key].map(item => <li key={item}>{item}</li>)}</ul>
            </div>
          ))}
          <p className="text-xs text-gray-500">Found automatically and may miss things. Check against the original text.</p>
        </div>
      )}
    </DashboardShell>
  );
}
