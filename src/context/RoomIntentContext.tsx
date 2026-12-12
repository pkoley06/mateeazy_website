import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { userApi } from '../api/endpoints';
import { RoomFinderModal } from '../components/RoomFinderModal';
import type { UserProfile } from '../types/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

export type RoomIntent = 'ROOM' | 'MATE' | 'HOST' | 'LOOK';

const INTENTS: { value: RoomIntent; title: string; body: string }[] = [
  { value: 'ROOM', title: 'I need a room', body: 'Looking for a place to move into.' },
  { value: 'MATE', title: 'I want a flatmate', body: 'To find and rent a place together.' },
  { value: 'HOST', title: 'I have a room to fill', body: 'Looking for someone to take it.' },
  { value: 'LOOK', title: 'Just looking', body: 'See what is around first.' },
];

/** What the person has told us, as far as the site can tell. */
export function currentRoomIntent(profile: UserProfile): RoomIntent {
  if (!profile.isRoomSeeker) return 'LOOK';
  return profile.roomFinderGoal === 'MATE' ? 'MATE' : 'ROOM';
}

const askedKey = (userId: string) => `mateeazy_intent_asked_${userId}`;
const wasAsked = (userId: string) => {
  try {
    return localStorage.getItem(askedKey(userId)) === '1';
  } catch {
    return false;
  }
};
const markAsked = (userId: string) => {
  try {
    localStorage.setItem(askedKey(userId), '1');
  } catch {
    // ignore
  }
};

interface RoomIntentValue {
  /** "What are you looking for?" from Profile, any time. */
  askIntent: () => void;
}
const RoomIntentContext = createContext<RoomIntentValue | null>(null);

export function useRoomIntent(): RoomIntentValue {
  const ctx = useContext(RoomIntentContext);
  if (!ctx) throw new Error('useRoomIntent must be used inside RoomIntentProvider');
  return ctx;
}

/** Holds the one-time question for new people and the "change it" question. */
export function RoomIntentProvider({ children }: { children: ReactNode }) {
  const { profile, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'first' | 'change' | null>(null);
  const [showSearch, setShowSearch] = useState(false);

  const userId = profile?.userId;
  const unchosen = Boolean(profile?.roomFinderUnchosen);

  // New people (and existing ones who never chose) are asked once.
  useEffect(() => {
    if (userId && unchosen && !wasAsked(userId)) setMode('first');
  }, [userId, unchosen]);

  const askIntent = useCallback(() => setMode('change'), []);

  const close = () => {
    if (userId) markAsked(userId);
    setMode(null);
  };

  const choose = async (intent: RoomIntent, shown: boolean) => {
    if (!profile) return;
    const seeking = intent !== 'LOOK' || shown;
    try {
      await userApi.updateRoomSeeker({
        isRoomSeeker: seeking,
        ...(intent === 'ROOM' || intent === 'MATE' ? { roomFinderGoal: intent } : {}),
      });
      await refreshProfile();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save your choice', 'error');
      return;
    }
    markAsked(profile.userId);
    setMode(null);

    if (intent === 'HOST') {
      // Filling a room: no habit questions now, they can add them from Profile.
      navigate('/listings/new');
      return;
    }
    if (intent === 'LOOK') return;
    // Looking for a room or a mate: habits first if missing, then the search area.
    if (mode === 'first' && profile.missingLifestyleFields.length > 0) {
      navigate('/profile/strength', { state: { then: 'search' } });
    } else {
      setShowSearch(true);
    }
  };

  return (
    <RoomIntentContext.Provider value={{ askIntent }}>
      {children}
      {mode && profile && (
        <IntentModal
          first={mode === 'first'}
          current={mode === 'change' ? currentRoomIntent(profile) : null}
          onClose={close}
          onChoose={choose}
        />
      )}
      {showSearch && <RoomFinderModal onClose={() => setShowSearch(false)} />}
    </RoomIntentContext.Provider>
  );
}

function IntentModal({
  first,
  current,
  onClose,
  onChoose,
}: {
  first: boolean;
  current: RoomIntent | null;
  onClose: () => void;
  onChoose: (intent: RoomIntent, shown: boolean) => Promise<void>;
}) {
  const [picked, setPicked] = useState<RoomIntent | null>(current);
  const [shown, setShown] = useState(true);
  const [saving, setSaving] = useState(false);

  const go = async (intent: RoomIntent) => {
    setSaving(true);
    await onChoose(intent, first ? shown : false);
    setSaving(false);
  };

  const note = (intent: RoomIntent | null) => {
    switch (intent) {
      case 'ROOM':
        return 'You will show as "Needs a room"';
      case 'MATE':
        return 'You will show as "Needs a mate"';
      case 'HOST':
        return 'You show as a seeker until your room is live. Habit questions can wait: add them from Profile.';
      case 'LOOK':
        return first && shown
          ? 'You stay visible nearby. Habit questions can wait: add them from Profile.'
          : 'You will not show to people nearby';
      default:
        return '';
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 22 }}>{first ? 'What brings you here?' : 'What are you looking for?'}</h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
              {first
                ? 'So the right people find you. You are visible nearby unless you switch it off.'
                : 'People nearby can see you. Tell them what you need, or close this to stay as you are.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost" style={{ padding: 6 }} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {INTENTS.map((o) => {
            const selected = picked === o.value;
            return (
              <button
                key={o.value}
                type="button"
                disabled={saving}
                onClick={() => (first ? setPicked(o.value) : void go(o.value))}
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: 16,
                  cursor: 'pointer',
                  border: selected ? '2px solid var(--coral)' : '1px solid var(--border)',
                  background: selected ? 'var(--chip)' : 'var(--input-fill)',
                  color: 'var(--text)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <span style={{ flex: 1 }}>
                  <strong style={{ display: 'block', fontSize: 15 }}>{o.title}</strong>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>{o.body}</span>
                </span>
                {selected && <Check size={18} color="var(--coral)" />}
              </button>
            );
          })}
        </div>

        {first && picked === 'LOOK' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, fontSize: 14, fontWeight: 600 }}>
            <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} style={{ accentColor: 'var(--coral)' }} />
            <span>Show me to people nearby</span>
          </label>
        )}
        {first && picked && (
          <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--muted)' }}>{note(picked)}</p>
        )}

        {first && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
            <button
              type="button"
              className="btn-primary"
              disabled={!picked || saving}
              onClick={() => picked && void go(picked)}
              style={{ width: '100%', padding: '13px 20px' }}
            >
              {saving ? 'Saving...' : 'Continue'}
            </button>
            <button type="button" className="btn-ghost" onClick={onClose}>
              Skip for now · you stay visible
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
