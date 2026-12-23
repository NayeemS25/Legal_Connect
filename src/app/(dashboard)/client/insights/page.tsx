'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { supabase } from '@/lib/supabase';
import { postJson } from '@/lib/api';
import { errorMessage, formatDate } from '@/lib/utils';
import type { CaseInsight } from '@/types/database';

const PREDICTOR_ENABLED = process.env.NEXT_PUBLIC_ENABLE_PREDICTOR === 'true';

const downloadReport = (insight: CaseInsight) => {
  const text = [
    insight.case_title || 'Document analysis',
    `Analysed: ${formatDate(insight.created_at)}`,
    `\nSUMMARY\n${insight.analysis_summary ?? ''}`,
    `\nKEY FACTS FOUND\n${(insight.key_findings ?? []).map(f => `- ${f}`).join('\n') || 'None'}`,
    '\nGenerated automatically by Legal Connect. Not legal advice. Check the original document.',
  ].join('\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'legal-connect-report.txt';
  link.click();
  URL.revokeObjectURL(url);
};

// Case Outcome Prediction Types
interface PredictionResult {
  outcome: string;
  confidence: number;
  probabilities: {
    allowed: number;
    dismissed: number;
    partial: number;
  };
}

export default function InsightsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('');
  const [insights, setInsights] = useState<CaseInsight[]>([]);
  
  // Case Outcome Prediction State
  const [caseText, setCaseText] = useState('');
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [predictionError, setPredictionError] = useState<string | null>(null);
  const [showPredictionForm, setShowPredictionForm] = useState(true);
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        router.push('/login');
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profile) {
        setUserName(profile.full_name || user.email?.split('@')[0] || 'User');
      }

      // Fetch case insights with document details
      const { data: insightsData } = await supabase
        .from('case_insights')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (insightsData) {
        setInsights(insightsData);
      }

      setLoading(false);
    } catch (error) {
      console.error('Error fetching insights:', error);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Case Outcome Prediction Functions
  const handlePredictCase = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!caseText.trim()) {
      setPredictionError('Please enter case details');
      return;
    }

    setPredicting(true);
    setPredictionError(null);
    setPrediction(null);

    try {
      const data = await postJson<{ prediction: PredictionResult }>('/api/predict', { caseText });
      setPrediction(data.prediction);
    } catch (err) {
      setPredictionError(errorMessage(err, 'Prediction failed. Please try again.'));
    } finally {
      setPredicting(false);
    }
  };

  const handleExampleCase = (exampleText: string) => {
    setCaseText(exampleText);
    setShowPredictionForm(true);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role="client" />
        <div className="flex-1 min-w-0 md:ml-64 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
            <p className="text-gray-600">Loading insights...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role="client" />
      
      <div className="flex-1 min-w-0 md:ml-64">
        <DashboardHeader userName={userName} />
        
        <main className="p-4 md:p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-black mb-2">Document Insights</h1>
            <p className="text-gray-600">Key facts and summaries from your documents</p>
          </div>

          {/* Insights List */}
          <div className="space-y-6 mb-8">
            {insights.length === 0 && (
              <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">No insights yet</h3>
                <p className="text-gray-600">
                  <Link href="/client/upload" className="font-medium text-black hover:underline">Upload a document</Link> and choose &ldquo;Analyse document&rdquo;.
                </p>
              </div>
            )}
            {insights.map(insight => (
              <article key={insight.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-6 border-b border-gray-200 bg-gray-50 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-black mb-1 break-words">{insight.case_title || 'Document analysis'}</h2>
                    <p className="text-sm text-gray-600">Analysed {formatDate(insight.created_at)}</p>
                  </div>
                  <button onClick={() => downloadReport(insight)} className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm">
                    Download Report
                  </button>
                </div>
                <div className="p-6 space-y-6">
                  <div>
                    <h3 className="font-semibold text-black mb-2">Summary</h3>
                    <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{insight.analysis_summary}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-black mb-2">Key facts found</h3>
                    {insight.key_findings?.length ? (
                      <ul className="list-disc pl-5 space-y-2 text-gray-700">
                        {insight.key_findings.map((point, idx) => <li key={idx} className="break-words">{point}</li>)}
                      </ul>
                    ) : (
                      <p className="text-gray-500 text-sm">No dates, amounts, sections or courts were recognised.</p>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">Found automatically and may miss or misread things. Always check the original, especially deadlines.</p>
                </div>
              </article>
            ))}
          </div>

          {/* The predictor is a demo and stays hidden unless switched on. */}
          {PREDICTOR_ENABLED && (
            <>
          {/* AI Case Outcome Predictor Section */}
          <div className="mb-8 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200 overflow-hidden">
            <div 
              className="p-6 bg-white border-b border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors"
              onClick={() => setShowPredictionForm(!showPredictionForm)}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="bg-black text-white p-2 rounded-lg">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-black">Case Outcome Predictor (Experimental)</h2>
                    <p className="text-sm text-gray-600">A demo model trained on a very small dataset. Do not rely on it for decisions.</p>
                  </div>
                </div>
                <svg 
                  className={`w-6 h-6 text-gray-400 transition-transform ${showPredictionForm ? 'rotate-180' : ''}`} 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>

            {showPredictionForm && (
              <div className="p-6">
                {/* Example Cases */}
                <div className="mb-6">
                  <p className="text-sm font-semibold text-gray-700 mb-3">
                    Quick Examples:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleExampleCase('confession CCTV forensic evidence 302 IPC murder guilty eyewitness')}
                      className="px-4 py-2 text-sm bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition-colors font-medium"
                    >
                      🔴 Dismissed Case
                    </button>
                    <button
                      onClick={() => handleExampleCase('acquitted insufficient evidence false accusation wrongful detention lack of evidence')}
                      className="px-4 py-2 text-sm bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors font-medium"
                    >
                      🟢 Allowed Case
                    </button>
                    <button
                      onClick={() => handleExampleCase('compensation awarded alternative relief conditional approval remand')}
                      className="px-4 py-2 text-sm bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200 transition-colors font-medium"
                    >
                      🟡 Partial Case
                    </button>
                  </div>
                </div>

                {/* Prediction Form */}
                <form onSubmit={handlePredictCase} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Case Details
                    </label>
                    <textarea
                      value={caseText}
                      onChange={(e) => setCaseText(e.target.value)}
                      placeholder="Click a suggestion below or enter your own case details..."
                      rows={6}
                      maxLength={10000}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-transparent resize-none"
                    />
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-semibold text-gray-700">
                        💡 Click a suggestion to auto-fill:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setCaseText('confession CCTV forensic evidence 302 IPC murder guilty eyewitness testimony proven beyond doubt')}
                          className="px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors text-left"
                        >
                          confession CCTV forensic evidence 302 IPC murder guilty eyewitness testimony proven beyond doubt
                        </button>
                        
                        <button
                          type="button"
                          onClick={() => setCaseText('acquitted insufficient evidence false accusation wrongful detention lack of evidence unreliable witness')}
                          className="px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors text-left"
                        >
                          acquitted insufficient evidence false accusation wrongful detention lack of evidence unreliable witness
                        </button>
                        
                        <button
                          type="button"
                          onClick={() => setCaseText('partially modified sentence reduced mitigating first-time offender conviction upheld but 302 IPC')}
                          className="px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors text-left"
                        >
                          partially modified sentence reduced mitigating first-time offender conviction upheld but 302 IPC
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={predicting || !caseText.trim()}
                    className={`w-full py-3 px-6 rounded-lg font-semibold text-white transition-colors ${
                      predicting || !caseText.trim()
                        ? 'bg-gray-400 cursor-not-allowed'
                        : 'bg-black hover:bg-gray-800'
                    }`}
                  >
                    {predicting ? (
                      <span className="flex items-center justify-center">
                        <svg className="animate-spin h-5 w-5 mr-3" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Analyzing Case...
                      </span>
                    ) : (
                      '🔮 Predict Outcome'
                    )}
                  </button>
                </form>

                {/* Error Message */}
                {predictionError && (
                  <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                    <div className="flex items-start space-x-3">
                      <svg className="w-5 h-5 text-red-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <div>
                        <p className="text-red-800 font-semibold">Prediction Error</p>
                        <p className="text-red-600 text-sm">{predictionError}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Prediction Results - Black & White Theme */}
                {prediction && (
                  <div className="mt-6 space-y-6">
                    {/* Close Button */}
                    <div className="flex justify-end">
                      <button
                        onClick={() => {
                          setPrediction(null);
                          setCaseText('');
                        }}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>

                    {/* Main Prediction Card */}
                    <div className="bg-white rounded-lg border-2 border-gray-300 overflow-hidden">
                      <div className="p-6">
                        <h3 className="text-xl font-bold text-gray-900 mb-4">Prediction Result</h3>
                        
                        {/* Predicted Outcome Box */}
                        <div className="mb-6">
                          <p className="text-sm font-medium text-gray-700 mb-2">Predicted Outcome:</p>
                          <div className="bg-gray-100 rounded-lg border border-gray-300 p-4">
                            <p className="text-2xl font-bold text-gray-900 uppercase">
                              {prediction.outcome || 'N/A'}
                            </p>
                          </div>
                        </div>

                        {/* Confidence Score */}
                        <div className="mb-6">
                          <p className="text-sm font-medium text-gray-700 mb-2">Model Score (not a real-world probability):</p>
                          <div className="flex items-center">
                            <div className="flex-1 bg-gray-200 rounded-full h-8 mr-4">
                              <div
                                className="bg-gray-900 h-8 rounded-full transition-all"
                                style={{ width: `${(prediction.confidence || 0) * 100}%` }}
                              />
                            </div>
                            <span className="text-2xl font-bold text-gray-900 min-w-[80px]">
                              {((prediction.confidence || 0) * 100).toFixed(1)}%
                            </span>
                          </div>
                        </div>

                        {/* Probability Breakdown */}
                        <div>
                          <p className="text-sm font-medium text-gray-700 mb-3">
                            Probability Breakdown:
                          </p>
                          <div className="space-y-4">
                            {prediction.probabilities && Object.entries(prediction.probabilities).map(([outcome, prob]) => {
                              const percentage = ((prob as number) * 100).toFixed(1);
                              const isPredicted = outcome.toLowerCase() === prediction.outcome?.toLowerCase();
                              
                              return (
                                <div key={outcome} className={`rounded-lg border-2 p-4 ${isPredicted ? 'bg-gray-900 border-gray-900' : 'bg-white border-gray-300'}`}>
                                  <div className="flex items-center justify-between mb-2">
                                    <span className={`text-sm font-bold uppercase ${isPredicted ? 'text-white' : 'text-gray-900'}`}>
                                      {isPredicted && '⭐ '}{outcome} {isPredicted && '(PREDICTED)'}
                                    </span>
                                    <span className={`text-xl font-bold ${isPredicted ? 'text-white' : 'text-gray-900'}`}>
                                      {percentage}%
                                    </span>
                                  </div>
                                  <div className={`w-full rounded-full h-3 ${isPredicted ? 'bg-gray-700' : 'bg-gray-200'}`}>
                                    <div
                                      className={`h-3 rounded-full ${isPredicted ? 'bg-white' : 'bg-gray-900'}`}
                                      style={{ width: `${percentage}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Outcome Explanations - Right After Probability Breakdown */}
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                      <h3 className="text-sm font-bold text-gray-900 mb-3">📚 Understanding the Three Outcomes:</h3>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="bg-green-50 border-l-4 border-green-500 p-3 rounded">
                          <p className="text-sm font-bold text-green-900 mb-1">✅ ALLOWED</p>
                          <p className="text-xs text-green-800">
                            Your petition/appeal is <strong>accepted</strong>. Examples: Acquittal granted, 
                            bail approved, charges dropped, relief provided, wrongful conviction overturned.
                          </p>
                        </div>
                        <div className="bg-red-50 border-l-4 border-red-500 p-3 rounded">
                          <p className="text-sm font-bold text-red-900 mb-1">❌ DISMISSED</p>
                          <p className="text-xs text-red-800">
                            Your petition/appeal is <strong>rejected</strong>. Examples: Conviction upheld, 
                            bail denied, guilty verdict confirmed, petition dismissed, appeal rejected.
                          </p>
                        </div>
                        <div className="bg-yellow-50 border-l-4 border-yellow-500 p-3 rounded">
                          <p className="text-sm font-bold text-yellow-900 mb-1">⚡ PARTIAL</p>
                          <p className="text-xs text-yellow-800">
                            <strong>Mixed outcome</strong> - you get some relief. Examples: Sentence reduced, 
                            compensation awarded, conditional approval, lesser punishment, partial acceptance.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Disclaimer */}
                    <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
                      <p className="text-sm text-yellow-800">
                        <strong>⚠️ This is an experimental result, not legal advice, and it is often wrong.</strong> Consult a qualified lawyer for your specific case.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* How It Works - Collapsible Button at Bottom */}
          <div className="mt-8 bg-white rounded-lg border border-gray-300 overflow-hidden">
            <button
              onClick={() => setShowHowItWorks(!showHowItWorks)}
              className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
            >
              <span className="text-lg font-bold text-gray-900 flex items-center">
                <span className="mr-2">🤖</span> How the Case Outcome Predictor Works
              </span>
              <svg 
                className={`w-6 h-6 text-gray-600 transition-transform ${showHowItWorks ? 'rotate-180' : ''}`}
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showHowItWorks && (
              <div className="p-6 border-t border-gray-300">
                <div className="space-y-4 text-sm text-gray-700">
                  <div className="border-l-4 border-black pl-4">
                    <h3 className="font-bold text-gray-900 mb-2">What it is</h3>
                    <p className="leading-relaxed">
                      A small Random Forest text classifier. It looks at the words you enter and sorts them into
                      Allowed, Dismissed or Partial. It does not understand the law or search past judgments.
                    </p>
                  </div>

                  <div className="border-l-4 border-gray-600 pl-4">
                    <h3 className="font-bold text-gray-900 mb-2">What it was trained on</h3>
                    <p className="leading-relaxed">
                      A prototype dataset of about 130 examples. Only 40 came from real judgments; the rest are synthetic.
                    </p>
                  </div>

                  <div className="border-l-4 border-gray-400 pl-4">
                    <h3 className="font-bold text-gray-900 mb-2">How reliable it is</h3>
                    <p className="leading-relaxed">
                      It mostly recognises wording that appears once a case has already been decided, such as
                      &ldquo;acquitted&rdquo; or &ldquo;conviction upheld&rdquo;. In our check using only the facts of a
                      case, it did no better than guessing. Its score is not the chance of winning.
                    </p>
                  </div>

                  <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-4">
                    <p className="text-xs text-yellow-900">
                      <strong>⚠️ Not legal advice.</strong> Please speak to a qualified lawyer about your case.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
