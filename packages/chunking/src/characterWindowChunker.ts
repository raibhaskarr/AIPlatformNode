import type { Chunk, Chunker } from "./types";

export interface CharacterWindowChunkerOptions {
  /**
   * Target chunk size in characters. Character-based because embedding tokenizers vary by provider
   * and an exact token count isn't worth the dep weight for a chunker that's deliberately simple.
   * Rule of thumb for OpenAI/Voyage models: ~4 chars ≈ 1 token, so `targetChars: 3200` is roughly
   * an 800-token target.
   */
  targetChars: number;
  /** Characters of overlap pulled from the end of the previous chunk into the next. */
  overlapChars: number;
  /** Name under which this chunker identifies itself; default "character-window". */
  name?: string;
}

/**
 * Sliding-window character chunker with overlap. Deliberately not paragraph- or sentence-aware:
 * a paragraph-aware chunker is a product-side upgrade when a product's retrieval quality suggests
 * it's needed, not a speculative platform addition.
 *
 * - If `text.length <= targetChars`, emits one chunk.
 * - Otherwise, slices a window of `targetChars`, then advances `start` by `targetChars - overlapChars`
 *   so each subsequent window shares `overlapChars` with the previous.
 * - Always emits at least one chunk for any non-empty input.
 */
export class CharacterWindowChunker implements Chunker {
  readonly name: string;
  private readonly targetChars: number;
  private readonly overlapChars: number;

  constructor(options: CharacterWindowChunkerOptions) {
    if (options.targetChars <= 0) {
      throw new Error(`CharacterWindowChunker: targetChars must be positive, got ${options.targetChars}.`);
    }
    if (options.overlapChars < 0) {
      throw new Error(`CharacterWindowChunker: overlapChars must be >= 0, got ${options.overlapChars}.`);
    }
    if (options.overlapChars >= options.targetChars) {
      throw new Error(
        `CharacterWindowChunker: overlapChars (${options.overlapChars}) must be < targetChars (${options.targetChars}); otherwise the window never advances.`
      );
    }
    this.name = options.name ?? "character-window";
    this.targetChars = options.targetChars;
    this.overlapChars = options.overlapChars;
  }

  chunk(text: string, metadata: Record<string, unknown> = {}): Chunk[] {
    if (text.length === 0) return [];

    if (text.length <= this.targetChars) {
      return [this.makeChunk(text, 0, 0, text.length, metadata)];
    }

    const chunks: Chunk[] = [];
    const stride = this.targetChars - this.overlapChars;
    let start = 0;
    let chunkIndex = 0;

    while (start < text.length) {
      const end = Math.min(start + this.targetChars, text.length);
      chunks.push(this.makeChunk(text.slice(start, end), chunkIndex, start, end, metadata));
      chunkIndex += 1;
      if (end === text.length) break;
      start += stride;
    }

    return chunks;
  }

  private makeChunk(
    text: string,
    chunkIndex: number,
    startChar: number,
    endChar: number,
    metadata: Record<string, unknown>
  ): Chunk {
    return { text, chunkIndex, startChar, endChar, metadata: { ...metadata } };
  }
}

export function createCharacterWindowChunker(options: CharacterWindowChunkerOptions): Chunker {
  return new CharacterWindowChunker(options);
}
