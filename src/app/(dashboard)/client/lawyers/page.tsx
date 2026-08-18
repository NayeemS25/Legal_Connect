'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { supabase } from '@/lib/supabase';

export default function FindLawyerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('');
  const [userId, setUserId] = useState('');
  const [lawyers, setLawyers] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    caseType: '',
    location: '',
    minRating: 0,
    searchQuery: '',
  });

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [selectedLawyer, setSelectedLawyer] = useState<any>(null);
  const [requestData, setRequestData] = useState({
    caseType: '',
    preferredDate: '',
    message: '',
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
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

      // Fetch lawyer profiles
      const { data: lawyersData } = await supabase
        .from('lawyer_profiles')
        .select(`
          *,
          profiles (
            id,
            full_name,
            email
          )
        `)
        .eq('verification_status', 'verified');

      if (lawyersData) {
        setLawyers(lawyersData);
      }

      setLoading(false);
    } catch (error) {
      console.error('Error fetching lawyers:', error);
      setLoading(false);
    }
  };

  const filteredLawyers = lawyers.filter(lawyer => {
    const name = lawyer.profiles?.full_name?.toLowerCase() || '';
    const query = filters.searchQuery.toLowerCase();
    
    const matchesName = name.includes(query);
    const matchesType = !filters.caseType || lawyer.specialization?.includes(filters.caseType);
    const matchesLocation = !filters.location || lawyer.location?.toLowerCase().includes(filters.location);
    const matchesRating = !filters.minRating || (lawyer.average_rating || 0) >= filters.minRating;

    return matchesName && matchesType && matchesLocation && matchesRating;
  });

  const openRequestModal = (lawyer: any) => {
    setSelectedLawyer(lawyer);
    setShowRequestModal(true);
  };

  const handleSendRequest = async () => {
    if (!userId || !selectedLawyer) return;

    try {
      const { error } = await supabase
        .from('consultation_requests')
        .insert({
          client_id: userId,
          lawyer_id: selectedLawyer.lawyer_id,
          message: `Case Type: ${requestData.caseType}\nPreferred Date: ${requestData.preferredDate}\nMessage: ${requestData.message}`,
          status: 'pending',
        });

      if (error) throw error;

      alert('Consultation request sent successfully!');
      setShowRequestModal(false);
      setRequestData({ caseType: '', preferredDate: '', message: '' });
    } catch (error) {
      console.error('Error sending request:', error);
      alert('Failed to send request. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role="client" />
        <div className="flex-1 ml-64 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
            <p className="text-gray-600">Loading lawyers...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role="client" />
      
      <div className="flex-1 ml-64">
        <DashboardHeader userName={userName} />
        
        <main className="p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-black mb-2">Find a Lawyer</h1>
            <p className="text-gray-600">Discover and connect with verified lawyers across India</p>
          </div>

          {/* Filters */}
          <section className="mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">Search by Name</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="E.g. Ahamed..."
                    value={filters.searchQuery}
                    onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                  />
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <svg className="h-5 w-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Case Type</label>
                  <select
                    value={filters.caseType}
                    onChange={(e) => setFilters({ ...filters, caseType: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                  >
                    <option value="">All Types</option>
                    <option value="property">Property Law</option>
                    <option value="employment">Employment Law</option>
                    <option value="criminal">Criminal Law</option>
                    <option value="family">Family Law</option>
                    <option value="civil">Civil Law</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
                  <select
                    value={filters.location}
                    onChange={(e) => setFilters({ ...filters, location: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                  >
                    <option value="">All Locations</option>
                    <option value="mumbai">Mumbai</option>
                    <option value="delhi">Delhi</option>
                    <option value="bangalore">Bangalore</option>
                    <option value="ahmedabad">Ahmedabad</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Minimum Rating</label>
                  <select
                    value={filters.minRating}
                    onChange={(e) => setFilters({ ...filters, minRating: Number(e.target.value) })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                  >
                    <option value="0">Any Rating</option>
                    <option value="4">4+ Stars</option>
                    <option value="4.5">4.5+ Stars</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button className="w-full bg-black text-white px-6 py-2 rounded-lg hover:bg-gray-800 transition-colors">
                    Apply Filters
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Lawyers List */}
          <section>
            {filteredLawyers.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredLawyers.map(lawyer => (
                  <div key={lawyer.id} className="bg-white rounded-lg border border-gray-200 p-6 hover:shadow-lg transition-shadow">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-start space-x-4">
                        <div className="w-16 h-16 bg-black text-white rounded-full flex items-center justify-center text-xl font-bold">
                          {(lawyer.profiles?.full_name || 'L').charAt(0)}
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-black">{lawyer.profiles?.full_name || 'Lawyer'}</h3>
                          <p className="text-gray-600">{lawyer.specialization}</p>
                          <p className="text-sm text-gray-500">{lawyer.location || 'Location not specified'}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center space-x-1 mb-1">
                          <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                          </svg>
                          <span className="font-bold text-black">{lawyer.average_rating?.toFixed(1) || '0.0'}</span>
                        </div>
                        <p className="text-xs text-gray-500">({lawyer.total_reviews || 0} reviews)</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4 mb-4 py-4 border-y border-gray-200">
                      <div className="text-center">
                        <p className="text-2xl font-bold text-black">{lawyer.years_of_experience || 0}</p>
                        <p className="text-xs text-gray-600">Years Exp.</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-black">{lawyer.total_cases || 0}</p>
                        <p className="text-xs text-gray-600">Cases</p>
                      </div>
                      <div className="text-center">
                        <p className="text-2xl font-bold text-black">{lawyer.success_rate || 0}%</p>
                        <p className="text-xs text-gray-600">Success</p>
                      </div>
                    </div>

                    <div className="mb-4">
                      <p className="text-sm text-gray-600">
                        <span className="font-medium text-black">Bar License:</span> {lawyer.bar_license_number || 'N/A'}
                      </p>
                    </div>

                    <button
                      onClick={() => openRequestModal(lawyer)}
                      className="w-full bg-black text-white py-2 rounded-lg hover:bg-gray-800 transition-colors"
                    >
                      Request Consultation
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
                <svg className="w-16 h-16 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">No lawyers found</h3>
                <p className="text-gray-600">Try adjusting your filters</p>
              </div>
            )}
          </section>

          {/* Request Modal */}
          {showRequestModal && selectedLawyer && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
                <h3 className="text-2xl font-bold text-black mb-4">Request Consultation</h3>
                <p className="text-gray-600 mb-6">Send a consultation request to {selectedLawyer.name}</p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Case Type</label>
                    <select 
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                      value={requestData.caseType}
                      onChange={(e) => setRequestData({ ...requestData, caseType: e.target.value })}
                    >
                      <option value="">Select case type</option>
                      <option>Property Law</option>
                      <option>Employment Law</option>
                      <option>Criminal Law</option>
                      <option>Family Law</option>
                      <option>Civil Law</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Preferred Date</label>
                    <input
                      type="date"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                      value={requestData.preferredDate}
                      onChange={(e) => setRequestData({ ...requestData, preferredDate: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Message</label>
                    <textarea
                      rows={4}
                      placeholder="Briefly describe your case..."
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
                      value={requestData.message}
                      onChange={(e) => setRequestData({ ...requestData, message: e.target.value })}
                    />
                  </div>

                  <div className="flex space-x-3">
                    <button
                      onClick={() => setShowRequestModal(false)}
                      className="flex-1 px-4 py-2 border-2 border-black text-black rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSendRequest}
                      className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors"
                    >
                      Send Request
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
