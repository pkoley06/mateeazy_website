import { useState } from 'react';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';

interface MediaItem {
  url: string;
  video: boolean;
}

/** Photos first, then the room's videos, in one gallery. */
export function PhotoGallery({
  photos,
  videos = [],
  alt = 'Photo',
  aspect = '16/10',
}: {
  photos: string[];
  videos?: string[];
  alt?: string;
  aspect?: string;
}) {
  const [index, setIndex] = useState(0);
  const [lightbox, setLightbox] = useState(false);

  const media: MediaItem[] = [
    ...photos.map((url) => ({ url, video: false })),
    ...videos.map((url) => ({ url, video: true })),
  ];

  if (!media.length) {
    return (
      <div
        style={{
          width: '100%',
          aspectRatio: aspect,
          borderRadius: 'var(--radius-lg)',
          background: 'var(--surface-alt)',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--muted)',
          fontSize: 14,
        }}
      >
        No photos uploaded
      </div>
    );
  }

  const prev = () => setIndex((i) => (i - 1 + media.length) % media.length);
  const next = () => setIndex((i) => (i + 1) % media.length);
  const current = media[index];

  const navButton = (side: 'left' | 'right', label: string, run: () => void) => (
    <button
      type="button"
      onClick={run}
      aria-label={label}
      style={{
        position: 'absolute',
        [side]: 10,
        top: '50%',
        transform: 'translateY(-50%)',
        width: 36,
        height: 36,
        borderRadius: '50%',
        border: 'none',
        background: 'rgba(43,27,61,0.65)',
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        zIndex: 2,
      }}
    >
      {side === 'left' ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
    </button>
  );

  return (
    <>
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: aspect,
          borderRadius: 'var(--radius-lg)',
          overflow: 'hidden',
          background: 'var(--surface-alt)',
        }}
      >
        {current.video ? (
          <video
            key={current.url}
            src={current.url}
            controls
            playsInline
            preload="metadata"
            style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
          />
        ) : (
          <img
            src={current.url}
            alt={alt}
            onClick={() => setLightbox(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in' }}
          />
        )}
        {media.length > 1 && (
          <>
            {navButton('left', 'Previous', prev)}
            {navButton('right', 'Next', next)}
            <div
              style={{
                position: 'absolute',
                top: 10,
                right: 12,
                background: 'rgba(43,27,61,0.7)',
                color: '#fff',
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                pointerEvents: 'none',
              }}
            >
              {index + 1} / {media.length}
            </div>
          </>
        )}
      </div>

      {media.length > 1 && (
        <div style={{ display: 'flex', gap: 10, marginTop: 10, overflowX: 'auto', paddingBottom: 2 }}>
          {media.map((m, i) => (
            <button
              key={`${m.url}-${i}`}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={m.video ? 'Show video' : 'Show photo'}
              style={{
                position: 'relative',
                padding: 0,
                border: i === index ? '2.5px solid var(--coral)' : '1.5px solid var(--border)',
                borderRadius: 12,
                overflow: 'hidden',
                width: 68,
                height: 68,
                flexShrink: 0,
                background: 'var(--surface-alt)',
              }}
            >
              {m.video ? (
                <>
                  <video src={`${m.url}#t=0.1`} preload="metadata" muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(43,27,61,0.35)', color: '#fff' }}>
                    <Play size={18} fill="#fff" />
                  </span>
                </>
              ) : (
                <img src={m.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              )}
            </button>
          ))}
        </div>
      )}

      {lightbox && !current.video && (
        <div
          className="modal-backdrop"
          style={{ alignItems: 'center', zIndex: 90 }}
          onClick={() => setLightbox(false)}
        >
          <div
            style={{ position: 'relative', maxWidth: '92vw', maxHeight: '90vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={current.url}
              alt={alt}
              style={{ maxWidth: '92vw', maxHeight: '85vh', borderRadius: 16, objectFit: 'contain' }}
            />
            <button
              type="button"
              onClick={() => setLightbox(false)}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                width: 38,
                height: 38,
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(0,0,0,0.65)',
                color: '#fff',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
