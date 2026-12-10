import { cosineSimilarity, type EmbeddingResponse } from "@pravnix/ai-embeddings-core";
import type { EmbeddingProvider } from "@pravnix/ai-node";
import {
  createFakeEmbeddingProvider,
  createOpenAiEmbeddingProvider,
  createVoyageEmbeddingProvider,
} from "@pravnix/ai-node";

const SENTENCES = [
  "The cat sat on the mat.",
  "A feline rested upon the rug.",
  "The quarterly revenue report is attached.",
];

function labelFor(i: number): string {
  return `[${i}] "${SENTENCES[i]}"`;
}

function printComparison(providerName: string, response: EmbeddingResponse): void {
  console.log(`\n--- ${providerName} ---`);
  console.log(`  model      = ${response.model}`);
  console.log(`  dimensions = ${response.dimensions}`);
  console.log(`  tokens     = prompt ${response.usage.promptTokens}, total ${response.usage.totalTokens}`);
  for (let i = 0; i < SENTENCES.length; i += 1) {
    for (let j = i + 1; j < SENTENCES.length; j += 1) {
      const sim = cosineSimilarity(response.vectors[i], response.vectors[j]);
      console.log(`  cos(${i},${j}) = ${sim.toFixed(4)}   ${labelFor(i)} vs ${labelFor(j)}`);
    }
  }
}

async function runProvider(label: string, provider: EmbeddingProvider): Promise<void> {
  const response = await provider.generate({ texts: SENTENCES });
  printComparison(label, response);
}

async function main(): Promise<void> {
  console.log(`Embedding ${SENTENCES.length} sentences:`);
  for (let i = 0; i < SENTENCES.length; i += 1) console.log(`  ${labelFor(i)}`);

  // Fake: always runs. Determinism check — second call returns an identical vector for sentence 0.
  const fake = createFakeEmbeddingProvider();
  await runProvider("fake-embeddings", fake);
  const again = await fake.generate({ texts: [SENTENCES[0]] });
  const first = await fake.generate({ texts: [SENTENCES[0]] });
  const matches = again.vectors[0].every((x, i) => x === first.vectors[0][i]);
  console.log(`  deterministic across calls: ${matches}`);

  if (process.env.OPENAI_API_KEY) {
    const openai = createOpenAiEmbeddingProvider({ apiKey: process.env.OPENAI_API_KEY });
    await runProvider("openai-embeddings", openai);
  } else {
    console.log("\n--- openai-embeddings --- (skipped: set OPENAI_API_KEY to run)");
  }

  if (process.env.VOYAGE_API_KEY) {
    const voyage = createVoyageEmbeddingProvider({ apiKey: process.env.VOYAGE_API_KEY });
    await runProvider("voyage", voyage);
  } else {
    console.log("\n--- voyage --- (skipped: set VOYAGE_API_KEY to run)");
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
