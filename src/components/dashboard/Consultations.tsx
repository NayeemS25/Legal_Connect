'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { errorMessage, formatDate, formatDateTime } from '@/lib/utils';
import type { ConsultationDetails, ConsultationStatus, Message } from '@/types/database';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from './DashboardShell';

type Viewer = 'client' | 'lawyer';

const TABS: { key: 'all' | ConsultationStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'completed', label: 'Completed' },
  { key: 'rejected', label: 'Rejected' },
];

const BADGES: Record<ConsultationStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  accepted: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  completed: 'bg-gray-100 text-gray-800',
};

export function StatusBadge({ status }: { status: ConsultationStatus }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${BADGES[status]}`}>
      {status}
    </span>
  );
}

const otherName = (consultation: ConsultationDetails, viewer: Viewer) =>
  viewer === 'client' ? consultation.lawyer_name : consultation.client_name;

export function Consultations({ viewer }: { viewer: Viewer }) {
  const user = useCurrentUser();
  const router = useRouter();
  const selectedId = useSearchParams().get('id');
  const [items, setItems] = useState<ConsultationDetails[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'all' | ConsultationStatus>('all');
  const basePath = viewer === 'client' ? '/client/consultations' : '/lawyer/cases';

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('consultation_details')
      .select('*')
      .eq(viewer === 'client' ? 'client_id' : 'lawyer_id', user.id)
      .order('created_at', { ascending: false });
    if (error) setError('Could not load your consultations. Please refresh the page.');
    else setItems(data);
  }, [user, viewer]);

  useEffect(() => {
    load();
  }, [load, selectedId]);

  const open = (id: string | null) => router.push(id ? `${basePath}?id=${id}` : basePath, { scroll: false });
  const visible = items?.filter(item => tab === 'all' || item.status === tab) ?? [];
  const selected = items?.find(item => item.id === selectedId);

  return (
    <DashboardShell
      role={viewer}
      user={user}
      title={viewer === 'client' ? 'Consultation Requests' : 'My Cases'}
      subtitle={viewer === 'client' ? 'Follow your requests and message your lawyers' : 'Answer client requests and message your clients'}
    >
      <nav className="flex space-x-6 overflow-x-auto border-b border-gray-200 mb-6">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
              tab === key ? 'border-black text-black' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && <ErrorNote>{error}</ErrorNote>}
      {!items && !error && <Spinner />}
      {items && visible.length === 0 && (
        <EmptyState title="Nothing here yet">
          {viewer === 'client' ? (
            <Link href="/client/lawyers" className="text-black font-medium hover:underline">Find a lawyer</Link>
          ) : (
            'Client requests will appear here. You must be verified before clients can find you.'
          )}
        </EmptyState>
      )}

      {visible.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {[viewer === 'client' ? 'Lawyer' : 'Client', 'Case Type', 'Requested', 'Preferred Date', 'Status', ''].map((heading, i) => (
                  <th key={i} className="text-left py-3 px-6 text-sm font-semibold text-gray-700">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map(item => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="py-4 px-6 font-medium text-gray-900">{otherName(item, viewer)}</td>
                  <td className="py-4 px-6 text-gray-600">{item.case_type || 'Not specified'}</td>
                  <td className="py-4 px-6 text-gray-600">{formatDate(item.created_at)}</td>
                  <td className="py-4 px-6 text-gray-600">{item.preferred_date ? formatDate(item.preferred_date) : 'Any'}</td>
                  <td className="py-4 px-6"><StatusBadge status={item.status} /></td>
                  <td className="py-4 px-6">
                    <button onClick={() => open(item.id)} className="text-black hover:underline text-sm font-medium">
                      {item.status === 'accepted' ? 'Open & message' : 'View details'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {user && selected && (
        <ConsultationModal
          key={selected.id}
          consultation={selected}
          viewer={viewer}
          userId={user.id}
          onChange={load}
          onClose={() => open(null)}
        />
      )}
    </DashboardShell>
  );
}

interface ModalProps {
  consultation: ConsultationDetails;
  viewer: Viewer;
  userId: string;
  onChange: () => Promise<void>;
  onClose: () => void;
}

function ConsultationModal({ consultation, viewer, userId, onChange, onClose }: ModalProps) {
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setStatus = async (status: ConsultationStatus) => {
    setBusy(true);
    setError(null);
    const { error } = await supabase
      .from('consultation_requests')
      .update({ status, ...(response.trim() && { lawyer_response: response.trim() }) })
      .eq('id', consultation.id)
      .select('id')
      .single();
    if (error) setError(errorMessage(error, 'Could not update the request.'));
    else await onChange();
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consultation-title"
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-lg p-6 md:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-5"
      >
        <div className="flex items-start justify-between">
          <div>
            <h3 id="consultation-title" className="text-2xl font-bold text-black">{otherName(consultation, viewer)}</h3>
            <p className="text-gray-600">{consultation.case_type || 'Consultation'} · requested {formatDate(consultation.created_at)}</p>
            {viewer === 'client' && <Link href={`/client/lawyers/${consultation.lawyer_id}`} className="text-sm font-medium text-black underline">View lawyer profile</Link>}
          </div>
          <button onClick={onClose} aria-label="Close" className="text-gray-500 hover:text-gray-700 text-2xl leading-none px-2">×</button>
        </div>

        <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <span><StatusBadge status={consultation.status} /></span>
          {consultation.preferred_date && <span className="text-gray-700">Preferred date: <strong>{formatDate(consultation.preferred_date)}</strong></span>}
        </div>

        {consultation.message && <Quote title={viewer === 'client' ? 'Your request' : 'Client’s request'} text={consultation.message} />}
        {consultation.lawyer_response && <Quote title={viewer === 'client' ? 'Lawyer’s response' : 'Your response'} text={consultation.lawyer_response} />}
        {error && <ErrorNote>{error}</ErrorNote>}

        {viewer === 'lawyer' && consultation.status === 'pending' && (
          <div className="space-y-3">
            <label htmlFor="response" className="block text-sm font-medium text-gray-700">Response to the client (optional)</label>
            <textarea
              id="response"
              rows={3}
              maxLength={5000}
              value={response}
              onChange={e => setResponse(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
            />
            <div className="flex gap-3">
              <button disabled={busy} onClick={() => setStatus('rejected')} className="flex-1 py-2 border-2 border-black text-black rounded-lg hover:bg-gray-50 disabled:opacity-50">Decline request</button>
              <button disabled={busy} onClick={() => setStatus('accepted')} className="flex-1 py-2 bg-black text-white rounded-lg hover:bg-gray-800 disabled:opacity-50">Accept request</button>
            </div>
          </div>
        )}

        {(consultation.status === 'accepted' || consultation.status === 'completed') && (
          <MessageThread consultation={consultation} viewer={viewer} userId={userId} />
        )}

        {viewer === 'lawyer' && consultation.status === 'accepted' && (
          <button
            disabled={busy}
            onClick={() => confirm('Mark this consultation as completed? Messaging will close.') && setStatus('completed')}
            className="w-full py-2 border-2 border-black text-black rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            Mark as completed
          </button>
        )}

        {viewer === 'client' && consultation.status === 'completed' && <RatingForm consultation={consultation} />}
      </div>
    </div>
  );
}

function Quote({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h4 className="font-semibold text-black mb-2">{title}</h4>
      <p className="bg-gray-50 rounded-lg p-4 border border-gray-200 text-gray-900 whitespace-pre-wrap break-words">{text}</p>
    </div>
  );
}

function MessageThread({ consultation, viewer, userId }: Omit<ModalProps, 'onChange' | 'onClose'>) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isOpen = consultation.status === 'accepted';

  const loading = useRef(false);
  const loadAgain = useRef(false);
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    // A message that arrives during a load is picked up by one more load.
    loadAgain.current = true;
    if (loading.current) return;
    loading.current = true;
    try {
      while (loadAgain.current) {
        loadAgain.current = false;
        lastLoad.current = Date.now();
        const { data } = await supabase
          .from('messages')
          .select('*')
          .eq('consultation_id', consultation.id)
          .order('created_at', { ascending: false })
          .limit(200);
        if (!data) continue;
        setMessages(data.reverse());
        const unread = data.filter(m => m.receiver_id === userId && !m.read).map(m => m.id);
        if (unread.length) await supabase.from('messages').update({ read: true }).in('id', unread);
      }
    } finally {
      loading.current = false;
    }
  }, [consultation.id, userId]);

  useEffect(() => {
    load();
    if (!isOpen) return;

    // Supabase Realtime (a WebSocket) says when a new message arrives.
    let live = false;
    const channel = supabase
      .channel(`messages:${consultation.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `consultation_id=eq.${consultation.id}` }, () => load())
      .on('system', {}, payload => {
        if (payload.extension !== 'postgres_changes') return;
        live = payload.status === 'ok';
        if (live) load(); // catches anything sent while disconnected
      })
      .subscribe(status => {
        if (status !== 'SUBSCRIBED') live = false;
      });

    // Backup: check every 5 seconds without Realtime, every 30 with it.
    const timer = setInterval(() => {
      if (!document.hidden && Date.now() - lastLoad.current >= (live ? 30_000 : 4_000)) load();
    }, 5_000);

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [load, isOpen, consultation.id]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    const { error } = await supabase.from('messages').insert({
      consultation_id: consultation.id,
      sender_id: userId,
      receiver_id: viewer === 'client' ? consultation.lawyer_id : consultation.client_id,
      message: text,
    });
    if (error) setError('Your message was not sent. Please try again.');
    else {
      setDraft('');
      await load();
    }
    setSending(false);
  };

  return (
    <div>
      <h4 className="font-semibold text-black mb-2">Messages</h4>
      <div ref={listRef} className="h-64 overflow-y-auto bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-3">
        {messages.length === 0 && <p className="text-sm text-gray-500 text-center py-8">No messages yet</p>}
        {messages.map(message => {
          const mine = message.sender_id === userId;
          return (
            <div key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-lg px-3 py-2 ${mine ? 'bg-black text-white' : 'bg-white border border-gray-200 text-black'}`}>
                <p className="text-sm whitespace-pre-wrap break-words">{message.message}</p>
                <p className={`text-xs mt-1 ${mine ? 'text-gray-300' : 'text-gray-500'}`}>{formatDateTime(message.created_at)}</p>
              </div>
            </div>
          );
        })}
      </div>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      {isOpen && (
        <form onSubmit={send} className="flex gap-2 mt-3">
          <input
            aria-label="Message"
            value={draft}
            maxLength={5000}
            onChange={e => setDraft(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
          />
          <button disabled={sending || !draft.trim()} className="bg-black text-white px-5 rounded-lg hover:bg-gray-800 disabled:opacity-50">
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      )}
    </div>
  );
}

function RatingForm({ consultation }: { consultation: ConsultationDetails }) {
  const [state, setState] = useState<'loading' | 'open' | 'done'>('loading');
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('ratings').select('rating, review').eq('consultation_id', consultation.id).maybeSingle().then(({ data }) => {
      if (data) {
        setRating(data.rating);
        setReview(data.review ?? '');
      }
      setState(data ? 'done' : 'open');
    });
  }, [consultation.id]);

  const submit = async () => {
    setError(null);
    const { error } = await supabase.from('ratings').insert({
      consultation_id: consultation.id,
      lawyer_id: consultation.lawyer_id,
      client_id: consultation.client_id,
      rating,
      review: review.trim() || null,
    });
    if (error) setError('Your rating was not saved. Please try again.');
    else setState('done');
  };

  if (state === 'loading') return null;
  const done = state === 'done';

  return (
    <div className="border-t border-gray-200 pt-5">
      <h4 className="font-semibold text-black mb-2">{done ? 'Your rating' : `Rate ${consultation.lawyer_name}`}</h4>
      <div className="flex gap-1 mb-3">
        {[1, 2, 3, 4, 5].map(star => (
          <button
            key={star}
            type="button"
            disabled={done}
            aria-label={`${star} out of 5`}
            aria-pressed={rating === star}
            onClick={() => setRating(star)}
            className={`text-3xl leading-none ${star <= rating ? 'text-yellow-500' : 'text-gray-300'}`}
          >
            ★
          </button>
        ))}
      </div>
      {done ? (
        review && <p className="text-gray-700 whitespace-pre-wrap">{review}</p>
      ) : (
        <>
          <textarea
            aria-label="Review"
            rows={2}
            maxLength={2000}
            value={review}
            onChange={e => setReview(e.target.value)}
            placeholder="What went well? (optional)"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black mb-3"
          />
          <p className="text-xs text-gray-500 mb-3">Your rating and review appear on the lawyer&apos;s profile without your name. Leave out private details.</p>
          {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
          <button onClick={submit} disabled={!rating} className="w-full bg-black text-white py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50">
            Submit rating
          </button>
        </>
      )}
    </div>
  );
}
