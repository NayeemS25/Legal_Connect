import { supabase } from './supabase';

/** Calls one of our API routes as the signed-in user. Throws a readable error. */
export async function postJson<T>(path: string, body: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');

  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error('Network error. Please check your connection and try again.');
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data;
}

/** Opens a private file in a new tab through a short-lived link. */
export async function openFile(bucket: string, path: string) {
  // Open the tab first: browsers block pop-ups opened after a wait.
  const tab = window.open('', '_blank');
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60);
  if (error || !data) {
    tab?.close();
    throw new Error('The file could not be opened.');
  }
  if (tab) {
    tab.opener = null;
    tab.location.href = data.signedUrl;
  } else {
    window.location.href = data.signedUrl;
  }
}
