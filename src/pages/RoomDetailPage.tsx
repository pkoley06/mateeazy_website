import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Heart,
  MessageCircle,
  Share2,
  Check,
  ShieldAlert,
} from 'lucide-react';
import { listingApi } from '../api/endpoints';
import type { CommentItem, DiscoveryCard, ListingDetail } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { trackEvent } from '../config/analytics';
import { useStartChat } from '../utils/useStartChat';
import { PhotoGallery } from '../components/PhotoGallery';
import { CommentSection } from '../components/CommentSection';
import { MapPreview } from '../components/MapPreview';
import { HomeFitCard } from '../components/HomeFitCard';
import { ConfirmResidencyCard } from '../components/ConfirmResidencyCard';
import {
  GENDER_TAG,
  HOST_RESIDENCY,
  listedAgo,
  listingEditable,
  roomAdmits,
} from '../utils/roomFit';
import { Avatar } from '../components/Avatar';

export function RoomDetailContent({
  id,
  passedCard,
  inSheet = false,
  onBack,
  scrollToComments = false,
}: {
  id: string;
  passedCard?: DiscoveryCard;
  inSheet?: boolean;
  onBack?: () => void;
  scrollToComments?: boolean;
}) {
  const { userId, profile } = useAuth();
  const { showToast } = useToast();
  const { start: startChat, starting } = useStartChat();

  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [liked, setLiked] = useState(passedCard?.likedByMe ?? false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [detail, commentsRes] = await Promise.all([
        listingApi.getById(id),
        listingApi.getComments(id).catch(() => []),
      ]);
      setListing(detail);
      setComments(
        Array.isArray(commentsRes)
          ? commentsRes
          : commentsRes.content || []
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Room not found or unavailable',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (listing && scrollToComments) {
      document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [listing, scrollToComments]);

  const handleShare = async () => {
    if (!id || !listing) return;
    trackEvent('share', { content_type: 'room', item_id: id });
    const url = `https://mateeazy.in/room/${id}`;
    const text = `Check out this room on MateEazy: ${listing.title || listing.localityName} · ₹${listing.rentAmount}/month`;
    if (navigator.share) {
      try {
        await navigator.share({ title: listing.title || 'MateEazy Room', text, url });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    showToast('Room link copied to clipboard!', 'success');
  };

  const handleToggleLike = async () => {
    if (!id) return;
    const next = !liked;
    setLiked(next);
    try {
      await listingApi.toggleLike(id);
    } catch {
      setLiked(!next);
    }
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="skeleton" style={{ width: '100%', aspectRatio: '16/10', borderRadius: 22 }} />
        <div className="skeleton" style={{ width: '100%', height: 180, borderRadius: 22 }} />
        <div className="skeleton" style={{ width: '100%', height: 88, borderRadius: 22 }} />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="card" style={{ padding: 32, textAlign: 'center' }}>
        <h2>This room is no longer available</h2>
        <p style={{ color: 'var(--muted)' }}>
          It may have been taken or removed by the host.
        </p>
        {!inSheet && (
          <Link to="/home" className="btn-primary" style={{ marginTop: 12 }}>
            Browse rooms
          </Link>
        )}
      </div>
    );
  }

  const isOwn = listing.hostUserId === userId;
  const matchApplies = listing.matchApplies ?? true;
  const matchPercentage = matchApplies
    ? listing.matchPercentage ?? passedCard?.matchPercentage ?? null
    : null;
  const residency = listing.hostResidency ? HOST_RESIDENCY[listing.hostResidency] : null;
  const notForYou = !isOwn && !roomAdmits(listing.genderPreference, profile);
  const posted = listedAgo(listing.createdAt ?? passedCard?.createdAt);
  const isCoupleFriendly = Boolean(
    listing.coupleFriendly || listing.genderPreference === 'COUPLE_ONLY'
  );

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      {/* Top Action Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: inSheet ? 'flex-end' : 'space-between',
          alignItems: 'center',
          marginBottom: 14,
        }}
      >
        {!inSheet && onBack && (
          <button type="button" className="btn-ghost" onClick={onBack}>
            <ArrowLeft size={18} />
            <span>Back</span>
          </button>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '8px 14px' }}
            onClick={handleToggleLike}
          >
            <Heart
              size={16}
              fill={liked ? '#FF6B5B' : 'none'}
              color={liked ? '#FF6B5B' : 'currentColor'}
            />
            <span>{liked ? 'Saved' : 'Save'}</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '8px 14px' }}
            onClick={handleShare}
          >
            <Share2 size={16} />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Photos */}
      <PhotoGallery
        photos={listing.photoUrls}
        videos={listing.videoUrls ?? []}
        alt={listing.title || 'Room photo'}
      />

      {isOwn && !listing.hostResidency && (
        <ConfirmResidencyCard listingId={listing.id} onSaved={(l) => setListing(l)} />
      )}

      {/* Main Details Card */}
      <div className="card" style={{ padding: 24, marginTop: 16 }}>
        {!isOwn && matchApplies && matchPercentage != null && (
          <div style={{ marginBottom: 12 }}>
            <span className="chip gold" style={{ fontSize: 13, fontWeight: 700, padding: '7px 14px' }}>
              ✨ {Math.round(matchPercentage)}% match · feels like a fit
            </span>
          </div>
        )}

        <h1 style={{ fontSize: 'clamp(24px, 4vw, 32px)', fontWeight: 800, marginBottom: 6 }}>
          {listing.title ||
            `${listing.roomType === 'PRIVATE' ? 'Private' : 'Shared'} room in ${listing.localityName}`}
        </h1>

        <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--muted)' }}>
          {listing.roomType === 'PRIVATE'
            ? matchApplies
              ? 'Private room in a shared home'
              : 'Private room'
            : 'Shared room'}
          {listing.kitchenType ? ` · ${listing.kitchenType === 'PRIVATE' ? 'Private' : 'Shared'} kitchen` : ''}
          {listing.washroomType ? ` · ${listing.washroomType === 'PRIVATE' ? 'Private' : 'Shared'} washroom` : ''}
          {` · ${listing.localityName}, ${listing.city}`}
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
          <span
            className="chip"
            style={
              notForYou
                ? { border: '1px solid var(--coral)', background: 'rgba(255,107,91,0.14)' }
                : undefined
            }
          >
            {GENDER_TAG[listing.genderPreference]}
            {notForYou ? ' · not open to you' : ''}
          </span>
          {isCoupleFriendly && (
            <span className="chip coral">Couple friendly</span>
          )}
          {!matchApplies && residency && <span className="chip gold">{residency.roomTag}</span>}
          {posted && <span className="chip">{posted}</span>}
        </div>

        {/* Rent & Availability Tiles */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
            marginBottom: 18,
          }}
        >
          <div
            style={{
              background: 'var(--input-fill)',
              border: '1px solid var(--border)',
              borderRadius: 18,
              padding: '16px 18px',
            }}
          >
            <div style={{ fontSize: 24, fontWeight: 800 }}>
              ₹{listing.rentAmount.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              per month
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              ₹{listing.depositAmount.toLocaleString('en-IN')} deposit
            </div>
          </div>

          <div
            style={{
              background: 'var(--toast)',
              color: '#2B1B3D',
              borderRadius: 18,
              padding: '16px 18px',
            }}
          >
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {listing.moveInDate
                ? `Available ${new Date(listing.moveInDate).toLocaleDateString()}`
                : 'Available now'}
            </div>
            <div style={{ fontSize: 13, opacity: 0.78, marginTop: 2 }}>
              {listing.furnishingStatus.replace('_', ' ')}
            </div>
          </div>
        </div>

        {listing.description && (
          <div style={{ marginTop: 18 }}>
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>About this space</h3>
            <p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-line', color: 'var(--text)' }}>
              {listing.description}
            </p>
          </div>
        )}

        {listing.amenities.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <h3 style={{ fontSize: 16, marginBottom: 8 }}>Amenities</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {listing.amenities.map((a) => (
                <span key={a} className="chip">
                  <Check size={13} color="var(--success)" />
                  {a}
                </span>
              ))}
            </div>
          </div>
        )}

        {!isOwn && !matchApplies && (
          <div style={{ marginTop: 18 }}>
            <HomeFitCard houseRules={listing.houseRules} />
          </div>
        )}

        {listing.houseRules.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <h3 style={{ fontSize: 16, marginBottom: 8 }}>House rules</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {listing.houseRules.map((r) => (
                <span key={r} className="chip">
                  <ShieldAlert size={13} color="var(--coral)" />
                  {r}
                </span>
              ))}
            </div>
          </div>
        )}

        {listing.latitude != null && listing.longitude != null && (
          <div style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>Location</h3>
            <MapPreview
              lat={listing.latitude}
              lng={listing.longitude}
              label={`${listing.localityName}, ${listing.city}`}
              height={220}
            />
          </div>
        )}
      </div>

      {/* Host Card */}
      <div
        className="card"
        style={{
          padding: 18,
          marginTop: 16,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <Link
          to={`/users/${listing.hostUserId}`}
          style={{ display: 'flex', alignItems: 'center', gap: 12 }}
        >
          <Avatar
            src={listing.hostAvatarUrl}
            name={listing.hostName || 'Host'}
            style={{
              width: 52,
              height: 52,
              borderRadius: '50%',
              objectFit: 'cover',
            }}
          />
          <div>
            <strong style={{ fontSize: 16 }}>
              {listing.hostName || 'MateEazy Member'}
              {listing.hostAge ? `, ${listing.hostAge}` : ''}
            </strong>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              {listing.hostOccupationTitle || 'View profile & lifestyle'}
            </div>
          </div>
        </Link>

        {isOwn ? (
          listingEditable(listing.createdAt) ? (
            <Link to={`/listings/${listing.id}/edit`} className="btn-secondary">
              Edit listing
            </Link>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>Rooms can be edited for 24 hours after posting</span>
          )
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-primary"
              disabled={starting}
              onClick={() => void startChat(listing.hostUserId, listing.id)}
            >
              <MessageCircle size={16} />
              <span>Message</span>
            </button>
            <Link to={`/users/${listing.hostUserId}`} className="btn-secondary">
              View profile
            </Link>
          </div>
        )}
      </div>

      {/* Comments */}
      <div id="comments" className="card" style={{ padding: 20, marginTop: 16, scrollMarginTop: 80 }}>
        <CommentSection
          comments={comments}
          onAdd={async (content, parentId) => {
            if (!id) return;
            await listingApi.addComment(id, content, parentId);
            const res = await listingApi.getComments(id);
            setComments(Array.isArray(res) ? res : res.content || []);
          }}
          onDelete={async (commentId) => {
            if (!id) return;
            await listingApi.deleteComment(commentId);
            const res = await listingApi.getComments(id);
            setComments(Array.isArray(res) ? res : res.content || []);
          }}
          onToggleLike={async (commentId) => {
            if (!id) return;
            await listingApi.toggleCommentLike(commentId);
            const res = await listingApi.getComments(id);
            setComments(Array.isArray(res) ? res : res.content || []);
          }}
        />
      </div>
    </div>
  );
}

export function RoomDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const passedCard = (location.state as { card?: DiscoveryCard } | null)?.card;

  if (!id) return null;

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/home');
    }
  };

  return (
    <RoomDetailContent
      id={id}
      passedCard={passedCard}
      onBack={handleBack}
      scrollToComments={location.hash === '#comments'}
    />
  );
}
