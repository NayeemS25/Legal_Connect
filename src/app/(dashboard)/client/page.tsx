'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { openFile } from '@/lib/api';
import { COMMON_NEEDS } from '@/lib/lawyers';
import { supabase } from '@/lib/supabase';
import type { CaseInsight, ConsultationRequest, Document } from '@/types/database';

interface Activity {
  id: string;
  action: string;
  time: string;
  type: string;
}

const getRelativeTime = (timestamp: string) => {
  const date = new Date(timestamp);
  const now = new Date();
  const diffInMs = now.getTime() - date.getTime();
  const diffInMins = Math.floor(diffInMs / 60000);
  const diffInHours = Math.floor(diffInMs / 3600000);
  const diffInDays = Math.floor(diffInMs / 86400000);

  if (diffInMins < 60) return `${diffInMins} min${diffInMins !== 1 ? 's' : ''} ago`;
  if (diffInHours < 24) return `${diffInHours} hour${diffInHours !== 1 ? 's' : ''} ago`;
  return `${diffInDays} day${diffInDays !== 1 ? 's' : ''} ago`;
};

export default function ClientDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('');
  const [documents, setDocuments] = useState<Document[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRequest[]>([]);
  const [insights, setInsights] = useState<CaseInsight[]>([]);
  const [recentActivities, setRecentActivities] = useState<Activity[]>([]);

  const stats = [
    { label: 'Documents', value: documents.length.toString(), icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { label: 'Consultations', value: consultations.length.toString(), icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z' },
    { label: 'Insights', value: insights.length.toString(), icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  ];

  const fetchUserData = useCallback(async () => {
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        router.push('/login');
        return;
      }

      // Get user profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profile) {
        setUserName(profile.full_name || user.email?.split('@')[0] || 'User');
      }

      // Fetch documents
      const { data: docsData } = await supabase
        .from('documents')
        .select('*')
        .eq('uploaded_by', user.id)
        .order('created_at', { ascending: false });

      if (docsData) {
        setDocuments(docsData);
      }

      // Fetch consultations
      const { data: consultData } = await supabase
        .from('consultation_requests')
        .select('*')
        .eq('client_id', user.id)
        .order('created_at', { ascending: false });

      if (consultData) {
        setConsultations(consultData);
      }

      // Fetch case insights
      const { data: insightsData } = await supabase
        .from('case_insights')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (insightsData) {
        setInsights(insightsData);
      }

      // Build recent activities from all data
      const activities: Activity[] = [];
      
      if (docsData && docsData.length > 0) {
        activities.push({
          id: 'doc-' + docsData[0].id,
          action: 'Document uploaded',
          time: getRelativeTime(docsData[0].created_at),
          type: 'upload'
        });
      }

      if (consultData && consultData.length > 0) {
        const accepted = consultData.find(c => c.status === 'accepted');
        if (accepted) {
          activities.push({
            id: 'consult-' + accepted.id,
            action: 'Consultation booked',
            time: getRelativeTime(accepted.updated_at),
            type: 'consultation'
          });
        }
      }

      if (insightsData && insightsData.length > 0) {
        activities.push({
          id: 'insight-' + insightsData[0].id,
          action: 'Analysis completed',
          time: getRelativeTime(insightsData[0].created_at),
          type: 'analysis'
        });
      }

      setRecentActivities(activities.slice(0, 5));
      setLoading(false);
    } catch (error) {
      console.error('Error fetching user data:', error);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { text: string; class: string }> = {
      'pending': { text: 'Uploaded', class: 'bg-gray-100 text-gray-800' },
      'completed': { text: 'Analyzed', class: 'bg-green-100 text-green-800' },
      'processing': { text: 'Processing', class: 'bg-yellow-100 text-yellow-800' },
      'failed': { text: 'Failed', class: 'bg-red-100 text-red-800' },
    };
    return badges[status] || badges.pending;
  };

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role="client" />
        <div className="flex-1 min-w-0 md:ml-64 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
            <p className="text-gray-600">Loading...</p>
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
          {/* Lawyer search */}
          <section className="bg-black text-white rounded-lg p-6 mb-8">
            <h1 className="text-2xl font-bold mb-1">What do you need a lawyer for?</h1>
            <p className="text-gray-300 mb-4">Describe your problem and compare lawyers who have handled similar cases.</p>
            <form action="/client/lawyers" role="search" className="flex flex-col sm:flex-row gap-3 mb-4">
              <input name="q" type="search" required maxLength={300} aria-label="Describe your problem" placeholder="For example: divorce lawyer in Mumbai" className="flex-1 min-w-0 px-4 py-3 rounded-lg bg-white text-black focus:outline-none focus:ring-2 focus:ring-gray-400" />
              <button className="bg-white text-black font-semibold px-8 py-3 rounded-lg hover:bg-gray-200">Find a lawyer</button>
            </form>
            <div className="flex flex-wrap gap-2">
              {COMMON_NEEDS.slice(0, 6).map(need => (
                <Link key={need} href={`/client/lawyers?q=${encodeURIComponent(need)}`} className="px-3 py-1.5 rounded-full border border-gray-600 text-sm hover:border-white">{need}</Link>
              ))}
            </div>
          </section>

          {/* Welcome Panel */}
          <section className="mb-8">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="flex items-start justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-black mb-2">Welcome back, {userName}!</h2>
                  <p className="text-gray-600">Here&apos;s what&apos;s happening with your legal matters today.</p>
                </div>
                <div className="w-16 h-16 shrink-0 bg-black text-white rounded-full flex items-center justify-center text-2xl font-bold">
                  {userName.split(' ').map(n => n[0]).join('')}
                </div>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {stats.map((stat, idx) => (
                  <div key={idx} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-600 text-sm">{stat.label}</p>
                        <p className="text-3xl font-bold text-black mt-1">{stat.value}</p>
                      </div>
                      <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={stat.icon} />
                      </svg>
                    </div>
                  </div>
                ))}
              </div>

              {/* Recent Activity */}
              <div>
                <h3 className="font-semibold text-black mb-3">Recent Activity</h3>
                <div className="space-y-2">
                  {recentActivities.length > 0 ? (
                    recentActivities.map(activity => (
                      <div key={activity.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                        <div className="flex items-center space-x-3">
                          <div className={`w-2 h-2 rounded-full ${
                            activity.type === 'upload' ? 'bg-blue-500' :
                            activity.type === 'consultation' ? 'bg-green-500' : 'bg-purple-500'
                          }`} />
                          <span className="text-gray-900">{activity.action}</span>
                        </div>
                        <span className="text-sm text-gray-500">{activity.time}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-gray-500 text-sm py-4 text-center">No recent activity</p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Quick Actions */}
          <section className="mb-8">
            <h2 className="text-xl font-bold text-black mb-4">Quick Actions</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link href="/client/upload" className="bg-black text-white p-6 rounded-lg hover:bg-gray-800 transition-colors text-left block">
                <svg className="w-8 h-8 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <h3 className="font-semibold text-lg mb-1">Upload Document</h3>
                <p className="text-gray-300 text-sm">Store legal papers and pull out the key facts</p>
              </Link>

              <Link href="/client/lawyers" className="bg-white border-2 border-black text-black p-6 rounded-lg hover:bg-gray-50 transition-colors text-left block">
                <svg className="w-8 h-8 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <h3 className="font-semibold text-lg mb-1">Find a Lawyer</h3>
                <p className="text-gray-600 text-sm">Search and connect with verified lawyers</p>
              </Link>

              <Link href="/client/insights" className="bg-white border-2 border-black text-black p-6 rounded-lg hover:bg-gray-50 transition-colors text-left block">
                <svg className="w-8 h-8 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                <h3 className="font-semibold text-lg mb-1">View Insights</h3>
                <p className="text-gray-600 text-sm">See the key facts found in your documents</p>
              </Link>
            </div>
          </section>

          {/* Recent Documents */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-black">Recent Documents</h2>
              <a href="/client/upload" className="text-black hover:underline text-sm font-medium">View All →</a>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Document Name</th>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Type</th>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Upload Date</th>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Status</th>
                    <th className="text-left py-3 px-6 text-sm font-semibold text-gray-700">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {documents.length > 0 ? (
                    documents.slice(0, 3).map(doc => {
                      const status = getStatusBadge(doc.analysis_status);
                      return (
                        <tr key={doc.id} className="hover:bg-gray-50">
                          <td className="py-4 px-6 text-gray-900">{doc.document_name}</td>
                          <td className="py-4 px-6 text-gray-600 capitalize">{doc.document_type.replace('_', ' ')}</td>
                          <td className="py-4 px-6 text-gray-600">{new Date(doc.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                          <td className="py-4 px-6">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${status.class}`}>
                              {status.text}
                            </span>
                          </td>
                          <td className="py-4 px-6">
                            <button
                              onClick={() => openFile('documents', doc.file_path).catch(e => alert(e.message))}
                              className="text-black hover:underline text-sm font-medium"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-500">
                        No documents uploaded yet. <a href="/client/upload" className="text-black hover:underline">Upload your first document</a>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
