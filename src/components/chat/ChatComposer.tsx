import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Mic, Send, Smile, Sticker, Trash2, X } from 'lucide-react';
import type { ChatMessage } from '../../types/api';
import { formatDuration } from '../../utils/chatTime';
import { COMPOSER_EMOJI } from './chatEmoji';
import { previewOf } from './MessageBubble';

const MAX_PHOTOS = 5;
const MAX_VOICE_MS = 5 * 60 * 1000;
const MIN_VOICE_MS = 600;

/** Voice is recorded as AAC in MP4 (what the server labels it and the app plays). */
const VOICE_MIME = 'audio/mp4';
function canRecordVoice(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    MediaRecorder.isTypeSupported(VOICE_MIME)
  );
}

export interface ChatComposerProps {
  /** When set the composer is locked and shows this instead of the field. */
  lockedReason: string | null;
  replyTo: ChatMessage | null;
  replyToName: string;
  editing: ChatMessage | null;
  gifsEnabled: boolean;
  busy: boolean;
  photosLeft: number | null;
  onCancelContext: () => void;
  onSendText: (text: string) => void;
  onSaveEdit: (text: string) => void;
  onSendPhotos: (files: File[], caption: string) => void;
  onOpenGifs: () => void;
  onSendVoice: (blob: Blob, durationMs: number, waveform: string) => void;
  onTyping: () => void;
  onError: (message: string) => void;
}

export function ChatComposer(props: ChatComposerProps) {
  const {
    lockedReason, replyTo, replyToName, editing, gifsEnabled, busy, photosLeft,
    onCancelContext, onSendText, onSaveEdit, onSendPhotos, onOpenGifs, onSendVoice, onTyping, onError,
  } = props;

  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const emojiRef = useRef<HTMLDivElement | null>(null);

  const voiceAllowed = useMemo(canRecordVoice, []);
  const recorder = useVoiceRecorder(onError);

  // Five minutes is the most a voice message can be: send what we have.
  useEffect(() => {
    if (!recorder.limitHit) return;
    void recorder.finish().then((clip) => clip && onSendVoice(clip.blob, clip.durationMs, clip.waveform));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.limitHit]);

  // Editing loads the message into the field; leaving it clears the field.
  useEffect(() => {
    if (editing) {
      setText(editing.content);
      inputRef.current?.focus();
    }
  }, [editing]);
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  useEffect(() => {
    if (!emojiOpen) return;
    const close = (e: MouseEvent) => {
      if (!emojiRef.current?.contains(e.target as Node)) setEmojiOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [emojiOpen]);

  // Grow with the text, up to about five lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  if (lockedReason) {
    return (
      <div className="card" style={{ padding: '12px 16px', marginTop: 10, fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
        {lockedReason}
      </div>
    );
  }

  const trimmed = text.trim();
  const canSend = !busy && (photos.length > 0 || trimmed.length > 0);

  const submit = () => {
    if (!canSend) return;
    if (editing) {
      onSaveEdit(trimmed);
    } else if (photos.length > 0) {
      onSendPhotos(photos, trimmed);
      setPhotos([]);
    } else {
      onSendText(trimmed);
    }
    setText('');
    setEmojiOpen(false);
  };

  const pickFiles = (list: FileList | null) => {
    if (!list) return;
    const images = Array.from(list).filter((f) => f.type.startsWith('image/'));
    const room = MAX_PHOTOS - photos.length;
    if (images.length > room) onError(`You can send up to ${MAX_PHOTOS} photos at a time.`);
    setPhotos((prev) => [...prev, ...images.slice(0, Math.max(0, room))]);
    if (fileRef.current) fileRef.current.value = '';
  };

  const insertEmoji = (emoji: string) => {
    const el = inputRef.current;
    if (!el) {
      setText((t) => t + emoji);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    onTyping();
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  // ---- voice recording bar
  if (recorder.state !== 'idle') {
    return (
      <div className="card" style={{ marginTop: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="icon-circle-btn" aria-label="Discard recording" onClick={recorder.cancel}>
          <Trash2 size={17} />
        </button>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--coral)', animation: 'chat-pulse 1.1s ease-in-out infinite' }} />
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{formatDuration(recorder.elapsedMs)}</span>
        <span style={{ flex: 1, fontSize: 12, color: 'var(--muted)' }}>
          {recorder.state === 'starting' ? 'Allow the microphone…' : 'Recording…'}
        </span>
        <button
          type="button"
          className="btn-primary"
          aria-label="Send voice message"
          disabled={recorder.state !== 'recording'}
          onClick={async () => {
            const clip = await recorder.finish();
            if (clip) onSendVoice(clip.blob, clip.durationMs, clip.waveform);
          }}
          style={{ padding: '9px 14px' }}
        >
          <Send size={16} />
        </button>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 10, position: 'relative' }}>
      {(replyTo || editing) && (
        <div className="card" style={{ padding: '8px 12px', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10, borderLeft: '3px solid var(--coral)' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--coral)' }}>
              {editing ? 'Editing message' : `Replying to ${replyToName}`}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {previewOf((editing ?? replyTo)!)}
            </div>
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            aria-label="Cancel"
            onClick={() => {
              if (editing) setText('');
              onCancelContext();
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {photos.length > 0 && (
        <div className="card" style={{ padding: 8, marginBottom: 6, display: 'flex', gap: 8, overflowX: 'auto' }}>
          {previews.map((src, i) => (
            <div key={src} style={{ position: 'relative', flexShrink: 0 }}>
              <img src={src} alt="" style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', display: 'block' }} />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%', border: 'none', background: 'var(--plum)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
              >
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {emojiOpen && (
        <div ref={emojiRef} className="card" style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: 8, padding: 8, display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 2, zIndex: 20, boxShadow: 'var(--shadow-lg)' }}>
          {COMPOSER_EMOJI.map((e) => (
            <button key={e} type="button" className="msg-emoji-btn" onClick={() => insertEmoji(e)}>
              {e}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
        <div className="chat-pill" style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: 2, padding: '4px 6px' }}>
          <button type="button" className="chat-pill-btn" aria-label="Emoji" onClick={() => setEmojiOpen((o) => !o)}>
            <Smile size={19} />
          </button>
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            placeholder={photos.length ? 'Add a caption…' : 'Type a message…'}
            maxLength={2000}
            onChange={(e) => {
              setText(e.target.value);
              if (!editing) onTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
              if (e.key === 'Escape' && (editing || replyTo)) {
                if (editing) setText('');
                onCancelContext();
              }
            }}
            style={{ flex: 1, resize: 'none', border: 'none', outline: 'none', background: 'transparent', color: 'var(--text)', font: 'inherit', fontSize: 14, padding: '9px 6px', maxHeight: 120 }}
          />
          {!editing && (
            <>
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => pickFiles(e.target.files)} />
              <button
                type="button"
                className="chat-pill-btn"
                aria-label="Send photos"
                title={photosLeft !== null && photosLeft <= 0 ? "You've used today's photo allowance" : 'Send photos'}
                disabled={photosLeft !== null && photosLeft <= 0}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus size={19} />
              </button>
              {gifsEnabled && (
                <button type="button" className="chat-pill-btn" aria-label="Send a GIF" onClick={onOpenGifs}>
                  <Sticker size={19} />
                </button>
              )}
            </>
          )}
        </div>

        {!canSend && !editing && voiceAllowed ? (
          <button type="button" className="chat-send" aria-label="Record a voice message" onClick={() => void recorder.start()}>
            <Mic size={19} />
          </button>
        ) : (
          <button type="button" className="chat-send" aria-label={editing ? 'Save edit' : 'Send'} disabled={!canSend} onClick={submit}>
            <Send size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Records one voice clip with MediaRecorder, sampling the mic level into the
 * 0-9 loudness bars the server stores. Only offered where the browser records
 * MP4/AAC, the format the app plays.
 */
function useVoiceRecorder(onError: (m: string) => void) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording'>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [limitHit, setLimitHit] = useState(false);
  const rec = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    chunks: Blob[];
    startedAt: number;
    levels: number[];
    timer: number;
    ctx: AudioContext | null;
    cancelled: boolean;
  } | null>(null);

  const teardown = () => {
    const r = rec.current;
    if (!r) return;
    window.clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop());
    void r.ctx?.close().catch(() => {});
    rec.current = null;
    setState('idle');
    setElapsedMs(0);
    setLimitHit(false);
  };

  useEffect(() => teardown, []);

  const start = async () => {
    if (state !== 'idle') return;
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream, { mimeType: VOICE_MIME });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

      let analyser: AnalyserNode | null = null;
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioContext();
        const source = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
      } catch {
        // no level meter: the clip still records, with a flat waveform
      }

      const levels: number[] = [];
      const buf = analyser ? new Uint8Array(analyser.fftSize) : null;
      const startedAt = Date.now();
      const timer = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        setElapsedMs(elapsed);
        if (analyser && buf) {
          analyser.getByteTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
          levels.push(Math.min(9, Math.round((peak / 128) * 14)));
        }
        if (elapsed >= MAX_VOICE_MS) {
          window.clearInterval(timer);
          setLimitHit(true);
        }
      }, 100);

      rec.current = { recorder, stream, chunks, startedAt, levels, timer, ctx, cancelled: false };
      recorder.start();
      setState('recording');
    } catch {
      onError('Microphone access was blocked. Allow it in your browser to send voice messages.');
      teardown();
    }
  };

  const finish = (): Promise<{ blob: Blob; durationMs: number; waveform: string } | null> =>
    new Promise((resolve) => {
      const r = rec.current;
      if (!r) return resolve(null);
      const durationMs = Date.now() - r.startedAt;
      r.recorder.onstop = () => {
        const blob = new Blob(r.chunks, { type: VOICE_MIME });
        const levels = r.levels;
        teardown();
        if (durationMs < MIN_VOICE_MS) {
          onError('That was too short. Hold on a little longer.');
          return resolve(null);
        }
        // Squeeze the 10-per-second samples into at most 48 bars.
        const bars = Math.min(48, Math.max(8, Math.round(durationMs / 250)));
        const out: number[] = [];
        for (let i = 0; i < bars; i++) {
          const from = Math.floor((i * levels.length) / bars);
          const to = Math.max(from + 1, Math.floor(((i + 1) * levels.length) / bars));
          const slice = levels.slice(from, to);
          out.push(slice.length ? Math.max(...slice) : 1);
        }
        resolve({ blob, durationMs, waveform: out.join('') });
      };
      r.recorder.stop();
    });

  const cancel = () => {
    const r = rec.current;
    if (r) {
      r.cancelled = true;
      r.recorder.onstop = null;
      try {
        r.recorder.stop();
      } catch {
        // already stopped
      }
    }
    teardown();
  };

  return { state, elapsedMs, limitHit, start, finish, cancel };
}
