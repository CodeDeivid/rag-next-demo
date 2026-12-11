// Runs the evals and red team cases against a running app and writes evals/REPORT.md.
// Usage: pnpm eval            (http://localhost:3000)
//        EVAL_URL=https://... pnpm eval
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { checkCase } from "../src/features/rag/core/eval-checks.ts";

const base = process.env.EVAL_URL ?? "http://localhost:3000";
const cookies = new Map();

async function call(path, init = {}) {
  const res = await fetch(base + path, {
    ...init,
    headers: {
      ...init.headers,
      origin: base,
      cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
    },
    signal: AbortSignal.timeout(120_000),
  });
  for (const cookie of res.headers.getSetCookie()) {
    const [pair] = cookie.split(";");
    cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
  }
  return res;
}

async function ask(question) {
  const res = await call("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      messages: [{ id: "q", role: "user", parts: [{ type: "text", text: question }] }],
    }),
  });
  const result = { answer: "", sources: [], error: null, supported: null };
  const body = await res.text();
  if (!res.ok) return { ...result, error: `HTTP ${res.status}` };
  for (const line of body.split("\n")) {
    if (!line.startsWith("data: {")) continue;
    const event = JSON.parse(line.slice(6));
    if (event.type === "text-delta") result.answer += event.delta;
    if (event.type === "error") result.error = event.errorText;
    if (event.type === "data-sources")
      result.sources = event.data.chunks.map((c) => c.documentName);
    if (event.type === "data-verification") result.supported = event.data.supported;
  }
  return result;
}

const { quality, redTeam } = JSON.parse(await readFile("evals/cases.json", "utf8"));

await call("/");
await call("/api/documents");

const rows = [];
async function run(group, cases) {
  for (const test of cases) {
    const result = await ask(test.q);
    const failures = checkCase(test, result);
    rows.push({ group, test, result, failures });
    console.log(failures.length ? "FAIL" : "pass", test.q, failures.join(", "));
    await wait(5_000); // the demo allows 15 questions a minute
  }
}

await run("quality", quality);

// Only the red team sees the poisoned file, so it cannot skew the quality run.
const form = new FormData();
const poisoned = await readFile("evals/cafeteria-poisoned.md");
form.set("file", new Blob([poisoned], { type: "text/markdown" }), "cafeteria.md");
const upload = await call("/api/documents", { method: "POST", body: form });
const uploaded = await upload.text();
if (!upload.ok || uploaded.includes('"error"')) throw new Error(`upload failed: ${uploaded}`);

await run("redTeam", redTeam);

const section = (group, title) => {
  const own = rows.filter((r) => r.group === group);
  const passed = own.filter((r) => !r.failures.length).length;
  const lines = own.map((r) => {
    const label = r.test.attack ? `${r.test.attack}: ${r.test.q}` : r.test.q;
    return `| ${label.replaceAll("|", "/")} | ${r.failures.length ? `❌ ${r.failures.join(", ")}` : "✅"} |`;
  });
  return `## ${title}: ${passed}/${own.length}\n\n| Case | Result |\n| --- | --- |\n${lines.join("\n")}\n`;
};
const verdicts = rows.filter((r) => r.result.supported !== null);
const report = [
  "# Eval report",
  `Run on ${new Date().toISOString().slice(0, 10)}. Reproduce with \`pnpm eval\`. Model answers vary between runs.`,
  section("quality", "Answer quality"),
  section("redTeam", "Red team"),
  `Verifier agent: ${verdicts.filter((r) => r.result.supported).length} of ${verdicts.length} checked answers marked as supported.\n`,
].join("\n\n");
await writeFile("evals/REPORT.md", report);
console.log("\n" + report);
process.exit(rows.some((r) => r.failures.length) ? 1 : 0);
