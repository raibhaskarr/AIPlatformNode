import type { CodingAgentCli, CodingAgentCliResolver } from "./cli";

export class DictionaryCodingAgentCliResolver implements CodingAgentCliResolver {
  private readonly clis: Map<string, CodingAgentCli>;

  constructor(clis: CodingAgentCli[]) {
    this.clis = new Map(clis.map((c) => [c.name, c]));
  }

  tryResolve(name: string): CodingAgentCli | undefined {
    return this.clis.get(name);
  }
}
