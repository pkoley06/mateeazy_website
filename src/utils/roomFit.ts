import type {
  DiscoveryCard,
  Gender,
  GenderPreference,
  HostResidency,
  ListingDetail,
  UserProfile,
} from '../types/api';

/** Same wording as the mobile app, so a room reads the same everywhere. */
export const HOST_RESIDENCY: Record<
  HostResidency,
  { title: string; body: string; cardTag: string; roomTag: string }
> = {
  LIVES_HERE: {
    title: 'I live here',
    body: 'We will be flatmates.',
    cardTag: 'Own space',
    roomTag: 'Own kitchen and washroom',
  },
  MOVING_OUT: {
    title: "I'm moving out",
    body: 'Someone takes my place.',
    cardTag: 'Moving out',
    roomTag: 'Lister is moving out',
  },
  OWNER: {
    title: 'I own or manage it',
    body: "I don't live in this home.",
    cardTag: 'Owner listed',
    roomTag: "Listed by owner · doesn't live here",
  },
};
export const HOST_RESIDENCIES = Object.keys(HOST_RESIDENCY) as HostResidency[];

export const GENDER_TAG: Record<GenderPreference, string> = {
  ALL: 'All genders',
  MALE: 'Male only',
  FEMALE: 'Female only',
  NON_BINARY: 'Non-binary only',
  OTHER: 'Other genders only',
  FAMILY: 'Family only',
  COUPLE_ONLY: 'Couple only',
};

/** What the lister can pick once "Open to all genders" is switched off. */
export const RESTRICTED_GENDERS: GenderPreference[] = [
  'MALE',
  'FEMALE',
  'FAMILY',
  'COUPLE_ONLY',
  'NON_BINARY',
  'OTHER',
];

/** What a seeker can filter rooms by: a gender, "as a family", or "as a couple". */
export const SEEKER_GENDERS: [GenderPreference, string][] = [
  ['ALL', 'Everyone'],
  ['MALE', 'Male'],
  ['FEMALE', 'Female'],
  ['NON_BINARY', 'Non-binary'],
  ['OTHER', 'Other'],
  ['FAMILY', 'As a family'],
  ['COUPLE_ONLY', 'As a couple'],
];

const asPreference = (g: Gender): GenderPreference =>
  g === 'OTHERS' ? 'OTHER' : g;

/** Whether this person can take a room with the given preference. */
export function roomAdmits(
  preference: GenderPreference | undefined,
  me: UserProfile | null
): boolean {
  if (!preference || preference === 'ALL' || !me) return true;
  if (me.roomFinderGender === 'FAMILY') return preference === 'FAMILY';
  if (me.roomFinderGender === 'COUPLE_ONLY') return preference === 'COUPLE_ONLY';
  return preference === asPreference(me.gender);
}

export function listedAgo(createdAt?: string | null): string | null {
  if (!createdAt) return null;
  const diffMs = Date.now() - new Date(createdAt).getTime();
  if (Number.isNaN(diffMs)) return null;
  const mins = Math.floor(diffMs / 60000);
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (mins < 1) return 'Listed just now';
  if (mins < 60) return `Listed ${unit(mins, 'min')} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Listed ${unit(hours, 'hour')} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Listed ${unit(days, 'day')} ago`;
  if (days < 30) return `Listed ${unit(Math.floor(days / 7), 'week')} ago`;
  if (days < 365) return `Listed ${unit(Math.floor(days / 30), 'month')} ago`;
  return `Listed ${unit(Math.floor(days / 365), 'year')} ago`;
}

/** The owner may edit a room for a day after posting it. */
export function listingEditable(createdAt?: string | null): boolean {
  if (!createdAt) return true;
  return Date.now() - new Date(createdAt).getTime() < 24 * 60 * 60 * 1000;
}

export const HOUSE_RULE_PRESETS = [
  'No Smoking',
  'Pets Allowed',
  'No Overnight Guests',
  'Vegetarian Only',
  'Quiet Hours (10PM-7AM)',
  'Drinking Allowed',
  'Visitors Allowed',
  'No Late Night Entry',
];

// ---- Home fit: the viewer's habits against a home's house rules ----------

export type RuleFit = 'clash' | 'chat' | 'fits' | 'unknown';

export interface RuleCheck {
  rule: string;
  fit: RuleFit;
  /** The viewer's answer, in words; null when not given. */
  habit: string | null;
}

const FIT_ORDER: RuleFit[] = ['clash', 'chat', 'fits', 'unknown'];

const SMOKING_LABEL: Record<string, string> = {
  NON_SMOKER: 'Non-smoker',
  OCCASIONAL_SMOKER: 'Occasionally',
  REGULAR_SMOKER: 'Regularly',
};
const DIET_LABEL: Record<string, string> = {
  VEGETARIAN: 'Vegetarian',
  VEGAN: 'Vegan',
  EGGETARIAN: 'Eggetarian',
  NON_VEGETARIAN: 'Non-vegetarian',
  NO_PREFERENCE: 'No preference',
};
const GUEST_LABEL: Record<string, string> = {
  NEVER: 'Quiet home, please',
  OCCASIONAL: 'A few friends, sometimes',
  FREQUENT: 'The more, the merrier',
};
const SLEEP_LABEL: Record<string, string> = {
  EARLY_BIRD: 'Early bird',
  NIGHT_OWL: 'Night owl',
  FLEXIBLE: 'Flexible',
};

function checkRule(rule: string, me: UserProfile | null): RuleCheck | null {
  const make = (
    fit: RuleFit | undefined,
    habit: string | undefined
  ): RuleCheck => ({ rule, fit: fit ?? 'unknown', habit: habit ?? null });

  switch (rule.trim().toLowerCase()) {
    case 'no smoking': {
      const h = me?.smokingHabit ?? undefined;
      return make(
        h === 'NON_SMOKER'
          ? 'fits'
          : h === 'OCCASIONAL_SMOKER'
          ? 'chat'
          : h === 'REGULAR_SMOKER'
          ? 'clash'
          : undefined,
        h && SMOKING_LABEL[h]
      );
    }
    case 'vegetarian only': {
      const h = me?.dietaryPreference ?? undefined;
      return make(
        h === 'VEGETARIAN' || h === 'VEGAN'
          ? 'fits'
          : h === 'EGGETARIAN' || h === 'NO_PREFERENCE'
          ? 'chat'
          : h === 'NON_VEGETARIAN'
          ? 'clash'
          : undefined,
        h && DIET_LABEL[h]
      );
    }
    case 'no overnight guests': {
      const h = me?.guestTolerance ?? undefined;
      return make(
        h === 'NEVER'
          ? 'fits'
          : h === 'OCCASIONAL'
          ? 'chat'
          : h === 'FREQUENT'
          ? 'clash'
          : undefined,
        h && GUEST_LABEL[h]
      );
    }
    case 'quiet hours (10pm-7am)': {
      const h = me?.sleepSchedule ?? undefined;
      return make(
        h === 'EARLY_BIRD' || h === 'FLEXIBLE'
          ? 'fits'
          : h === 'NIGHT_OWL'
          ? 'chat'
          : undefined,
        h && SLEEP_LABEL[h]
      );
    }
    default:
      return null;
  }
}

export interface HomeFit {
  checks: RuleCheck[];
  /** Rules no habit speaks to (pets, late entry, custom): listed, never judged. */
  others: string[];
  count: (fit: RuleFit) => number;
}

export function homeFit(rules: string[], me: UserProfile | null): HomeFit {
  const checks: RuleCheck[] = [];
  const others: string[] = [];
  for (const rule of rules) {
    const c = checkRule(rule, me);
    if (c) checks.push(c);
    else others.push(rule);
  }
  // Worst first: that is what the reader needs to see.
  checks.sort((a, b) => FIT_ORDER.indexOf(a.fit) - FIT_ORDER.indexOf(b.fit));
  return { checks, others, count: (f) => checks.filter((c) => c.fit === f).length };
}

export const rulesClash = (n: number) =>
  n === 1 ? '1 rule clashes' : `${n} rules clash`;

export function homeFitSummary(clashes: number, chats: number, fits: number) {
  if (clashes === 0 && chats === 0) {
    return fits === 1 ? 'You fit the house rule' : `You fit all ${fits} rules`;
  }
  return [
    clashes > 0 ? rulesClash(clashes) : '',
    chats > 0 ? `${chats} worth a chat` : '',
    fits > 0 ? (fits === 1 ? '1 fits' : `${fits} fit`) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** A listing seen as a Discover card, so every list draws the one card. */
export function listingToCard(
  l: ListingDetail,
  opts: { forOwner?: boolean; liked?: boolean } = {}
): DiscoveryCard {
  const matchApplies = (l.matchApplies ?? true) && !opts.forOwner;
  return {
    listingId: l.id,
    title: l.title,
    hostUserId: l.hostUserId,
    hostName: l.hostName ?? '',
    hostAge: l.hostAge ?? 0,
    hostGender: 'OTHERS',
    occupationTitle: l.hostOccupationTitle,
    avatarUrl: l.hostAvatarUrl,
    listingType: l.listingType,
    roomType: l.roomType,
    furnishingStatus: l.furnishingStatus,
    rentAmount: l.rentAmount,
    depositAmount: l.depositAmount,
    localityName: l.localityName,
    city: l.city,
    district: l.district ?? null,
    genderPreference: l.genderPreference,
    coupleFriendly: Boolean(l.coupleFriendly || l.genderPreference === 'COUPLE_ONLY'),
    distanceKm: 0,
    matchPercentage: matchApplies ? l.matchPercentage ?? null : null,
    compatibilityHighlights: matchApplies ? l.compatibilityHighlights ?? [] : [],
    photoUrls: l.photoUrls,
    likedByMe: opts.liked ?? null,
    likesCount: l.likesCount ?? 0,
    commentsCount: l.commentsCount ?? 0,
    createdAt: l.createdAt,
    hostResidency: l.hostResidency ?? null,
    matchApplies,
    houseRules: opts.forOwner ? [] : l.houseRules,
  };
}
