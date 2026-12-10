import pg from "pg";
import {
  createCharacterWindowChunker,
  createFakeEmbeddingProvider,
  createFakeRagProvider,
  createPgVectorStore,
  createVectorRagProvider,
  type RagProvider,
} from "@pravnix/ai-node";

const DIMS = 1536;

const DOCUMENTS = [
  {
    id: "adr-0001",
    text: "ADR 0001. Prompts, schemas, and business validation stay in each product forever. The platform never owns a product's content; it only owns generic execution.",
    metadata: { kind: "adr", number: 1 },
  },
  {
    id: "adr-0003",
    text: "ADR 0003. Coding-agent CLI primitives land in the platform, scoped to execution concerns only. The agent loop stays in the product.",
    metadata: { kind: "adr", number: 3 },
  },
  {
    id: "handoff-aiplatform",
    text: "Handoff: Sprint 2.5 adds the RagProvider layer. VectorRagProvider composes a Chunker + EmbeddingProvider + VectorStore. Managed-KB implementations (Bedrock KB, Azure AI Search) land later when a product commits to one.",
    metadata: { kind: "handoff" },
  },
];

const QUERIES = [
  "who owns prompts in the platform?",
  "how do coding CLIs fit in?",
  "when do managed-KB implementations land?",
];

async function runProvider(label: string, rag: RagProvider): Promise<void> {
  console.log(`\n--- ${label} (provider.name = "${rag.name}") ---`);
  const indexResults = await rag.index(DOCUMENTS);
  console.log(`  indexed: ${indexResults.map((r) => `${r.documentId}→${r.chunkCount}ch`).join(", ")}`);

  for (const q of QUERIES) {
    const result = await rag.query({ text: q, topK: 2 });
    console.log(`  query: "${q}"`);
    for (const d of result.documents) {
      console.log(`    score=${d.score.toFixed(4)}  id=${d.id}  (docId=${d.metadata.documentId})`);
    }
  }
}

async function main(): Promise<void> {
  console.log(`Same calling code, two providers. Documents:`);
  for (const d of DOCUMENTS) console.log(`  [${d.id}] ${d.text.slice(0, 60)}...`);

  // 1) Fake RAG
  const fake = createFakeRagProvider();
  await runProvider("FakeRagProvider (word-overlap)", fake);

  // 2) Vector RAG (fake embeddings + memory store) — the composition pattern products reach for
  //    in tests. Swap in Voyage/OpenAI embeddings + pgvector for production and the calling code
  //    above doesn't change.
  if (process.env.PG_URL) {
    const pool = new pg.Pool({ connectionString: process.env.PG_URL });
    try {
      const tableName = `pravnix_rag_sample_${Date.now()}`;
      const store = createPgVectorStore({ pool, tableName, dimensions: DIMS });
      await store.applySchema();

      const vector = createVectorRagProvider({
        name: "vector-rag-pg",
        chunker: createCharacterWindowChunker({ targetChars: 400, overlapChars: 80 }),
        embeddings: createFakeEmbeddingProvider({ dimensions: DIMS }),
        store,
      });
      await runProvider("VectorRagProvider over pgvector", vector);

      await pool.query(`DROP TABLE IF EXISTS ${tableName}`);
    } finally {
      await pool.end();
    }
  } else {
    // Still exercise the vector-rag composition against the in-memory store.
    const { createMemoryVectorStore } = await import("@pravnix/ai-node");
    const vector = createVectorRagProvider({
      name: "vector-rag-memory",
      chunker: createCharacterWindowChunker({ targetChars: 400, overlapChars: 80 }),
      embeddings: createFakeEmbeddingProvider({ dimensions: DIMS }),
      store: createMemoryVectorStore({ dimensions: DIMS }),
    });
    await runProvider("VectorRagProvider over memory (set PG_URL to swap to pgvector)", vector);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
