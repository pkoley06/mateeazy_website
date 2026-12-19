import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationsApi } from '../api/endpoints';
import type { AppNotification } from '../types/api';
import { useChatSocket } from '../context/ChatSocketContext';
import { useToast } from '../context/ToastContext';
import { formatConversationTimestamp } from '../utils/chatTime';

/** Where a notification leads on the website, or null when it is just news. */
function routeFor(n: AppNotification): string | null {
  const d = n.data ?? {};
  const explicit = (d.route || d.actionRoute || '').trim();
  if (explicit.startsWith('/')) return explicit === '/discover' ? '/home' : explicit;
  if (/^https?:\/\//.test(explicit)) return explicit;
  if (d.conversationId || d.conversation_id) return `/chat/${d.conversationId || d.conversation_id}`;
  if (d.postId) return `/community/post/${d.postId}`;
  if (d.listingId) return `/discover/room/${d.listingId}`;
  const person = d.requesterId || d.targetId || d.seekerUserId || d.likerUserId || d.userId;
  return person ? `/users/${person}` : null;
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { subscribe, refreshNotificationUnread } = useChatSocket();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await notificationsApi.list();
      const list = Array.isArray(res) ? res : res.content || [];
      setItems([...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)));
      refreshNotificationUnread();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load notifications', 'error');
    } finally {
      setLoading(false);
    }
  }, [refreshNotificationUnread, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  // A new notification arrives while this page is open: it joins the list.
  useEffect(() => subscribe((e) => e.kind === 'notification' && void load()), [subscribe, load]);

  const markAll = async () => {
    try {
      await notificationsApi.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      refreshNotificationUnread();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not mark all as read', 'error');
    }
  };

  const open = async (n: AppNotification) => {
    if (!n.read) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      notificationsApi
        .markRead(n.id)
        .then(refreshNotificationUnread)
        .catch(() => setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: false } : x))));
    }
    const route = routeFor(n);
    if (!route) return;
    if (route.startsWith('http')) window.open(route, '_blank', 'noopener');
    else navigate(route);
  };

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h1 style={{ fontSize: 26 }}>Notifications</h1>
        {items.some((n) => !n.read) && (
          <button type="button" className="btn-secondary" style={{ padding: '7px 14px', fontSize: 13 }} onClick={() => void markAll()}>
            <CheckCheck size={15} />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="card" style={{ overflow: 'hidden' }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ padding: '14px 18px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
              <div className="skeleton" style={{ width: '45%', height: 14, marginBottom: 8 }} />
              <div className="skeleton" style={{ width: '80%', height: 12 }} />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card" style={{ padding: 36, textAlign: 'center' }}>
          <Bell size={32} color="var(--coral)" style={{ margin: '0 auto 10px' }} />
          <p style={{ color: 'var(--muted)', margin: 0 }}>You&apos;re all caught up!</p>
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}>
          {items.map((n, i) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void open(n)}
              style={{
                display: 'flex',
                gap: 12,
                alignItems: 'flex-start',
                width: '100%',
                textAlign: 'left',
                font: 'inherit',
                color: 'inherit',
                padding: '14px 18px',
                border: 'none',
                borderTop: i > 0 ? '1px solid var(--border)' : 'none',
                background: n.read ? 'transparent' : 'var(--chip)',
                cursor: 'pointer',
              }}
            >
              <span
                aria-hidden
                style={{ width: 8, height: 8, borderRadius: '50%', marginTop: 6, flexShrink: 0, background: n.read ? 'transparent' : 'var(--coral)' }}
              />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: 14, display: 'block' }}>{n.title}</strong>
                <span style={{ display: 'block', margin: '3px 0 4px', fontSize: 13, color: 'var(--muted)' }}>{n.body}</span>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>{formatConversationTimestamp(n.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
