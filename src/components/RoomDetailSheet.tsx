import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, MoreVertical, Share2 } from 'lucide-react';
import type { DiscoveryCard } from '../types/api';
import { RoomDetailContent } from '../pages/RoomDetailPage';

const SNAP_EXPAND_PROGRESS = 0.18;
const SNAP_COLLAPSE_PROGRESS = 0.82;
const DISMISS_DRAG_PX = 95;
const EXPAND_DRAG_PX = 180;

/**
 * Floating popup window over Discover with gaps on all four sides:
 * - Opens as a rounded floating card (margin on top, bottom, left, right)
 *   keeping the classic AppBar (back arrow on left + title + three-dot menu)
 *   with no top minimize handle pill.
 * - One continuous scroll/drag collapses all four gaps and corner radii to 0
 *   and carries leftover scroll straight into the room content (no stop).
 * - Scrolling back up at scrollTop === 0 shrinks smoothly back into the
 *   floating four-sided popup window without accidentally closing.
 * - Click Back, pull down from popup state, click any dimmed gap around the
 *   window, or press Escape to dismiss cleanly.
 */
export function RoomDetailSheet({
  card,
  onClose,
}: {
  card: DiscoveryCard;
  onClose: () => void;
}) {
  // 0 = floating 4-side-gapped popup window, 1 = full screen edge-to-edge
  const [progress, setProgress] = useState(0);
  const [dismissOffsetPx, setDismissOffsetPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [scrollFrost, setScrollFrost] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  const progressRef = useRef(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragLastYRef = useRef(0);
  const dragAccumDyRef = useRef(0);
  const startedExpandedRef = useRef(false);
  const modeRef = useRef<'none' | 'expand' | 'dismiss' | 'scroll'>('none');

  const setProgressLive = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(1, next));
    progressRef.current = clamped;
    setProgress(clamped);
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen, onClose]);

  const snapAfterGesture = useCallback(
    (finalProgress: number, startedExpanded: boolean, dismissPx: number, accumDy: number) => {
      setDragging(false);
      if (!startedExpanded) {
        if (dismissPx >= DISMISS_DRAG_PX) {
          onClose();
          return;
        }
        setDismissOffsetPx(0);
        if (finalProgress >= SNAP_EXPAND_PROGRESS || accumDy > 36) {
          setProgressLive(1);
        } else {
          setProgressLive(0);
        }
        return;
      }
      if (finalProgress <= SNAP_COLLAPSE_PROGRESS || accumDy < -45) {
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
        setScrollFrost(0);
        setProgressLive(0);
      } else {
        setProgressLive(1);
      }
    },
    [onClose, setProgressLive]
  );

  // Non-passive wheel & touch listeners with seamless overflow handoff so
  // scrolling from popup -> full screen -> content happens in ONE gesture.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;

    const onScroll = () => {
      setScrollFrost(Math.max(0, Math.min(1, el.scrollTop / 56)));
    };

    const onWheel = (e: WheelEvent) => {
      const current = progressRef.current;
      if (e.deltaY > 0) {
        if (current < 0.999) {
          const remainingPx = (1 - current) * EXPAND_DRAG_PX;
          if (e.deltaY <= remainingPx) {
            e.preventDefault();
            setDragging(false);
            setDismissOffsetPx(0);
            setProgressLive(current + e.deltaY / EXPAND_DRAG_PX);
          } else {
            // Reached full screen mid-wheel: carry leftover delta right into content.
            setDragging(false);
            setDismissOffsetPx(0);
            setProgressLive(1);
            el.scrollTop += e.deltaY - remainingPx;
            e.preventDefault();
          }
        }
        return;
      }

      if (e.deltaY < 0 && current >= 0.999 && el.scrollTop <= 1) {
        e.preventDefault();
        setDragging(false);
        el.scrollTop = 0;
        setScrollFrost(0);
        setProgressLive(0);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      dragStartYRef.current = e.touches[0].clientY;
      dragLastYRef.current = e.touches[0].clientY;
      dragAccumDyRef.current = 0;
      startedExpandedRef.current = progressRef.current >= 0.99;
      modeRef.current = 'none';
    };

    const onTouchMove = (e: TouchEvent) => {
      if (dragStartYRef.current === null) return;
      const clientY = e.touches[0].clientY;
      const dyUp = dragLastYRef.current - clientY; // positive = finger moved up (scroll down)
      dragLastYRef.current = clientY;
      dragAccumDyRef.current += dyUp;

      if (modeRef.current === 'none') {
        if (Math.abs(dragAccumDyRef.current) < 5) return;
        if (!startedExpandedRef.current) {
          modeRef.current = dragAccumDyRef.current >= 0 ? 'expand' : 'dismiss';
          setDragging(true);
        } else if (el.scrollTop <= 1 && dyUp < 0) {
          modeRef.current = 'expand';
          setDragging(true);
        } else {
          modeRef.current = 'scroll';
        }
      }

      if (modeRef.current === 'expand') {
        e.preventDefault();
        setDismissOffsetPx(0);
        if (dyUp > 0) {
          const remainingPx = (1 - progressRef.current) * EXPAND_DRAG_PX;
          if (dyUp <= remainingPx) {
            setProgressLive(progressRef.current + dyUp / EXPAND_DRAG_PX);
          } else {
            // Reached full screen mid-swipe: seamlessly scroll content in the same drag.
            setProgressLive(1);
            setDragging(false);
            modeRef.current = 'scroll';
            el.scrollTop += dyUp - remainingPx;
          }
        } else {
          setProgressLive(progressRef.current + dyUp / EXPAND_DRAG_PX);
        }
      } else if (modeRef.current === 'dismiss') {
        e.preventDefault();
        setDismissOffsetPx(Math.min(220, Math.max(0, -dragAccumDyRef.current)));
      }
    };

    const onTouchEnd = () => {
      if (modeRef.current === 'expand' || modeRef.current === 'dismiss') {
        snapAfterGesture(
          progressRef.current,
          startedExpandedRef.current,
          Math.max(0, -dragAccumDyRef.current),
          dragAccumDyRef.current
        );
      }
      dragStartYRef.current = null;
      modeRef.current = 'none';
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);

    return () => {
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [setProgressLive, snapAfterGesture]);

  const handleShare = async () => {
    setMenuOpen(false);
    if (!card.listingId) return;
    const url = `https://mateeazy.in/room/${card.listingId}`;
    const text = `Check out this room on MateEazy: ${card.title || card.localityName}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: card.title || 'MateEazy Room', text, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
  };

  const radiusPx = Math.round(26 * (1 - progress));
  const sheetTitle = card.title || card.localityName || 'Room details';
  const expanded = progress >= 0.99;

  // Interpolate gaps on all four sides: 0 -> full screen edge-to-edge
  const topGapDvh = 11 * (1 - progress);
  const bottomGapDvh = 8 * (1 - progress);
  const sideGapPx = Math.round(16 * (1 - progress));

  return (
    <div
      className="room-sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={sheetTitle}
      onClick={onClose}
    >
      <div
        className={`room-sheet-panel${expanded ? ' expanded' : ''}${dragging ? ' dragging' : ''}`}
        style={{
          top: `calc(${topGapDvh.toFixed(2)}dvh + ${dismissOffsetPx}px)`,
          bottom: `calc(${bottomGapDvh.toFixed(2)}dvh - ${dismissOffsetPx}px)`,
          left: `${sideGapPx}px`,
          right: `${sideGapPx}px`,
          borderRadius: `${radiusPx}px`,
          maxWidth: expanded ? '100%' : '820px',
          margin: '0 auto',
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (menuOpen) setMenuOpen(false);
        }}
      >
        <div
          className="room-sheet-appbar"
          style={{
            background: scrollFrost > 0.02 ? `color-mix(in srgb, var(--bg) ${Math.round(86 * scrollFrost)}%, transparent)` : 'transparent',
            borderBottomColor: scrollFrost > 0.02 ? `color-mix(in srgb, var(--border) ${Math.round(100 * scrollFrost)}%, transparent)` : 'transparent',
            backdropFilter: scrollFrost > 0.05 ? `blur(${Math.round(12 * scrollFrost)}px)` : 'none',
          }}
        >
          <button
            type="button"
            className="icon-circle-btn"
            style={{ width: 40, height: 40, flexShrink: 0 }}
            aria-label="Back"
            title="Back"
            onClick={onClose}
          >
            <ArrowLeft size={19} />
          </button>

          <span
            className="room-sheet-header-title"
            style={{ opacity: scrollFrost }}
          >
            {sheetTitle}
          </span>

          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              className="icon-circle-btn"
              style={{ width: 40, height: 40 }}
              aria-label="More options"
              title="More options"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((o) => !o);
              }}
            >
              <MoreVertical size={18} />
            </button>
            {menuOpen && (
              <div
                className="card"
                style={{
                  position: 'absolute',
                  top: 46,
                  right: 0,
                  minWidth: 180,
                  padding: 6,
                  zIndex: 80,
                  boxShadow: 'var(--shadow-lg)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ width: '100%', justifyContent: 'flex-start', padding: '10px 12px' }}
                  onClick={() => void handleShare()}
                >
                  <Share2 size={15} />
                  <span>Share room</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div
          ref={bodyRef}
          className="room-sheet-body"
          style={{ overflowY: expanded ? 'auto' : 'hidden' }}
        >
          {card.listingId && (
            <RoomDetailContent id={card.listingId} passedCard={card} inSheet />
          )}
        </div>
      </div>
    </div>
  );
}
