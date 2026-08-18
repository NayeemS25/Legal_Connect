'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface Request {
  id: string;
  client_id: string;
  issue_description: string;
  preferred_date: string;
  status: string;
  created_at: string;
  client?: {
    full_name: string;
    email: string;
    phone: string;
  };
}

export default function ClientRequestsPage() {
  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) return;

      const { data, error } = await supabase
        .from('consultation_requests')
        .select(`
          *,
          client:profiles!consultation_requests_client_id_fkey(full_name, email, phone)
        `)
        .eq('lawyer_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) {
        console.log('Consultation requests not ready:', error.message);
        setRequests([]);
        return;
      }
      setRequests(data || []);
    } catch (error) {
      console.error('Error fetching requests:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (requestId: string, clientId: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Update request status
      const { error: updateError } = await supabase
        .from('consultation_requests')
        .update({ status: 'accepted' })
        .eq('id', requestId);

      if (updateError) throw updateError;

      // Create a new case
      const { error: caseError } = await supabase
        .from('cases')
        .insert({
          lawyer_id: user.id,
          client_id: clientId,
          case_title: 'New Case from Consultation',
          description: 'Case created from accepted consultation request',
          status: 'active',
          case_type: 'General',
        });

      if (caseError) throw caseError;

      alert('Request accepted and case created!');
      fetchRequests();
    } catch (error) {
      console.error('Error accepting request:', error);
      alert('Failed to accept request');
    }
  };

  const handleDecline = async (requestId: string) => {
    try {
      const { error } = await supabase
        .from('consultation_requests')
        .update({ status: 'declined' })
        .eq('id', requestId);

      if (error) throw error;

      alert('Request declined');
      fetchRequests();
    } catch (error) {
      console.error('Error declining request:', error);
      alert('Failed to decline request');
    }
  };

  return (
    <div className="min-h-screen bg-white p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-black mb-2">Client Requests</h1>
        <p className="text-gray-600">Manage consultation requests from clients</p>
      </div>

      {/* Requests List */}
      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="text-gray-500">Loading requests...</div>
        </div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-gray-400 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <h3 className="text-xl font-semibold text-gray-700 mb-2">No pending requests</h3>
          <p className="text-gray-500">You&apos;re all caught up!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {requests.map((request) => (
            <div
              key={request.id}
              className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-shadow"
            >
              {/* Client Info */}
              <div className="mb-4">
                <h3 className="text-lg font-semibold text-black mb-2">
                  {request.client?.full_name || 'Unknown Client'}
                </h3>
                <div className="space-y-1 text-sm">
                  <p className="text-gray-600">
                    <span className="font-medium text-black">Email:</span>{' '}
                    {request.client?.email || 'N/A'}
                  </p>
                  <p className="text-gray-600">
                    <span className="font-medium text-black">Phone:</span>{' '}
                    {request.client?.phone || 'N/A'}
                  </p>
                </div>
              </div>

              {/* Issue Description */}
              <div className="mb-4">
                <h4 className="font-semibold text-black mb-1">Issue Description</h4>
                <p className="text-gray-700 text-sm whitespace-pre-wrap">{request.message}</p>
              </div>

              {/* Preferred Date */}
              <div className="mb-4">
                <p className="text-sm text-gray-600">
                  <span className="font-medium text-black">Requested On:</span>{' '}
                  {new Date(request.created_at).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </p>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => handleAccept(request.id, request.client_id)}
                  className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors font-medium"
                >
                  Accept
                </button>
                <button
                  onClick={() => handleDecline(request.id)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium text-black"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
