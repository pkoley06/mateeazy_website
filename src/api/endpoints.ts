import { apiRequest } from './client';
import type {
  AppNotification,
  AuthSession,
  BrandingConfig,
  ChatGifPage,
  ChatMediaQuota,
  ChatMessage,
  ChatMessagePage,
  ChatMessageType,
  ChatPresence,
  CommentItem,
  CommunityPost,
  Conversation,
  ConversationRatingState,
  DiscoveryFeedResponse,
  ListingDetail,
  OtherUserProfile,
  SharePreview,
  UserProfile,
} from '../types/api';

export const authApi = {
  verifyToken: (idToken: string, provider: 'GOOGLE' | 'PHONE') =>
    apiRequest<AuthSession>('/api/v1/auth/verify-token', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ idToken, provider }),
    }),
};

export const brandingApi = {
  get: () =>
    apiRequest<BrandingConfig>('/api/v1/branding', { auth: false }),
};

export const shareApi = {
  roomPreview: (id: string) =>
    apiRequest<SharePreview>(`/share/api/room/${id}`, { auth: false }),
  postPreview: (id: string) =>
    apiRequest<SharePreview>(`/share/api/post/${id}`, { auth: false }),
};

export const userApi = {
  getMe: () => apiRequest<UserProfile>('/api/v1/users/me'),
  updateDemographics: (payload: {
    fullName: string;
    dateOfBirth: string;
    gender: string;
    occupationCategory: string;
    occupationTitle?: string;
    bio?: string;
    avatarUrl?: string;
  }) =>
    apiRequest<unknown>('/api/v1/users/me/demographics', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateLifestyle: (payload: {
    smokingHabit?: string;
    dietaryPreference?: string;
    sleepSchedule?: string;
    cleanlinessLevel?: string;
    guestTolerance?: string;
  }) =>
    apiRequest<UserProfile>('/api/v1/users/me/lifestyle', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateLocation: (latitude: number, longitude: number, localityName?: string) =>
    apiRequest<void>('/api/v1/users/me/location', {
      method: 'PUT',
      body: JSON.stringify({ latitude, longitude, localityName }),
    }),
  updateRoomSeeker: (payload: {
    isRoomSeeker?: boolean;
    roomFinderGender?: string;
    roomFinderGoal?: string;
  }) =>
    apiRequest<UserProfile>('/api/v1/users/me/room-seeker', {
      method: 'PATCH',
      body: JSON.stringify({
        ...(payload.isRoomSeeker !== undefined
          ? { is_room_seeker: payload.isRoomSeeker }
          : {}),
        ...(payload.roomFinderGender !== undefined
          ? { room_finder_gender: payload.roomFinderGender }
          : {}),
        ...(payload.roomFinderGoal !== undefined
          ? { room_finder_goal: payload.roomFinderGoal }
          : {}),
      }),
    }),
  /** The browser's push token, kept apart from the phone's. */
  registerWebPushToken: (fcmToken: string) =>
    apiRequest<unknown>('/api/v1/users/me/web-fcm-token', {
      method: 'POST',
      body: JSON.stringify({ fcmToken }),
    }),
  clearWebPushToken: () =>
    apiRequest<void>('/api/v1/users/me/web-fcm-token', { method: 'DELETE' }),
  getOtherUser: (id: string) =>
    apiRequest<OtherUserProfile>(`/api/v1/users/${id}`),
  cancelDeletion: () =>
    apiRequest<void>('/api/v1/users/me/cancel-deletion', { method: 'POST' }),
  deleteAccount: () =>
    apiRequest<void>('/api/v1/users/me', { method: 'DELETE' }),
  getSearchPreferences: () =>
    apiRequest<{
      latitude: number;
      longitude: number;
      locality: string;
      searchRadiusKm: number;
      hasTarget?: boolean;
    }>('/api/v1/users/me/search-preferences'),
  updateSearchPreferences: (payload: {
    latitude: number;
    longitude: number;
    locality: string;
    searchRadiusKm: number;
  }) =>
    apiRequest<{
      latitude: number;
      longitude: number;
      locality: string;
      searchRadiusKm: number;
    }>('/api/v1/users/me/search-preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

export interface DiscoveryParams {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  city?: string;
  mode?: 'CITY_FIRST' | 'INDIA' | 'RADIUS';
  cursor?: string;
  gender?: string;
  genderPreference?: string;
  coupleFriendly?: boolean;
  minRent?: number;
  maxRent?: number;
  listingType?: string;
  roomType?: string;
  furnishingStatus?: string;
  sortBy?: string;
  page?: number;
  size?: number;
}

export const discoveryApi = {
  getFeed: (params: DiscoveryParams = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    });
    return apiRequest<DiscoveryFeedResponse>(`/api/v1/discovery?${qs.toString()}`);
  },
};

export const listingApi = {
  getById: (id: string) =>
    apiRequest<ListingDetail>(`/api/v1/listings/${id}`),
  getMy: () => apiRequest<ListingDetail[]>('/api/v1/listings/my'),
  getLiked: () => apiRequest<ListingDetail[]>('/api/v1/listings/liked'),
  create: (payload: Record<string, unknown>) =>
    apiRequest<ListingDetail>('/api/v1/listings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Record<string, unknown>) =>
    apiRequest<ListingDetail>(`/api/v1/listings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) =>
    apiRequest<void>(`/api/v1/listings/${id}`, { method: 'DELETE' }),
  toggleLike: (id: string) =>
    apiRequest<{ liked: boolean; likesCount?: number }>(
      `/api/v1/listings/${id}/like`,
      { method: 'POST' }
    ),
  getComments: (id: string) =>
    apiRequest<{ content?: CommentItem[] } | CommentItem[]>(
      `/api/v1/listings/${id}/comments`
    ),
  addComment: (id: string, content: string, parentCommentId?: string) =>
    apiRequest<CommentItem>(`/api/v1/listings/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content, parentCommentId }),
    }),
  deleteComment: (commentId: string) =>
    apiRequest<void>(`/api/v1/listings/comments/${commentId}`, {
      method: 'DELETE',
    }),
  toggleCommentLike: (commentId: string) =>
    apiRequest<void>(`/api/v1/listings/comments/${commentId}/like`, {
      method: 'POST',
    }),
};

export const communityApi = {
  getPosts: (params: {
    lat?: number;
    lng?: number;
    radiusKm?: number;
    category?: string;
    page?: number;
    size?: number;
  } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
        qs.set(k, String(v));
      }
    });
    return apiRequest<{ content: CommunityPost[]; last: boolean }>(
      `/api/v1/community/posts?${qs.toString()}`
    );
  },
  getPost: (id: string) =>
    apiRequest<CommunityPost>(`/api/v1/community/posts/${id}`),
  createPost: (payload: Record<string, unknown>) =>
    apiRequest<CommunityPost>('/api/v1/community/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePost: (id: string) =>
    apiRequest<void>(`/api/v1/community/posts/${id}`, { method: 'DELETE' }),
  toggleLike: (id: string) =>
    apiRequest<{ liked: boolean; likesCount: number }>(
      `/api/v1/community/posts/${id}/like`,
      { method: 'POST' }
    ),
  getComments: (id: string) =>
    apiRequest<{ content?: CommentItem[] } | CommentItem[]>(
      `/api/v1/community/posts/${id}/comments`
    ),
  addComment: (id: string, content: string, parentCommentId?: string) =>
    apiRequest<CommentItem>(`/api/v1/community/posts/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content, parentCommentId }),
    }),
  deleteComment: (commentId: string) =>
    apiRequest<void>(`/api/v1/community/comments/${commentId}`, {
      method: 'DELETE',
    }),
  toggleCommentLike: (commentId: string) =>
    apiRequest<void>(`/api/v1/community/comments/${commentId}/like`, {
      method: 'POST',
    }),
};

export const chatApi = {
  /** hideEmpty leaves out chats nobody has written in yet, like the app. */
  getConversations: () =>
    apiRequest<Conversation[]>('/api/v1/chat/conversations?hideEmpty=true'),
  getConversation: (id: string) =>
    apiRequest<Conversation>(`/api/v1/chat/conversations/${id}`),
  deleteConversation: (id: string) =>
    apiRequest<void>(`/api/v1/chat/conversations/${id}`, { method: 'DELETE' }),
  startOrGetConversation: (otherUserId: string, listingId?: string) =>
    apiRequest<Conversation>('/api/v1/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ otherUserId, listingId }),
    }),
  acceptConversation: (id: string) =>
    apiRequest<Conversation>(`/api/v1/chat/conversations/${id}/accept`, {
      method: 'POST',
    }),
  rejectConversation: (id: string) =>
    apiRequest<Conversation>(`/api/v1/chat/conversations/${id}/reject`, {
      method: 'POST',
    }),
  /** Newest first; page 0 is the latest. */
  getMessages: (id: string, page = 0, size = 30) =>
    apiRequest<ChatMessagePage>(
      `/api/v1/chat/conversations/${id}/messages?page=${page}&size=${size}`
    ),
  sendMessage: (
    id: string,
    payload: {
      content: string;
      messageType?: ChatMessageType;
      attachmentUrls?: string[];
      replyToMessageId?: string | null;
      durationMs?: number;
      waveform?: string;
    }
  ) =>
    apiRequest<ChatMessage>(`/api/v1/chat/conversations/${id}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        messageType: 'TEXT',
        attachmentUrls: [],
        ...payload,
        replyToMessageId: payload.replyToMessageId || undefined,
      }),
    }),
  editMessage: (messageId: string, content: string) =>
    apiRequest<ChatMessage>(`/api/v1/chat/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    }),
  deleteMessage: (messageId: string) =>
    apiRequest<ChatMessage>(`/api/v1/chat/messages/${messageId}`, {
      method: 'DELETE',
    }),
  toggleReaction: (messageId: string, emoji: string) =>
    apiRequest<ChatMessage>(`/api/v1/chat/messages/${messageId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),
  markRead: (id: string, lastReadMessageId?: string) =>
    apiRequest<void>(`/api/v1/chat/conversations/${id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ lastReadMessageId: lastReadMessageId ?? null }),
    }),
  mediaQuota: () => apiRequest<ChatMediaQuota>('/api/v1/chat/media-quota'),
  presence: (userId: string) =>
    apiRequest<ChatPresence>(`/api/v1/users/${userId}/presence`),
  gifsEnabled: async (): Promise<boolean> => {
    try {
      const res = await apiRequest<{ enabled?: boolean }>('/api/v1/gifs/status');
      return res.enabled === true;
    } catch {
      return false;
    }
  },
  searchGifs: (query: string, pos?: string | null, limit = 24) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (query.trim()) qs.set('q', query.trim());
    if (pos) qs.set('pos', pos);
    return apiRequest<ChatGifPage>(`/api/v1/gifs/search?${qs.toString()}`);
  },
  getRating: (conversationId: string) =>
    apiRequest<ConversationRatingState>(
      `/api/v1/chat/conversations/${conversationId}/rating`
    ),
  submitRating: (conversationId: string, score: number, comment?: string) =>
    apiRequest<ConversationRatingState>(
      `/api/v1/chat/conversations/${conversationId}/rating`,
      {
        method: 'PUT',
        body: JSON.stringify({ score, ...(comment ? { comment } : {}) }),
      }
    ),
  dismissRatingPrompt: (conversationId: string) =>
    apiRequest<ConversationRatingState>(
      `/api/v1/chat/conversations/${conversationId}/rating/dismiss`,
      { method: 'POST' }
    ),
};

export const notificationsApi = {
  list: () =>
    apiRequest<{ content?: AppNotification[] } | AppNotification[]>(
      '/api/v1/notifications'
    ),
  unreadCount: () =>
    apiRequest<{ count: number }>('/api/v1/notifications/unread-count'),
  markRead: (id: string) =>
    apiRequest<void>(`/api/v1/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () =>
    apiRequest<void>('/api/v1/notifications/read-all', { method: 'PATCH' }),
};

export const uploadApi = {
  uploadProfilePhoto: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file, file.name || 'avatar.jpg');
    const res = await apiRequest<{ url?: string }>(
      '/api/v1/uploads/profile-photo',
      { method: 'POST', body: form }
    );
    return res.url || '';
  },
  /** One MP4 of at most 30 seconds and 15 MB; the server checks both. */
  uploadListingVideo: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file, file.name || 'room.mp4');
    const res = await apiRequest<{ url?: string }>(
      '/api/v1/uploads/listing-video',
      { method: 'POST', body: form }
    );
    return res.url || '';
  },
  /** Chat photos (at most five; the day's allowance is enforced, 429 when used up). */
  uploadChatImages: async (files: File[]): Promise<string[]> => {
    const form = new FormData();
    files.forEach((file, idx) => {
      form.append('files', file, file.name || `photo_${idx}.jpg`);
    });
    const res = await apiRequest<{ urls?: string[] }>(
      '/api/v1/uploads/chat-images',
      { method: 'POST', body: form }
    );
    return res.urls || [];
  },
  /** A recorded voice message; the server stores it as sent. */
  uploadChatAudio: async (blob: Blob, filename: string): Promise<string> => {
    const form = new FormData();
    form.append('file', blob, filename);
    const res = await apiRequest<{ url?: string }>(
      '/api/v1/uploads/chat-audio',
      { method: 'POST', body: form }
    );
    return res.url || '';
  },
  uploadListingPhotos: async (files: File[]): Promise<string[]> => {
    const form = new FormData();
    files.forEach((file, idx) => {
      form.append('files', file, file.name || `photo_${idx}.jpg`);
    });
    const res = await apiRequest<{ urls?: string[] }>(
      '/api/v1/uploads/listing-photos',
      { method: 'POST', body: form }
    );
    return res.urls || [];
  },
};
