import { createHash } from "node:crypto";
import { EMBEDDING_DIMENSIONS } from "@/db/schema";

/** Deterministic fake embedding for integration tests: same text, same unit vector, no API call. */
export function fakeVector(text: string): number[] {
  const slot = createHash("sha256").update(text).digest().readUInt16BE(0) % EMBEDDING_DIMENSIONS;
  return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === slot ? 1 : 0));
}
