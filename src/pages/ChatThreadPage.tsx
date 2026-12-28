import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MoreVertical, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { chatApi, uploadApi } from '../api/endpoints';
import type { ChatGif, ChatMessage, ChatMediaQuota, ChatPresence, Conversation, ConversationRatingState } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useChatSocket } from '../context/ChatSocketContext';
import { useToast } from '../context/ToastContext';
import { ChatAvatar } from '../components/chat/ChatAvatar';
import { ChatComposer } from '../components/chat/ChatComposer';
import { GifPicker } from '../components/chat/GifPicker';
import { ImageLightbox } from '../components/chat/ImageLightbox';
import { ChatRatingModal } from '../components/chat/ChatRatingModal';
import { MessageBubble, previewOf } from '../components/chat/MessageBubble';
import { formatDayHeader, formatLastSeenLabel, isSameDay } from '../utils/chatTime';

const PAGE_SIZE = 30;
const PRESENCE_REFRESH_MS = 45_000;

let localCounter = 0;
const newLocalId = () => `local-${Date.now()}-${++localCounter}`;

function ChatThread() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const { userId } = useAuth();
  const { showToast } = useToast();
  const { subscribe, sendTyping, refreshUnread } = useChatSocket();
  const branding = useBranding();

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [presence, setPresence] = useState<ChatPresence | null>(null);
  const [gifsEnabled, setGifsEnabled] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [quota, setQuota] = useState<ChatMediaQuota | null>(null);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState<{ urls: string[]; index: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [ratingState, setRatingState] = useState<ConversationRatingState | null>(null);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingSaving, setRatingSaving] = useState(false);
  const [inlineScore, setInlineScore] = useState(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const keepScrollFrom = useRef<number | null>(null);
  const typingExpiry = useRef<number | null>(null);
  const lastTypingSent = useRef(0);
  const typingIdle = useRef<number | null>(null);

  // ------------------------------------------------------------------ load

  const markRead = useCallback(
    (list: ChatMessage[]) => {
      if (!conversationId || !userId) return;
      const lastIncoming = [...list].reverse().find((m) => m.senderId !== userId && !m.id.startsWith('local-'));
      if (!lastIncoming) return;
      chatApi.markRead(conversationId, lastIncoming.id).then(refreshUnread).catch(() => {});
    },
    [conversationId, userId, refreshUnread]
  );

  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    setLoading(true);
    setMessages([]);
    setConversation(null);
    setReplyTo(null);
    setEditing(null);
    stickToBottom.current = true;
    (async () => {
      try {
        const [conv, first] = await Promise.all([
          chatApi.getConversation(conversationId),
          chatApi.getMessages(conversationId, 0, PAGE_SIZE),
        ]);
        if (cancelled) return;
        const ascending = [...(first.content ?? [])].reverse();
        setConversation(conv);
        setMessages(ascending);
        setPage(0);
        setHasMore(!first.last);
        markRead(ascending);
      } catch (err) {
        if (!cancelled) showToast(err instanceof Error ? err.message : 'Failed to open chat', 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
      chatApi.getRating(conversationId).then((r) => !cancelled && setRatingState(r)).catch(() => {});
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    chatApi.gifsEnabled().then((on) => setGifsEnabled(on && branding.gifsEnabled !== false));
    chatApi.mediaQuota().then(setQuota).catch(() => {});
  }, [branding.gifsEnabled]);

  // Presence: the conversation carries a snapshot; keep it fresh while open.
  const partnerId = conversation?.participant?.id;
  useEffect(() => {
    if (!partnerId) return;
    let alive = true;
    const pull = () =>
      chatApi
        .presence(partnerId)
        .then((p) => alive && setPresence(p))
        .catch(() => {});
    void pull();
    const t = window.setInterval(pull, PRESENCE_REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [partnerId]);

  const loadEarlier = async () => {
    if (!conversationId || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const next = await chatApi.getMessages(conversationId, page + 1, PAGE_SIZE);
      const older = [...(next.content ?? [])].reverse();
      keepScrollFrom.current = scrollRef.current?.scrollHeight ?? null;
      stickToBottom.current = false;
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...older.filter((m) => !seen.has(m.id)), ...prev];
      });
      setPage(page + 1);
      setHasMore(!next.last);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load earlier messages', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  // ------------------------------------------------------------------ scrolling

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (keepScrollFrom.current !== null) {
      // Older messages were added above: stay on the message the reader was on.
      el.scrollTop = el.scrollHeight - keepScrollFrom.current;
      keepScrollFrom.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, partnerTyping]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  // ------------------------------------------------------------------ live events

  useEffect(() => {
    if (!conversationId || !userId) return;
    return subscribe((event) => {
      if (event.kind === 'typing') {
        if (event.conversationId !== conversationId || event.userId === userId) return;
        setPartnerTyping(event.typing);
        if (typingExpiry.current) window.clearTimeout(typingExpiry.current);
        if (event.typing) typingExpiry.current = window.setTimeout(() => setPartnerTyping(false), 6000);
        return;
      }
      if (event.kind === 'notification') return;
      if (event.conversationId !== conversationId) return;

      if (event.kind === 'message') {
        const incoming = event.message;
        setPartnerTyping(false);
        setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        if (document.visibilityState === 'visible' && incoming.senderId !== userId) markRead([incoming]);
      } else if (event.kind === 'receipt') {
        const ids = new Set(event.messageIds);
        setMessages((prev) =>
          prev.map((m) =>
            ids.has(m.id) && !(m.status === 'READ' && event.status === 'DELIVERED')
              ? { ...m, status: event.status, ...(event.status === 'READ' ? { readAt: event.at } : { deliveredAt: event.at }) }
              : m
          )
        );
      } else if (event.kind === 'updated') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === event.messageId
              ? {
                  ...m,
                  content: event.content ?? m.content,
                  isEdited: event.isEdited,
                  editedAt: event.editedAt,
                  isDeleted: event.isDeleted,
                  reactions: event.reactions,
                }
              : m
          )
        );
      } else if (event.kind === 'request') {
        setConversation((prev) =>
          prev ? { ...prev, requestStatus: event.requestStatus, initiatorUserId: event.initiatorUserId ?? prev.initiatorUserId } : prev
        );
      }
    });
  }, [conversationId, userId, subscribe, markRead]);

  // Coming back to the tab counts as reading what arrived meanwhile.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && markRead(messages);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [messages, markRead]);

  useEffect(
    () => () => {
      if (typingExpiry.current) window.clearTimeout(typingExpiry.current);
      if (typingIdle.current) window.clearTimeout(typingIdle.current);
    },
    []
  );

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menuOpen]);

  // ------------------------------------------------------------------ conversation state

  const pendingByMe =
    conversation?.requestStatus === 'PENDING' && !!userId && conversation.initiatorUserId === userId;
  const pendingForMe =
    conversation?.requestStatus === 'PENDING' && !!conversation.initiatorUserId && conversation.initiatorUserId !== userId;
  const rejectedForMe =
    conversation?.requestStatus === 'REJECTED' && !!userId && conversation.initiatorUserId === userId;
  const partnerName = conversation?.participant?.fullName ?? 'them';

  const lockedReason = rejectedForMe
    ? 'This message request was declined.'
    : pendingByMe && messages.length > 0
      ? `Waiting for ${partnerName} to accept your request before you can send more messages.`
      : null;

  const subtitle = partnerTyping
    ? 'typing…'
    : (presence?.isOnline ?? conversation?.participant?.isOnline)
      ? 'Online'
      : (presence?.lastSeenAt ?? conversation?.participant?.lastSeenAt)
        ? `Last seen ${formatLastSeenLabel((presence?.lastSeenAt ?? conversation?.participant?.lastSeenAt)!)}`
        : 'Offline';

  // ------------------------------------------------------------------ actions

  const addOrReplace = (localId: string | null, saved: ChatMessage | undefined) =>
    setMessages((prev) => {
      if (!saved?.id) return prev.filter((m) => m.id !== localId);
      const without = prev.filter((m) => m.id !== localId && m.id !== saved.id);
      return [...without, saved];
    });

  const fail = (err: unknown, fallback: string) =>
    showToast(err instanceof Error ? err.message : fallback, 'error');

  const send = async (draft: Omit<ChatMessage, 'id' | 'conversationId' | 'senderId' | 'recipientId' | 'sentAt' | 'status'>, body: Parameters<typeof chatApi.sendMessage>[1]) => {
    if (!conversationId || !userId || !conversation) return;
    const localId = newLocalId();
    stickToBottom.current = true;
    setMessages((prev) => [
      ...prev,
      {
        ...draft,
        id: localId,
        conversationId,
        senderId: userId,
        recipientId: conversation.participant?.id ?? '',
        sentAt: new Date().toISOString(),
        status: 'SENT',
      },
    ]);
    try {
      const saved = await chatApi.sendMessage(conversationId, body);
      addOrReplace(localId, saved);
      // The first message of a new chat is also the request: pick up its state.
      if (conversation.requestStatus === 'PENDING') {
        chatApi.getConversation(conversationId).then(setConversation).catch(() => {});
      }
      stopTyping();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== localId));
      fail(err, 'Message not sent');
      throw err;
    }
  };

  const replyFields = () =>
    replyTo
      ? {
          replyToMessageId: replyTo.id,
          replyToContent: previewOf(replyTo),
          replyToSenderName: replyTo.senderId === userId ? 'You' : partnerName,
        }
      : {};

  const sendText = (text: string) => {
    const reply = replyFields();
    const replyId = replyTo?.id ?? null;
    setReplyTo(null);
    void send(
      { content: text, messageType: 'TEXT', attachmentUrls: [], ...reply },
      { content: text, messageType: 'TEXT', replyToMessageId: replyId }
    ).catch(() => {});
  };

  const saveEdit = async (text: string) => {
    const target = editing;
    setEditing(null);
    if (!target || text === target.content) return;
    try {
      const saved = await chatApi.editMessage(target.id, text);
      setMessages((prev) => prev.map((m) => (m.id === saved.id ? { ...m, ...saved } : m)));
    } catch (err) {
      fail(err, 'Could not edit the message');
    }
  };

  const sendPhotos = async (files: File[], caption: string) => {
    setBusy(true);
    try {
      const urls = await uploadApi.uploadChatImages(files);
      const replyId = replyTo?.id ?? null;
      const reply = replyFields();
      setReplyTo(null);
      await send(
        { content: caption, messageType: 'IMAGE', attachmentUrls: urls, ...reply },
        { content: caption, messageType: 'IMAGE', attachmentUrls: urls, replyToMessageId: replyId }
      );
      chatApi.mediaQuota().then(setQuota).catch(() => {});
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('Message not sent'))) fail(err, 'Photos could not be sent');
    } finally {
      setBusy(false);
    }
  };

  const sendGif = (gif: ChatGif) => {
    setGifOpen(false);
    const replyId = replyTo?.id ?? null;
    const reply = replyFields();
    setReplyTo(null);
    void send(
      { content: '', messageType: 'GIF', attachmentUrls: [gif.url], ...reply },
      { content: '', messageType: 'GIF', attachmentUrls: [gif.url], replyToMessageId: replyId }
    ).catch(() => {});
  };

  const sendVoice = async (blob: Blob, durationMs: number, waveform: string) => {
    setBusy(true);
    try {
      const url = await uploadApi.uploadChatAudio(blob, 'voice.m4a');
      const replyId = replyTo?.id ?? null;
      const reply = replyFields();
      setReplyTo(null);
      await send(
        { content: '', messageType: 'AUDIO', attachmentUrls: [url], durationMs, waveform, ...reply },
        { content: '', messageType: 'AUDIO', attachmentUrls: [url], durationMs, waveform, replyToMessageId: replyId }
      );
    } catch (err) {
      if (!(err instanceof Error && err.message.includes('Message not sent'))) fail(err, 'Voice message could not be sent');
    } finally {
      setBusy(false);
    }
  };

  const react = async (m: ChatMessage, emoji: string) => {
    try {
      const saved = await chatApi.toggleReaction(m.id, emoji);
      setMessages((prev) => prev.map((x) => (x.id === saved.id ? { ...x, reactions: saved.reactions } : x)));
    } catch (err) {
      fail(err, 'Could not react');
    }
  };

  const remove = async (m: ChatMessage) => {
    try {
      const saved = await chatApi.deleteMessage(m.id);
      setMessages((prev) => prev.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)));
      if (replyTo?.id === m.id) setReplyTo(null);
    } catch (err) {
      fail(err, 'Could not delete the message');
    }
  };

  const jumpTo = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) {
      showToast('That message is further back. Load earlier messages to see it.', 'info');
      return;
    }
    stickToBottom.current = false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('msg-flash');
    window.setTimeout(() => el.classList.remove('msg-flash'), 1400);
  };

  // Typing: tell the other person now and then; say we stopped when idle.
  const stopTyping = () => {
    if (!conversationId) return;
    if (typingIdle.current) window.clearTimeout(typingIdle.current);
    lastTypingSent.current = 0;
    sendTyping(conversationId, false);
  };
  const onTyping = () => {
    if (!conversationId) return;
    const now = Date.now();
    if (now - lastTypingSent.current > 3000) {
      lastTypingSent.current = now;
      sendTyping(conversationId, true);
    }
    if (typingIdle.current) window.clearTimeout(typingIdle.current);
    typingIdle.current = window.setTimeout(stopTyping, 4000);
  };

  const accept = async () => {
    if (!conversation) return;
    try {
      setConversation(await chatApi.acceptConversation(conversation.id));
      refreshUnread();
    } catch (err) {
      fail(err, 'Could not accept the request');
    }
  };
  const decline = async () => {
    if (!conversation) return;
    try {
      await chatApi.rejectConversation(conversation.id);
      refreshUnread();
      navigate('/chat');
    } catch (err) {
      fail(err, 'Could not decline the request');
    }
  };
  const deleteChat = async () => {
    if (!conversation) return;
    setConfirmDelete(false);
    try {
      await chatApi.deleteConversation(conversation.id);
      refreshUnread();
      navigate('/chat');
    } catch (err) {
      fail(err, 'Could not delete the chat');
    }
  };

  const submitRating = async (score: number) => {
    if (!conversationId) return;
    const wasEdit = Boolean(ratingState?.myRating);
    setRatingSaving(true);
    try {
      const updated = await chatApi.submitRating(conversationId, score);
      setRatingState({
        ...updated,
        shouldPrompt: updated.myRating ? false : updated.shouldPrompt,
      });
      setRatingModalOpen(false);
      setInlineScore(0);
      showToast(wasEdit ? 'Rating updated' : 'Thanks for your rating!', 'success');
    } catch (err) {
      fail(err, 'Could not save rating');
    } finally {
      setRatingSaving(false);
    }
  };

  const dismissRating = async () => {
    if (!conversationId) return;
    try {
      const updated = await chatApi.dismissRatingPrompt(conversationId);
      setRatingState(updated);
    } catch {
      setRatingState((prev) => (prev ? { ...prev, shouldPrompt: false } : prev));
    }
  };

  // ------------------------------------------------------------------ render

  const rows = useMemo(() => {
    const out: Array<{ kind: 'day'; label: string; key: string } | { kind: 'msg'; m: ChatMessage; grouped: boolean }> = [];
    messages.forEach((m, i) => {
      const prev = messages[i - 1];
      const newDay = !prev || !isSameDay(prev.sentAt, m.sentAt);
      if (newDay) out.push({ kind: 'day', label: formatDayHeader(m.sentAt), key: `day-${m.id}` });
      const grouped =
        !newDay &&
        prev.senderId === m.senderId &&
        new Date(m.sentAt).getTime() - new Date(prev.sentAt).getTime() < 5 * 60 * 1000;
      out.push({ kind: 'msg', m, grouped });
    });
    return out;
  }, [messages]);

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', height: 'calc(100dvh - 150px)', minHeight: 420 }}>
      {/* Header */}
      <div className="card" style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, position: 'relative' }}>
        <button type="button" className="icon-circle-btn" aria-label="Back to messages" onClick={() => navigate('/chat')}>
          <ArrowLeft size={18} />
        </button>
        {conversation?.participant ? (
          <>
            {conversation.participant.isTeam ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                <ChatAvatar name={partnerName} url={conversation.participant.avatarUrl} size={40} />
                <HeaderText name={partnerName} subtitle="MateEazy Team" typing={false} team />
              </div>
            ) : (
              <Link to={`/users/${conversation.participant.id}?from=chat`} style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                <ChatAvatar name={partnerName} url={conversation.participant.avatarUrl} size={40} online={presence?.isOnline ?? conversation.participant.isOnline} />
                <HeaderText name={partnerName} subtitle={subtitle} typing={partnerTyping} />
              </Link>
            )}
            <button
              type="button"
              className="icon-circle-btn"
              aria-label="Chat options"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((o) => !o);
              }}
            >
              <MoreVertical size={17} />
            </button>
            {menuOpen && (
              <div className="msg-popover" style={{ right: 12, top: 52, flexDirection: 'column', minWidth: 165 }} onClick={(e) => e.stopPropagation()}>
                {!conversation.participant.isTeam && ratingState?.canRate && (
                  <button
                    type="button"
                    className="msg-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setRatingModalOpen(true);
                    }}
                  >
                    <Star size={14} color="var(--gold)" fill={ratingState.myRating ? 'var(--gold)' : 'none'} />
                    {ratingState.myRating ? 'Edit Rating' : 'Rate User'}
                  </button>
                )}
                <button type="button" className="msg-menu-item" style={{ color: 'var(--coral)' }} onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}>
                  <Trash2 size={14} /> Delete chat
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="skeleton" style={{ width: 180, height: 38, borderRadius: 12 }} />
        )}
      </div>

      {/* The room this chat is about */}
      {conversation?.listing && (
        <Link to={`/discover/room/${conversation.listing.id}`} className="card card-interactive" style={{ padding: '8px 14px', marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span style={{ color: 'var(--muted)' }}>About </span>
            <strong>{conversation.listing.title ?? 'Room'}</strong>
            {conversation.listing.localityName && <span style={{ color: 'var(--muted)' }}> · {conversation.listing.localityName}</span>}
          </span>
          {conversation.listing.rentAmount != null && (
            <strong style={{ color: 'var(--coral)', flexShrink: 0 }}>₹{conversation.listing.rentAmount.toLocaleString('en-IN')}</strong>
          )}
        </Link>
      )}

      {/* Incoming request */}
      {pendingForMe && (
        <div className="card" style={{ padding: 14, marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13 }}>
            <strong>{partnerName}</strong> wants to chat with you. Accept to reply and let them see when you are online.
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-primary" style={{ padding: '7px 16px', fontSize: 13 }} onClick={() => void accept()}>
              Accept
            </button>
            <button type="button" className="btn-secondary" style={{ padding: '7px 16px', fontSize: 13 }} onClick={() => void decline()}>
              Decline
            </button>
          </div>
        </div>
      )}
      {pendingByMe && (
        <div className="card" style={{ padding: '10px 14px', marginBottom: 10, fontSize: 13, color: 'var(--muted)' }}>
          {messages.length === 0
            ? `Say hello. ${partnerName} will see your message as a request.`
            : `Your request is with ${partnerName}. You can send one message until they accept.`}
        </div>
      )}

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="card"
        style={{ flex: 1, overflowY: 'auto', padding: '8px 16px 14px', display: 'flex', flexDirection: 'column' }}
        aria-live="polite"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', fontSize: 11, color: 'var(--muted)', background: 'var(--surface-alt)', borderRadius: 999, padding: '6px 12px', margin: '6px auto 4px', maxWidth: '100%', textAlign: 'center' }}>
          <ShieldCheck size={14} style={{ flexShrink: 0 }} />
          <span>Never share personal financial information or transfer deposits before visiting the space.</span>
        </div>

        {hasMore && (
          <button type="button" className="btn-ghost" style={{ alignSelf: 'center', margin: '6px 0', fontSize: 12 }} disabled={loadingMore} onClick={() => void loadEarlier()}>
            {loadingMore ? 'Loading…' : 'Load earlier messages'}
          </button>
        )}

        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
            {[60, 40, 70, 35].map((w, i) => (
              <div key={i} className="skeleton" style={{ width: `${w}%`, height: 38, borderRadius: 16, alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />
            ))}
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--muted)', fontSize: 14, padding: 24 }}>
            No messages yet. Say hello to {partnerName}.
          </div>
        )}

        {rows.map((row) =>
          row.kind === 'day' ? (
            <div key={row.key} style={{ alignSelf: 'center', fontSize: 11, fontWeight: 600, color: 'var(--muted)', background: 'var(--surface-alt)', borderRadius: 999, padding: '3px 12px', margin: '14px 0 4px' }}>
              {row.label}
            </div>
          ) : (
            <MessageBubble
              key={row.m.id}
              message={row.m}
              mine={row.m.senderId === userId}
              myId={userId}
              partnerName={partnerName}
              grouped={row.grouped}
              onReply={(m) => {
                setEditing(null);
                setReplyTo(m);
              }}
              onEdit={(m) => {
                setReplyTo(null);
                setEditing(m);
              }}
              onDelete={(m) => void remove(m)}
              onReact={(m, e) => void react(m, e)}
              onOpenPhotos={(urls, index) => setLightbox({ urls, index })}
              onJumpTo={jumpTo}
            />
          )
        )}

        {partnerTyping && (
          <div className="typing-dots" style={{ alignSelf: 'flex-start', marginTop: 8 }} aria-label={`${partnerName} is typing`}>
            <span /><span /><span />
          </div>
        )}
      </div>

      {/* Automatic non-intrusive rating prompt */}
      {!conversation?.participant?.isTeam && ratingState?.shouldPrompt && !ratingState?.myRating && (
        <div
          className="card"
          style={{
            padding: '12px 14px',
            marginBottom: 10,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 13 }}>
            <strong>How was chatting with {partnerName}?</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`Rate ${value} stars`}
                onClick={() => setInlineScore(value)}
                style={{ border: 'none', background: 'transparent', padding: 2, cursor: 'pointer' }}
              >
                <Star
                  size={20}
                  color={value <= inlineScore ? 'var(--gold)' : 'var(--border)'}
                  fill={value <= inlineScore ? 'var(--gold)' : 'none'}
                />
              </button>
            ))}
            {inlineScore > 0 && (
              <button
                type="button"
                className="btn-primary"
                style={{ padding: '5px 12px', fontSize: 12 }}
                disabled={ratingSaving}
                onClick={() => void submitRating(inlineScore)}
              >
                Submit
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '5px 10px', fontSize: 12, color: 'var(--muted)' }}
              onClick={() => void dismissRating()}
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {/* Composer */}
      {!pendingForMe && (
        <ChatComposer
          lockedReason={lockedReason}
          replyTo={replyTo}
          replyToName={replyTo ? (replyTo.senderId === userId ? 'yourself' : partnerName) : ''}
          editing={editing}
          gifsEnabled={gifsEnabled}
          busy={busy}
          photosLeft={quota ? quota.remaining : null}
          onCancelContext={() => {
            setReplyTo(null);
            setEditing(null);
          }}
          onSendText={sendText}
          onSaveEdit={(t) => void saveEdit(t)}
          onSendPhotos={(files, caption) => void sendPhotos(files, caption)}
          onOpenGifs={() => setGifOpen(true)}
          onSendVoice={(b, d, w) => void sendVoice(b, d, w)}
          onTyping={onTyping}
          onError={(m) => showToast(m, 'error')}
        />
      )}

      {gifOpen && <GifPicker onPick={sendGif} onClose={() => setGifOpen(false)} />}
      {lightbox && (
        <ImageLightbox
          urls={lightbox.urls}
          index={lightbox.index}
          onIndex={(i) => setLightbox({ ...lightbox, index: i })}
          onClose={() => setLightbox(null)}
        />
      )}
      {ratingModalOpen && (
        <ChatRatingModal
          partnerName={partnerName}
          initialScore={ratingState?.myRating?.score ?? 0}
          isEdit={Boolean(ratingState?.myRating)}
          saving={ratingSaving}
          onSubmit={(score) => void submitRating(score)}
          onClose={() => setRatingModalOpen(false)}
        />
      )}
      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(false)} role="dialog" aria-label="Delete chat">
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380, padding: 22 }}>
            <h3 style={{ fontSize: 18, marginBottom: 8 }}>Delete this chat?</h3>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 18 }}>
              The conversation with {partnerName} is removed from your Messages. They keep their copy.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(false)}>Cancel</button>
              <button type="button" className="btn-primary" onClick={() => void deleteChat()}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HeaderText({ name, subtitle, typing, team = false }: { name: string; subtitle: string; typing: boolean; team?: boolean }) {
  return (
    <div style={{ minWidth: 0 }}>
      <strong style={{ fontSize: 15, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {name}
        {team && <span className="chip" style={{ marginLeft: 6, fontSize: 10, padding: '1px 7px' }}>Team</span>}
      </strong>
      <div style={{ fontSize: 11, color: typing || subtitle === 'Online' ? 'var(--success)' : 'var(--muted)' }}>{subtitle}</div>
    </div>
  );
}

/** A crash while rendering a thread shows what went wrong instead of a blank page. */
class ThreadBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('Chat thread crashed', error, info.componentStack);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card" style={{ maxWidth: 720, margin: '24px auto', padding: 20 }}>
        <strong>This chat could not be shown.</strong>
        <p style={{ color: 'var(--muted)', fontSize: 13, margin: '8px 0 14px', overflowWrap: 'anywhere' }}>{this.state.error.message}</p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Reload chat</button>
      </div>
    );
  }
}

export function ChatThreadPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  return (
    <ThreadBoundary key={conversationId}>
      <ChatThread />
    </ThreadBoundary>
  );
}
