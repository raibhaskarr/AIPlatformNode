import assert from "node:assert/strict";
import { test } from "node:test";
import { createCharacterWindowChunker } from "./characterWindowChunker";

test("CharacterWindowChunker: empty input → zero chunks", () => {
  const c = createCharacterWindowChunker({ targetChars: 100, overlapChars: 10 });
  assert.deepEqual(c.chunk(""), []);
});

test("CharacterWindowChunker: text shorter than targetChars → single chunk", () => {
  const c = createCharacterWindowChunker({ targetChars: 100, overlapChars: 10 });
  const chunks = c.chunk("hello world");
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].text, "hello world");
  assert.equal(chunks[0].chunkIndex, 0);
  assert.equal(chunks[0].startChar, 0);
  assert.equal(chunks[0].endChar, 11);
});

test("CharacterWindowChunker: text equal to targetChars → single chunk", () => {
  const c = createCharacterWindowChunker({ targetChars: 5, overlapChars: 0 });
  const chunks = c.chunk("hello");
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].text, "hello");
});

test("CharacterWindowChunker: text larger than targetChars → sliding window with overlap", () => {
  const c = createCharacterWindowChunker({ targetChars: 10, overlapChars: 3 });
  // "abcdefghijklmnopqrstuvwxyz" (26 chars), targetChars=10, stride=7
  // chunk 0: [0, 10)  = "abcdefghij"
  // chunk 1: [7, 17)  = "hijklmnopq"
  // chunk 2: [14, 24) = "opqrstuvwx"
  // chunk 3: [21, 26) = "vwxyz"   (short tail)
  const text = "abcdefghijklmnopqrstuvwxyz";
  const chunks = c.chunk(text);
  assert.equal(chunks.length, 4);
  assert.equal(chunks[0].text, "abcdefghij");
  assert.equal(chunks[1].text, "hijklmnopq");
  assert.equal(chunks[2].text, "opqrstuvwx");
  assert.equal(chunks[3].text, "vwxyz");
});

test("CharacterWindowChunker: chunkIndex is sequential", () => {
  const c = createCharacterWindowChunker({ targetChars: 5, overlapChars: 1 });
  const chunks = c.chunk("abcdefghij");
  assert.deepEqual(chunks.map((ch) => ch.chunkIndex), [0, 1, 2]);
});

test("CharacterWindowChunker: startChar/endChar round-trip to source via slice", () => {
  const c = createCharacterWindowChunker({ targetChars: 10, overlapChars: 3 });
  const text = "abcdefghijklmnopqrstuvwxyz";
  for (const chunk of c.chunk(text)) {
    assert.equal(text.slice(chunk.startChar, chunk.endChar), chunk.text);
  }
});

test("CharacterWindowChunker: metadata is forwarded and shallow-copied per chunk", () => {
  const c = createCharacterWindowChunker({ targetChars: 5, overlapChars: 1 });
  const metadata = { source: "test.md", tag: "x" };
  const chunks = c.chunk("abcdefghij", metadata);
  for (const chunk of chunks) {
    assert.equal(chunk.metadata.source, "test.md");
    assert.equal(chunk.metadata.tag, "x");
    assert.notEqual(chunk.metadata, metadata); // shallow copy
  }
});

test("CharacterWindowChunker: zero overlap works (strict partitioning)", () => {
  const c = createCharacterWindowChunker({ targetChars: 3, overlapChars: 0 });
  const chunks = c.chunk("abcdefg");
  assert.deepEqual(chunks.map((ch) => ch.text), ["abc", "def", "g"]);
});

test("CharacterWindowChunker: rejects non-positive targetChars", () => {
  assert.throws(() => createCharacterWindowChunker({ targetChars: 0, overlapChars: 0 }));
  assert.throws(() => createCharacterWindowChunker({ targetChars: -5, overlapChars: 0 }));
});

test("CharacterWindowChunker: rejects negative overlapChars", () => {
  assert.throws(() => createCharacterWindowChunker({ targetChars: 10, overlapChars: -1 }));
});

test("CharacterWindowChunker: rejects overlap >= target (window would never advance)", () => {
  assert.throws(() => createCharacterWindowChunker({ targetChars: 10, overlapChars: 10 }));
  assert.throws(() => createCharacterWindowChunker({ targetChars: 10, overlapChars: 15 }));
});

test("CharacterWindowChunker: custom name is honored", () => {
  const c = createCharacterWindowChunker({ targetChars: 10, overlapChars: 0, name: "custom-chunker" });
  assert.equal(c.name, "custom-chunker");
});

test("CharacterWindowChunker: default name is character-window", () => {
  const c = createCharacterWindowChunker({ targetChars: 10, overlapChars: 0 });
  assert.equal(c.name, "character-window");
});
