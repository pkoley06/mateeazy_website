import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { listingApi } from '../api/endpoints';
import type { ListingDetail } from '../types/api';
import { HeartPill, RoomCard } from '../components/RoomCard';
import { useToast } from '../context/ToastContext';
import { listingEditable, listingToCard } from '../utils/roomFit';

/** My rooms and Liked rooms: the same card as Discover, with the owner's menu or the heart. */
export function MyListingsPage({ mode }: { mode: 'my' | 'liked' }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [items, setItems] = useState<ListingDetail[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const req = mode === 'my' ? listingApi.getMy() : listingApi.getLiked();
    req
      .then((res) => setItems(res || []))
      .finally(() => setLoading(false));
  }, [mode]);

  const unlike = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    // The card leaves the list at once; it comes back if the server refuses.
    const before = items;
    setItems((prev) => prev.filter((l) => l.id !== id));
    try {
      await listingApi.toggleLike(id);
    } catch {
      setItems(before);
      showToast('Could not update your saved rooms', 'error');
    }
  };

  const toggleAvailability = async (l: ListingDetail) => {
    try {
      await listingApi.update(l.id, { isAvailable: !l.isAvailable });
      setItems((prev) =>
        prev.map((x) => (x.id === l.id ? { ...x, isAvailable: !l.isAvailable } : x))
      );
      showToast(l.isAvailable ? 'Room hidden from Discover' : 'Room is visible again', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update the room', 'error');
    }
  };

  const remove = async (l: ListingDetail) => {
    if (!window.confirm('Delete this room? This cannot be undone.')) return;
    try {
      await listingApi.remove(l.id);
      setItems((prev) => prev.filter((x) => x.id !== l.id));
      showToast('Room deleted', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete the room', 'error');
    }
  };

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      <button type="button" className="btn-ghost" onClick={() => navigate(-1)} style={{ marginBottom: 10 }}>
        <ArrowLeft size={18} />
        <span>Back</span>
      </button>

      <h1 style={{ fontSize: 26, marginBottom: 16 }}>
        {mode === 'my' ? 'My rooms' : 'Liked rooms'}
      </h1>

      {loading ? (
        <div className="card" style={{ padding: 24, textAlign: 'center' }}>Loading...</div>
      ) : items.length === 0 ? (
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <p style={{ color: 'var(--muted)' }}>
            {mode === 'my' ? 'You have not posted any rooms yet.' : 'No liked rooms yet.'}
          </p>
          <Link to={mode === 'my' ? '/listings/new' : '/home'} className="btn-primary">
            {mode === 'my' ? 'Post a room' : 'Discover rooms'}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {items.map((l) => (
            <RoomCard
              key={l.id}
              card={listingToCard(l, { forOwner: mode === 'my', liked: mode === 'liked' })}
              showDistance={false}
              showHost={mode === 'liked'}
              onClick={() => navigate(`/discover/room/${l.id}`)}
              statusChip={
                mode === 'my' || !l.isAvailable ? (
                  <span className={`chip ${l.isAvailable ? 'active' : ''}`} style={{ fontSize: 11 }}>
                    {l.isAvailable ? 'Visible' : 'Hidden'}
                  </span>
                ) : undefined
              }
              topRight={
                mode === 'liked' ? (
                  <HeartPill liked onToggle={(e) => void unlike(e, l.id)} />
                ) : (
                  <OwnerMenu
                    listing={l}
                    onEdit={() => navigate(`/listings/${l.id}/edit`)}
                    onToggle={() => void toggleAvailability(l)}
                    onDelete={() => void remove(l)}
                  />
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function OwnerMenu({
  listing,
  onEdit,
  onToggle,
  onDelete,
}: {
  listing: ListingDetail;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const canEdit = listingEditable(listing.createdAt);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const item = (icon: React.ReactNode, label: string, run: () => void, disabled = false) => (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        setOpen(false);
        run();
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '10px 14px',
        border: 'none',
        background: 'transparent',
        color: 'var(--text)',
        fontSize: 14,
        textAlign: 'left',
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  return (
    <div ref={ref} style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label="Manage room"
        onClick={() => setOpen((o) => !o)}
        style={{
          width: 36,
          height: 36,
          borderRadius: '50%',
          border: 'none',
          background: 'rgba(255,255,255,0.94)',
          color: '#2B1B3D',
          display: 'grid',
          placeItems: 'center',
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          cursor: 'pointer',
        }}
      >
        <MoreVertical size={18} />
      </button>
      {open && (
        <div
          className="card"
          style={{ position: 'absolute', right: 0, top: 42, minWidth: 200, padding: 4, zIndex: 20 }}
        >
          {item(<Pencil size={16} />, canEdit ? 'Edit room' : 'Edit (24 h passed)', onEdit, !canEdit)}
          {item(
            listing.isAvailable ? <EyeOff size={16} /> : <Eye size={16} />,
            listing.isAvailable ? 'Hide from Discover' : 'Show on Discover',
            onToggle
          )}
          {item(<Trash2 size={16} color="#B91C1C" />, 'Delete room', onDelete)}
        </div>
      )}
    </div>
  );
}
