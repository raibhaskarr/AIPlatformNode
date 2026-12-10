import type { RagProvider, RagProviderResolver } from "./provider";

export class DictionaryRagProviderResolver implements RagProviderResolver {
  private readonly providers: Map<string, RagProvider>;

  constructor(providers: RagProvider[]) {
    this.providers = new Map(providers.map((p) => [p.name, p]));
  }

  tryResolve(name: string): RagProvider | undefined {
    return this.providers.get(name);
  }
}
