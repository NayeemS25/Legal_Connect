'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardShell, EmptyState, ErrorNote, Spinner, useCurrentUser } from '@/components/dashboard/DashboardShell';
import { openFile } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { FILE_TYPES, MAX_FILE_SIZE, errorMessage, formatDate } from '@/lib/utils';
import type { ResearchDocument } from '@/types/database';

const TYPES = ['Judgment', 'Statute', 'Article', 'Report', 'Other'];
const EMPTY = { title: '', type: TYPES[0], category: '', tags: '', summary: '' };
const INPUT = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black bg-white';

export default function LibraryPage() {
  const user = useCurrentUser();
  const [docs, setDocs] = useState<ResearchDocument[] | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('research_documents')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) setError('Could not load the library. Please refresh the page.');
    setDocs(data ?? []);
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!user || !file) return;
    setError(null);

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (extension !== 'pdf' && extension !== 'docx') return setError('Please choose a PDF or DOCX file.');
    if (file.size > MAX_FILE_SIZE) return setError('Please choose a file smaller than 10MB.');

    setSaving(true);
    const bucket = supabase.storage.from('research');
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    try {
      const { error: uploadError } = await bucket.upload(path, file, { contentType: FILE_TYPES[extension] });
      if (uploadError) throw uploadError;
      const { error: insertError } = await supabase.from('research_documents').insert({
        uploaded_by: user.id,
        title: form.title.trim(),
        document_type: form.type,
        category: form.category.trim() || null,
        tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
        summary: form.summary.trim() || null,
        file_path: path,
      });
      if (insertError) {
        await bucket.remove([path]);
        throw insertError;
      }
      setForm(EMPTY);
      setAdding(false);
      await load();
    } catch (cause) {
      setError(errorMessage(cause, 'The document was not added. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (doc: ResearchDocument) => {
    if (!confirm(`Delete "${doc.title}" from the library?`)) return;
    setError(null);
    const { error } = await supabase.from('research_documents').delete().eq('id', doc.id);
    if (error) return setError('The document was not deleted. Please try again.');
    await supabase.storage.from('research').remove([doc.file_path]);
    await load();
  };

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = docs?.filter(doc => {
    const text = [doc.title, doc.category, doc.summary, ...(doc.tags ?? [])].join(' ').toLowerCase();
    return (!type || doc.document_type === type) && words.every(word => text.includes(word));
  }) ?? [];

  return (
    <DashboardShell role="researcher" user={user} title="Document Library" subtitle="Shared with all researchers on Legal Connect">
      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <input aria-label="Search the library" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search title, topic, tags or summary" className={INPUT} />
        <select aria-label="Document type" value={type} onChange={e => setType(e.target.value)} className={`${INPUT} md:w-48`}>
          <option value="">All types</option>
          {TYPES.map(t => <option key={t}>{t}</option>)}
        </select>
        <button onClick={() => setAdding(!adding)} className="shrink-0 bg-black text-white px-6 py-2 rounded-lg hover:bg-gray-800">
          {adding ? 'Cancel' : 'Add document'}
        </button>
      </div>

      {error && <div className="mb-6"><ErrorNote>{error}</ErrorNote></div>}

      {adding && (
        <form onSubmit={add} className="bg-white border border-gray-200 rounded-lg p-6 mb-6 grid md:grid-cols-2 gap-4">
          <label className="text-sm font-medium text-gray-700">Title<input required maxLength={300} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className={`${INPUT} mt-2`} /></label>
          <label className="text-sm font-medium text-gray-700">Type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className={`${INPUT} mt-2`}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
          <label className="text-sm font-medium text-gray-700">Topic<input maxLength={100} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className={`${INPUT} mt-2`} /></label>
          <label className="text-sm font-medium text-gray-700">Tags, separated by commas<input maxLength={300} value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })} className={`${INPUT} mt-2`} /></label>
          <label className="text-sm font-medium text-gray-700 md:col-span-2">Summary<textarea rows={3} maxLength={5000} value={form.summary} onChange={e => setForm({ ...form, summary: e.target.value })} className={`${INPUT} mt-2`} /></label>
          <label className="text-sm font-medium text-gray-700 md:col-span-2">File (PDF or DOCX, up to 10MB)<input ref={fileRef} required type="file" accept=".pdf,.docx" className="block mt-2 text-black" /></label>
          <p className="text-xs text-gray-500 md:col-span-2">Every researcher can read this file. Don&apos;t upload confidential client papers.</p>
          <button disabled={saving} className="md:col-span-2 bg-black text-white py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50">{saving ? 'Adding...' : 'Add to library'}</button>
        </form>
      )}

      {!docs && <Spinner />}
      {docs && visible.length === 0 && <EmptyState title="No documents found">{docs.length ? 'Try a different search.' : 'Add the first document to start the library.'}</EmptyState>}
      <ul className="space-y-4">
        {visible.map(doc => (
          <li key={doc.id} className="bg-white border border-gray-200 rounded-lg p-5">
            <div className="flex justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-semibold text-lg text-black break-words">{doc.title}</h2>
                <p className="text-sm text-gray-600">{[doc.document_type, doc.category, formatDate(doc.created_at)].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="flex gap-4 shrink-0 text-sm font-medium">
                <button onClick={() => openFile('research', doc.file_path).catch(e => setError(e.message))} className="text-black hover:underline">Open</button>
                {doc.uploaded_by === user?.id && <button onClick={() => remove(doc)} className="text-red-600 hover:underline">Delete</button>}
              </div>
            </div>
            {doc.summary && <p className="text-gray-700 mt-3 whitespace-pre-wrap">{doc.summary}</p>}
            {doc.tags && doc.tags.length > 0 && <p className="text-sm text-gray-500 mt-2">{doc.tags.map(t => `#${t}`).join(' ')}</p>}
          </li>
        ))}
      </ul>
    </DashboardShell>
  );
}
