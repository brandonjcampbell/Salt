// Re-score a saved comparison run with the current scorer. node scripts/deid-rescore.mjs demo/deid/runs/compare-<stamp>.json
import { readFileSync } from "node:fs";
const { score, arms } = await import("../demo/deid/arms.mjs");
import { drafts } from "../demo/deid/reader.mjs";
const r = JSON.parse(readFileSync(process.argv[2], "utf8")), D = new Map(drafts().map(d => [d.id, d]));
const LABEL = { bare: "Bare (whole corpus)", rag: "RAG", graphrag: "GraphRAG (our prompt)", stockrag: "GraphRAG (stock, neo4j-graphrag)", stocksalt: "GraphRAG (stock) + Salt", salt: "Salt", both: "GraphRAG + Salt (our reader)" }, totals = {};
for (const x of r.results) { const s = score(D.get(x.draft), x.violations); const t = (totals[x.arm] ??= { expected: 0, right: 0, wrongClause: 0, falsePos: 0, unsupported: 0, missed: 0 });
  for (const k of ["expected", "right", "wrongClause", "falsePos", "unsupported"]) t[k] += s[k]; t.missed += s.missed.length;
  console.log(`${LABEL[x.arm].padEnd(20)} ${x.draft.padEnd(15)} run ${x.run}: ${s.right}/${s.expected} right, ${s.wrongClause} wrong clause, ${s.falsePos} false, ${s.unsupported} unsupported${s.falseSpans.length ? `; false: ${s.falseSpans.join(", ")}` : ""}${s.missed.length ? `; missed ${s.missed.join(", ")}` : ""}`); }
console.log("\n" + "setup".padEnd(20) + "right".padStart(8) + "wrong clause".padStart(14) + "false".padStart(8) + "unsupp".padStart(8) + "missed".padStart(8) + "quality".padStart(9) + "tokens in".padStart(12));
for (const [name, t] of Object.entries(totals)) { const q = t.expected ? Math.round(100 * Math.max(0, t.right - t.falsePos - t.unsupported) / t.expected) : 0; const u = r.used?.[name] ?? { in: 0 };
  console.log(`${LABEL[name].padEnd(20)}${String(t.right + "/" + t.expected).padStart(8)}${String(t.wrongClause).padStart(14)}${String(t.falsePos).padStart(8)}${String(t.unsupported).padStart(8)}${String(t.missed).padStart(8)}${String(q).padStart(9)}${String(u.in).padStart(12)}`); }
