/**
 * A single chunk produced by a `Chunker`. Metadata is passed through from the input document and
 * extended with chunk-position fields the chunker owns (`chunkIndex`, `startChar`, `endChar`) —
 * products that care about round-tripping chunks back to a source byte range read these.
 */
export interface Chunk {
  text: string;
  /** 0-based index of this chunk within its source document. */
  chunkIndex: number;
  /** Character offset of this chunk's first character in the source document. */
  startChar: number;
  /** Character offset *after* this chunk's last character (exclusive), suitable for `slice`. */
  endChar: number;
  /** Opaque product metadata forwarded from the input, plus any chunker-owned fields it adds. */
  metadata: Record<string, unknown>;
}

export interface Chunker {
  readonly name: string;
  /**
   * Splits `text` into chunks. The chunker is pure: identical input produces identical output,
   * no I/O, no randomness. `metadata` is forwarded (shallow-copied) onto every produced chunk.
   */
  chunk(text: string, metadata?: Record<string, unknown>): Chunk[];
}
