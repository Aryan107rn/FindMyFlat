import {
  DEFAULT_DATABASE_URL,
  DEFAULT_DATA_FILE,
  PostgresListingRepository,
  type PostgresRepositoryOptions,
} from './db/index.js';

export { normalizeListingInput, DEFAULT_DATA_FILE, DEFAULT_DATABASE_URL } from './db/index.js';

export class ListingStore extends PostgresListingRepository {
  constructor(
    connectionString: string = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    optionsOrSeedPath: string | PostgresRepositoryOptions = DEFAULT_DATA_FILE,
  ) {
    super(connectionString, optionsOrSeedPath);
  }
}
