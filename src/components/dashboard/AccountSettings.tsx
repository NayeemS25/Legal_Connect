'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import type { UserRole } from '@/types/database';
import { DashboardHeader } from './DashboardHeader';
import { CaseHistory } from './CaseHistory';
import { LawyerDetailsForm } from './LawyerDetailsForm';
import { Sidebar } from './Sidebar';
import { supabase } from '@/lib/supabase';
import { MIN_PASSWORD_LENGTH, errorMessage } from '@/lib/utils';

const DEFAULT_PREFERENCES = {
  language: 'english',
  inAppNotifications: true,
};

const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_PHOTO_SIZE = 2 * 1024 * 1024;

// Photos are private, so they need a temporary link.
const getPhotoUrl = async (path: string) => {
  const { data } = await supabase.storage.from('avatars').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
};

// Files are not removed by the database when an account is deleted.
const deleteAllFiles = async (bucketName: string, folder: string) => {
  const bucket = supabase.storage.from(bucketName);
  while (true) {
    const { data: files, error } = await bucket.list(folder, { limit: 100 });
    if (error) throw error;
    if (!files.length) return;
    const { data: removed, error: removeError } = await bucket.remove(files.map(f => `${folder}/${f.name}`));
    if (removeError) throw removeError;
    if (!removed.length) throw new Error('Could not delete your files.');
  }
};

export function AccountSettings({ role }: { role: UserRole }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState('');
  const [activeTab, setActiveTab] = useState('profile');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [profileData, setProfileData] = useState({
    fullName: '',
    email: '',
    phone: '',
  });

  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const fetchUserData = useCallback(async () => {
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
        .maybeSingle();

      // Always set email from user object
      setProfileData({
        fullName: profile?.full_name || '',
        email: user.email || '',
        phone: profile?.phone || '',
      });
      setPreferences({ ...DEFAULT_PREFERENCES, ...profile?.preferences });
      setPhotoPath(profile?.profile_picture ?? null);
      if (profile?.profile_picture) setPhotoUrl(await getPhotoUrl(profile.profile_picture));

      setLoading(false);
    } catch (error) {
      console.error('Error fetching user data:', error);
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const handleSaveProfile = async () => {
    try {
      // Get current user to fetch email
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        alert('User not authenticated');
        return;
      }

      // The profile row is created at signup. Email and role are not editable here.
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: profileData.fullName.trim(),
          phone: profileData.phone,
        })
        .eq('id', user.id)
        .select('id')
        .single();

      if (error) {
        console.error('Error updating profile:', error);
        throw error;
      }

      alert('Profile updated successfully!');
      await fetchUserData(); // Refresh data
    } catch (error) {
      console.error('Error updating profile:', error);
      alert(`Failed to update profile: ${errorMessage(error, 'Please try again')}`);
    }
  };

  // Signing in again is how Supabase checks a password.
  const confirmPassword = async (password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: profileData.email, password });
    if (error) {
      throw new Error(error.code === 'invalid_credentials' ? 'Your current password is incorrect.' : error.message);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPreferences(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in again.');
      const { error } = await supabase
        .from('profiles')
        .update({ preferences })
        .eq('id', user.id)
        .select('id')
        .single();
      if (error) throw error;
      alert('Preferences saved!');
    } catch (error) {
      console.error('Error saving preferences:', error);
      alert(`Failed to save preferences: ${errorMessage(error, 'Please try again')}`);
    } finally {
      setSavingPreferences(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const extension = PHOTO_TYPES[file.type];
    if (!extension) {
      alert('Please choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > MAX_PHOTO_SIZE) {
      alert('Please choose an image smaller than 2MB.');
      return;
    }

    setUploadingPhoto(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in again.');

      const bucket = supabase.storage.from('avatars');
      const newPath = `${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await bucket.upload(newPath, file, { contentType: file.type });
      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ profile_picture: newPath })
        .eq('id', user.id)
        .select('id')
        .single();
      if (updateError) {
        await bucket.remove([newPath]);
        throw updateError;
      }

      if (photoPath) await bucket.remove([photoPath]);
      setPhotoPath(newPath);
      setPhotoUrl(await getPhotoUrl(newPath));
    } catch (error) {
      console.error('Error uploading photo:', error);
      alert(`Failed to upload photo: ${errorMessage(error, 'Please try again')}`);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setDeletePassword('');
    setDeleteError(null);
  };

  const handleChangePassword = async () => {
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      alert('New passwords do not match!');
      return;
    }

    if (passwordData.newPassword.length < MIN_PASSWORD_LENGTH) {
      alert(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long!`);
      return;
    }

    try {
      await confirmPassword(passwordData.currentPassword);

      const { error } = await supabase.auth.updateUser({
        password: passwordData.newPassword
      });

      if (error) {
        console.error('Error updating password:', error);
        throw error;
      }

      alert('Password updated successfully!');
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (error) {
      console.error('Error updating password:', error);
      alert(`Failed to update password: ${errorMessage(error, 'Please try again')}`);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await confirmPassword(deletePassword);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in again.');

      await deleteAllFiles('documents', user.id);
      await deleteAllFiles('avatars', user.id);
      if (role === 'researcher') await deleteAllFiles('research', user.id);
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;

      // The account is gone, so only this browser's copy of the session is left.
      await supabase.auth.signOut({ scope: 'local' });
      router.push('/');
    } catch (error) {
      console.error('Error deleting account:', error);
      setDeleteError(errorMessage(error, 'Failed to delete account. Please try again.'));
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role={role} />
        <div className="flex-1 min-w-0 md:ml-64 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-black mx-auto mb-4"></div>
            <p className="text-gray-600">Loading profile...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role={role} />
      
      <div className="flex-1 min-w-0 md:ml-64">
        <DashboardHeader userName={profileData.fullName} />
        
        <main className="p-4 md:p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-black mb-2">Profile & Settings</h1>
            <p className="text-gray-600">Manage your personal information and preferences</p>
          </div>

          {/* Tabs */}
          <section className="mb-6">
            <div className="border-b border-gray-200">
              <nav className="flex space-x-8">
                {[
                  { key: 'profile', label: 'Profile' },
                  { key: 'preferences', label: 'Preferences' },
                  { key: 'security', label: 'Security' },
                ].map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                      activeTab === tab.key
                        ? 'border-black text-black'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>
          </section>

          {/* Profile Tab */}
          {activeTab === 'profile' && role === 'lawyer' && (
            <>
              <LawyerDetailsForm userId={userId} />
              <CaseHistory userId={userId} />
            </>
          )}
          {activeTab === 'profile' && (
            <section className="max-w-2xl">
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="flex items-center space-x-6 mb-6 pb-6 border-b border-gray-200">
                  {photoUrl ? (
                    <Image
                      src={photoUrl}
                      alt="Your profile photo"
                      width={96}
                      height={96}
                      unoptimized
                      className="w-24 h-24 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-24 h-24 bg-black text-white rounded-full flex items-center justify-center text-3xl font-bold">
                      {profileData.fullName.split(' ').map(n => n[0]).join('')}
                    </div>
                  )}
                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                    <button
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition-colors text-sm mb-2 disabled:opacity-50"
                    >
                      {uploadingPhoto ? 'Uploading...' : photoUrl ? 'Change Photo' : 'Upload Photo'}
                    </button>
                    <p className="text-xs text-gray-500">JPG, PNG or WebP. Max size 2MB</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Full Name</label>
                    <input
                      type="text"
                      value={profileData.fullName}
                      onChange={(e) => setProfileData({ ...profileData, fullName: e.target.value })}
                      placeholder="Enter your full name"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black placeholder:text-gray-400"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                    <input
                      type="email"
                      value={profileData.email}
                      disabled
                      placeholder="your.email@example.com"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-black cursor-not-allowed placeholder:text-gray-400"
                    />
                    <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Phone Number</label>
                    <input
                      type="tel"
                      value={profileData.phone}
                      onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                      placeholder="Enter your phone number"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black placeholder:text-gray-400"
                    />
                  </div>

                  <div className="pt-4">
                    <button 
                      onClick={handleSaveProfile}
                      className="w-full bg-black text-white py-2 rounded-lg hover:bg-gray-800 transition-colors"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Preferences Tab */}
          {activeTab === 'preferences' && (
            <section className="max-w-2xl">
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Assistant language</label>
                    <select
                      value={preferences.language}
                      onChange={(e) => setPreferences({ ...preferences, language: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                    >
                      <option value="english">English</option>
                      <option value="hindi">Hindi</option>
                      <option value="marathi">Marathi</option>
                      <option value="gujarati">Gujarati</option>
                    </select>
                  </div>

                  <div className="pt-4 border-t border-gray-200">
                    <h3 className="font-semibold text-black mb-4">Notifications</h3>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">In-App Notifications</p>
                          <p className="text-sm text-gray-500">Receive updates in the app</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={preferences.inAppNotifications}
                            onChange={(e) => setPreferences({ ...preferences, inAppNotifications: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-black rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-black"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4">
                    <p className="text-xs text-gray-500 mb-3">
                      The assistant replies in your chosen language. Menus and pages are in English.
                    </p>
                    <button
                      onClick={handleSavePreferences}
                      disabled={savingPreferences}
                      className="w-full bg-black text-white py-2 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50"
                    >
                      {savingPreferences ? 'Saving...' : 'Save Preferences'}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Security Tab */}
          {activeTab === 'security' && (
            <section className="max-w-2xl">
              <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
                <h3 className="font-semibold text-black mb-4">Change Password</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Current Password</label>
                    <input
                      type="password"
                      placeholder="Enter current password"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black placeholder:text-gray-400"
                      value={passwordData.currentPassword}
                      onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">New Password</label>
                    <input
                      type="password"
                      placeholder="Enter new password"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black placeholder:text-gray-400"
                      value={passwordData.newPassword}
                      onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Confirm New Password</label>
                    <input
                      type="password"
                      placeholder="Confirm new password"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black placeholder:text-gray-400"
                      value={passwordData.confirmPassword}
                      onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                    />
                  </div>

                  <div className="pt-2">
                    <button 
                      onClick={handleChangePassword}
                      className="w-full bg-black text-white py-2 rounded-lg hover:bg-gray-800 transition-colors"
                    >
                      Update Password
                    </button>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg border border-red-200 p-6">
                <h3 className="font-semibold text-red-600 mb-2">Danger Zone</h3>
                <p className="text-sm text-gray-600 mb-4">
                  Once you delete your account, there is no going back. Please be certain.
                </p>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="w-full bg-red-600 text-white py-2 rounded-lg hover:bg-red-700 transition-colors"
                >
                  Delete Account
                </button>
              </div>
            </section>
          )}

          {/* Delete Confirmation Modal */}
          {showDeleteModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
              <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
                <h3 className="text-2xl font-bold text-black mb-4">Delete Account</h3>
                <p className="text-gray-600 mb-6">
                  Are you sure you want to delete your account? This action cannot be undone and all your data will be permanently removed, including your documents and consultations.
                </p>

                <label htmlFor="delete-password" className="block text-sm font-medium text-gray-700 mb-2">
                  Enter your password to confirm
                </label>
                <input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black mb-4"
                />
                {deleteError && <p role="alert" className="text-sm text-red-600 mb-4">{deleteError}</p>}

                <div className="flex space-x-3">
                  <button
                    onClick={closeDeleteModal}
                    disabled={deleting}
                    className="flex-1 px-4 py-2 border-2 border-black text-black rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteAccount}
                    disabled={deleting || !deletePassword}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {deleting ? 'Deleting...' : 'Delete Account'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
