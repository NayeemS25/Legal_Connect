'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/utils';
import type { Notification } from '@/types/database';

const REFRESH_MS = 30_000;

export function DashboardHeader({ userName }: { userName: string }) {
  const router = useRouter();
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);
    if (data) setNotifications(data);
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const markRead = async (ids: string[]) => {
    if (!ids.length) return;
    setNotifications(prev => prev.map(n => (ids.includes(n.id) ? { ...n, read: true } : n)));
    await supabase.from('notifications').update({ read: true }).in('id', ids);
  };

  const openNotification = (notification: Notification) => {
    if (!notification.read) markRead([notification.id]);
    setShowNotifications(false);
    if (notification.link) router.push(notification.link);
  };

  const unread = notifications.filter(n => !n.read);

  return (
    <header className="bg-white border-b border-gray-200 pl-16 pr-4 md:px-8 py-4">
      <div className="flex items-center justify-between">
        <p className="text-gray-600 truncate">{userName && <>Welcome back, <span className="font-semibold text-black">{userName}</span></>}</p>

        <div className="flex items-center space-x-4 md:space-x-6">
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label={`Notifications, ${unread.length} unread`}
              aria-expanded={showNotifications}
              className="relative p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              {unread.length > 0 && (
                <span className="absolute top-0 right-0 bg-black text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                  {unread.length}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-72 md:w-80 bg-white border border-gray-200 rounded-lg shadow-lg z-50">
                <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                  <h3 className="font-semibold text-black">Notifications</h3>
                  {unread.length > 0 && (
                    <button onClick={() => markRead(unread.map(n => n.id))} className="text-sm text-black hover:underline">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-96 overflow-y-auto">
                  {notifications.length === 0 && <p className="p-6 text-sm text-gray-500 text-center">You&apos;re all caught up</p>}
                  {notifications.map(notification => (
                    <button
                      key={notification.id}
                      onClick={() => openNotification(notification)}
                      className={`w-full text-left p-4 border-b border-gray-100 hover:bg-gray-50 transition-colors ${notification.read ? '' : 'bg-gray-50'}`}
                    >
                      <p className={`text-sm text-gray-900 ${notification.read ? '' : 'font-semibold'}`}>{notification.title}</p>
                      <p className="text-sm text-gray-600">{notification.message}</p>
                      <p className="text-xs text-gray-500 mt-1">{formatDateTime(notification.created_at)}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div aria-hidden className="w-10 h-10 shrink-0 bg-black text-white rounded-full flex items-center justify-center font-semibold">
            {userName.charAt(0).toUpperCase()}
          </div>
        </div>
      </div>
    </header>
  );
}
