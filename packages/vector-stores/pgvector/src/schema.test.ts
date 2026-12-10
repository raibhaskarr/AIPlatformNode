import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CREATE_EXTENSION_SQL,
  allSchemaSql,
  createHnswIndexSql,
  createMetadataIndexSql,
  createTableSql,
  dropTableSql,
} from "./schema";

test("CREATE_EXTENSION_SQL is idempotent (IF NOT EXISTS)", () => {
  assert.match(CREATE_EXTENSION_SQL, /IF NOT EXISTS/);
});

test("createTableSql: embeds the dimensions literal and the table name", () => {
  const sql = createTableSql({ tableName: "my_vectors", dimensions: 1536 });
  assert.match(sql, /CREATE TABLE IF NOT EXISTS my_vectors/);
  assert.match(sql, /vector\(1536\)/);
});

test("createHnswIndexSql: uses cosine ops with configurable m / efConstruction", () => {
  const sql = createHnswIndexSql({ tableName: "v", m: 32, efConstruction: 128 });
  assert.match(sql, /USING hnsw/);
  assert.match(sql, /vector_cosine_ops/);
  assert.match(sql, /m = 32/);
  assert.match(sql, /ef_construction = 128/);
});

test("createMetadataIndexSql: creates a GIN index on JSONB metadata", () => {
  const sql = createMetadataIndexSql({ tableName: "v" });
  assert.match(sql, /USING GIN \(metadata\)/);
});

test("dropTableSql: is idempotent", () => {
  assert.match(dropTableSql({ tableName: "v" }), /DROP TABLE IF EXISTS v/);
});

test("allSchemaSql: returns extension + table + HNSW + GIN in order", () => {
  const stmts = allSchemaSql({ tableName: "v", dimensions: 8 });
  assert.equal(stmts.length, 4);
  assert.match(stmts[0], /CREATE EXTENSION/);
  assert.match(stmts[1], /CREATE TABLE/);
  assert.match(stmts[2], /USING hnsw/);
  assert.match(stmts[3], /USING GIN/);
});

test("createTableSql: rejects unsafe table names", () => {
  assert.throws(() => createTableSql({ tableName: "my-vectors", dimensions: 8 }));  // hyphen
  assert.throws(() => createTableSql({ tableName: "my vectors", dimensions: 8 }));  // space
  assert.throws(() => createTableSql({ tableName: "my;DROP", dimensions: 8 }));     // sqli
  assert.throws(() => createTableSql({ tableName: '"quoted"', dimensions: 8 }));    // quoted
  assert.throws(() => createTableSql({ tableName: "schema.table", dimensions: 8 })); // schema-qualified
});

test("createTableSql: rejects non-positive dimensions", () => {
  assert.throws(() => createTableSql({ tableName: "v", dimensions: 0 }));
  assert.throws(() => createTableSql({ tableName: "v", dimensions: -1 }));
  assert.throws(() => createTableSql({ tableName: "v", dimensions: 1.5 }));
});
