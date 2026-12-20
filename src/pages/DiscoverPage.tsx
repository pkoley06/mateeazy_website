import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  SlidersHorizontal,
  MapPin,
  Sparkles,
  LocateFixed,
  Briefcase,
  ArrowRight,
} from 'lucide-react';
import { discoveryApi, userApi, type DiscoveryParams } from '../api/endpoints';
import type { DiscoveryCard } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { FilterModal } from '../components/FilterModal';
import { RoomFinderModal } from '../components/RoomFinderModal';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import { RoomCard } from '../components/RoomCard';
import { Avatar } from '../components/Avatar';

const SAVED_LOC_KEY = 'mateeazy_last_location';
const VIEW_KEY = 'mateeazy_discover_view';

type DiscoverTab = 'ALL' | 'ROOMS' | 'FLATMATES';

/**
 * The last feed and where the reader was in it. Opening a room unmounts this
 * page; without this, coming back refetched the list and started at the top.
 */
const FEED_FRESH_MS = 5 * 60 * 1000;
let feedCache: { key: string; cards: DiscoveryCard[]; scrollY: number; at: number } | null = null;
const feedKey = (filters: DiscoveryParams, c: { lat: number; lng: number }) =>
  JSON.stringify([filters, c.lat, c.lng]);

/** Filters and tab survive opening a room and coming back (this browser tab only). */
function getSavedView(): { tab?: DiscoverTab; filters?: DiscoveryParams } {
  try {
    return JSON.parse(sessionStorage.getItem(VIEW_KEY) || '{}');
  } catch {
    return {};
  }
}

function getInitialLocation(): { lat: number; lng: number; label: string; hasSaved: boolean } {
  try {
    const raw = localStorage.getItem(SAVED_LOC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { lat?: number; lng?: number; label?: string };
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return {
          lat: parsed.lat,
          lng: parsed.lng,
          label: parsed.label || 'Current location',
          hasSaved: true,
        };
      }
    }
  } catch {
    // ignore
  }
  return { lat: 22.5726, lng: 88.3639, label: 'Search city or area...', hasSaved: false };
}

export function DiscoverPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const initialLoc = getInitialLocation();
  const savedView0 = getSavedView();
  const startKey = feedKey(savedView0.filters ?? { radiusKm: 50, sortBy: 'DISTANCE' }, { lat: initialLoc.lat, lng: initialLoc.lng });
  const restored = feedCache && feedCache.key === startKey ? feedCache : null;
  const [cards, setCards] = useState<DiscoveryCard[]>(restored?.cards ?? []);
  const [loading, setLoading] = useState(!restored);
  const restoreScroll = useRef<number | null>(restored ? restored.scrollY : null);
  const servedFromCache = useRef(Boolean(restored && Date.now() - restored.at < FEED_FRESH_MS));
  const [geoReady, setGeoReady] = useState(initialLoc.hasSaved);
  const [showFilters, setShowFilters] = useState(false);
  // After "What brings you here?" and the habits, the search area opens here.
  const [showRoomFinder, setShowRoomFinder] = useState(
    Boolean((location.state as { openFinder?: boolean } | null)?.openFinder)
  );
  const savedView = useState(getSavedView)[0];
  const [tab, setTab] = useState<DiscoverTab>(savedView.tab ?? 'ALL');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialLoc.lat,
    lng: initialLoc.lng,
  });
  const [areaLabel, setAreaLabel] = useState(
    initialLoc.hasSaved ? initialLoc.label : ''
  );

  const [filters, setFilters] = useState<DiscoveryParams>(
    savedView.filters ?? { radiusKm: 50, sortBy: 'DISTANCE' }
  );

  useEffect(() => {
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ tab, filters }));
    } catch {
      // ignore
    }
  }, [tab, filters]);

  const saveLocation = (lat: number, lng: number, label: string) => {
    setCoords({ lat, lng });
    setAreaLabel(label);
    try {
      localStorage.setItem(SAVED_LOC_KEY, JSON.stringify({ lat, lng, label }));
    } catch {
      // ignore
    }
  };

  // Only the very first visit asks where you are. After that the area you
  // searched (or chose with the locate button) stays put when you come back.
  useEffect(() => {
    if (initialLoc.hasSaved) return;
    if (!navigator.geolocation) {
      setGeoReady(true);
      return;
    }
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        setGeoReady(true);
      }
    };
    const fallbackTimer = setTimeout(finish, 2000);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(fallbackTimer);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        saveLocation(lat, lng, areaLabel || 'Near you');
        userApi.updateLocation(lat, lng).catch(() => {});
        finish();
      },
      () => {
        clearTimeout(fallbackTimer);
        finish();
      },
      { timeout: 2500, maximumAge: 60000 }
    );

    return () => clearTimeout(fallbackTimer);
  }, []);

  const loadFeed = useCallback(async () => {
    if (!geoReady) return;
    // Back from a room: the list on screen is the one to keep.
    if (servedFromCache.current) {
      servedFromCache.current = false;
      return;
    }
    // A cached list is shown while a stale one refreshes quietly.
    const quiet = feedCache?.key === feedKey(filters, coords);
    if (!quiet) setLoading(true);
    try {
      const res = await discoveryApi.getFeed({
        ...filters,
        lat: coords.lat,
        lng: coords.lng,
        size: 40,
      });
      setCards(res.content || []);
      feedCache = { key: feedKey(filters, coords), cards: res.content || [], scrollY: 0, at: Date.now() };
      restoreScroll.current = null;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not load discovery feed',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [filters, coords, geoReady, showToast]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  // Keep the cache in step with likes made on the cards, and remember the scroll.
  useEffect(() => {
    if (feedCache && feedCache.key === feedKey(filters, coords)) feedCache.cards = cards;
  }, [cards, filters, coords]);
  useEffect(() => {
    const onScroll = () => {
      if (feedCache) feedCache.scrollY = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useLayoutEffect(() => {
    if (restoreScroll.current !== null && !loading && cards.length > 0) {
      window.scrollTo(0, restoreScroll.current);
      restoreScroll.current = null;
    }
  }, [loading, cards]);

  const visibleCards = cards.filter((c) => {
    if (tab === 'ROOMS') return Boolean(c.listingId);
    if (tab === 'FLATMATES') return !c.listingId;
    return true;
  });

  return (
    <div>
      {/* App Hero Header (matching discover.jpg) */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div>
          <h1 style={{ fontSize: 'clamp(28px, 4vw, 36px)', fontWeight: 800, lineHeight: 1.08 }}>
            Your people. Your place.
          </h1>
        </div>

        <button
          type="button"
          className={`chip ${profile?.isRoomSeeker ? 'active' : ''}`}
          style={{ padding: '9px 14px', fontSize: 13 }}
          onClick={() => setShowRoomFinder(true)}
        >
          <Sparkles size={14} />
          <span>
            {profile?.isRoomSeeker
              ? profile.roomFinderGoal === 'MATE'
                ? 'Looking for mate'
                : 'Looking for room'
              : 'Room Finder'}
          </span>
        </button>
      </div>

      {/* Location Search Pill + Filter Icon Button */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16 }}>
        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: 'var(--card)',
            border: '1.5px solid var(--border)',
            borderRadius: 999,
            padding: '4px 12px 4px 14px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <MapPin size={18} color="var(--coral)" style={{ flexShrink: 0 }} />
          <PlaceAutocompleteInput
            placeholder={areaLabel ? `${areaLabel} · search city or area` : 'Search city or area (e.g. Indiranagar, Bengaluru)'}
            className="input-well"
            onSelect={(place) => {
              saveLocation(place.lat, place.lng, place.label);
              showToast(`Showing matches near ${place.label}`, 'success');
            }}
          />
          <button
            type="button"
            onClick={() => {
              navigator.geolocation?.getCurrentPosition((pos) => {
                saveLocation(pos.coords.latitude, pos.coords.longitude, 'Near you');
                showToast('Location updated', 'success');
              });
            }}
            className="btn-ghost"
            style={{ padding: 6 }}
            title="Use current GPS"
          >
            <LocateFixed size={16} color="var(--muted)" />
          </button>
        </div>

        <button
          type="button"
          className="icon-circle-btn"
          style={{ width: 46, height: 46 }}
          onClick={() => setShowFilters(true)}
          aria-label="Filters"
          title="Filters"
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>

      {/* Category Pill Tabs (All | Rooms | Flatmates) + Nearby Count */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 18,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', gap: 8 }}>
          {(
            [
              ['ALL', 'All'],
              ['ROOMS', 'Rooms'],
              ['FLATMATES', 'Flatmates'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`chip ${tab === k ? 'active' : ''}`}
              style={{ padding: '8px 18px', fontSize: 13 }}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>
          {loading || !geoReady
            ? 'Finding matches...'
            : `${visibleCards.length} nearby · ${filters.radiusKm ?? 50} km`}
        </span>
      </div>

      {/* Feed Grid */}
      {loading || !geoReady ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))',
            gap: 18,
          }}
        >
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="card" style={{ overflow: 'hidden' }}>
              <div className="skeleton" style={{ height: 205, borderRadius: 0 }} />
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="skeleton" style={{ height: 20, width: '75%' }} />
                <div className="skeleton" style={{ height: 14, width: '50%' }} />
                <div className="skeleton" style={{ height: 24, width: '40%' }} />
              </div>
            </div>
          ))}
        </div>
      ) : visibleCards.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center' }}>
          <h3 style={{ fontSize: 22, marginBottom: 8 }}>No matches nearby yet</h3>
          <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 20 }}>
            Try searching another area above, increasing your search radius, or adjusting filters.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowFilters(true)}
          >
            Adjust filters
          </button>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))',
            gap: 18,
            alignItems: 'start',
          }}
        >
          {visibleCards.map((card, idx) => {
            const isRoom = Boolean(card.listingId);

            if (!isRoom) {
              // Flatmate / Seeker Card (profile-first, distinct from room cards)
              return (
                <article
                  key={`seeker-${card.hostUserId}-${idx}`}
                  className="card card-interactive"
                  style={{
                    padding: 18,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                  onClick={() => navigate(`/users/${card.hostUserId}`)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Avatar src={card.avatarUrl} name={card.hostName}
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        flexShrink: 0,
                        border: '2px solid var(--coral)',
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <h3
                          style={{
                            fontSize: 17,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {card.hostName}, {card.hostAge}
                        </h3>
                        {card.matchPercentage != null && (
                          <span className="chip gold" style={{ flexShrink: 0 }}>
                            {Math.round(card.matchPercentage)}% match
                          </span>
                        )}
                      </div>
                      {card.occupationTitle && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                          <Briefcase size={12} />
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {card.occupationTitle}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span className="chip coral" style={{ fontSize: 11 }}>
                      {card.seekerGoal === 'MATE' ? 'Needs a mate' : 'Needs a room'}
                    </span>
                    {card.rentAmount != null && (
                      <strong style={{ fontSize: 14 }}>
                        Budget ₹{card.rentAmount.toLocaleString('en-IN')}/mo
                      </strong>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--muted)' }}>
                    <MapPin size={13} />
                    <span>
                      {card.localityName}
                      {card.distanceKm != null ? ` · ${card.distanceKm.toFixed(1)} km` : ''}
                    </span>
                  </div>

                  {card.compatibilityHighlights.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {card.compatibilityHighlights.slice(0, 3).map((h) => (
                        <span key={h} className="chip" style={{ fontSize: 11 }}>
                          {h}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      paddingTop: 10,
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--coral)',
                    }}
                  >
                    <span>View flatmate profile</span>
                    <ArrowRight size={14} />
                  </div>
                </article>
              );
            }

            return (
              <RoomCard
                key={card.listingId!}
                card={card}
                onClick={() =>
                  navigate(`/discover/room/${card.listingId}`, {
                    state: { card },
                  })
                }
                onLikeChange={(liked) =>
                  setCards((prev) =>
                    prev.map((c) =>
                      c.listingId === card.listingId
                        ? {
                            ...c,
                            likedByMe: liked,
                            likesCount: Math.max(0, (c.likesCount ?? 0) + (liked ? 1 : -1)),
                          }
                        : c
                    )
                  )
                }
              />
            );
          })}
        </div>
      )}

      {showFilters && (
        <FilterModal
          initial={filters}
          onApply={(next) => setFilters(next)}
          onClose={() => setShowFilters(false)}
        />
      )}

      {showRoomFinder && (
        <RoomFinderModal
          onClose={() => setShowRoomFinder(false)}
          onSaved={() => void loadFeed()}
        />
      )}
    </div>
  );
}
