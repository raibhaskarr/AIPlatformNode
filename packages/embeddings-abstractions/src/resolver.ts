import type { EmbeddingProvider, EmbeddingProviderResolver } from "./provider";

export class DictionaryEmbeddingProviderResolver implements EmbeddingProviderResolver {
  private readonly providers: Map<string, EmbeddingProvider>;

  constructor(providers: EmbeddingProvider[]) {
    this.providers = new Map(providers.map((p) => [p.name, p]));
  }

  tryResolve(name: string): EmbeddingProvider | undefined {
    return this.providers.get(name);
  }
}
