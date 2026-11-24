import React, { useEffect, useState } from 'react';
import { AppNotification } from '@streetlight-care/shared';
import {
  Bell,
  X,
  CheckCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Info,
  ChevronRight,
} from 'lucide-react';

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateReport: (reportId: string) => void;
  onUnreadChange?: (unreadCount: number) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  onNavigateReport,
  onUnreadChange,
}) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/notifications', { credentials: 'include' });
      const data = await res.json();
      if (res.ok && data.success) {
        setNotifications(data.data.notifications || []);
        setUnreadCount(data.data.unreadCount || 0);
        if (onUnreadChange) onUnreadChange(data.data.unreadCount || 0);
      } else {
        throw new Error(data.error?.message || 'Failed to load notifications');
      }
    } catch (err: any) {
      console.warn('Notification fetch warning:', err);
      setError(err.message || 'Unable to fetch notifications');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const res = await fetch(`/api/v1/notifications/${id}/read`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
        const newUnread = Math.max(0, unreadCount - 1);
        setUnreadCount(newUnread);
        if (onUnreadChange) onUnreadChange(newUnread);
      }
    } catch (err) {
      console.error('Mark as read error:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const res = await fetch('/api/v1/notifications/read-all', {
        method: 'POST',
        credentials: 'include',
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        if (onUnreadChange) onUnreadChange(0);
      }
    } catch (err) {
      console.error('Mark all read error:', err);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'RESOLVED':
        return <CheckCircle2 size={18} color="var(--accent-emerald)" />;
      case 'STATUS_UPDATED':
      case 'IN_PROGRESS':
        return <Clock size={18} color="var(--accent-blue)" />;
      case 'SUBMITTED':
        return <Info size={18} color="var(--accent-cyan)" />;
      case 'HAZARD_ALERT':
      case 'REJECTED':
        return <AlertTriangle size={18} color="var(--accent-amber)" />;
      default:
        return <Bell size={18} color="var(--accent-cyan)" />;
    }
  };

  if (!isOpen) return null;

  return (
    <div className="drawer-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="drawer-content" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="flex-center gap-2">
            <div className="icon-badge">
              <Bell size={18} color="var(--accent-cyan)" />
            </div>
            <div>
              <h3 className="drawer-title">Notifications</h3>
              <p className="drawer-subtitle">
                {unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'}
              </p>
            </div>
          </div>
          <div className="flex-center gap-2">
            {unreadCount > 0 && (
              <button
                className="btn-text-subtle"
                onClick={handleMarkAllAsRead}
                title="Mark all as read"
              >
                <CheckCheck size={14} />
                <span>Mark all read</span>
              </button>
            )}
            <button className="btn-icon-subtle" onClick={onClose} aria-label="Close notifications">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {isLoading && (
            <div className="loading-state-card" style={{ padding: '32px 16px' }}>
              <div className="spinner-sm" />
              <p style={{ marginTop: 8, fontSize: '0.85rem' }}>Loading updates...</p>
            </div>
          )}

          {error && !isLoading && (
            <div className="alert-box error" style={{ margin: '16px' }}>
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
          )}

          {!isLoading && !error && notifications.length === 0 && (
            <div className="empty-notif-box">
              <Bell size={40} color="var(--text-muted)" style={{ opacity: 0.5, marginBottom: 12 }} />
              <h4>No Notifications Yet</h4>
              <p>You'll receive live tracking updates when your fault reports change status or are verified by municipal crews.</p>
            </div>
          )}

          {!isLoading && notifications.length > 0 && (
            <div className="notif-list">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`notif-card ${!n.isRead ? 'unread' : ''}`}
                  onClick={() => {
                    if (!n.isRead) handleMarkAsRead(n.id);
                    if (n.reportId) {
                      onNavigateReport(n.reportId);
                      onClose();
                    }
                  }}
                >
                  <div className="notif-icon-col">{getNotificationIcon(n.type)}</div>
                  <div className="notif-content-col">
                    <div className="flex-between">
                      <strong className="notif-card-title">{n.title}</strong>
                      <span className="notif-time">
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="notif-card-msg">{n.message}</p>
                    <div className="notif-card-footer flex-between">
                      <span className="text-xs text-muted">
                        {new Date(n.createdAt).toLocaleDateString()}
                      </span>
                      {n.reportId && (
                        <span className="notif-link-hint flex-center gap-1">
                          <span>View Report</span>
                          <ChevronRight size={12} />
                        </span>
                      )}
                    </div>
                  </div>
                  {!n.isRead && <div className="unread-dot" title="Unread notification" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
