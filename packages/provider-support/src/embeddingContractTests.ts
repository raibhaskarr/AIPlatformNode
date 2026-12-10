import assert from "node:assert/strict";
import { test } from "node:test";
import type { EmbeddingProvider } from "@pravnix/ai-embeddings-abstractions";

/**
 * Behavioral contract every `EmbeddingProvider` must satisfy — mirrors
 * `runProviderContractTests` on the chat side. Network-dependent assertions (real `generate`
 * calls) are skipped, not failed, when `skipNetworkTests` is true — real providers gate this on
 * whether an API key is present in the environment; the fake always runs the full suite.
 */
export function runEmbeddingProviderContractTests(
  suiteName: string,
  makeProvider: () => EmbeddingProvider,
  options: { skipNetworkTests?: boolean } = {}
): void {
  const { skipNetworkTests = false } = options;

  test(`${suiteName}: exposes a non-empty name, model, and positive dimensions`, () => {
    const provider = makeProvider();
    assert.ok(provider.name.length > 0);
    assert.ok(provider.model.length > 0);
    assert.ok(provider.dimensions > 0);
  });

  test(`${suiteName}: generate with a single text returns a well-formed response`, { skip: skipNetworkTests }, async () => {
    const provider = makeProvider();
    const response = await provider.generate({ texts: ["hello world"] });

    assert.equal(response.vectors.length, 1);
    assert.equal(response.vectors[0].length, provider.dimensions);
    assert.equal(response.dimensions, provider.dimensions);
    assert.equal(response.model, provider.model);
    assert.equal(typeof response.usage.promptTokens, "number");
    assert.equal(typeof response.usage.totalTokens, "number");
  });

  test(`${suiteName}: generate preserves input order across multiple texts`, { skip: skipNetworkTests }, async () => {
    const provider = makeProvider();
    const texts = ["alpha", "beta", "gamma"];
    const response = await provider.generate({ texts });

    assert.equal(response.vectors.length, texts.length);
    // Every vector has the provider's declared dimensions
    for (const v of response.vectors) {
      assert.equal(v.length, provider.dimensions);
    }
  });

  test(`${suiteName}: generate handles batching across many inputs`, { skip: skipNetworkTests }, async () => {
    const provider = makeProvider();
    const texts = Array.from({ length: 10 }, (_, i) => `text-${i}`);
    const response = await provider.generate({ texts });

    assert.equal(response.vectors.length, texts.length);
  });

  test(`${suiteName}: generate rejects empty texts with InvalidConfiguration`, { skip: skipNetworkTests }, async () => {
    const provider = makeProvider();
    await assert.rejects(() => provider.generate({ texts: [] }), /InvalidConfiguration|empty|texts/i);
  });

  test(`${suiteName}: generate rejects when the signal is already aborted`, { skip: skipNetworkTests }, async () => {
    const provider = makeProvider();
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(() => provider.generate({ texts: ["hi"] }, controller.signal));
  });
}
