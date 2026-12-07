import type {
  AvailableForOption,
  BoundingBox,
  FurnishingType,
  InquiryStatus,
  Listing,
  ListingClustersResponse,
  ListingMode,
  LocalityAnalytics,
  LocalityTier,
  NotificationRecord,
  PropertyType,
  PublicUser,
  SearchSuggestionsResponse,
  SortOrder,
  UserRole,
  VisitInquiry,
} from '@findmyflat/shared';

export interface ListingQueryOptions {
  q?: string;
  types?: PropertyType[];
  mode?: 'all' | ListingMode;
  bhk?: number[];
  availableFor?: AvailableForOption | 'all';
  furnishing?: FurnishingType | 'all';
  tier?: LocalityTier | 'all';
  minPrice?: number | null;
  maxPrice?: number | null;
  minSqft?: number | null;
  maxSqft?: number | null;
  localityId?: string;
  amenities?: string[];
  verifiedOnly?: boolean;
  bbox?: BoundingBox | null;
  nearLat?: number | null;
  nearLng?: number | null;
  radiusKm?: number | null;
  sortBy?: SortOrder;
  cursor?: string | null;
  limit?: number | null;
}

export interface ListingPage {
  listings: Listing[];
  total: number;
  sampleCount: number;
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

export interface UserWithPassword extends PublicUser {
  password_hash: string;
}

export type InquiryUpdateResult =
  | { outcome: 'ok'; inquiry: VisitInquiry }
  | { outcome: 'not_found' }
  | { outcome: 'forbidden'; message: string };

export interface ListingRepository {
  readonly engine: 'postgres';
  init(): Promise<void>;
  queryListings(options?: ListingQueryOptions): Promise<ListingPage>;
  queryClusters(options: ListingQueryOptions & { zoom?: number }): Promise<ListingClustersResponse>;
  getAll(): Promise<Listing[]>;
  getById(id: string): Promise<Listing | undefined>;
  create(raw: Record<string, unknown>, ownerId?: string | null): Promise<Listing>;
  importBatch(
    items: Record<string, unknown>[],
    options?: { replaceAll?: boolean; clearSamples?: boolean; ownerId?: string | null },
  ): Promise<{ added: number; total: number; listings: Listing[] }>;
  update(id: string, patch: Record<string, unknown>): Promise<Listing | null>;
  delete(id: string): Promise<boolean>;
  clearSamples(): Promise<{ removed: number; total: number }>;
  getLocalityAnalytics(): Promise<LocalityAnalytics[]>;
  suggest(query: string, limit?: number): Promise<SearchSuggestionsResponse>;
  healthCheck(): Promise<{ ok: boolean; engine: 'postgres'; listingsCount: number }>;

  // Auth & sessions
  createUser(input: {
    email: string;
    name: string;
    phone: string | null;
    role: UserRole;
    passwordHash: string;
  }): Promise<PublicUser>;
  findUserByEmail(email: string): Promise<UserWithPassword | undefined>;
  findUserById(id: string): Promise<PublicUser | undefined>;
  storeRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  rotateRefreshToken(oldTokenHash: string, newTokenHash: string, newExpiresAt: Date): Promise<PublicUser | null>;
  revokeRefreshToken(tokenHash: string): Promise<void>;

  // Saved / wishlist
  getSavedListingIds(userId: string): Promise<string[]>;
  getSavedListings(userId: string): Promise<Listing[]>;
  saveListing(userId: string, listingId: string): Promise<boolean>;
  unsaveListing(userId: string, listingId: string): Promise<boolean>;
  syncSavedListings(userId: string, listingIds: string[]): Promise<string[]>;

  // Visit inquiries
  createInquiry(input: {
    listingId: string;
    tenantId: string;
    preferredDate: string;
    message: string;
  }): Promise<VisitInquiry | null>;
  getUserInquiries(userId: string): Promise<{ sent: VisitInquiry[]; received: VisitInquiry[] }>;
  updateInquiryStatus(
    inquiryId: string,
    actor: { id: string; role: UserRole },
    status: Exclude<InquiryStatus, 'pending'>,
    ownerNote?: string | null,
  ): Promise<InquiryUpdateResult>;

  // Notifications, uploads & background maintenance
  getConnectionString?(): string;
  getSchema?(): string | undefined;
  recordNotification(input: {
    userId: string | null;
    channel: 'webhook' | 'email_log';
    eventType: string;
    recipient: string;
    subject: string;
    payload?: Record<string, unknown>;
  }): Promise<NotificationRecord>;
  markNotificationDelivered(id: string): Promise<void>;
  getUserNotifications(userId: string): Promise<NotificationRecord[]>;
  recordUpload(input: {
    userId: string;
    filename: string;
    url: string;
    mimetype: string;
    sizeBytes: number;
  }): Promise<void>;
  countCatalogHealth(): Promise<{ totalListings: number; sampleListings: number; missingPhotos: number }>;

  close(): Promise<void>;
}
