export type Gender = 'MALE' | 'FEMALE' | 'NON_BINARY' | 'OTHERS';
export type OccupationCategory =
  | 'STUDENT'
  | 'WORKING_PROFESSIONAL'
  | 'FREELANCER'
  | 'SELF_EMPLOYED'
  | 'OTHER';
export type ListingType = 'HAVE_ROOM' | 'NEED_ROOM';
export type RoomType = 'PRIVATE' | 'SHARE';
export type FurnishingStatus = 'FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED';
export type GenderPreference =
  | 'ALL'
  | 'MALE'
  | 'FEMALE'
  | 'NON_BINARY'
  | 'OTHER'
  | 'FAMILY'
  | 'COUPLE_ONLY';
export type HostResidency = 'LIVES_HERE' | 'MOVING_OUT' | 'OWNER';
export type FacilitySharing = 'SHARED' | 'PRIVATE';
export type RoomFinderGoal = 'ROOM' | 'MATE';

export type SmokingHabit = 'NON_SMOKER' | 'OCCASIONAL_SMOKER' | 'REGULAR_SMOKER';
export type DietaryPreference =
  | 'VEGETARIAN'
  | 'NON_VEGETARIAN'
  | 'EGGETARIAN'
  | 'VEGAN'
  | 'NO_PREFERENCE';
export type SleepSchedule = 'EARLY_BIRD' | 'NIGHT_OWL' | 'FLEXIBLE';
export type CleanlinessLevel = 'VERY_CLEAN' | 'MODERATE' | 'RELAXED';
export type GuestTolerance = 'NEVER' | 'OCCASIONAL' | 'FREQUENT';

export interface PrefilledUserData {
  fullName?: string;
  email?: string;
  avatarUrl?: string;
}

export interface AuthSession {
  accessToken: string;
  tokenType?: string;
  expiresIn: number;
  userId: string;
  isProfileComplete: boolean;
  pendingDeletion?: boolean;
  scheduledPurgeAt?: string | null;
  preFilledUserData?: PrefilledUserData | null;
}

export interface UserProfile {
  userId: string;
  fullName: string;
  gender: Gender;
  dateOfBirth: string;
  age: number;
  avatarUrl?: string | null;
  occupationCategory?: OccupationCategory | null;
  occupationTitle?: string | null;
  bio?: string | null;
  smokingHabit?: SmokingHabit | null;
  dietaryPreference?: DietaryPreference | null;
  sleepSchedule?: SleepSchedule | null;
  cleanlinessLevel?: CleanlinessLevel | null;
  guestTolerance?: GuestTolerance | null;
  profileStrength: number;
  isProfileComplete: boolean;
  missingLifestyleFields: string[];
  isRoomSeeker?: boolean;
  /** True until the person has answered "What brings you here?". */
  roomFinderUnchosen?: boolean;
  roomFinderGender?: GenderPreference;
  roomFinderGoal?: RoomFinderGoal;
  directFollowEnabled?: boolean;
}

export interface DiscoveryCard {
  listingId?: string | null;
  title?: string | null;
  hostUserId: string;
  hostName: string;
  hostAge: number;
  hostGender: Gender;
  occupationTitle?: string | null;
  avatarUrl?: string | null;
  listingType: ListingType;
  roomType?: RoomType | null;
  furnishingStatus?: FurnishingStatus | null;
  rentAmount?: number | null;
  depositAmount?: number | null;
  localityName: string;
  city?: string | null;
  district?: string | null;
  genderPreference?: GenderPreference;
  coupleFriendly?: boolean;
  /** 1 = same city/metro/district, 2 = outside searched city. */
  tier?: number | null;
  distanceKm: number;
  matchPercentage?: number | null;
  compatibilityHighlights: string[];
  photoUrls: string[];
  likedByMe?: boolean | null;
  /** Totals shown on the room card (0 from an older server). */
  likesCount?: number;
  commentsCount?: number;
  createdAt?: string | null;
  seekerGoal?: RoomFinderGoal;
  /** Rooms only; null when the lister never said. */
  hostResidency?: HostResidency | null;
  /** False when the lister's habits say nothing: show Home fit, not a match. */
  matchApplies?: boolean;
  houseRules?: string[];
}

export interface DiscoveryFeedResponse {
  content: DiscoveryCard[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
  expanded?: boolean;
  feedMode?: 'CITY_FIRST' | 'INDIA' | 'RADIUS';
  nextCursor?: string | null;
  hasMore?: boolean;
}

export interface ListingDetail {
  id: string;
  hostUserId: string;
  status: string;
  listingType: ListingType;
  title?: string | null;
  rentAmount: number;
  depositAmount: number;
  roomType: RoomType;
  furnishingStatus: FurnishingStatus;
  latitude?: number | null;
  longitude?: number | null;
  localityName: string;
  city: string;
  district?: string | null;
  stateName?: string | null;
  postalCode?: string | null;
  description?: string | null;
  photoUrls: string[];
  videoUrls?: string[];
  moveInDate?: string | null;
  amenities: string[];
  houseRules: string[];
  genderPreference: GenderPreference;
  coupleFriendly?: boolean;
  kitchenType?: FacilitySharing | null;
  washroomType?: FacilitySharing | null;
  isAvailable: boolean;
  hostName?: string | null;
  hostAge?: number | null;
  hostAvatarUrl?: string | null;
  hostOccupationTitle?: string | null;
  /** Totals the room card shows; 0 from an older server. */
  likesCount?: number;
  commentsCount?: number;
  createdAt?: string | null;
  matchPercentage?: number | null;
  compatibilityHighlights?: string[];
  hostResidency?: HostResidency | null;
  matchApplies?: boolean;
}

export interface OtherUserProfile {
  id: string;
  fullName: string;
  gender: Gender;
  age: number;
  avatarUrl?: string | null;
  occupationCategory?: OccupationCategory | null;
  occupationTitle?: string | null;
  bio?: string | null;
  smokingHabit?: SmokingHabit | null;
  dietaryPreference?: DietaryPreference | null;
  sleepSchedule?: SleepSchedule | null;
  cleanlinessLevel?: CleanlinessLevel | null;
  guestTolerance?: GuestTolerance | null;
  locality?: string | null;
  isRoomSeeker?: boolean;
  roomFinderGoal?: RoomFinderGoal;
  seekingLocality?: string | null;
  seekingRadiusKm?: number | null;
  activeListingsCount: number;
  activeListings: ListingDetail[];
}

export type CommunityPostCategory =
  | 'ALL'
  | 'DISCUSSION'
  | 'RECOMMENDATION'
  | 'MARKETPLACE'
  | 'LOCAL_ALERT'
  | 'EVENT'
  | 'QUESTION';

export interface CommunityPost {
  id: string;
  category: string;
  title: string;
  content: string;
  priceAmount?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  localityName: string;
  city: string;
  distanceKm?: number | null;
  imageUrls: string[];
  likesCount: number;
  commentsCount: number;
  isLikedByMe: boolean;
  isPinned: boolean;
  createdAt: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string | null;
  authorIsVerified: boolean;
  authorOccupation?: string | null;
  taggedListingId?: string | null;
  taggedListingTitle?: string | null;
  taggedListingRent?: number | null;
  taggedListingCoverUrl?: string | null;
}

export interface CommentItem {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string | null;
  content: string;
  createdAt: string;
  likesCount: number;
  isLikedByMe: boolean;
  parentCommentId?: string | null;
  replies?: CommentItem[];
}

export interface ChatParticipant {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  isOnline: boolean;
  lastSeenAt?: string | null;
  /** The MateEazy Team account: no profile page, can't be replied to. */
  isTeam?: boolean;
}

export interface ChatListingSummary {
  id: string;
  title: string;
  rentAmount: number;
  localityName: string;
}

export type ChatMessageType = 'TEXT' | 'IMAGE' | 'GIF' | 'AUDIO';
export type ChatMessageStatus = 'SENT' | 'DELIVERED' | 'READ';
export type ConversationRequestStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** One row of the inbox: GET /api/v1/chat/conversations. */
export interface Conversation {
  id: string;
  participant: ChatParticipant;
  listing?: ChatListingSummary | null;
  requestStatus: ConversationRequestStatus;
  /** Who sent the first message (the person who made the request). */
  initiatorUserId?: string | null;
  unreadCount: number;
  createdAt?: string;
  lastMessage?: {
    content: string;
    sentAt: string;
    status: ChatMessageStatus;
    senderId: string;
    messageType: ChatMessageType;
    attachmentCount?: number;
  } | null;
}

export interface MessageReaction {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  content: string;
  sentAt: string;
  status: ChatMessageStatus;
  deliveredAt?: string | null;
  readAt?: string | null;
  messageType: ChatMessageType;
  attachmentUrls?: string[];
  /** AUDIO only. */
  durationMs?: number | null;
  /** AUDIO only: one digit 0-9 per loudness bar. */
  waveform?: string | null;
  replyToMessageId?: string | null;
  replyToContent?: string | null;
  replyToSenderName?: string | null;
  isEdited?: boolean;
  editedAt?: string | null;
  isDeleted?: boolean;
  reactions?: MessageReaction[];
  /** A MateEazy Team message may carry one button. */
  actionRoute?: string | null;
  actionLabel?: string | null;
}

export interface ChatMessagePage {
  content: ChatMessage[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface ChatPresence {
  isOnline: boolean;
  lastSeenAt?: string | null;
}

export interface ChatMediaQuota {
  limit: number;
  used: number;
  remaining: number;
}

export interface ChatGif {
  id: string;
  url: string;
  previewUrl: string;
  width: number;
  height: number;
}

export interface ChatGifPage {
  results: ChatGif[];
  next?: string | null;
}

export interface SharePreview {
  kind: 'ROOM' | 'POST';
  id: string;
  title: string;
  summary: string;
  imageUrl?: string | null;
}

export interface BrandingConfig {
  communityEnabled: boolean;
  gifsEnabled?: boolean;
  googleMapsApiKey?: string | null;
  privacyPolicyUrl?: string | null;
  termsOfServiceUrl?: string | null;
}

export interface ConversationRatingState {
  canRate: boolean;
  shouldPrompt: boolean;
  myRating?: {
    score: number;
    comment?: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
  dismissedAt?: string | null;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  /** Mirrors the push payload: route, listingId, postId, likerUserId... */
  data?: Record<string, string> | null;
}
