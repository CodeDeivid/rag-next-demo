import { createHash } from "node:crypto";

// The model is part of the identity: vectors from different models cannot be compared.
export const chunkHash = (content: string, embeddingModel: string) =>
  createHash("sha256").update(`${embeddingModel}\n${content}`).digest("hex");
