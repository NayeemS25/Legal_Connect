'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { supabase } from '@/lib/supabase';
import { openFile, postJson } from '@/lib/api';
import { FILE_TYPES, MAX_FILE_SIZE, errorMessage, formatDate } from '@/lib/utils';
import type { Document, DocumentType } from '@/types/database';

interface UploadItem {
  id: string;
  name: string;
  size: string;
  status: 'uploading' | 'uploaded' | 'error';
  error?: string;
}

const getDocumentType = (fileName: string): DocumentType => {
  const lowerName = fileName.toLowerCase();
  if (lowerName.includes('notice')) return 'legal_notice';
  if (lowerName.includes('judgment') || lowerName.includes('court')) return 'judgment';
  if (lowerName.includes('contract') || lowerName.includes('agreement')) return 'contract';
  if (lowerName.includes('property')) return 'property';
  return 'other';
};

const uploadDocument = async (file: File, userId: string) => {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = FILE_TYPES[extension];
  if (!contentType) throw new Error('Unsupported format. Use PDF, DOCX, JPG or PNG.');
  if (file.size > MAX_FILE_SIZE) throw new Error('File is larger than 10MB.');

  const filePath = `${userId}/${crypto.randomUUID()}.${extension}`;
  const bucket = supabase.storage.from('documents');
  const { error: uploadError } = await bucket.upload(filePath, file, { contentType });
  if (uploadError) throw uploadError;

  const { error: insertError } = await supabase.from('documents').insert({
    uploaded_by: userId,
    document_name: file.name,
    document_type: getDocumentType(file.name),
    file_path: filePath,
    file_type: contentType,
    file_size: file.size,
  });
  if (insertError) {
    // Don't leave a file behind that no database row points to.
    await bucket.remove([filePath]);
    throw insertError;
  }
};

const STATUS: Record<Document['analysis_status'], { text: string; style: string }> = {
  pending: { text: 'Not analysed', style: 'bg-gray-100 text-gray-800' },
  processing: { text: 'Analysing', style: 'bg-yellow-100 text-yellow-800' },
  completed: { text: 'Analysed', style: 'bg-green-100 text-green-800' },
  failed: { text: 'Failed', style: 'bg-red-100 text-red-800' },
};

export default function UploadDocumentPage() {
  const router = useRouter();
  const [uploadedFiles, setUploadedFiles] = useState<UploadItem[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [userName, setUserName] = useState('');
  const [userId, setUserId] = useState('');
  const [documents, setDocuments] = useState<Document[]>([]);
  const [analysing, setAnalysing] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocuments = useCallback(async () => {
    const { data } = await supabase.from('documents').select('*').order('created_at', { ascending: false });
    if (data) setDocuments(data);
  }, []);

  const fetchUserData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      router.push('/login');
      return;
    }

    setUserId(user.id);

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profile) {
      setUserName(profile.full_name || user.email?.split('@')[0] || 'User');
    }
  }, [router]);

  useEffect(() => {
    fetchUserData();
    fetchDocuments();
  }, [fetchUserData, fetchDocuments]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFiles(e.target.files);
    }
    // Lets the same file be chosen again after an error.
    e.target.value = '';
  };

  const analyse = async (doc: Document) => {
    setAnalysing(doc.id);
    setActionError(null);
    try {
      await postJson('/api/analyze', { documentId: doc.id });
      router.push('/client/insights');
    } catch (error) {
      setActionError(errorMessage(error, 'The document could not be analysed.'));
      await fetchDocuments();
    } finally {
      setAnalysing(null);
    }
  };

  const deleteDocument = async (doc: Document) => {
    if (!confirm(`Delete "${doc.document_name}" and its analysis?`)) return;
    setActionError(null);
    const { error } = await supabase.from('documents').delete().eq('id', doc.id);
    if (error) {
      setActionError('The document was not deleted. Please try again.');
      return;
    }
    await supabase.storage.from('documents').remove([doc.file_path]);
    await fetchDocuments();
  };

  const handleFiles = async (files: FileList) => {
    if (!userId) return;

    const newFiles = Array.from(files).map(file => ({
      file,
      item: {
        id: crypto.randomUUID(),
        name: file.name,
        size: (file.size / 1024).toFixed(2) + ' KB',
        status: 'uploading',
      } as UploadItem,
    }));

    setUploadedFiles(prev => [...prev, ...newFiles.map(f => f.item)]);

    for (const { file, item } of newFiles) {
      let result: Partial<UploadItem>;
      try {
        await uploadDocument(file, userId);
        result = { status: 'uploaded' };
      } catch (error) {
        console.error('Error uploading file:', error);
        result = { status: 'error', error: errorMessage(error, 'Upload failed. Please try again.') };
      }
      setUploadedFiles(prev => prev.map(f => (f.id === item.id ? { ...f, ...result } : f)));
    }
    await fetchDocuments();
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role="client" />
      
      <div className="flex-1 min-w-0 md:ml-64">
        <DashboardHeader userName={userName} />
        
        <main className="p-4 md:p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-black mb-2">Upload Documents</h1>
            <p className="text-gray-600">Upload legal notices, judgments, or related documents then pull out the key facts</p>
          </div>

          {/* Upload Section */}
          <section className="mb-8">
            <div className="bg-white rounded-lg border border-gray-200 p-8">
              <div
                className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
                  dragActive
                    ? 'border-black bg-gray-50'
                    : 'border-gray-300 hover:border-gray-400'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <svg
                  className="mx-auto h-12 w-12 text-gray-400 mb-4"
                  stroke="currentColor"
                  fill="none"
                  viewBox="0 0 48 48"
                >
                  <path
                    d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p className="text-lg font-medium text-gray-900 mb-2">
                  Drop files here or click to browse
                </p>
                <p className="text-sm text-gray-500 mb-4">
                  Supported formats: PDF, DOCX, JPG, PNG (Max 10MB)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleChange}
                  accept=".pdf,.docx,.jpg,.jpeg,.png"
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-black text-white px-6 py-2 rounded-lg hover:bg-gray-800 transition-colors"
                >
                  Choose Files
                </button>
              </div>
            </div>
          </section>

          {actionError && (
            <p role="alert" className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</p>
          )}

          {/* Stored documents */}
          {documents.length > 0 && (
            <section className="mb-8">
              <h2 className="text-xl font-bold text-black mb-4">Your Documents</h2>
              <ul className="space-y-3">
                {documents.map(doc => {
                  const canAnalyse = /\.(pdf|docx)$/.test(doc.file_path);
                  return (
                    <li key={doc.id} className="bg-white rounded-lg border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 break-words">{doc.document_name}</p>
                        <p className="text-sm text-gray-500">
                          {formatDate(doc.created_at)}{' '}
                          <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-medium ${STATUS[doc.analysis_status].style}`}>{STATUS[doc.analysis_status].text}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-sm font-medium">
                        <button onClick={() => openFile('documents', doc.file_path).catch(e => setActionError(e.message))} className="text-black hover:underline">View</button>
                        <button onClick={() => deleteDocument(doc)} className="text-red-600 hover:underline">Delete</button>
                        {canAnalyse && (
                          <button
                            onClick={() => analyse(doc)}
                            disabled={analysing !== null}
                            className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50"
                          >
                            {analysing === doc.id ? 'Analysing...' : doc.analysis_status === 'completed' ? 'Analyse again' : 'Analyse document'}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs text-gray-500 mt-3">Analysis may send the document&apos;s text to our AI provider for a summary. Images are stored but can&apos;t be analysed.</p>
            </section>
          )}

          {/* Uploaded Files */}
          {uploadedFiles.length > 0 && (
            <section>
              <h2 className="text-xl font-bold text-black mb-4">Just uploaded</h2>
              <div className="space-y-4">
                {uploadedFiles.map(file => (
                  <div key={file.id} className="bg-white rounded-lg border border-gray-200 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-3 flex-1">
                        <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <div className="flex-1">
                          <p className="font-medium text-gray-900">{file.name}</p>
                          <p className="text-sm text-gray-500">{file.size}</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-3">
                        {file.status === 'uploading' && (
                          <span className="text-sm text-gray-600 font-medium">Uploading...</span>
                        )}
                        {file.status === 'uploaded' && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800">
                            ✓ Uploaded
                          </span>
                        )}
                        {file.status === 'error' && (
                          <span role="alert" className="text-sm text-red-600 font-medium">{file.error}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
