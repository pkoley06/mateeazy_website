import { useEffect, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Heart, MessageCircle, Share2, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { listingApi } from '../api/endpoints';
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
import { Avatar } from './Avatar';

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
  onLikeChange,
  statusChip,
  showDistance = true,
  showHost = true,
}: {
  card: DiscoveryCard;
  onClick: () => void;
  /** Top-right of the photo: the owner's manage menu on My rooms. Nothing otherwise. */
  topRight?: ReactNode;
  /** Told after the viewer likes or un-likes, so a list can follow (Liked rooms drops it). */
  onLikeChange?: (liked: boolean) => void;
  /** First in the photo's top-left row, e.g. "Hidden". */
  statusChip?: ReactNode;
  /** False outside Discover, where "0.0 km" would mean nothing. */
  showDistance?: boolean;
  /** False on your own rooms: no host photo on your own card. */
  showHost?: boolean;
}) {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Like and comment totals shown under the card; likes are optimistic.
  const [liked, setLiked] = useState(card.likedByMe ?? false);
  const [likes, setLikes] = useState(card.likesCount ?? 0);
  useEffect(() => {
    setLiked(card.likedByMe ?? false);
    setLikes(card.likesCount ?? 0);
  }, [card.listingId, card.likedByMe, card.likesCount]);

  const toggleLike = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!card.listingId) return;
    const next = !liked;
    setLiked(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    try {
      const res = await listingApi.toggleLike(card.listingId);
      if (typeof res?.likesCount === 'number') setLikes(res.likesCount);
      onLikeChange?.(next);
    } catch {
      setLiked(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      showToast('Could not update your like. Try again.', 'error');
    }
  };

  const openComments = (e: MouseEvent) => {
    e.stopPropagation();
    if (!card.listingId) return;
    navigate(`/discover/room/${card.listingId}#comments`, { state: { card } });
  };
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
          {/* Neighbouring photos are already in the page (hidden), so a step shows
              the next picture at once instead of the old one until it downloads. */}
          {photos.map((url, i) =>
            Math.abs(i - index) <= 1 || (index === 0 && i === photos.length - 1) || (index === photos.length - 1 && i === 0) ? (
              <img
                key={url + i}
                src={url}
                alt={i === index ? card.title || 'Room' : ''}
                aria-hidden={i !== index}
                decoding="async"
                loading={i === index ? 'eager' : 'lazy'}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: i === index ? 1 : 0,
                  transition: 'opacity 120ms ease-out',
                  pointerEvents: 'none',
                }}
              />
            ) : null
          )}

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

          {topRight && <div style={{ position: 'absolute', top: 10, right: 10 }}>{topRight}</div>}

          {/* Bottom-left: who the room is for */}
          <div style={{ position: 'absolute', left: 10, bottom: photos.length > 1 ? 24 : 10 }}>
            <span style={PLUM_PILL}>
              <Users size={11} />
              {GENDER_TAG[card.genderPreference ?? 'ALL']}
            </span>
          </div>
        </div>

        {showHost && (
          <Avatar src={card.avatarUrl} name={card.hostName}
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
          {[card.localityName, card.city].filter((p, i, arr) => Boolean(p) && arr.indexOf(p) === i).join(', ')}
          {showDistance && card.distanceKm != null && card.distanceKm > 0
            ? ` · ${card.distanceKm.toFixed(1)} km`
            : ''}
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

        <div style={{ marginTop: 6 }}>
          {card.rentAmount != null && (
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--coral)' }}>
              ₹{card.rentAmount.toLocaleString('en-IN')}
              <span style={{ fontSize: 14, fontWeight: 600 }}> / month</span>
            </div>
          )}
          {ago && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{ago}</div>}
          {(card.coupleFriendly || card.genderPreference === 'COUPLE_ONLY') && (
            <div style={{ marginTop: 6 }}>
              <span className="chip coral" style={{ fontSize: 11 }}>Couple friendly</span>
            </div>
          )}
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

        {/* Like and comment with their totals; share stays in the corner. */}
        <div className="room-engage" style={{ marginTop: 4 }}>
          {card.listingId && (
            <>
              <button
                type="button"
                className={`room-engage-btn${liked ? ' liked' : ''}`}
                aria-label={liked ? 'Unlike this room' : 'Like this room'}
                aria-pressed={liked}
                onClick={toggleLike}
              >
                <Heart size={18} fill={liked ? 'currentColor' : 'none'} />
                <span>{likes}</span>
              </button>
              <button
                type="button"
                className="room-engage-btn"
                aria-label="Comments"
                onClick={openComments}
              >
                <MessageCircle size={18} />
                <span>{card.commentsCount ?? 0}</span>
              </button>
            </>
          )}
          <button
            type="button"
            className="room-engage-btn"
            aria-label="Share room"
            title="Share room"
            onClick={share}
            style={{ marginLeft: 'auto' }}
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
