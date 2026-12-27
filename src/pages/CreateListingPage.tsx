import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LocateFixed,
  MapPin,
  Plus,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import { listingApi, uploadApi, userApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useToast } from '../context/ToastContext';
import { trackEvent } from '../config/analytics';
import { forwardGeocode, reverseGeocode } from '../utils/googleMaps';
import { MapPreview } from '../components/MapPreview';
import { PlaceAutocompleteInput } from '../components/PlaceAutocompleteInput';
import { ResidencyOutcome, ResidencyPicker } from '../components/ResidencyPicker';
import {
  GENDER_TAG,
  HOST_RESIDENCY,
  HOUSE_RULE_PRESETS,
  RESTRICTED_GENDERS,
} from '../utils/roomFit';
import type { GenderPreference, HostResidency } from '../types/api';

type WizardStep = 0 | 1 | 2 | 3;

const STEPS = [
  { label: 'Photos', title: 'Let your place say hello.' },
  { label: 'Location', title: 'Where is your room?' },
  { label: 'Details', title: 'Tell flatmates about it.' },
  { label: 'Review', title: 'Ready to publish?' },
] as const;

/** Photos and videos together, at most this many. */
const MAX_MEDIA = 10;
/** A clip is at most 30 s and 15 MB (the server checks both). */
const MAX_VIDEO_SECONDS = 30;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;

/** How long a picked video runs, read from the file itself. */
function videoLength(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(v.duration);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    v.src = url;
  });
}

export function CreateListingPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const { googleMapsApiKey } = useBranding();
  const { showToast } = useToast();

  const [step, setStep] = useState<WizardStep>(0);
  const [loadingInitial, setLoadingInitial] = useState(isEdit);

  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [videoUrls, setVideoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  const [latitude, setLatitude] = useState<number>(22.5726);
  const [longitude, setLongitude] = useState<number>(88.3639);
  const [hasGps, setHasGps] = useState(false);
  const [locating, setLocating] = useState(false);
  const [localityName, setLocalityName] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const [title, setTitle] = useState('');
  const [rentAmount, setRentAmount] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [roomType, setRoomType] = useState<'PRIVATE' | 'SHARE'>('PRIVATE');
  const [furnishingStatus, setFurnishingStatus] = useState<
    'FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED'
  >('SEMI_FURNISHED');
  const [kitchenType, setKitchenType] = useState<'SHARED' | 'PRIVATE'>('SHARED');
  const [washroomType, setWashroomType] = useState<'SHARED' | 'PRIVATE'>('SHARED');
  const [genderPreference, setGenderPreference] = useState<GenderPreference>('ALL');
  const [coupleFriendly, setCoupleFriendly] = useState(false);
  const [hostResidency, setHostResidency] = useState<HostResidency | null>(null);
  // Set once Continue has been refused: fields then show what is missing.
  const [showErrors, setShowErrors] = useState(false);
  const titleRef = useRef<HTMLDivElement>(null);
  const rentRef = useRef<HTMLDivElement>(null);
  const depositRef = useRef<HTMLDivElement>(null);
  const residencyRef = useRef<HTMLDivElement>(null);
  const [houseRules, setHouseRules] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [amenities, setAmenities] = useState<string[]>([]);

  const [findMate, setFindMate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    listingApi
      .getById(id)
      .then((l) => {
        setPhotoUrls(l.photoUrls || []);
        setVideoUrls(l.videoUrls || []);
        setHostResidency(l.hostResidency ?? null);
        if (l.latitude != null && l.longitude != null) {
          setLatitude(l.latitude);
          setLongitude(l.longitude);
          setHasGps(true);
        }
        setLocalityName(l.localityName || '');
        setCity(l.city || '');
        setDistrict(l.district || '');
        setStateName(l.stateName || '');
        setPostalCode(l.postalCode || '');
        setTitle(l.title || '');
        setRentAmount(String(l.rentAmount));
        setDepositAmount(String(l.depositAmount));
        if (l.moveInDate) setMoveInDate(l.moveInDate.slice(0, 10));
        setRoomType(l.roomType);
        setFurnishingStatus(l.furnishingStatus);
        if (l.kitchenType) setKitchenType(l.kitchenType);
        if (l.washroomType) setWashroomType(l.washroomType);
        setGenderPreference(l.genderPreference || 'ALL');
        setCoupleFriendly(Boolean(l.coupleFriendly || l.genderPreference === 'COUPLE_ONLY'));
        setHouseRules(l.houseRules || []);
        setDescription(l.description || '');
        setIsAvailable(l.isAvailable);
        setAmenities(l.amenities || []);
      })
      .catch(() => showToast('Failed to load listing', 'error'))
      .finally(() => setLoadingInitial(false));
  }, [id, showToast]);

  const mediaCount = photoUrls.length + videoUrls.length;

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const room = MAX_MEDIA - mediaCount;
    if (files.length > room) {
      showToast(`Up to ${MAX_MEDIA} photos and videos in total`, 'info');
    }
    const picked = files.slice(0, Math.max(room, 0));
    const images = picked.filter((f) => f.type.startsWith('image/'));
    const clips = picked.filter((f) => f.type.startsWith('video/'));

    setUploading(true);
    try {
      if (images.length) {
        const urls = await uploadApi.uploadListingPhotos(images);
        if (urls.length) setPhotoUrls((prev) => [...prev, ...urls]);
      }
      for (const clip of clips) {
        if (clip.type !== 'video/mp4') {
          showToast(`${clip.name}: please use an MP4 video`, 'error');
          continue;
        }
        if (clip.size > MAX_VIDEO_BYTES) {
          showToast(`${clip.name} is over 15 MB. Pick a shorter or smaller clip.`, 'error');
          continue;
        }
        let seconds: number;
        try {
          seconds = await videoLength(clip);
        } catch {
          showToast(`${clip.name} could not be read`, 'error');
          continue;
        }
        if (seconds > MAX_VIDEO_SECONDS + 1) {
          showToast(
            `${clip.name} runs ${Math.round(seconds)} s. Videos can be 30 seconds at most, so trim it on your device first.`,
            'error'
          );
          continue;
        }
        const url = await uploadApi.uploadListingVideo(clip);
        if (url) setVideoUrls((prev) => [...prev, url]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const removeVideo = (idx: number) => {
    setVideoUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const makeCover = (idx: number) => {
    setPhotoUrls((prev) => {
      const next = [...prev];
      const [chosen] = next.splice(idx, 1);
      return [chosen, ...next];
    });
  };

  const removePhoto = (idx: number) => {
    setPhotoUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const applyReverse = async (lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
    setHasGps(true);
    const rev = await reverseGeocode(lat, lng, googleMapsApiKey);
    if (rev) {
      if (rev.locality) setLocalityName(rev.locality);
      if (rev.city) setCity(rev.city);
      if (rev.district) setDistrict(rev.district);
      if (rev.state) setStateName(rev.state);
      if (rev.postalCode) setPostalCode(rev.postalCode);
    }
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        await applyReverse(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
        showToast('Location detected!', 'success');
      },
      () => {
        setLocating(false);
        showToast('Location permission denied. Please enter area manually.', 'error');
      },
      { timeout: 8000 }
    );
  };

  const toggleRule = (rule: string) => {
    setHouseRules((prev) =>
      prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule]
    );
  };

  const titleError = showErrors && !title.trim() ? 'Give your listing a headline' : null;
  const rentError =
    showErrors && (!rentAmount || Number(rentAmount) <= 0) ? 'Enter the monthly rent' : null;
  const depositError =
    showErrors && (depositAmount === '' || Number(depositAmount) < 0)
      ? 'Enter the deposit (0 if none)'
      : null;
  const residencyError =
    showErrors && !hostResidency ? 'Say who they will live with to continue.' : null;

  /** Tells the person what is wrong where they are looking, then scrolls to it. */
  const fail = (message: string, target?: React.RefObject<HTMLElement | null>) => {
    showToast(message, 'error');
    target?.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const validateStep = (s: WizardStep): boolean => {
    if (s === 0 && photoUrls.length === 0) {
      fail('Please add at least 1 photo of the room (videos come after the photos)');
      return false;
    }
    if (s === 1 && (!localityName.trim() || !city.trim())) {
      fail('Please enter both locality and city');
      return false;
    }
    if (s === 2) {
      setShowErrors(true);
      if (!title.trim()) {
        fail('Give your listing a headline', titleRef);
        return false;
      }
      if (!rentAmount || Number(rentAmount) <= 0) {
        fail('Enter the monthly rent', rentRef);
        return false;
      }
      if (depositAmount === '' || Number(depositAmount) < 0) {
        fail('Enter the deposit (0 if none)', depositRef);
        return false;
      }
      if (!hostResidency) {
        fail('Say who they will live with to continue.', residencyRef);
        return false;
      }
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => (s < 3 ? ((s + 1) as WizardStep) : s));
  };

  const handlePublish = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        listingType: 'HAVE_ROOM',
        title: title.trim(),
        rentAmount: Number(rentAmount) || 0,
        depositAmount: Number(depositAmount) || 0,
        roomType,
        furnishingStatus,
        latitude,
        longitude,
        localityName: localityName.trim(),
        city: city.trim(),
        ...(district.trim() ? { district: district.trim() } : {}),
        ...(stateName.trim() ? { stateName: stateName.trim() } : {}),
        ...(postalCode.trim() ? { postalCode: postalCode.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        photoUrls,
        videoUrls,
        ...(hostResidency ? { hostResidency } : {}),
        ...(moveInDate ? { moveInDate } : {}),
        amenities,
        houseRules,
        genderPreference,
        coupleFriendly: genderPreference === 'COUPLE_ONLY' || coupleFriendly,
        kitchenType,
        washroomType,
        ...(isEdit ? { isAvailable } : {}),
      };

      const saved =
        isEdit && id
          ? await listingApi.update(id, payload)
          : await listingApi.create(payload);

      if (!isEdit && findMate && hostResidency === 'LIVES_HERE') {
        userApi
          .updateRoomSeeker({ isRoomSeeker: true, roomFinderGoal: 'MATE' })
          .then(() => refreshProfile())
          .catch(() => {});
      }

      if (!isEdit) trackEvent('listing_published', { room_type: roomType });
      showToast(isEdit ? 'Room updated!' : 'Room published!', 'success');
      navigate(`/discover/room/${saved.id}`, { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInitial) {
    return (
      <div style={{ maxWidth: 640, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="skeleton" style={{ height: 56 }} />
        <div className="skeleton" style={{ height: 340 }} />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      {/* App-style Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
        <button
          type="button"
          className="icon-circle-btn"
          onClick={() => (step > 0 ? setStep((s) => (s - 1) as WizardStep) : navigate(-1))}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 style={{ fontSize: 26, fontWeight: 800 }}>
          {isEdit ? 'Edit your room.' : STEPS[step].title}
        </h1>
      </div>

      {/* Pill-segmented Stepper (matching app's Photos | Location | Details | Review bar) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 4,
          padding: 4,
          borderRadius: 999,
          background: 'var(--surface-alt)',
          border: '1px solid var(--border)',
          marginBottom: 20,
        }}
      >
        {STEPS.map((s, idx) => {
          const active = idx === step;
          const reachable = idx <= step;
          return (
            <button
              key={s.label}
              type="button"
              onClick={() => {
                if (reachable) setStep(idx as WizardStep);
              }}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '9px 6px',
                fontSize: 13,
                fontWeight: active ? 700 : 600,
                background: active ? 'var(--coral)' : 'transparent',
                color: active ? '#fff' : reachable ? 'var(--text)' : 'var(--muted)',
                cursor: reachable ? 'pointer' : 'default',
                transition: 'background 0.15s ease, color 0.15s ease',
              }}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Step Content */}
      <div className="card" style={{ padding: '24px 22px' }}>
        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>
              Real corners. Natural light. A sense of what it feels like to live here.
            </p>

            {mediaCount === 0 ? (
              <label
                style={{
                  borderRadius: 20,
                  border: '1.5px dashed var(--coral)',
                  background: 'var(--input-fill)',
                  padding: '44px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  textAlign: 'center',
                }}
              >
                <Plus size={28} color="var(--coral)" />
                <strong style={{ fontSize: 16, color: 'var(--coral)' }}>
                  {uploading ? 'Uploading...' : 'Add photos & videos'}
                </strong>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                  Choose from your device (up to {MAX_MEDIA})
                </span>
                <input
                  type="file"
                  accept="image/*,video/mp4"
                  multiple
                  hidden
                  disabled={uploading}
                  onChange={handleMediaUpload}
                />
              </label>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                  gap: 12,
                }}
              >
                {photoUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    style={{
                      position: 'relative',
                      aspectRatio: '1/1',
                      borderRadius: 16,
                      overflow: 'hidden',
                      border: idx === 0 ? '2.5px solid var(--coral)' : '1px solid var(--border)',
                    }}
                  >
                    <img
                      src={url}
                      alt={`Room ${idx + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    {idx === 0 && (
                      <span
                        className="chip active"
                        style={{ position: 'absolute', top: 8, left: 8, fontSize: 10, padding: '3px 8px' }}
                      >
                        Cover
                      </span>
                    )}
                    <div style={{ position: 'absolute', bottom: 6, right: 6, display: 'flex', gap: 4 }}>
                      {idx !== 0 && (
                        <button type="button" onClick={() => makeCover(idx)} title="Make cover" style={roundBtn('rgba(43,27,61,0.8)')}>
                          <Star size={13} />
                        </button>
                      )}
                      <button type="button" onClick={() => removePhoto(idx)} title="Remove" style={roundBtn('rgba(185,28,28,0.88)')}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}

                {videoUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    style={{
                      position: 'relative',
                      aspectRatio: '1/1',
                      borderRadius: 16,
                      overflow: 'hidden',
                      border: '1px solid var(--border)',
                      background: '#000',
                    }}
                  >
                    <video
                      src={`${url}#t=0.1`}
                      preload="metadata"
                      muted
                      playsInline
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        placeItems: 'center',
                        background: 'rgba(43,27,61,0.3)',
                        color: '#fff',
                        pointerEvents: 'none',
                      }}
                    >
                      <Play size={26} fill="#fff" />
                    </span>
                    <span className="chip" style={{ position: 'absolute', top: 8, left: 8, fontSize: 10, padding: '3px 8px' }}>
                      Video
                    </span>
                    <div style={{ position: 'absolute', bottom: 6, right: 6 }}>
                      <button type="button" onClick={() => removeVideo(idx)} title="Remove" style={roundBtn('rgba(185,28,28,0.88)')}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}

                {mediaCount < MAX_MEDIA && (
                  <label
                    style={{
                      aspectRatio: '1/1',
                      borderRadius: 16,
                      border: '1.5px dashed var(--coral)',
                      background: 'var(--input-fill)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      cursor: 'pointer',
                      color: 'var(--coral)',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    <Plus size={24} />
                    <span>{uploading ? 'Uploading...' : 'Add more'}</span>
                    <input
                      type="file"
                      accept="image/*,video/mp4"
                      multiple
                      hidden
                      disabled={uploading}
                      onChange={handleMediaUpload}
                    />
                  </label>
                )}
              </div>
            )}

            <div
              style={{
                background: 'var(--toast)',
                color: '#2B1B3D',
                padding: '13px 16px',
                borderRadius: 14,
                fontSize: 13,
                lineHeight: 1.5,
              }}
            >
              A small tip: show the bedroom, shared spaces and your favorite little corner. No filters needed.
            </div>

            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {photoUrls.length} photo{photoUrls.length === 1 ? '' : 's'}
              {videoUrls.length > 0
                ? ` · ${videoUrls.length} video${videoUrls.length === 1 ? '' : 's'}`
                : ''}{' '}
              of {MAX_MEDIA} · videos up to 30 seconds (MP4, 15 MB).
            </div>
          </div>
        )}

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <PlaceAutocompleteInput
              placeholder="Search locality, landmark, or area (Google Places)..."
              onSelect={(place) => {
                setLatitude(place.lat);
                setLongitude(place.lng);
                setHasGps(true);
                if (place.locality) setLocalityName(place.locality);
                if (place.city) setCity(place.city);
                if (place.district) setDistrict(place.district);
                if (place.state) setStateName(place.state);
                if (place.postalCode) setPostalCode(place.postalCode);
                showToast(`Pinned ${place.label}`, 'success');
              }}
            />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={detectLocation}
                disabled={locating}
              >
                <LocateFixed size={16} color="var(--coral)" />
                <span>
                  {locating
                    ? 'Detecting location...'
                    : hasGps
                    ? 'Update GPS location'
                    : 'Use my current GPS location'}
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={async () => {
                  const q = [localityName, city].filter(Boolean).join(', ');
                  if (!q.trim()) {
                    showToast('Enter locality or city first to pin on map', 'info');
                    return;
                  }
                  const hit = await forwardGeocode(q, googleMapsApiKey);
                  if (hit) {
                    setLatitude(hit.lat);
                    setLongitude(hit.lng);
                    setHasGps(true);
                    if (hit.state && !stateName) setStateName(hit.state);
                    if (hit.postalCode && !postalCode) setPostalCode(hit.postalCode);
                    showToast('Map pin updated!', 'success');
                  } else {
                    showToast('Could not locate area', 'error');
                  }
                }}
              >
                <MapPin size={16} color="var(--coral)" />
                <span>Pin area on map</span>
              </button>
            </div>

            <MapPreview
              lat={latitude}
              lng={longitude}
              label={
                [localityName, city].filter(Boolean).join(', ') ||
                'Click or drag pin to set room location'
              }
              height={190}
              onPickLocation={(lat, lng) => void applyReverse(lat, lng)}
            />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  Locality / Area *
                </label>
                <input
                  className="input-well"
                  placeholder="e.g. Indiranagar"
                  value={localityName}
                  onChange={(e) => setLocalityName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  City *
                </label>
                <input
                  className="input-well"
                  placeholder="e.g. Bengaluru"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  State (optional)
                </label>
                <input
                  className="input-well"
                  placeholder="e.g. Karnataka"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  PIN code (optional)
                </label>
                <input
                  className="input-well"
                  placeholder="e.g. 560038"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div ref={titleRef}>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                Headline *
              </label>
              <input
                className="input-well"
                style={titleError ? errorBorder : undefined}
                placeholder="e.g. Sunny room with balcony near Metro"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <FieldError message={titleError} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div ref={rentRef}>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  Monthly rent (₹) *
                </label>
                <input
                  className="input-well"
                  style={rentError ? errorBorder : undefined}
                  type="number"
                  placeholder="14000"
                  value={rentAmount}
                  onChange={(e) => setRentAmount(e.target.value)}
                />
                <FieldError message={rentError} />
              </div>
              <div ref={depositRef}>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  Security deposit (₹) *
                </label>
                <input
                  className="input-well"
                  style={depositError ? errorBorder : undefined}
                  type="number"
                  placeholder="28000"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                />
                <FieldError message={depositError} />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                Available from (optional)
              </label>
              <input
                className="input-well"
                type="date"
                value={moveInDate}
                onChange={(e) => setMoveInDate(e.target.value)}
              />
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>
                Room type
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                {([['PRIVATE', 'Private room'], ['SHARE', 'Shared room']] as const).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    className={`chip ${roomType === v ? 'active' : ''}`}
                    onClick={() => setRoomType(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>
                Furnishing
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(
                  [
                    ['FURNISHED', 'Furnished'],
                    ['SEMI_FURNISHED', 'Semi-furnished'],
                    ['UNFURNISHED', 'Unfurnished'],
                  ] as const
                ).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    className={`chip ${furnishingStatus === v ? 'active' : ''}`}
                    onClick={() => setFurnishingStatus(v)}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>
                  Kitchen
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {([['SHARED', 'Shared'], ['PRIVATE', 'Private']] as const).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      className={`chip ${kitchenType === v ? 'active' : ''}`}
                      onClick={() => setKitchenType(v)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>
                  Washroom
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {([['SHARED', 'Shared'], ['PRIVATE', 'Private']] as const).map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      className={`chip ${washroomType === v ? 'active' : ''}`}
                      onClick={() => setWashroomType(v)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>
                Who can apply
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(['ALL', ...RESTRICTED_GENDERS] as GenderPreference[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`chip ${genderPreference === v ? 'active' : ''}`}
                    onClick={() => {
                      setGenderPreference(v);
                      if (v === 'COUPLE_ONLY') setCoupleFriendly(true);
                    }}
                  >
                    {v === 'ALL' ? 'Open to all genders' : GENDER_TAG[v]}
                  </button>
                ))}
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                {genderPreference === 'FAMILY'
                  ? 'Only families can apply. Single people will not see this room.'
                  : genderPreference === 'COUPLE_ONLY'
                  ? 'Only couples can apply. Couple friendly is automatically turned on.'
                  : genderPreference === 'ALL'
                  ? 'Everyone can see and apply.'
                  : 'Only people of this gender will see this room.'}
              </p>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  marginTop: 12,
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--input-fill)',
                  border: '1px solid var(--border)',
                  cursor: genderPreference === 'COUPLE_ONLY' ? 'not-allowed' : 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={genderPreference === 'COUPLE_ONLY' || coupleFriendly}
                  disabled={genderPreference === 'COUPLE_ONLY'}
                  onChange={(e) => setCoupleFriendly(e.target.checked)}
                />
                <span>Couple friendly</span>
                {genderPreference === 'COUPLE_ONLY' && (
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--muted)', marginLeft: 'auto' }}>
                    Required for Couple only
                  </span>
                )}
              </label>
            </div>

            <div ref={residencyRef}>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 2 }}>
                Who will they live with? *
              </label>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted)' }}>
                This decides what people see about fit.
              </p>
              <ResidencyPicker value={hostResidency} onChange={setHostResidency} />
              <FieldError message={residencyError} />
              {hostResidency && (
                <div style={{ marginTop: 10 }}>
                  <ResidencyOutcome
                    residency={hostResidency}
                    selfContained={kitchenType === 'PRIVATE' && washroomType === 'PRIVATE'}
                  />
                </div>
              )}
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 2 }}>
                House rules
              </label>
              {hostResidency && hostResidency !== 'LIVES_HERE' && (
                <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--muted)' }}>
                  People see how their habits fit these rules. Add the ones that apply.
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[...HOUSE_RULE_PRESETS, ...houseRules.filter((r) => !HOUSE_RULE_PRESETS.includes(r))].map((rule) => (
                  <button
                    key={rule}
                    type="button"
                    className={`chip ${houseRules.includes(rule) ? 'active' : ''}`}
                    onClick={() => toggleRule(rule)}
                  >
                    {rule}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                Description (optional)
              </label>
              <textarea
                className="input-well"
                rows={3}
                placeholder="Tell flatmates about the apartment, flatmates, and nearby landmarks..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {isEdit && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                />
                <span>Listing is currently available</span>
              </label>
            )}
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ borderRadius: 18, overflow: 'hidden', border: '1px solid var(--border)' }}>
              {photoUrls[0] && (
                <img
                  src={photoUrls[0]}
                  alt={title}
                  style={{ width: '100%', height: 220, objectFit: 'cover' }}
                />
              )}
              <div style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <h2 style={{ fontSize: 20 }}>{title}</h2>
                  <strong style={{ color: 'var(--coral)', fontSize: 18 }}>
                    ₹{Number(rentAmount || 0).toLocaleString('en-IN')}/mo
                  </strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                  <MapPin size={14} />
                  <span>{localityName}, {city}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                  <span className="chip">{roomType === 'PRIVATE' ? 'Private room' : 'Shared room'}</span>
                  <span className="chip">{furnishingStatus.replace('_', ' ')}</span>
                  <span className="chip">{kitchenType === 'PRIVATE' ? 'Private kitchen' : 'Shared kitchen'}</span>
                  <span className="chip">{washroomType === 'PRIVATE' ? 'Private washroom' : 'Shared washroom'}</span>
                  <span className="chip coral">{GENDER_TAG[genderPreference]}</span>
                  {(genderPreference === 'COUPLE_ONLY' || coupleFriendly) && (
                    <span className="chip coral">Couple friendly</span>
                  )}
                  {hostResidency && (
                    <span className="chip gold">{HOST_RESIDENCY[hostResidency].cardTag}</span>
                  )}
                </div>
              </div>
            </div>

            {!isEdit && hostResidency === 'LIVES_HERE' && (
              <label
                className="card"
                style={{
                  padding: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  background: 'var(--input-fill)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={findMate}
                  onChange={(e) => setFindMate(e.target.checked)}
                />
                <div>
                  <strong style={{ fontSize: 14 }}>Find a flatmate too</strong>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {findMate
                      ? 'Turns on Room Finder Mode. People nearby see you in Flatmates as looking for a mate.'
                      : 'Only your room is listed. You can turn on Room Finder Mode later from Discover.'}
                  </div>
                </div>
              </label>
            )}
          </div>
        )}

        {/* Full-width app-style CTA */}
        <div style={{ marginTop: 22 }}>
          {step < 3 ? (
            <button
              type="button"
              className="btn-primary"
              onClick={goNext}
              style={{ width: '100%', padding: '14px 20px' }}
            >
              <span>Next · {STEPS[step + 1].label}</span>
              <ArrowRight size={17} />
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={handlePublish}
              disabled={submitting}
              style={{ width: '100%', padding: '14px 20px' }}
            >
              <Check size={17} />
              <span>
                {submitting
                  ? 'Publishing...'
                  : isEdit
                  ? 'Save changes'
                  : 'Publish room'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const errorBorder: React.CSSProperties = { borderColor: '#B91C1C', boxShadow: '0 0 0 1px #B91C1C' };

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" style={{ marginTop: 5, fontSize: 12, fontWeight: 600, color: '#B91C1C' }}>
      {message}
    </div>
  );
}

function roundBtn(background: string): React.CSSProperties {
  return {
    width: 28,
    height: 28,
    borderRadius: '50%',
    border: 'none',
    background,
    color: '#fff',
    display: 'grid',
    placeItems: 'center',
  };
}
