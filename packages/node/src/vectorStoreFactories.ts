import { MemoryVectorStore, type MemoryVectorStoreOptions } from "@pravnix/ai-vector-memory";
import { PgVectorStore, type PgVectorStoreOptions } from "@pravnix/ai-vector-pgvector";

export type {
  VectorMetadata,
  VectorQuery,
  VectorQueryResult,
  VectorStore,
  VectorStoreUpsert,
} from "@pravnix/ai-vector-abstractions";

/**
 * In-memory VectorStore — for tests and local dev. Not persistent. See `MemoryVectorStoreOptions`
 * for configuration.
 */
export function createMemoryVectorStore(options: MemoryVectorStoreOptions): MemoryVectorStore {
  return new MemoryVectorStore(options);
}

/**
 * pgvector-backed VectorStore. Takes an existing `pg.Pool` as a dependency — the product owns
 * the pool and its lifecycle. See `@pravnix/ai-vector-pgvector` for the schema SQL helpers.
 */
export function createPgVectorStore(options: PgVectorStoreOptions): PgVectorStore {
  return new PgVectorStore(options);
}

/** Re-exports for products that want the schema SQL helpers from one place. */
export {
  CREATE_EXTENSION_SQL,
  allSchemaSql,
  createHnswIndexSql,
  createMetadataIndexSql,
  createTableSql,
  dropTableSql,
} from "@pravnix/ai-vector-pgvector";
