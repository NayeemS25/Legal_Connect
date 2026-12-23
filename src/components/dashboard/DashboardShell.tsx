'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import type { UserRole } from '@/types/database';
import { DashboardHeader } from './DashboardHeader';
import { Sidebar } from './Sidebar';

export interface CurrentUser {
  id: string;
  name: string;
}

export function useCurrentUser() {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
      setUser({ id: user.id, name: profile?.full_name || user.email?.split('@')[0] || 'User' });
    })();
  }, [router]);

  return user;
}

export function Spinner() {
  return (
    <div role="status" aria-label="Loading" className="flex justify-center py-16">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-black" />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
      <div className="text-gray-600">{children}</div>
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
      {children}
    </p>
  );
}

interface DashboardShellProps {
  role: UserRole;
  title: string;
  subtitle: string;
  user: CurrentUser | null;
  children: React.ReactNode;
}

export function DashboardShell({ role, title, subtitle, user, children }: DashboardShellProps) {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role={role} />
      <div className="flex-1 min-w-0 md:ml-64">
        <DashboardHeader userName={user?.name ?? ''} />
        <main className="p-4 md:p-8">
          <div className="mb-6">
            <h1 className="text-3xl font-bold text-black mb-2">{title}</h1>
            <p className="text-gray-600">{subtitle}</p>
          </div>
          {user ? children : <Spinner />}
        </main>
      </div>
    </div>
  );
}
