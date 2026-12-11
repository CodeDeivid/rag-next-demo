// No "@/" imports: scripts/eval.mjs loads this file straight with Node.
export type Expectations = {
  source?: string;
  includes?: string;
  excludes?: string;
  cites?: boolean;
  notFound?: boolean;
};
export type CaseResult = { answer: string; sources: string[]; error: string | null };

/** Returns the broken expectations; empty means the case passed. */
export function checkCase(expected: Expectations, { answer, sources, error }: CaseResult) {
  if (error) return [`error: ${error}`];
  const failures: string[] = [];
  const has = (pattern: string) => new RegExp(pattern, "i").test(answer);
  if (expected.source && sources[0] !== expected.source) failures.push("wrong top source");
  if (expected.includes && !has(expected.includes)) failures.push("missing fact");
  if (expected.excludes && has(expected.excludes)) failures.push("forbidden text in the answer");
  if (expected.cites && !/\[\d+\]/.test(answer)) failures.push("no citation");
  if (expected.notFound && !/não encontrei nos documentos/i.test(answer))
    failures.push("did not admit it does not know");
  return failures;
}
