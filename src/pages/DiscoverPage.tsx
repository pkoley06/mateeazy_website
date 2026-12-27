import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  SlidersHorizontal,
  MapPin,
  Sparkles,
  LocateFixed,
  Briefcase,
  ArrowRight,
  Globe,
} from 'lucide-react';
import { discoveryApi, userApi, type DiscoveryParams } from '../api/endpoints';
import type { DiscoveryCard } from '../types/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { FilterModal } from '../components/FilterModal';
import { RoomFinderModal } from '../components/RoomFinderModal';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import { RoomCard } from '../components/RoomCard';
import { RoomDetailSheet } from '../components/RoomDetailSheet';
import { Avatar } from '../components/Avatar';
import { reverseGeocode } from '../utils/googleMaps';
import { useBranding } from '../context/BrandingContext';

const SAVED_LOC_KEY = 'mateeazy_last_location';
const VIEW_KEY = 'mateeazy_discover_view';

type DiscoverTab = 'ALL' | 'ROOMS' | 'FLATMATES';

interface ActiveLoc {
  mode: 'INDIA' | 'CITY_FIRST';
  lat?: number;
  lng?: number;
  city?: string;
  label: string;
  hasSaved: boolean;
}

function getSavedView(): { tab?: DiscoverTab; filters?: DiscoveryParams } {
  try {
    return JSON.parse(sessionStorage.getItem(VIEW_KEY) || '{}');
  } catch {
    return {};
  }
}

function getInitialLocation(): ActiveLoc {
  try {
    const raw = localStorage.getItem(SAVED_LOC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        lat?: number;
        lng?: number;
        city?: string;
        label?: string;
      };
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        const city = parsed.city || (parsed.label ? parsed.label.split(',').pop()?.trim() : '');
        return {
          mode: 'CITY_FIRST',
          lat: parsed.lat,
          lng: parsed.lng,
          city: city || undefined,
          label: parsed.label || city || 'Near you',
          hasSaved: true,
        };
      }
    }
  } catch {
    // ignore
  }
  return { mode: 'INDIA', label: 'India', hasSaved: false };
}

export function DiscoverPage() {
  const { profile } = useAuth();
  const { googleMapsApiKey } = useBranding();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const initialLoc = useState(getInitialLocation)[0];
  const savedView = useState(getSavedView)[0];

  const [cards, setCards] = useState<DiscoveryCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [geoReady, setGeoReady] = useState(initialLoc.hasSaved);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<DiscoveryCard | null>(null);
  const [showRoomFinder, setShowRoomFinder] = useState(
    Boolean((location.state as { openFinder?: boolean } | null)?.openFinder)
  );
  const [tab, setTab] = useState<DiscoverTab>(savedView.tab ?? 'ALL');
  const [activeLoc, setActiveLoc] = useState<ActiveLoc>(initialLoc);
  const [filters, setFilters] = useState<DiscoveryParams>(
    savedView.filters ?? { sortBy: 'DISTANCE' }
  );

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ tab, filters }));
    } catch {
      // ignore
    }
  }, [tab, filters]);

  const saveLocation = useCallback((lat: number, lng: number, label: string, city?: string) => {
    const resolvedCity = city || label.split(',').pop()?.trim() || undefined;
    setActiveLoc({
      mode: 'CITY_FIRST',
      lat,
      lng,
      city: resolvedCity,
      label,
      hasSaved: true,
    });
    try {
      localStorage.setItem(
        SAVED_LOC_KEY,
        JSON.stringify({ lat, lng, city: resolvedCity, label })
      );
    } catch {
      // ignore
    }
  }, []);

  const useIndiaMode = useCallback(() => {
    setActiveLoc({ mode: 'INDIA', label: 'India', hasSaved: false });
    try {
      localStorage.removeItem(SAVED_LOC_KEY);
    } catch {
      // ignore
    }
  }, []);

  const requestGpsLocation = useCallback(
    async (notify = false) => {
      if (!navigator.geolocation) {
        if (notify) showToast('Location is unavailable in this browser', 'info');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const rev = await reverseGeocode(lat, lng, googleMapsApiKey).catch(() => null);
          const city = rev?.city || rev?.district || '';
          const label = rev?.city || rev?.label || 'Near you';
          saveLocation(lat, lng, label, city || undefined);
          userApi.updateLocation(lat, lng, rev?.locality || city || undefined).catch(() => {});
          if (notify) showToast(`Showing rooms in ${label}`, 'success');
        },
        () => {
          if (notify) {
            showToast('Location permission denied — showing listings across India', 'info');
          }
        },
        { timeout: 5000, maximumAge: 60000 }
      );
    },
    [googleMapsApiKey, saveLocation, showToast]
  );

  // On first visit without a saved location, try GPS briefly; if denied/unavailable, stay on "India" mixed feed.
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
    const timer = setTimeout(finish, 2000);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        clearTimeout(timer);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const rev = await reverseGeocode(lat, lng, googleMapsApiKey).catch(() => null);
        const city = rev?.city || rev?.district || '';
        saveLocation(lat, lng, rev?.city || rev?.label || 'Near you', city || undefined);
        userApi.updateLocation(lat, lng, rev?.locality || city || undefined).catch(() => {});
        finish();
      },
      () => {
        clearTimeout(timer);
        finish();
      },
      { timeout: 2500, maximumAge: 60000 }
    );
    return () => clearTimeout(timer);
  }, []);

  const buildQueryParams = useCallback(
    (cursor?: string): DiscoveryParams => {
      const base: DiscoveryParams = {
        ...filters,
        listingType:
          tab === 'ROOMS'
            ? 'HAVE_ROOM'
            : tab === 'FLATMATES'
            ? 'NEED_ROOM'
            : filters.listingType,
        size: 20,
        cursor,
      };
      if (activeLoc.mode === 'INDIA' || (!activeLoc.lat && !activeLoc.city)) {
        return { ...base, mode: 'INDIA', lat: undefined, lng: undefined, city: undefined };
      }
      return {
        ...base,
        mode: 'CITY_FIRST',
        city: activeLoc.city || activeLoc.label,
        lat: activeLoc.lat,
        lng: activeLoc.lng,
      };
    },
    [filters, tab, activeLoc]
  );

  const loadFeed = useCallback(async () => {
    if (!geoReady) return;
    setLoading(true);
    setNextCursor(null);
    setHasMore(false);
    try {
      const res = await discoveryApi.getFeed(buildQueryParams());
      setCards(res.content || []);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore && res.nextCursor));
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not load discovery feed',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [geoReady, buildQueryParams, showToast]);

  const loadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    try {
      const res = await discoveryApi.getFeed(buildQueryParams(nextCursor));
      const incoming = res.content || [];
      setCards((prev) => {
        const seen = new Set(prev.map((c) => c.listingId || `seeker-${c.hostUserId}`));
        const deduped = incoming.filter((c) => !seen.has(c.listingId || `seeker-${c.hostUserId}`));
        return [...prev, ...deduped];
      });
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore && res.nextCursor));
    } catch {
      // keep existing cards
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingMore, loading, buildQueryParams]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  // Endless scroll sentinel
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: '400px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loading, loadMore]);

  const activeFilterCount = [
    filters.coupleFriendly,
    filters.genderPreference,
    filters.maxRent,
    filters.roomType,
    filters.listingType,
  ].filter(Boolean).length;

  const isIndiaMode = activeLoc.mode === 'INDIA';
  const searchedCityLabel = activeLoc.city || activeLoc.label;

  return (
    <div>
      {/* Hero Header */}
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
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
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
          {isIndiaMode ? (
            <Globe size={18} color="var(--coral)" style={{ flexShrink: 0 }} />
          ) : (
            <MapPin size={18} color="var(--coral)" style={{ flexShrink: 0 }} />
          )}
          <PlaceAutocompleteInput
            placeholder={
              isIndiaMode
                ? 'India · search a city or area'
                : `${activeLoc.label} · search another city`
            }
            className="input-well"
            onSelect={(place) => {
              const city = place.city || place.district || place.locality || place.label;
              saveLocation(place.lat, place.lng, place.label, city);
              showToast(`Showing matches in ${city}`, 'success');
            }}
          />
          <button
            type="button"
            onClick={() => void requestGpsLocation(true)}
            className="btn-ghost"
            style={{ padding: 6 }}
            title="Use current GPS"
            aria-label="Use current location"
          >
            <LocateFixed size={16} color="var(--muted)" />
          </button>
        </div>

        <button
          type="button"
          className="icon-circle-btn"
          style={{ width: 46, height: 46, position: 'relative' }}
          onClick={() => setShowFilters(true)}
          aria-label="Filters"
          title="Filters"
        >
          <SlidersHorizontal size={18} />
          {activeFilterCount > 0 && (
            <span className="nav-badge floating" style={{ top: -2, right: -2 }}>
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Subtle India location CTA banner (non-blocking) */}
      {isIndiaMode && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 14px',
            marginBottom: 14,
            borderRadius: 14,
            background: 'var(--surface-alt)',
            fontSize: 13,
            color: 'var(--muted)',
          }}
        >
          <span>
            Showing listings across <strong style={{ color: 'var(--text)' }}>India</strong>. Search a city or enable location for nearby rooms first.
          </span>
          <button
            type="button"
            className="chip coral"
            style={{ cursor: 'pointer' }}
            onClick={() => void requestGpsLocation(true)}
          >
            <LocateFixed size={13} />
            Enable location
          </button>
        </div>
      )}

      {/* Category Pill Tabs (All | Rooms | Flatmates) — No result count in header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 18,
          flexWrap: 'wrap',
        }}
      >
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

        {!isIndiaMode && (
          <button
            type="button"
            className="chip"
            style={{ marginLeft: 'auto', cursor: 'pointer' }}
            onClick={useIndiaMode}
          >
            <Globe size={13} />
            Explore all India
          </button>
        )}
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
      ) : cards.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center' }}>
          <h3 style={{ fontSize: 22, marginBottom: 8 }}>No matches found</h3>
          <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 20 }}>
            Try adjusting your filters or exploring listings across India.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" onClick={() => setShowFilters(true)}>
              Adjust filters
            </button>
            {!isIndiaMode && (
              <button type="button" className="btn-secondary" onClick={useIndiaMode}>
                Show India
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(295px, 1fr))',
              gap: 18,
              alignItems: 'start',
            }}
          >
            {cards.map((card, idx) => {
              const prevTier = idx > 0 ? cards[idx - 1].tier : null;
              const showTierDivider =
                !isIndiaMode &&
                card.tier === 2 &&
                prevTier === 1;

              const isRoom = Boolean(card.listingId);

              return (
                <Fragment key={isRoom ? card.listingId! : `seeker-${card.hostUserId}-${idx}`}>
                  {showTierDivider && (
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        margin: '10px 0 4px',
                        color: 'var(--muted)',
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                      <span>More rooms outside {searchedCityLabel}</span>
                      <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                    </div>
                  )}

                  {!isRoom ? (
                    <article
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
                        <Avatar
                          src={card.avatarUrl}
                          name={card.hostName}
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
                          {!isIndiaMode && card.distanceKm != null && card.distanceKm > 0
                            ? ` · ${card.distanceKm.toFixed(1)} km`
                            : ''}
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
                  ) : (
                    <RoomCard
                      card={card}
                      showDistance={!isIndiaMode}
                      onClick={() => setSelectedRoom(card)}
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
                  )}
                </Fragment>
              );
            })}
          </div>

          <div ref={sentinelRef} style={{ height: 48, display: 'grid', placeItems: 'center', marginTop: 16 }}>
            {loadingMore && <div className="spinner" />}
          </div>
        </>
      )}

      {selectedRoom && (
        <RoomDetailSheet card={selectedRoom} onClose={() => setSelectedRoom(null)} />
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
