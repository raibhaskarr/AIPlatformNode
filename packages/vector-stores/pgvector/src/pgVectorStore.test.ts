import { test } from "node:test";
import pg from "pg";
import { runVectorStoreContractTests } from "@pravnix/ai-provider-support";
import { PgVectorStore } from "./pgVectorStore";

const PG_URL = process.env.PG_URL;

if (!PG_URL) {
  test("PgVectorStore contract suite", { skip: "set PG_URL (e.g. postgres://user:pass@localhost:5432/db) to run" }, () => {
    // intentionally empty — the message above is how the suite reports itself when skipped
  });
} else {
  // One shared pool across the whole suite; contract tests reuse it and truncate between tests
  // via their `makeStore` factory (each call returns a fresh "empty" store by truncating).
  const pool = new pg.Pool({ connectionString: PG_URL });
  const tableName = `pravnix_test_${Date.now()}`;
  let store: PgVectorStore | undefined;

  test("PgVectorStore: schema can be applied via applySchema()", async () => {
    store = new PgVectorStore({ pool, tableName, dimensions: 8 });
    await store.applySchema();
  });

  runVectorStoreContractTests("PgVectorStore", async () => {
    if (!store) throw new Error("schema must be applied first");
    await store._truncateForTests();
    return store;
  });

  test("PgVectorStore: teardown drops the test table + closes the pool", async () => {
    if (store) await pool.query(`DROP TABLE IF EXISTS ${tableName}`);
    await pool.end();
  });
}
