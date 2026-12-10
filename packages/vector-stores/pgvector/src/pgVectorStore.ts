import type { Pool, PoolClient } from "pg";
import type {
  VectorMetadata,
  VectorQuery,
  VectorQueryResult,
  VectorStore,
  VectorStoreUpsert,
} from "@pravnix/ai-vector-abstractions";
import { _internal, allSchemaSql } from "./schema";

export interface PgVectorStoreOptions {
  /** Required: an already-created pg.Pool. This package never owns or constructs the pool. */
  pool: Pool;
  /** Table name; must match /^[A-Za-z_][A-Za-z0-9_]*$/. No quoting, no schema qualification. */
  tableName: string;
  /** All rows in this store must match this dimension. */
  dimensions: number;
  /** Name under which this store identifies itself in telemetry/resolvers; default "pgvector". */
  name?: string;
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError();
}

/** Serialize a number[] to the pgvector text representation: "[1,2,3]". */
function toPgVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

function parsePgVector(raw: unknown): number[] {
  // pg returns a string unless a custom parser is registered; we accept either.
  if (Array.isArray(raw)) return raw as number[];
  if (typeof raw === "string") {
    // Format: "[1,2,3]"
    const inner = raw.slice(1, -1);
    if (inner.length === 0) return [];
    return inner.split(",").map((s) => Number(s));
  }
  throw new Error(`pgvector: unexpected embedding value from pg (type ${typeof raw}).`);
}

/**
 * pgvector-backed `VectorStore`. Takes a `pg.Pool` as a constructor dependency — the product
 * owns the pool and its lifecycle (this package never creates, migrates, or closes it). Schema
 * DDL lives in `./schema.ts` as string templates a product runs from its own migration tool;
 * `applySchema()` is a convenience that executes the same templates in one call for tests/quick
 * starts.
 *
 * Similarity: cosine distance via pgvector's `<=>` operator, converted to a `[0, 1]` score as
 * `1 - distance`. Matches the in-memory store's `(cos + 1) / 2` mapping so a product comparing
 * scores across stores sees comparable numbers.
 *
 * Metadata filters: equality-only in Sprint 2, implemented with `WHERE metadata @> $N::jsonb`.
 * Richer predicates land when a product asks for them.
 */
export class PgVectorStore implements VectorStore {
  readonly name: string;
  readonly dimensions: number;
  readonly tableName: string;
  private readonly pool: Pool;

  constructor(options: PgVectorStoreOptions) {
    _internal.assertSafeIdentifier(options.tableName, "tableName");
    _internal.assertPositiveInteger(options.dimensions, "dimensions");
    if (!options.pool) {
      throw new Error("@pravnix/ai-vector-pgvector: pool is required.");
    }
    this.pool = options.pool;
    this.tableName = options.tableName;
    this.dimensions = options.dimensions;
    this.name = options.name ?? "pgvector";
  }

  async upsert(items: VectorStoreUpsert[], signal?: AbortSignal): Promise<void> {
    throwIfAborted(signal);
    if (items.length === 0) return;

    for (const item of items) {
      if (item.embedding.length !== this.dimensions) {
        throw new Error(
          `PgVectorStore.upsert: embedding for id "${item.id}" has length ${item.embedding.length}, expected ${this.dimensions}.`
        );
      }
    }

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const item of items) {
        throwIfAborted(signal);
        await client.query(
          `INSERT INTO ${this.tableName} (id, text, embedding, metadata)
           VALUES ($1, $2, $3::vector, $4::jsonb)
           ON CONFLICT (id) DO UPDATE
             SET text = EXCLUDED.text,
                 embedding = EXCLUDED.embedding,
                 metadata = EXCLUDED.metadata`,
          [item.id, item.text, toPgVectorLiteral(item.embedding), JSON.stringify(item.metadata ?? {})]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await safeRollback(client);
      throw err;
    } finally {
      client.release();
    }
  }

  async query(query: VectorQuery, signal?: AbortSignal): Promise<VectorQueryResult[]> {
    throwIfAborted(signal);
    if (query.vector.length !== this.dimensions) {
      throw new Error(
        `PgVectorStore.query: vector has length ${query.vector.length}, expected ${this.dimensions}.`
      );
    }
    if (query.topK <= 0) return [];

    const params: unknown[] = [toPgVectorLiteral(query.vector), query.topK];
    let filterSql = "";
    if (query.filters && Object.keys(query.filters).length > 0) {
      filterSql = "WHERE metadata @> $3::jsonb";
      params.push(JSON.stringify(query.filters));
    }

    const sql = `SELECT id, text, embedding, metadata, 1 - (embedding <=> $1::vector) AS score
                 FROM ${this.tableName}
                 ${filterSql}
                 ORDER BY embedding <=> $1::vector ASC
                 LIMIT $2`;

    const result = await this.pool.query(sql, params);
    return result.rows.map((row: Record<string, unknown>) => ({
      id: row.id as string,
      text: row.text as string,
      embedding: parsePgVector(row.embedding),
      metadata: (row.metadata as VectorMetadata) ?? {},
      score: Number(row.score),
    }));
  }

  async delete(ids: string[], signal?: AbortSignal): Promise<void> {
    throwIfAborted(signal);
    if (ids.length === 0) return;
    await this.pool.query(`DELETE FROM ${this.tableName} WHERE id = ANY($1::text[])`, [ids]);
  }

  async deleteByFilters(filters: VectorMetadata, signal?: AbortSignal): Promise<void> {
    throwIfAborted(signal);
    if (!filters || Object.keys(filters).length === 0) return;
    await this.pool.query(`DELETE FROM ${this.tableName} WHERE metadata @> $1::jsonb`, [JSON.stringify(filters)]);
  }

  /**
   * Convenience: run every DDL statement from `allSchemaSql()` in order. Idempotent. Prefer
   * running the same statements from your migration tool in production; this is here for tests
   * and quick-start scripts.
   */
  async applySchema(): Promise<void> {
    for (const sql of allSchemaSql({ tableName: this.tableName, dimensions: this.dimensions })) {
      await this.pool.query(sql);
    }
  }

  /** Test helper: wipes every row from the backing table. Never call in production. */
  async _truncateForTests(): Promise<void> {
    await this.pool.query(`TRUNCATE ${this.tableName}`);
  }
}

async function safeRollback(client: PoolClient): Promise<void> {
  try {
    await client.query("ROLLBACK");
  } catch {
    // Swallow: original error is what matters.
  }
}

export function createPgVectorStore(options: PgVectorStoreOptions): PgVectorStore {
  return new PgVectorStore(options);
}
