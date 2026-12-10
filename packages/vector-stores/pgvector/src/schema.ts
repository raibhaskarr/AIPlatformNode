/**
 * SQL template helpers. Products run these from their own migration tool (Prisma, Drizzle,
 * node-pg-migrate, raw SQL files, ...) rather than this package running DDL silently at
 * construction time. A product that wants the quick path can call
 * `PgVectorStore.applySchema()` for a one-liner that executes the same SQL.
 *
 * Table name and dimensions are parameterized but validated — we interpolate them into DDL, so
 * they must not contain anything that could be interpreted as SQL. Exact validation rules below.
 */

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function assertSafeIdentifier(name: string, kind: string): void {
  if (!IDENTIFIER_PATTERN.test(name)) {
    throw new Error(
      `@pravnix/ai-vector-pgvector: ${kind} "${name}" must match /^[A-Za-z_][A-Za-z0-9_]*$/. Quoted / schema-qualified names aren't supported in Sprint 2 — if you need them, open an issue.`
    );
  }
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`@pravnix/ai-vector-pgvector: ${label} must be a positive integer, got ${value}.`);
  }
}

export interface SchemaOptions {
  tableName: string;
  dimensions: number;
}

/**
 * The CREATE EXTENSION statement for pgvector. Idempotent. Requires appropriate role (superuser
 * or RDS/managed-equivalent extension-create permission); a product running under a restricted
 * role should have DBA create the extension once and skip this statement.
 */
export const CREATE_EXTENSION_SQL = "CREATE EXTENSION IF NOT EXISTS vector;";

export function createTableSql({ tableName, dimensions }: SchemaOptions): string {
  assertSafeIdentifier(tableName, "tableName");
  assertPositiveInteger(dimensions, "dimensions");
  return `CREATE TABLE IF NOT EXISTS ${tableName} (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  embedding vector(${dimensions}) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);`;
}

export function createHnswIndexSql({
  tableName,
  m = 16,
  efConstruction = 64,
}: {
  tableName: string;
  m?: number;
  efConstruction?: number;
}): string {
  assertSafeIdentifier(tableName, "tableName");
  assertPositiveInteger(m, "m");
  assertPositiveInteger(efConstruction, "efConstruction");
  return `CREATE INDEX IF NOT EXISTS ${tableName}_embedding_hnsw_idx
  ON ${tableName}
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = ${m}, ef_construction = ${efConstruction});`;
}

export function createMetadataIndexSql({ tableName }: { tableName: string }): string {
  assertSafeIdentifier(tableName, "tableName");
  return `CREATE INDEX IF NOT EXISTS ${tableName}_metadata_gin_idx
  ON ${tableName}
  USING GIN (metadata);`;
}

export function dropTableSql({ tableName }: { tableName: string }): string {
  assertSafeIdentifier(tableName, "tableName");
  return `DROP TABLE IF EXISTS ${tableName};`;
}

/** Convenience: all DDL a product needs to run once, in order. */
export function allSchemaSql(options: SchemaOptions): string[] {
  return [
    CREATE_EXTENSION_SQL,
    createTableSql(options),
    createHnswIndexSql({ tableName: options.tableName }),
    createMetadataIndexSql({ tableName: options.tableName }),
  ];
}

/** Exported so the store class can reuse the same validators internally. */
export const _internal = { assertSafeIdentifier, assertPositiveInteger };
