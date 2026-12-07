import { DEFAULT_DATABASE_URL, PostgresListingRepository } from './postgres.js';
import type { ListingRepository } from './repository.js';

export * from './repository.js';
export * from './normalize.js';
export { DEFAULT_DATABASE_URL, PostgresListingRepository, type PostgresRepositoryOptions } from './postgres.js';

export function createRepository(
  options: { databaseUrl?: string; schema?: string; seedJsonPath?: string } = {},
): ListingRepository {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  return new PostgresListingRepository(databaseUrl, {
    schema: options.schema,
    seedJsonPath: options.seedJsonPath,
  });
}
