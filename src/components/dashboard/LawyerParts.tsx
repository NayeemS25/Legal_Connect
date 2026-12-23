'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PRACTICE_AREAS } from '@/lib/lawyers';
import { supabase } from '@/lib/supabase';
import type { CaseOutcome, LawyerDirectoryEntry } from '@/types/database';
import { ErrorNote } from './DashboardShell';

export const OUTCOMES: Record<CaseOutcome, { label: string; style: string }> = {
  won: { label: 'Won', style: 'bg-green-100 text-green-800' },
  partly_won: { label: 'Partly won', style: 'bg-green-50 text-green-800' },
  settled: { label: 'Settled', style: 'bg-blue-100 text-blue-800' },
  advised: { label: 'Advised', style: 'bg-gray-100 text-gray-800' },
  lost: { label: 'Not successful', style: 'bg-gray-100 text-gray-800' },
};

const INPUT = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black bg-white';

export function LawyerPhoto({ lawyer, large = false }: { lawyer: LawyerDirectoryEntry; large?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const path = lawyer.profile_picture;

  useEffect(() => {
    if (!path) return;
    supabase.storage.from('avatars').createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [path]);

  const size = large ? 'w-24 h-24 text-3xl' : 'w-16 h-16 text-xl';
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link that cannot be optimised
    return <img src={url} alt="" className={`${size} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <div aria-hidden className={`${size} shrink-0 bg-black text-white rounded-full flex items-center justify-center font-bold`}>
      {lawyer.full_name.split(' ').map(word => word[0]).slice(0, 2).join('').toUpperCase()}
    </div>
  );
}

export function LawyerBadge({ lawyer }: { lawyer: LawyerDirectoryEntry }) {
  return lawyer.is_demo
    ? <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 whitespace-nowrap">Demo profile</span>
    : <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 whitespace-nowrap">✓ Verified</span>;
}

export function RatingText({ lawyer }: { lawyer: LawyerDirectoryEntry }) {
  if (!lawyer.total_reviews) return <span className="text-sm text-gray-500">No reviews yet</span>;
  return (
    <span className="text-sm text-gray-700">
      <span className="text-yellow-500" aria-hidden>★</span> <strong className="text-black">{lawyer.average_rating.toFixed(1)}</strong>{' '}
      ({lawyer.total_reviews} {lawyer.total_reviews === 1 ? 'review' : 'reviews'})
    </span>
  );
}

export const feeText = (fee: number | null) => (fee === null ? 'Ask for fee' : `₹${fee.toLocaleString('en-IN')}`);

interface RequestModalProps {
  lawyer: LawyerDirectoryEntry;
  userId: string;
  area?: string;
  onClose: () => void;
}

export function RequestModal({ lawyer, userId, area = '', onClose }: RequestModalProps) {
  const router = useRouter();
  const [caseType, setCaseType] = useState(area);
  const [date, setDate] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    const { data, error } = await supabase
      .from('consultation_requests')
      .insert({
        client_id: userId,
        lawyer_id: lawyer.user_id,
        case_type: caseType || null,
        preferred_date: date || null,
        message: message.trim(),
      })
      .select('id')
      .single();
    if (error) {
      setError('Your request was not sent. Please try again.');
      setSending(false);
    } else {
      router.push(`/client/consultations?id=${data.id}`);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="request-title"
        onSubmit={send}
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-lg p-6 md:p-8 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4"
      >
        <h3 id="request-title" className="text-2xl font-bold text-black">Contact {lawyer.full_name}</h3>
        <p className="text-gray-600 text-sm">Your request is free to send. You can message each other here once it is accepted.</p>
        {lawyer.is_demo && (
          <p className="bg-yellow-50 border border-yellow-200 text-yellow-900 text-sm rounded-lg p-3">This is a demo profile, not a real lawyer.</p>
        )}
        <div>
          <label htmlFor="request-area" className="block text-sm font-medium text-gray-700 mb-2">Type of case</label>
          <select id="request-area" value={caseType} onChange={e => setCaseType(e.target.value)} className={INPUT}>
            <option value="">Not sure</option>
            {PRACTICE_AREAS.map(name => <option key={name}>{name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="request-date" className="block text-sm font-medium text-gray-700 mb-2">Preferred date (optional)</label>
          <input id="request-date" type="date" min={new Date().toLocaleDateString('en-CA')} value={date} onChange={e => setDate(e.target.value)} className={INPUT} />
        </div>
        <div>
          <label htmlFor="request-message" className="block text-sm font-medium text-gray-700 mb-2">What do you need help with?</label>
          <textarea id="request-message" required minLength={10} maxLength={5000} rows={4} value={message} onChange={e => setMessage(e.target.value)} placeholder="Briefly describe your situation" className={INPUT} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 py-2 border-2 border-black text-black rounded-lg hover:bg-gray-50">Cancel</button>
          <button disabled={sending} className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50">{sending ? 'Sending...' : 'Send request'}</button>
        </div>
      </form>
    </div>
  );
}
