import { useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Share2, Users } from 'lucide-react';
import type { DiscoveryCard } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  GENDER_TAG,
  HOST_RESIDENCY,
  homeFit,
  listedAgo,
  rulesClash,
} from '../utils/roomFit';

const PLUM_PILL: CSSProperties = {
  background: 'rgba(43,27,61,0.72)',
  color: '#fff',
  borderRadius: 999,
  padding: '4px 10px',
  fontSize: 11,
  fontWeight: 600,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
};

/** The one room card: Discover, Liked rooms and My rooms all draw this. */
export function RoomCard({
  card,
  onClick,
  topRight,
  statusChip,
  showDistance = true,
  showHost = true,
}: {
  card: DiscoveryCard;
  onClick: () => void;
  /** The like heart on Discover; the manage menu on My rooms. */
  topRight: ReactNode;
  /** First in the photo's top-left row, e.g. "Hidden". */
  statusChip?: ReactNode;
  /** False outside Discover, where "0.0 km" would mean nothing. */
  showDistance?: boolean;
  /** False on your own rooms: no host photo on your own card. */
  showHost?: boolean;
}) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const photos = card.photoUrls.length
    ? card.photoUrls
    : ['/assets/img/room-balcony.jpg'];
  const [index, setIndex] = useState(0);

  const matchApplies = card.matchApplies ?? true;
  const clashes = matchApplies
    ? 0
    : homeFit(card.houseRules ?? [], profile).count('clash');
  const ago = listedAgo(card.createdAt);
  const residency = card.hostResidency ? HOST_RESIDENCY[card.hostResidency] : null;

  const step = (e: MouseEvent, by: number) => {
    e.stopPropagation();
    setIndex((i) => (i + by + photos.length) % photos.length);
  };

  const share = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!card.listingId) return;
    const url = `https://mateeazy.in/room/${card.listingId}`;
    const text = `Check out this room on MateEazy: ${card.title || card.localityName} · ₹${card.rentAmount}/month`;
    if (navigator.share) {
      try {
        await navigator.share({ title: card.title || 'MateEazy Room', text, url });
        return;
      } catch {
        // fall back to the clipboard
      }
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    showToast('Room link copied to clipboard!', 'success');
  };

  return (
    <article
      className="card card-interactive"
      style={{
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        padding: 12,
        gap: 10,
      }}
      onClick={onClick}
    >
      <div style={{ position: 'relative', width: '100%' }}>
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '16/11',
            borderRadius: 20,
            overflow: 'hidden',
            background: 'var(--surface-alt)',
          }}
        >
          <img
            src={photos[index]}
            alt={card.title || 'Room'}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />

          {photos.length > 1 && (
            <>
              <button type="button" aria-label="Previous photo" onClick={(e) => step(e, -1)} style={arrow('left')}>
                <ChevronLeft size={16} />
              </button>
              <button type="button" aria-label="Next photo" onClick={(e) => step(e, 1)} style={arrow('right')}>
                <ChevronRight size={16} />
              </button>
              <div style={{ position: 'absolute', bottom: 8, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 4, pointerEvents: 'none' }}>
                {photos.slice(0, 10).map((_, i) => (
                  <span
                    key={i}
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: i === index ? '#fff' : 'rgba(255,255,255,0.5)',
                    }}
                  />
                ))}
              </div>
            </>
          )}

          {/* Top-left: status, then the match or who listed it */}
          <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6, alignItems: 'center' }}>
            {statusChip}
            {card.matchPercentage != null ? (
              <span
                className="chip gold"
                style={{ fontWeight: 700, boxShadow: '0 4px 12px rgba(0,0,0,0.18)' }}
              >
                {Math.round(card.matchPercentage)}% match
              </span>
            ) : !matchApplies && residency ? (
              <span style={PLUM_PILL}>{residency.cardTag}</span>
            ) : null}
          </div>

          <div style={{ position: 'absolute', top: 10, right: 10 }}>{topRight}</div>

          {/* Bottom-left: who the room is for */}
          <div style={{ position: 'absolute', left: 10, bottom: photos.length > 1 ? 24 : 10 }}>
            <span style={PLUM_PILL}>
              <Users size={11} />
              {GENDER_TAG[card.genderPreference ?? 'ALL']}
            </span>
          </div>
        </div>

        {showHost && (
          <img
            src={card.avatarUrl || '/assets/img/avatar-priya.png'}
            alt={card.hostName}
            title={card.hostAge ? `${card.hostName}, ${card.hostAge}` : card.hostName}
            style={{
              position: 'absolute',
              bottom: -14,
              right: 12,
              width: 44,
              height: 44,
              borderRadius: '50%',
              objectFit: 'cover',
              border: '3px solid var(--card)',
              boxShadow: 'var(--shadow-sm)',
            }}
          />
        )}
      </div>

      <div style={{ paddingTop: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h3
          style={{
            fontSize: 20,
            fontWeight: 700,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            paddingRight: showHost ? 54 : 0,
          }}
        >
          {card.title ||
            `${card.roomType === 'PRIVATE' ? 'Private' : 'Shared'} room in ${card.localityName}`}
        </h3>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}>
          {card.localityName}
          {showDistance && card.distanceKm != null ? ` · ${card.distanceKm.toFixed(1)} km` : ''}
        </div>
        <div style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 500 }}>
          {[
            card.roomType ? (card.roomType === 'PRIVATE' ? 'Private room' : 'Shared room') : '',
            card.furnishingStatus
              ? { FURNISHED: 'Furnished', SEMI_FURNISHED: 'Semi-furnished', UNFURNISHED: 'Unfurnished' }[card.furnishingStatus]
              : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, marginTop: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {card.rentAmount != null && (
              <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--coral)' }}>
                ₹{card.rentAmount.toLocaleString('en-IN')}
                <span style={{ fontSize: 14, fontWeight: 600 }}> / month</span>
              </div>
            )}
            {ago && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{ago}</div>}
            {card.compatibilityHighlights.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                {card.compatibilityHighlights.slice(0, 2).map((h) => (
                  <span key={h} className="chip" style={{ fontSize: 11 }}>{h}</span>
                ))}
              </div>
            )}
            {clashes > 0 && (
              <div style={{ marginTop: 8 }}>
                <span className="chip coral" style={{ fontSize: 11 }}>{rulesClash(clashes)}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Share room"
            title="Share room"
            onClick={share}
            style={{ border: 'none', background: 'transparent', color: 'var(--muted)', padding: 8, cursor: 'pointer' }}
          >
            <Share2 size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}

function arrow(side: 'left' | 'right'): CSSProperties {
  return {
    position: 'absolute',
    top: '50%',
    [side]: 8,
    transform: 'translateY(-50%)',
    width: 28,
    height: 28,
    borderRadius: '50%',
    border: 'none',
    background: 'rgba(43,27,61,0.55)',
    color: '#fff',
    display: 'grid',
    placeItems: 'center',
    cursor: 'pointer',
  };
}

/** The round white heart on a photo, filled coral when liked. */
export function HeartPill({
  liked,
  onToggle,
}: {
  liked: boolean;
  onToggle: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={liked ? 'Remove from saved rooms' : 'Save room'}
      style={{
        width: 36,
        height: 36,
        borderRadius: '50%',
        border: 'none',
        background: 'rgba(255,255,255,0.94)',
        display: 'grid',
        placeItems: 'center',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        cursor: 'pointer',
      }}
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill={liked ? '#FF6B5B' : 'none'} stroke={liked ? '#FF6B5B' : '#2B1B3D'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  );
}
