import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { chatApi } from '../../api/endpoints';
import type { ChatGif } from '../../types/api';

/** Trending and searchable GIFs; picking one sends it straight away. */
export function GifPicker({
  onPick,
  onClose,
}: {
  onPick: (gif: ChatGif) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<ChatGif[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(async (q: string, pos: string | null) => {
    const id = ++requestId.current;
    setLoading(true);
    setFailed(false);
    try {
      const page = await chatApi.searchGifs(q, pos);
      if (id !== requestId.current) return;
      setGifs((prev) => (pos ? [...prev, ...page.results] : page.results));
      setNext(page.next ?? null);
    } catch {
      if (id === requestId.current) setFailed(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void load(query, null), query ? 350 : 0);
    return () => window.clearTimeout(t);
  }, [query, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-label="Choose a GIF">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520, width: '100%', maxHeight: '80vh', display: 'flex', flexDirection: 'column', padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--muted)' }} />
            <input
              className="input-well"
              autoFocus
              placeholder="Search GIFs"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ paddingLeft: 34 }}
            />
          </div>
          <button type="button" className="icon-circle-btn" aria-label="Close" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', flex: 1, columnCount: 3, columnGap: 6 }}>
          {gifs.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onPick(g)}
              aria-label="Send this GIF"
              style={{ display: 'block', width: '100%', marginBottom: 6, border: 'none', padding: 0, borderRadius: 10, overflow: 'hidden', cursor: 'pointer', background: 'var(--surface-alt)', breakInside: 'avoid' }}
            >
              <img src={g.previewUrl} alt="" loading="lazy" style={{ width: '100%', display: 'block', aspectRatio: g.width && g.height ? `${g.width}/${g.height}` : undefined }} />
            </button>
          ))}
        </div>
        {loading && <div style={{ textAlign: 'center', padding: 12, color: 'var(--muted)', fontSize: 13 }}>Loading…</div>}
        {failed && <div style={{ textAlign: 'center', padding: 12, color: 'var(--muted)', fontSize: 13 }}>Couldn't load GIFs. Try again.</div>}
        {!loading && !failed && gifs.length === 0 && (
          <div style={{ textAlign: 'center', padding: 12, color: 'var(--muted)', fontSize: 13 }}>No GIFs found.</div>
        )}
        {!loading && next && (
          <button type="button" className="btn-secondary" style={{ marginTop: 8 }} onClick={() => void load(query, next)}>
            Load more
          </button>
        )}
        <div style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'center', marginTop: 8 }}>Powered by Tenor</div>
      </div>
    </div>
  );
}
