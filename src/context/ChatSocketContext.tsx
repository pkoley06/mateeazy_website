import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Client } from '@stomp/stompjs';
import { chatApi, notificationsApi } from '../api/endpoints';
import { getStoredToken } from '../api/client';
import { ENV } from '../config/env';
import type { ChatMessage, ConversationRequestStatus, MessageReaction } from '../types/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { syncWebPush } from '../config/webPush';

/** What the per-user chat queues deliver, normalised into one stream. */
export type ChatEvent =
  | { kind: 'message'; conversationId: string; message: ChatMessage }
  | {
      kind: 'receipt';
      conversationId: string;
      messageIds: string[];
      status: 'DELIVERED' | 'READ';
      at?: string;
    }
  | {
      kind: 'updated';
      conversationId: string;
      messageId: string;
      content: string;
      isEdited: boolean;
      editedAt?: string | null;
      isDeleted: boolean;
      reactions: MessageReaction[];
    }
  | {
      kind: 'request';
      conversationId: string;
      requestStatus: ConversationRequestStatus;
      initiatorUserId?: string | null;
    }
  | { kind: 'typing'; conversationId: string; userId: string; typing: boolean }
  /** A push-style notification (comment, like, match...) arriving live. */
  | { kind: 'notification'; payload: Record<string, string> };

type Listener = (event: ChatEvent) => void;

interface ChatSocketValue {
  connected: boolean;
  /** Unread messages across every conversation, for the nav badge. */
  unreadTotal: number;
  refreshUnread: () => void;
  /** Unread notifications (the bell), not chats. */
  notificationUnread: number;
  refreshNotificationUnread: () => void;
  subscribe: (listener: Listener) => () => void;
  /** Tell the other person you are (or stopped) typing. Nothing is stored. */
  sendTyping: (conversationId: string, typing: boolean) => void;
}

const ChatSocketContext = createContext<ChatSocketValue | null>(null);

/**
 * One STOMP connection for the whole signed-in session, shared by the inbox,
 * the open thread and the nav badge (the app does the same with a single
 * socket provider). Listeners get decoded events; a failing socket never
 * breaks chat, since every action also has a REST path.
 */
export function ChatSocketProvider({ children }: { children: React.ReactNode }) {
  const { status, userId } = useAuth();
  const [connected, setConnected] = useState(false);
  const { showToast } = useToast();
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [notificationUnread, setNotificationUnread] = useState(0);
  const notifTimer = useRef<number | null>(null);
  const listeners = useRef(new Set<Listener>());
  const clientRef = useRef<Client | null>(null);
  const unreadTimer = useRef<number | null>(null);

  const refreshUnread = useCallback(() => {
    if (unreadTimer.current) window.clearTimeout(unreadTimer.current);
    // Several frames often land together; one refetch is enough.
    unreadTimer.current = window.setTimeout(() => {
      chatApi
        .getConversations()
        .then((list) =>
          setUnreadTotal(
            list.reduce((sum, c) => sum + (c.requestStatus === 'REJECTED' ? 0 : c.unreadCount || 0), 0)
          )
        )
        .catch(() => {});
    }, 250);
  }, []);

  const refreshNotificationUnread = useCallback(() => {
    if (notifTimer.current) window.clearTimeout(notifTimer.current);
    notifTimer.current = window.setTimeout(() => {
      notificationsApi
        .unreadCount()
        .then((r) => setNotificationUnread(r.count || 0))
        .catch(() => {});
    }, 250);
  }, []);

  const emit = useCallback((event: ChatEvent) => {
    listeners.current.forEach((l) => {
      try {
        l(event);
      } catch {
        // one bad listener must not starve the rest
      }
    });
  }, []);

  useEffect(() => {
    if (status !== 'authenticated' || !userId) return;
    const token = getStoredToken();
    if (!token) return;

    refreshUnread();
    refreshNotificationUnread();
    void syncWebPush();

    const client = new Client({
      brokerURL: ENV.apiBaseUrl.replace(/^http/, 'ws') + '/ws-comments/websocket',
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 5000,
      onConnect: () => {
        setConnected(true);
        client.subscribe('/user/queue/messages', (frame) => {
          const message = safeParse<ChatMessage>(frame.body);
          if (!message?.id) return;
          emit({ kind: 'message', conversationId: message.conversationId, message });
          refreshUnread();
        });
        client.subscribe('/user/queue/messages/status', (frame) => {
          const p = safeParse<Record<string, unknown>>(frame.body);
          if (!p) return;
          const conversationId = String(p.conversationId ?? '');
          if (p.type === 'MESSAGE_UPDATED') {
            emit({
              kind: 'updated',
              conversationId,
              messageId: String(p.messageId ?? ''),
              content: String(p.content ?? ''),
              isEdited: p.isEdited === true,
              editedAt: (p.editedAt as string | null) ?? null,
              isDeleted: p.isDeleted === true,
              reactions: (p.reactions as MessageReaction[]) ?? [],
            });
          } else if (p.type === 'REQUEST_STATUS_CHANGED') {
            emit({
              kind: 'request',
              conversationId,
              requestStatus: p.requestStatus as ConversationRequestStatus,
              initiatorUserId: (p.initiatorUserId as string | undefined) ?? null,
            });
            refreshUnread();
          } else if (p.status === 'DELIVERED' || p.status === 'READ') {
            emit({
              kind: 'receipt',
              conversationId,
              messageIds: ((p.messageIds as unknown[]) ?? []).map(String),
              status: p.status,
              at: (p.readAt ?? p.deliveredAt) as string | undefined,
            });
          }
        });
        client.subscribe('/user/queue/notifications', (frame) => {
          const payload = safeParse<Record<string, string>>(frame.body);
          if (!payload) return;
          // Chats have their own badge and screen; everything else lights the bell.
          if (payload.type === 'CHAT_MESSAGE' || payload.type === 'CHAT_MESSAGE_REACTION') return;
          emit({ kind: 'notification', payload });
          refreshNotificationUnread();
          if (window.location.pathname !== '/notifications' && (payload.title || payload.body)) {
            showToast([payload.title, payload.body].filter(Boolean).join(': '), 'info');
          }
        });
        client.subscribe('/user/queue/typing', (frame) => {
          const p = safeParse<{ conversationId: string; userId: string; typing: boolean }>(frame.body);
          if (p?.conversationId) {
            emit({ kind: 'typing', conversationId: p.conversationId, userId: p.userId, typing: p.typing === true });
          }
        });
      },
      onWebSocketClose: () => setConnected(false),
      onStompError: () => setConnected(false),
    });
    clientRef.current = client;
    client.activate();

    return () => {
      clientRef.current = null;
      setConnected(false);
      void client.deactivate();
      if (unreadTimer.current) window.clearTimeout(unreadTimer.current);
      if (notifTimer.current) window.clearTimeout(notifTimer.current);
    };
  }, [status, userId, emit, refreshUnread, refreshNotificationUnread, showToast]);

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const sendTyping = useCallback((conversationId: string, typing: boolean) => {
    const client = clientRef.current;
    if (!client?.connected) return;
    client.publish({
      destination: '/app/chat.typing',
      body: JSON.stringify({ conversationId, typing }),
    });
  }, []);

  const value = useMemo(
    () => ({ connected, unreadTotal, refreshUnread, notificationUnread, refreshNotificationUnread, subscribe, sendTyping }),
    [connected, unreadTotal, refreshUnread, notificationUnread, refreshNotificationUnread, subscribe, sendTyping]
  );

  return <ChatSocketContext.Provider value={value}>{children}</ChatSocketContext.Provider>;
}

export function useChatSocket(): ChatSocketValue {
  const ctx = useContext(ChatSocketContext);
  if (!ctx) throw new Error('useChatSocket must be used inside ChatSocketProvider');
  return ctx;
}

function safeParse<T>(body: string): T | null {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}
