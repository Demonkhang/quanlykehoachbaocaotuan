import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  CheckCheck,
  Share2,
  FileSignature,
  CheckCircle2,
  RotateCcw,
  Clock,
  AlertTriangle,
  Send
} from 'lucide-react';
import { fetchNotifications, markNotificationReadApi } from '../services/api';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  report_id?: string;
  type: string;
  is_read: number;
  created_at: string;
  sender_name?: string;
}

interface NotificationBellProps {
  currentUser: { id: string; username: string; full_name: string } | null;
  onSelectReport?: (reportId: string) => void;
}

function formatRelativeTime(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  return d.toLocaleDateString('vi-VN');
}

function getNotifIcon(type: string) {
  switch (type) {
    case 'REPORT_SUBMITTED':
      return { icon: <Send className="w-3.5 h-3.5" />, color: 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300' };
    case 'REPORT_SIGNED':
    case 'REPORT_FINALIZED':
      return { icon: <FileSignature className="w-3.5 h-3.5" />, color: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300' };
    case 'REPORT_REJECTED':
    case 'EXTENSION_REJECTED':
      return { icon: <RotateCcw className="w-3.5 h-3.5" />, color: 'bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-300' };
    case 'TASK_COMPLETED':
    case 'EXTENSION_APPROVED':
      return { icon: <CheckCircle2 className="w-3.5 h-3.5" />, color: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-300' };
    case 'TASK_OVERDUE':
      return { icon: <AlertTriangle className="w-3.5 h-3.5" />, color: 'bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-300' };
    case 'TASK_DUE_SOON':
      return { icon: <Clock className="w-3.5 h-3.5" />, color: 'bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300' };
    default:
      return { icon: <Share2 className="w-3.5 h-3.5" />, color: 'bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300' };
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ currentUser, onSelectReport }) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async () => {
    if (!currentUser || document.hidden) return;
    try {
      const res = await fetchNotifications(currentUser.id);
      if (res && res.success) {
        setNotifications(res.notifications || []);
        setUnreadCount(Number(res.unread_count || 0));
      }
    } catch {}
  };

  useEffect(() => {
    if (currentUser) {
      loadNotifications();
      const interval = setInterval(loadNotifications, 20000);
      const onVisibility = () => {
        if (!document.hidden) loadNotifications();
      };
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (notif: NotificationItem) => {
    if (notif.is_read === 0 && currentUser) {
      await markNotificationReadApi(notif.id, currentUser.id);
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, is_read: 1 } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    if (notif.report_id && onSelectReport) {
      onSelectReport(notif.report_id);
      setIsOpen(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!currentUser) return;
    await markNotificationReadApi(undefined, currentUser.id, true);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    setUnreadCount(0);
  };

  if (!currentUser) return null;

  const displayed = onlyUnread ? notifications.filter((n) => n.is_read === 0) : notifications;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) loadNotifications();
        }}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="relative p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
        title="Thông báo"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 max-w-sm bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-40 overflow-hidden animate-fadeIn">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-slate-800/60">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-slate-900 dark:text-white">Thông báo</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300">
                  {unreadCount} mới
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyUnread((v) => !v)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  onlyUnread
                    ? 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Chưa đọc
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Đọc hết
                </button>
              )}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {displayed.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                <Bell className="w-7 h-7 mx-auto mb-2 opacity-30" />
                {onlyUnread ? 'Không còn thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
              </div>
            ) : (
              displayed.map((notif) => {
                const style = getNotifIcon(notif.type);
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleMarkAsRead(notif)}
                    className={`w-full text-left p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer flex gap-3 items-start ${
                      notif.is_read === 0 ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : ''
                    }`}
                  >
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${style.color}`}>
                      {style.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className={`text-xs font-bold truncate ${notif.is_read === 0 ? 'text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}>
                          {notif.title}
                        </p>
                        {notif.is_read === 0 && (
                          <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                        {notif.message}
                      </p>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                        {formatRelativeTime(notif.created_at)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
