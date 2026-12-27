import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Maximize2, Minimize2, X } from 'lucide-react';
import type { DiscoveryCard } from '../types/api';
import { RoomDetailContent } from '../pages/RoomDetailPage';

const PREVIEW_RATIO = 0.58;
const EXPAND_THRESHOLD = 0.72;
const DISMISS_THRESHOLD = 0.34;

/**
 * Overlaid expandable room details sheet over Discover:
 * - Opens at ~58% viewport height (Discover stays mounted & scroll position intact).
 * - Dragging handle or scrolling up expands smoothly to 100% full screen.
 * - Dragging handle down or pulling down when inner scrollTop === 0 minimizes back to preview.
 * - Pulling down again from preview dismisses the sheet.
 */
export function RoomDetailSheet({
  card,
  onClose,
}: {
  card: DiscoveryCard;
  onClose: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [dragHeightPx, setDragHeightPx] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const startHRef = useRef<number>(0);
  const touchPullRef = useRef<number | null>(null);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const vh = () => window.innerHeight || 800;

  // Handle drag gesture on the top handle bar
  const onHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    startYRef.current = e.clientY;
    startHRef.current = expanded ? vh() : Math.round(vh() * PREVIEW_RATIO);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = startYRef.current - e.clientY;
    const nextH = Math.max(120, Math.min(vh(), startHRef.current + dy));
    setDragHeightPx(nextH);
  };

  const onHandlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startYRef.current === null) return;
    const dy = startYRef.current - e.clientY;
    const finalH = Math.max(120, Math.min(vh(), startHRef.current + dy));
    const ratio = finalH / vh();
    startYRef.current = null;
    setDragHeightPx(null);

    if (expanded) {
      if (dy < -50 || ratio < EXPAND_THRESHOLD) {
        setExpanded(false);
      }
    } else {
      if (dy > 45 || ratio > EXPAND_THRESHOLD) {
        setExpanded(true);
      } else if (dy < -65 || ratio < DISMISS_THRESHOLD) {
        onClose();
      }
    }
  };

  // Scroll handoff: scrolling up in preview expands; pulling down at scrollTop===0 minimizes/dismisses
  const onBodyWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = bodyRef.current;
    if (!el) return;
    if (!expanded && e.deltaY > 18) {
      setExpanded(true);
    } else if (expanded && el.scrollTop <= 0 && e.deltaY < -35) {
      setExpanded(false);
    }
  };

  const onBodyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = bodyRef.current;
    if (!el) return;
    if (!expanded || el.scrollTop <= 0) {
      touchPullRef.current = e.touches[0].clientY;
    } else {
      touchPullRef.current = null;
    }
  };

  const onBodyTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchPullRef.current === null) return;
    const el = bodyRef.current;
    const dy = touchPullRef.current - e.changedTouches[0].clientY;
    touchPullRef.current = null;
    if (!expanded) {
      if (dy > 50) setExpanded(true);
      else if (dy < -80) onClose();
    } else if (el && el.scrollTop <= 0 && dy < -70) {
      setExpanded(false);
    }
  };

  const heightStyle =
    dragHeightPx !== null
      ? `${dragHeightPx}px`
      : expanded
      ? '100dvh'
      : `${Math.round(PREVIEW_RATIO * 100)}dvh`;

  return (
    <div
      className="room-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={card.title || 'Room details'}
      onClick={onClose}
    >
      <div
        className={`room-sheet-panel${expanded ? ' expanded' : ''}${dragHeightPx !== null ? ' dragging' : ''}`}
        style={{ height: heightStyle }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="room-sheet-handle-bar"
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={() => {
            startYRef.current = null;
            setDragHeightPx(null);
          }}
        >
          <div className="room-sheet-handle-pill" />
          <div style={{ position: 'absolute', right: 10, display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="icon-circle-btn"
              style={{ width: 32, height: 32 }}
              aria-label={expanded ? 'Minimize sheet' : 'Expand full screen'}
              title={expanded ? 'Minimize' : 'Expand'}
              onClick={() => setExpanded((e) => !e)}
            >
              {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              type="button"
              className="icon-circle-btn"
              style={{ width: 32, height: 32 }}
              aria-label="Close room details"
              title="Close"
              onClick={() => (expanded ? setExpanded(false) : onClose())}
            >
              {expanded ? <ChevronDown size={16} /> : <X size={15} />}
            </button>
          </div>
        </div>

        <div
          ref={bodyRef}
          className="room-sheet-body"
          onWheel={onBodyWheel}
          onTouchStart={onBodyTouchStart}
          onTouchEnd={onBodyTouchEnd}
        >
          {card.listingId && (
            <RoomDetailContent id={card.listingId} passedCard={card} inSheet />
          )}
        </div>
      </div>
    </div>
  );
}
