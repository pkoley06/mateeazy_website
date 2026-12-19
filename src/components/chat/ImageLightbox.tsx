import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

/** Full-size photo viewer for a chat photo group. Esc closes, arrows page. */
export function ImageLightbox({
  urls,
  index,
  onIndex,
  onClose,
}: {
  urls: string[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < urls.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, urls.length, onIndex, onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-label="Photo viewer" style={{ display: 'grid', placeItems: 'center' }}>
      <button type="button" className="icon-circle-btn" aria-label="Close" onClick={onClose} style={{ position: 'absolute', top: 16, right: 16 }}>
        <X size={18} />
      </button>
      {index > 0 && (
        <button type="button" className="icon-circle-btn" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); onIndex(index - 1); }} style={{ position: 'absolute', left: 16 }}>
          <ChevronLeft size={18} />
        </button>
      )}
      <img
        src={urls[index]}
        alt=""
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: 14, objectFit: 'contain' }}
      />
      {index < urls.length - 1 && (
        <button type="button" className="icon-circle-btn" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); onIndex(index + 1); }} style={{ position: 'absolute', right: 16 }}>
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}
