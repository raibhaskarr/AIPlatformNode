import {
  CharacterWindowChunker,
  type CharacterWindowChunkerOptions,
  type Chunker,
} from "@pravnix/ai-chunking";

export type { Chunk, Chunker } from "@pravnix/ai-chunking";

/**
 * Factory for the character-window chunker shipped in Sprint 2. Additional chunking strategies
 * (paragraph-aware, markdown, code) will land as separate factories when a product calls for them.
 */
export function createCharacterWindowChunker(options: CharacterWindowChunkerOptions): Chunker {
  return new CharacterWindowChunker(options);
}
