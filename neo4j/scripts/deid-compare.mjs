// The five setups on the six drafts, scored against gold.
//
//   node scripts/deid-compare.mjs                      Haiku, one run each (needs ANTHROPIC_API_KEY in .env)
//   node scripts/deid-compare.mjs --arms rag,salt --runs 3 --only referral --k 8 --corpus data/hipaa-corpus
//   --effort high   adaptive thinking pinned at this effort for every arm (default high; the server default has drifted)
//   --aura        retrieval from Aura (run scripts/deid-ingest.mjs first) instead of this machine
//   --no-world    GraphRAG over the documents only, without the census/roster/registry facts attached to them
//   --stock       retrieval through Neo4j's own library (start  python demo/deid/graphrag_service.py  first); adds the
//                 "neo4j-graphrag end to end" arm, the library's whole pipeline, and "neo4j-graphrag + salt", the same
//                 pipeline with its prompt template the salt reader's: the library generates observations, salt decides
import { mkdirSync, writeFileSync } from "node:fs";
import { claude } from "../demo/desk/desk.mjs";
import { drafts } from "../demo/deid/reader.mjs";
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
if (arg("corpus")) process.env.HIPAA_CORPUS = arg("corpus");
const { arms, score } = await import("../demo/deid/arms.mjs");
const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
const apiKey = process.env.ANTHROPIC_API_KEY; if (!apiKey) { console.log("No ANTHROPIC_API_KEY in .env"); process.exit(1); }
const model = arg("model", "claude-haiku-5-5"), effort = arg("effort", "high"), runs = Number(arg("runs", 1)), only = arg("only", null), k = Number(arg("k", 8));
const wanted = (arg("arms", argv.includes("--stock") ? "bare,rag,graphrag,stockrag,stocksalt,salt,both" : "bare,rag,graphrag,salt,both")).split(",");
const used = {}; let armNow = null;
const seen = new Set(); const mind = claude({ apiKey, model, effort, onUse: (u, m) => { if (m) seen.add(m); const c = (used[armNow] ??= { in: 0, out: 0, thinking: 0, calls: 0 }); c.calls++; c.thinking += u.output_tokens_details?.thinking_tokens || 0; c.in += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); c.out += u.output_tokens || 0; } });
console.log("loading the corpus and retrieval…"); const world = !argv.includes("--no-world"), useAura = argv.includes("--aura"), stock = argv.includes("--stock") ? (arg("stock", "").startsWith("http") ? arg("stock") : true) : null;
let aura = null; if (useAura) { const { loadEnv, connect } = await import("../server/aura.mjs"); loadEnv(); aura = connect(); }
const A = await arms({ k, world, aura, stock }); console.log(`retrieval: ${A.how}; model ${model}, effort ${effort}; ${runs} run(s); GraphRAG ${world ? "with" : "without"} the world facts\n`);
const totals = {}, record = { model, effort, runs, k, when: new Date().toISOString(), results: [] };
for (const name of wanted) {
  const arm = A[name]; if (!arm) { console.log(`no arm ${name}`); continue; } armNow = name;
  const t = (totals[name] = { expected: 0, right: 0, wrongClause: 0, falsePos: 0, unsupported: 0, missed: 0 });
  for (const d of drafts()) { if (only && d.id !== only) continue;
    for (let r = 0; r < runs; r++) {
      process.stdout.write(`${arm.label.padEnd(20)} ${d.id.padEnd(15)} run ${r + 1}: …`);
      let res; try { res = await arm.run(mind, d); process.stdout.write("\r"); } catch (e) { console.log(`  ${arm.label} / ${d.id}: ${e.message.slice(0, 160)}`); (record.errors ??= []).push({ arm: name, draft: d.id, run: r + 1, error: e.message }); continue; }
      const s = score(d, res.violations);
      for (const key of ["expected", "right", "wrongClause", "falsePos", "unsupported"]) t[key] += s[key]; t.missed += s.missed.length;
      console.log(`${arm.label.padEnd(20)} ${d.id.padEnd(15)} run ${r + 1}: ${s.right}/${s.expected} right, ${s.wrongClause} wrong clause, ${s.falsePos} false, ${s.unsupported} unsupported${s.falseSpans.length ? `; false: ${s.falseSpans.join(", ")}` : ""}${s.missed.length ? `; missed ${s.missed.join(", ")}` : ""}`);
      record.results.push({ arm: name, draft: d.id, run: r + 1, violations: res.violations, observations: res.observations ?? null, given: res.given, score: s });
    } }
}
console.log("\n" + "setup".padEnd(20) + "right".padStart(8) + "wrong clause".padStart(14) + "false".padStart(8) + "unsupp".padStart(8) + "missed".padStart(8) + "quality".padStart(9) + "tokens in".padStart(12) + "calls".padStart(7));
for (const [name, t] of Object.entries(totals)) {
  const q = t.expected ? Math.round(100 * Math.max(0, t.right - t.falsePos - t.unsupported) / t.expected) : 0, u = used[name] ?? { in: 0, calls: 0 };
  console.log(`${A[name].label.padEnd(20)}${String(t.right + "/" + t.expected).padStart(8)}${String(t.wrongClause).padStart(14)}${String(t.falsePos).padStart(8)}${String(t.unsupported).padStart(8)}${String(t.missed).padStart(8)}${String(q).padStart(9)}${String(u.in).padStart(12)}${String(u.calls).padStart(7)}`);
}
console.log("\nquality = (right − false − unsupported) / expected, floored at 0.");
// a setup whose calls failed scores nothing, which reads like a setup that found nothing: say so, loudly
const failedBy = {}; for (const e of record.errors ?? []) failedBy[e.arm] = (failedBy[e.arm] ?? 0) + 1;
for (const [n, c] of Object.entries(failedBy)) console.log(`FAILED: ${A[n]?.label ?? n}: ${c} call(s) failed and are not in its score; first: ${(record.errors.find(e => e.arm === n).error).slice(0, 200)}`);
console.log(`model answered as: ${[...seen].join(", ") || "(not reported)"}; thinking tokens by arm: ${Object.entries(used).map(([n, u]) => `${n} ${u.thinking}`).join(", ")}`);
mkdirSync(new URL("../demo/deid/runs/", import.meta.url), { recursive: true });
const stamp = record.when.replace(/[:.]/g, "-"); writeFileSync(new URL(`../demo/deid/runs/compare-${stamp}.json`, import.meta.url), JSON.stringify({ ...record, modelSeen: [...seen], totals, used }, null, 1));
console.log(`written demo/deid/runs/compare-${stamp}.json`);
