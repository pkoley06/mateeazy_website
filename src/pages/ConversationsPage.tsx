import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCheck, MessageCircle, MoreVertical, Search, Trash2, X } from 'lucide-react';
import { chatApi } from '../api/endpoints';
import type { Conversation } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useChatSocket } from '../context/ChatSocketContext';
import { useToast } from '../context/ToastContext';
import { ChatAvatar } from '../components/chat/ChatAvatar';
import { formatConversationTimestamp } from '../utils/chatTime';

type Filter = 'all' | 'unread';

/** The one-line preview under a name: what the last message was. */
export function lastMessagePreview(c: Conversation, myId: string | null): string {
  const m = c.lastMessage;
  if (!m) return c.requestStatus === 'PENDING' ? 'Chat request pending' : 'Say hello!';
  const n = m.attachmentCount ?? 0;
  const body =
    m.messageType === 'IMAGE'
      ? m.content || (n > 1 ? `📷 ${n} photos` : '📷 Photo')
      : m.messageType === 'GIF'
        ? 'GIF'
        : m.messageType === 'AUDIO'
          ? '🎤 Voice message'
          : m.content;
  return m.senderId === myId ? `You: ${body}` : body;
}

export function ConversationsPage() {
  const { showToast } = useToast();
  const { userId } = useAuth();
  const { subscribe, refreshUnread } = useChatSocket();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Conversation | null>(null);
  const [typingIn, setTypingIn] = useState<Record<string, number>>({});
  const reloadTimer = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      setConversations((await chatApi.getConversations()) || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load chats', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  // New messages, reads, accepted requests: refetch once the burst settles.
  useEffect(() => {
    return subscribe((event) => {
      if (event.kind === 'typing') {
        const until = event.typing ? Date.now() + 6000 : 0;
        setTypingIn((prev) => ({ ...prev, [event.conversationId]: until }));
        if (event.typing) window.setTimeout(() => setTypingIn((p) => ({ ...p })), 6100);
        return;
      }
      if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
      reloadTimer.current = window.setTimeout(() => void load(), 300);
    });
  }, [subscribe, load]);

  useEffect(
    () => () => {
      if (reloadTimer.current) window.clearTimeout(reloadTimer.current);
    },
    []
  );

  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menuFor]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations
      .filter((c) => c.requestStatus !== 'REJECTED' || c.initiatorUserId === userId)
      .filter((c) => (filter === 'unread' ? c.unreadCount > 0 : true))
      .filter(
        (c) =>
          !q ||
          c.participant.fullName.toLowerCase().includes(q) ||
          (c.listing?.title ?? '').toLowerCase().includes(q) ||
          (c.lastMessage?.content ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const ta = new Date(a.lastMessage?.sentAt ?? a.createdAt ?? 0).getTime();
        const tb = new Date(b.lastMessage?.sentAt ?? b.createdAt ?? 0).getTime();
        return tb - ta;
      });
  }, [conversations, query, filter, userId]);

  const unreadChats = conversations.filter((c) => c.unreadCount > 0).length;

  const doDelete = async (c: Conversation) => {
    setConfirmDelete(null);
    try {
      await chatApi.deleteConversation(c.id);
      setConversations((prev) => prev.filter((x) => x.id !== c.id));
      refreshUnread();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete the chat', 'error');
    }
  };

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, marginBottom: 14 }}>Messages</h1>

      <div style={{ position: 'relative', marginBottom: 10 }}>
        <Search size={16} style={{ position: 'absolute', left: 14, top: 13, color: 'var(--muted)' }} />
        <input
          className="input-well"
          placeholder="Search chats"
          aria-label="Search chats"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ paddingLeft: 38, paddingRight: 38 }}
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery('')} style={{ position: 'absolute', right: 8, top: 7, border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', padding: 6 }}>
            <X size={16} />
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button type="button" className={`chip filter-chip${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>
          All
        </button>
        <button type="button" className={`chip filter-chip${filter === 'unread' ? ' on' : ''}`} onClick={() => setFilter('unread')}>
          Unread{unreadChats > 0 ? ` · ${unreadChats}` : ''}
        </button>
      </div>

      {loading ? (
        <div className="card" style={{ overflow: 'hidden' }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ display: 'flex', gap: 12, padding: '14px 18px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
              <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }} />
              <div style={{ flex: 1 }}>
                <div className="skeleton" style={{ width: '40%', height: 14, marginBottom: 8 }} />
                <div className="skeleton" style={{ width: '75%', height: 12 }} />
              </div>
            </div>
          ))}
        </div>
      ) : conversations.length === 0 ? (
        <div className="card" style={{ padding: 36, textAlign: 'center' }}>
          <MessageCircle size={36} color="var(--coral)" style={{ margin: '0 auto 10px' }} />
          <h3 style={{ fontSize: 20, marginBottom: 6 }}>No conversations yet</h3>
          <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 16 }}>
            When you message someone about a room or connect with a flatmate, your chats will appear here.
          </p>
          <Link to="/home" className="btn-primary">
            Explore rooms
          </Link>
        </div>
      ) : visible.length === 0 ? (
        <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--muted)', fontSize: 14 }}>
          {query ? `No chats match “${query}”.` : 'No unread chats. You are all caught up.'}
        </div>
      ) : (
        <div className="card" style={{ overflow: 'visible' }}>
          {visible.map((conv, i) => {
            const typing = (typingIn[conv.id] ?? 0) > Date.now();
            const last = conv.lastMessage;
            const mineLast = last && last.senderId === userId;
            const incomingRequest =
              conv.requestStatus === 'PENDING' && !!conv.initiatorUserId && conv.initiatorUserId !== userId;
            return (
              <div key={conv.id} style={{ position: 'relative', borderTop: i > 0 ? '1px solid var(--border)' : 'none' }}>
                <Link to={`/chat/${conv.id}`} className="convo-row">
                  <ChatAvatar name={conv.participant.fullName} url={conv.participant.avatarUrl} size={48} online={conv.participant.isOnline} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {conv.participant.fullName}
                        {conv.participant.isTeam && <span className="chip" style={{ marginLeft: 6, fontSize: 10, padding: '1px 7px' }}>Team</span>}
                      </strong>
                      {(last || conv.createdAt) && (
                        <span style={{ fontSize: 11, color: conv.unreadCount > 0 ? 'var(--coral)' : 'var(--muted)', fontWeight: conv.unreadCount > 0 ? 700 : 400, flexShrink: 0 }}>
                          {formatConversationTimestamp((last?.sentAt ?? conv.createdAt)!)}
                        </span>
                      )}
                    </div>
                    {conv.listing && (
                      <div style={{ fontSize: 11, color: 'var(--coral)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {conv.listing.title} · ₹{conv.listing.rentAmount.toLocaleString('en-IN')}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: typing ? 'var(--coral)' : 'var(--muted)', fontWeight: conv.unreadCount > 0 ? 600 : 400 }}>
                      {mineLast && !typing && (last!.status === 'SENT' ? <Check size={13} /> : <CheckCheck size={14} color={last!.status === 'READ' ? '#3B9AE1' : undefined} />)}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {typing ? 'typing…' : lastMessagePreview(conv, userId)}
                      </span>
                    </div>
                  </div>
                  {incomingRequest && <span className="chip coral" style={{ fontSize: 10 }}>Request</span>}
                  {conv.unreadCount > 0 && (
                    <span className="nav-badge" style={{ position: 'static', marginLeft: 0 }} aria-label={`${conv.unreadCount} unread`}>
                      {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  className="convo-menu-btn"
                  aria-label={`Options for ${conv.participant.fullName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuFor(menuFor === conv.id ? null : conv.id);
                  }}
                >
                  <MoreVertical size={16} />
                </button>
                {menuFor === conv.id && (
                  <div className="msg-popover" style={{ right: 12, top: 44, flexDirection: 'column', minWidth: 150 }} onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="msg-menu-item" style={{ color: 'var(--coral)' }} onClick={() => { setMenuFor(null); setConfirmDelete(conv); }}>
                      <Trash2 size={14} /> Delete chat
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)} role="dialog" aria-label="Delete chat">
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380, padding: 22 }}>
            <h3 style={{ fontSize: 18, marginBottom: 8 }}>Delete this chat?</h3>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 18 }}>
              The conversation with {confirmDelete.participant.fullName} is removed from your Messages. They keep their copy.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button type="button" className="btn-primary" onClick={() => void doDelete(confirmDelete)}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
