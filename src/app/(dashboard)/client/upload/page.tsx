'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { supabase } from '@/lib/supabase';

export default function UploadDocumentPage() {
  const router = useRouter();
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [userName, setUserName] = useState('');
  const [userId, setUserId] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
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
  };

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
  };

  const handleFiles = async (files: FileList) => {
    if (!userId) return;

    const newFiles = Array.from(files).map(file => ({
      id: Date.now() + Math.random(),
      name: file.name,
      size: (file.size / 1024).toFixed(2) + ' KB',
      type: file.type,
      status: 'uploading',
      progress: 0,
      file: file,
    }));

    setUploadedFiles(prev => [...prev, ...newFiles]);

    // Upload files to Supabase
    for (const fileData of newFiles) {
      try {
        // Simulate upload progress
        const progressInterval = setInterval(() => {
          setUploadedFiles(prev =>
            prev.map(f =>
              f.id === fileData.id && f.progress < 90
                ? { ...f, progress: f.progress + 10 }
                : f
            )
          );
        }, 200);

        // Insert document metadata to database
        const { data: docData, error } = await supabase
          .from('documents')
          .insert({
            uploaded_by: userId,
            document_name: fileData.file.name,
            file_size: fileData.file.size,
            document_type: getDocumentType(fileData.file.name),
            file_url: 'dummy_url_for_now', // Actual upload to storage needed later
            analysis_status: 'pending',
          })
          .select()
          .single();

        clearInterval(progressInterval);

        if (error) throw error;

        setUploadedFiles(prev =>
          prev.map(f =>
            f.id === fileData.id 
              ? { ...f, status: 'uploaded', progress: 100, dbId: docData.id } 
              : f
          )
        );
      } catch (error) {
        console.error('Error uploading file:', error);
        setUploadedFiles(prev =>
          prev.map(f =>
            f.id === fileData.id ? { ...f, status: 'error', progress: 0 } : f
          )
        );
      }
    }
  };

  const getDocumentType = (fileName: string) => {
    const lowerName = fileName.toLowerCase();
    if (lowerName.includes('notice')) return 'legal_notice';
    if (lowerName.includes('judgment') || lowerName.includes('court')) return 'judgment';
    if (lowerName.includes('contract') || lowerName.includes('agreement')) return 'contract';
    if (lowerName.includes('property')) return 'evidence';
    return 'other';
  };

  const analyzeDocument = async (fileId: number, dbId: string) => {
    if (!dbId) return;
    
    setAnalyzing(true);
    setUploadedFiles(prev =>
      prev.map(f => (f.id === fileId ? { ...f, status: 'analyzing' } : f))
    );

    try {
      // Update document status to analyzing
      await supabase
        .from('documents')
        .update({ status: 'analyzing' })
        .eq('id', dbId);

      // Simulate analysis (in production, this would call your AI service)
      setTimeout(async () => {
        // Update to completed
        await supabase
          .from('documents')
          .update({ status: 'completed' })
          .eq('id', dbId);

        // Create a case insight (simulated)
        await supabase
          .from('case_insights')
          .insert({
            user_id: userId,
            document_id: dbId,
            prediction_summary: 'Analysis completed successfully',
            confidence_score: 85,
          });

        setUploadedFiles(prev =>
          prev.map(f => (f.id === fileId ? { ...f, status: 'analyzed' } : f))
        );
        setAnalyzing(false);
      }, 3000);
    } catch (error) {
      console.error('Error analyzing document:', error);
      setAnalyzing(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role="client" />
      
      <div className="flex-1 ml-64">
        <DashboardHeader userName={userName} />
        
        <main className="p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-black mb-2">Upload Documents</h1>
            <p className="text-gray-600">Upload legal notices, judgments, or related documents for AI-based analysis</p>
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

          {/* Uploaded Files */}
          {uploadedFiles.length > 0 && (
            <section>
              <h2 className="text-xl font-bold text-black mb-4">Uploaded Files</h2>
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
                        {file.status === 'uploaded' && (
                          <button
                            onClick={() => analyzeDocument(file.id, file.dbId)}
                            className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm"
                          >
                            Analyze Document
                          </button>
                        )}
                        {file.status === 'analyzing' && (
                          <span className="text-sm text-yellow-600 font-medium">Analyzing...</span>
                        )}
                        {file.status === 'analyzed' && (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800">
                            ✓ Analyzed
                          </span>
                        )}
                      </div>
                    </div>
                    {file.status === 'uploading' && (
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-black h-2 rounded-full transition-all duration-300"
                          style={{ width: `${file.progress}%` }}
                        />
                      </div>
                    )}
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
