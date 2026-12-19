import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCheck, Copy, CornerUpLeft, MoreHorizontal, Pencil, SmilePlus, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../../types/api';
import { formatClockTime } from '../../utils/chatTime';
import { QUICK_REACTIONS } from './chatEmoji';
import { LinkText } from './LinkText';
import { VoiceBubble } from './VoiceBubble';

const DELETE_WINDOW_MS = 5 * 60 * 1000;

export function canEditMessage(m: ChatMessage, myId: string | null): boolean {
  return !!myId && m.senderId === myId && !m.isDeleted && m.messageType === 'TEXT' && !m.id.startsWith('local-');
}

export function canDeleteMessage(m: ChatMessage, myId: string | null): boolean {
  return (
    !!myId &&
    m.senderId === myId &&
    !m.isDeleted &&
    !m.id.startsWith('local-') &&
    Date.now() - new Date(m.sentAt).getTime() <= DELETE_WINDOW_MS
  );
}

/** What a replied-to message looks like in the quote strip. */
export function previewOf(m: ChatMessage): string {
  if (m.isDeleted) return 'This message was deleted';
  if (m.messageType === 'IMAGE') return m.content || ((m.attachmentUrls?.length ?? 0) > 1 ? 'Photos' : 'Photo');
  if (m.messageType === 'GIF') return 'GIF';
  if (m.messageType === 'AUDIO') return 'Voice message';
  return m.content;
}

export function MessageBubble({
  message,
  mine,
  myId,
  partnerName,
  grouped,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onOpenPhotos,
  onJumpTo,
}: {
  message: ChatMessage;
  mine: boolean;
  myId: string | null;
  partnerName: string;
  /** Same sender as the bubble above: tighter gap. */
  grouped: boolean;
  onReply: (m: ChatMessage) => void;
  onEdit: (m: ChatMessage) => void;
  onDelete: (m: ChatMessage) => void;
  onReact: (m: ChatMessage, emoji: string) => void;
  onOpenPhotos: (urls: string[], index: number) => void;
  onJumpTo: (messageId: string) => void;
}) {
  const [menu, setMenu] = useState<'none' | 'react' | 'more'>('none');
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const pending = message.id.startsWith('local-');
  const urls = message.attachmentUrls ?? [];
  const reactions = (message.reactions ?? []).filter((r) => r.count > 0);

  useEffect(() => {
    if (menu === 'none') return;
    const close = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenu('none');
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const tick = !mine ? null : pending ? (
    <Check size={13} style={{ opacity: 0.4 }} />
  ) : message.status === 'READ' ? (
    <CheckCheck size={14} color="#3B9AE1" aria-label="Read" />
  ) : message.status === 'DELIVERED' ? (
    <CheckCheck size={14} style={{ opacity: 0.55 }} aria-label="Delivered" />
  ) : (
    <Check size={13} style={{ opacity: 0.55 }} aria-label="Sent" />
  );

  const media = (() => {
    if (message.isDeleted) return null;
    if (message.messageType === 'AUDIO' && urls[0]) {
      return <VoiceBubble url={urls[0]} durationMs={message.durationMs} waveform={message.waveform} />;
    }
    if (message.messageType === 'GIF' && urls[0]) {
      return <img src={urls[0]} alt="GIF" style={{ maxWidth: 240, width: '100%', borderRadius: 12, display: 'block' }} />;
    }
    if (message.messageType === 'IMAGE' && urls.length) {
      const cols = urls.length === 1 ? 1 : 2;
      return (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 3, width: urls.length === 1 ? 'min(260px, 100%)' : 'min(300px, 100%)' }}>
          {urls.slice(0, 4).map((url, i) => (
            <button
              key={url + i}
              type="button"
              onClick={() => onOpenPhotos(urls, i)}
              aria-label={`Open photo ${i + 1}`}
              style={{ position: 'relative', border: 'none', padding: 0, background: 'var(--surface-alt)', borderRadius: 10, overflow: 'hidden', cursor: 'zoom-in', aspectRatio: urls.length === 1 ? '4/3' : '1/1' }}
            >
              <img src={url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              {i === 3 && urls.length > 4 && (
                <span style={{ position: 'absolute', inset: 0, background: 'rgba(43,27,61,0.55)', color: '#fff', fontWeight: 700, fontSize: 20, display: 'grid', placeItems: 'center' }}>
                  +{urls.length - 4}
                </span>
              )}
            </button>
          ))}
        </div>
      );
    }
    return null;
  })();

  const showText = !message.isDeleted && message.content && message.messageType !== 'AUDIO' && message.messageType !== 'GIF';

  return (
    <div
      ref={wrapRef}
      id={`msg-${message.id}`}
      className="msg-row"
      style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', marginTop: grouped ? 2 : 10, display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexDirection: mine ? 'row-reverse' : 'row' }}>
        <div
          style={{
            background: mine ? 'var(--chat-mine)' : 'var(--surface-alt)',
            border: mine ? '1px solid var(--chat-mine-border)' : '1px solid var(--border)',
            padding: media && !showText && !message.replyToMessageId ? 5 : '8px 12px',
            borderRadius: 16,
            borderTopRightRadius: mine && grouped ? 6 : 16,
            borderTopLeftRadius: !mine && grouped ? 6 : 16,
            opacity: pending ? 0.7 : 1,
            minWidth: 0,
          }}
        >
          {message.replyToMessageId && (
            <button
              type="button"
              onClick={() => onJumpTo(message.replyToMessageId!)}
              style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', borderLeft: '3px solid var(--coral)', background: 'rgba(43,27,61,0.07)', borderRadius: 8, padding: '4px 8px', marginBottom: 6, cursor: 'pointer', color: 'inherit' }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--coral)' }}>
                {message.replyToSenderName || partnerName}
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 240 }}>
                {message.replyToContent || 'Message'}
              </div>
            </button>
          )}

          {message.isDeleted ? (
            <div style={{ fontSize: 13, fontStyle: 'italic', color: 'var(--muted)' }}>
              {mine ? 'You deleted this message' : 'This message was deleted'}
            </div>
          ) : (
            <>
              {media && <div style={{ marginBottom: showText ? 6 : 0 }}>{media}</div>}
              {showText && (
                <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  <LinkText text={message.content} />
                </div>
              )}
              {message.actionRoute && message.actionLabel && (
                <Link to={message.actionRoute} className="btn-secondary" style={{ marginTop: 8, padding: '6px 12px', fontSize: 12 }}>
                  {message.actionLabel}
                </Link>
              )}
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--muted)', marginTop: 3 }}>
            {message.isEdited && !message.isDeleted && <span>edited</span>}
            <span>{formatClockTime(message.sentAt)}</span>
            {tick}
          </div>
        </div>

        {!message.isDeleted && !pending && (
          <div className="msg-actions" style={{ position: 'relative', display: 'flex', gap: 2 }}>
            <button type="button" className="msg-action-btn" aria-label="React" onClick={() => setMenu(menu === 'react' ? 'none' : 'react')}>
              <SmilePlus size={15} />
            </button>
            <button type="button" className="msg-action-btn" aria-label="Reply" onClick={() => onReply(message)}>
              <CornerUpLeft size={15} />
            </button>
            <button type="button" className="msg-action-btn" aria-label="More" onClick={() => setMenu(menu === 'more' ? 'none' : 'more')}>
              <MoreHorizontal size={15} />
            </button>

            {menu === 'react' && (
              <div className="msg-popover" style={{ [mine ? 'right' : 'left']: 0, flexDirection: 'row', gap: 2 }}>
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="msg-emoji-btn"
                    onClick={() => {
                      setMenu('none');
                      onReact(message, emoji);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
            {menu === 'more' && (
              <div className="msg-popover" style={{ [mine ? 'right' : 'left']: 0, flexDirection: 'column', minWidth: 140 }}>
                {message.messageType === 'TEXT' && (
                  <button
                    type="button"
                    className="msg-menu-item"
                    onClick={() => {
                      setMenu('none');
                      void navigator.clipboard?.writeText(message.content);
                    }}
                  >
                    <Copy size={14} /> Copy
                  </button>
                )}
                {canEditMessage(message, myId) && (
                  <button type="button" className="msg-menu-item" onClick={() => { setMenu('none'); onEdit(message); }}>
                    <Pencil size={14} /> Edit
                  </button>
                )}
                {canDeleteMessage(message, myId) && (
                  <button type="button" className="msg-menu-item" style={{ color: 'var(--coral)' }} onClick={() => { setMenu('none'); onDelete(message); }}>
                    <Trash2 size={14} /> Delete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {reactions.length > 0 && !message.isDeleted && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 3 }}>
          {reactions.map((r) => {
            const mineReacted = !!myId && r.userIds.includes(myId);
            return (
              <button
                key={r.emoji}
                type="button"
                onClick={() => onReact(message, r.emoji)}
                aria-label={`${r.emoji} ${r.count}${mineReacted ? ', you reacted' : ''}`}
                style={{
                  border: `1px solid ${mineReacted ? 'var(--coral)' : 'var(--border)'}`,
                  background: mineReacted ? 'var(--chip)' : 'var(--card)',
                  borderRadius: 999,
                  padding: '1px 8px',
                  fontSize: 12,
                  cursor: 'pointer',
                  color: 'var(--text)',
                }}
              >
                {r.emoji} {r.count > 1 ? r.count : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
