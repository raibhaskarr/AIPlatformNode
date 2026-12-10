import pg from "pg";
import {
  createCharacterWindowChunker,
  createFakeEmbeddingProvider,
  createMemoryVectorStore,
  createPgVectorStore,
  type VectorStore,
} from "@pravnix/ai-node";

const DOC = `Pravnix AI Platform Primer.

The platform owns generic execution only — HTTP transport, retry, structured-output parsing,
telemetry, and now embeddings, chunking, vector storage, and retrieval. Prompts, schemas, and
business validation stay in each product forever; that boundary is the single most important
rule in the repo, codified in ADR 0001.

Chunking in Sprint 2 ships one strategy: a sliding character window with configurable overlap.
Products that find this too naive are expected to adopt a paragraph- or markdown-aware chunker
later; that strategy is intentionally not shipped speculatively.

Vector storage in Sprint 2 ships two implementations: an in-memory store for tests and local
dev, and a pgvector adapter that takes an existing pg.Pool as a constructor dependency so the
product owns the database connection and its migrations. A managed-RAG implementation (Bedrock
Knowledge Bases, Azure AI Search, Pinecone Assistants) lands later when a product commits to
using one — the RagProvider layer added in Sprint 2.5 exists so that swap is a one-line change
at the product's facade.
`;

const DIMS = 1536;

async function runStore(label: string, store: VectorStore): Promise<void> {
  console.log(`\n--- ${label} ---`);
  console.log(`  store = ${store.name}, dimensions = ${store.dimensions}`);

  const chunker = createCharacterWindowChunker({ targetChars: 400, overlapChars: 80 });
  const embedder = createFakeEmbeddingProvider({ dimensions: DIMS });

  const chunks = chunker.chunk(DOC, { source: "primer.md", kind: "doc" });
  console.log(`  chunked into ${chunks.length} chunks`);

  const texts = chunks.map((c) => c.text);
  const embeddings = await embedder.generate({ texts });

  await store.upsert(
    chunks.map((c, i) => ({
      id: `primer.md:${c.chunkIndex}`,
      text: c.text,
      embedding: embeddings.vectors[i],
      metadata: { ...c.metadata, chunkIndex: c.chunkIndex, startChar: c.startChar },
    }))
  );
  console.log(`  upserted ${chunks.length} rows`);

  // Query: fake embedder is deterministic, so embedding the second chunk again should rank it #1.
  const queryText = chunks[Math.min(1, chunks.length - 1)].text;
  const queryEmbedding = (await embedder.generate({ texts: [queryText] })).vectors[0];
  const results = await store.query({ vector: queryEmbedding, topK: 3 });

  console.log(`  query: "${queryText.slice(0, 50)}..." → top ${results.length}:`);
  for (const r of results) {
    console.log(`    score=${r.score.toFixed(4)}  id=${r.id}  (${r.text.slice(0, 50)}...)`);
  }

  // Filter sanity check: only primer.md chunks should match a source filter.
  const filtered = await store.query({ vector: queryEmbedding, topK: 10, filters: { source: "primer.md" } });
  console.log(`  filtered by source=primer.md → ${filtered.length} rows`);
}

async function main(): Promise<void> {
  const memory = createMemoryVectorStore({ dimensions: DIMS });
  await runStore("memory", memory);

  if (process.env.PG_URL) {
    const pool = new pg.Pool({ connectionString: process.env.PG_URL });
    try {
      const tableName = `pravnix_sample_${Date.now()}`;
      const store = createPgVectorStore({ pool, tableName, dimensions: DIMS });
      await store.applySchema();
      await runStore(`pgvector (${tableName})`, store);
      await pool.query(`DROP TABLE IF EXISTS ${tableName}`);
    } finally {
      await pool.end();
    }
  } else {
    console.log("\n--- pgvector --- (skipped: set PG_URL to run, e.g. postgres://user:pass@localhost:5432/db)");
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
