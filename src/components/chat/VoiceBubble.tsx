import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration } from '../../utils/chatTime';

/** A voice message: play/pause, loudness bars that fill as it plays, the length. */
export function VoiceBubble({
  url,
  durationMs,
  waveform,
}: {
  url: string;
  durationMs?: number | null;
  waveform?: string | null;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const bars = (waveform || '').split('').map((c) => Math.min(9, Math.max(0, Number(c) || 0)));
  const shown = bars.length ? bars : Array.from({ length: 28 }, (_, i) => 2 + ((i * 5) % 6));

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = () => {
    let audio = audioRef.current;
    if (!audio) {
      audio = new Audio(url);
      audio.addEventListener('timeupdate', () => {
        const total = audio!.duration && isFinite(audio!.duration) ? audio!.duration * 1000 : durationMs || 0;
        setElapsed(audio!.currentTime * 1000);
        setProgress(total ? Math.min(1, (audio!.currentTime * 1000) / total) : 0);
      });
      audio.addEventListener('ended', () => {
        setPlaying(false);
        setProgress(0);
        setElapsed(0);
      });
      audio.addEventListener('pause', () => setPlaying(false));
      audio.addEventListener('play', () => setPlaying(true));
      audioRef.current = audio;
    }
    if (audio.paused) void audio.play().catch(() => setPlaying(false));
    else audio.pause();
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 190 }}>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
        style={{ width: 34, height: 34, borderRadius: '50%', border: 'none', background: 'var(--coral)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0 }}
      >
        {playing ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, height: 28, flex: 1 }}>
        {shown.map((h, i) => (
          <span
            key={i}
            style={{
              width: 3,
              height: 4 + h * 2.4,
              borderRadius: 2,
              background: i / shown.length <= progress ? 'var(--coral)' : 'var(--muted)',
              opacity: i / shown.length <= progress ? 1 : 0.45,
            }}
          />
        ))}
      </div>
      <span style={{ fontSize: 11, color: 'var(--muted)', minWidth: 30, textAlign: 'right' }}>
        {formatDuration(playing || elapsed ? elapsed : durationMs || 0)}
      </span>
    </div>
  );
}
