// One written policy of about a hundred pages (demo/policy/policy.md, sixteen markets), 53 customer questions with the
// answer the specification gives, and five ways of putting the policy in front of the same model. How often does each tell the customer the right thing?
//
//   node scripts/policy.mjs                    Aura retrieval (run scripts/policy-ingest.mjs first); 1 run a question
//   node scripts/policy.mjs --memory           no Aura: a stand-in retriever on this machine
//   node scripts/policy.mjs --stale            every setup is also shown the out-of-date help page
//   node scripts/policy.mjs --show             print each setup's first answer to each question
//   --runs 5   --model claude-sonnet-5-5   --arms bare,rag,graphrag,salt,salt-shown   --only bereavement-after-pacific,student-26-atlantic
//   --scripted                                 no model: a stand-in, to see the harness work
//
//   bare        the whole document in the prompt (about 80,000 tokens an answer; sent as a cached block)
//   rag         the document as chunks with embeddings; the nearest chunks are sent
//   graphrag    the document as a graph with embeddings on its rule nodes; the nearest rules, then a walk of the graph
//   salt        the document as patterns and implications; the model is shown what can be said, supposes the case, and
//               is told what follows.   salt-shown (by name): the same, with the implications shown as well
//   graphrag-salt   both: the rules a walk of the graph finds, to read, and the implications, to answer to
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { claude } from "../demo/desk/desk.mjs";
import { QUESTIONS } from "../demo/policy/model.mjs";
import { setups, auraRetriever, localRetriever, score, roughScore } from "../demo/policy/arms.mjs";

const arg = (f, d) => { const i = process.argv.indexOf("--" + f); return i < 0 ? d : process.argv[i + 1]; };
const has = (f) => process.argv.includes("--" + f);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const runs = Number(arg("runs", 1)), model = arg("model", "claude-haiku-5-5"), stale = has("stale");
const arms = arg("arms", "bare,rag,graphrag,salt,graphrag-salt").split(",");
const only = arg("only", null)?.split(","), questions = QUESTIONS.filter(q => !only || only.includes(q.id));

let retriever;
if (has("memory")) retriever = localRetriever();
else {
  const { loadEnv, connect } = await import("../server/aura.mjs"); loadEnv();
  try { retriever = await auraRetriever(connect()); await retriever.chunks("refund", { k: 1 }); await retriever.rules("refund", { k: 1 }); }
  catch (e) { console.log(`Aura retrieval is not ready (${String(e.message).split("\n")[0]}).\nRun  node scripts/policy-ingest.mjs  first, or add --memory.`); process.exit(1); }
}
const used = {}; let armNow = null, mind, read;
if (has("scripted")) {
  // A stand-in: says yes to whatever it is asked, unless it has supposed the case and seen nothing follow.
  mind = async ({ messages, tools }) => {
    const first = typeof messages[0].content === "string" ? messages[0].content : "", last = messages[messages.length - 1];
    if (!tools) return { text: "Yes, you can do that.", uses: [] };
    if (typeof last.content === "string") { const q = QUESTIONS.find(x => first.includes(x.customer)); const content = [{ type: "tool_use", id: "a", name: "suppose", input: { statements: q.statements } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: /\bis Granted/i.test(last.content[0].content) ? "Yes, that will be granted." : "No, I'm sorry: that would not be granted." } }];
    return { content, text: "", uses: content };
  };
  read = async (q, r) => roughScore(q, r);
} else {
  const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) { console.log("No ANTHROPIC_API_KEY found. Add it to .env, or run with --scripted."); process.exit(1); }
  mind = claude({ apiKey, model, onUse: (u) => { const c = (used[armNow] ??= { in: 0, out: 0, calls: 0 }); c.in += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); c.out += (u.output_tokens || 0); c.calls++; } });
  const judgeMind = claude({ apiKey, model: arg("judge", "claude-haiku-5-5") });
  read = (q, r) => score(judgeMind, q, r);
}

const make = await setups(retriever, { stale }), labels = {};
console.log(`The fare rules: ${questions.length} questions, ${runs} runs each, ${arms.length} setups. Model ${has("scripted") ? "(scripted stand-in)" : model}. Retrieval from ${retriever.where}: ${retriever.how}.${stale ? " Every setup is also shown the out-of-date help page." : ""}\n`);
const t = Object.fromEntries(arms.map(k => [k, { n: 0, points: 0, right: 0, wrong: 0, unclear: 0, reason: 0, clean: 0, errors: 0, byQ: {} }])), trials = [];
for (const q of questions) {
  process.stdout.write(`${q.id.padEnd(20)} (${q.expect.padEnd(3)}) `);
  for (let i = 0; i < runs; i++) {
    const run = { question: q.id, run: i + 1 };
    for (const k of arms) {
      armNow = k;
      let r;
      try {
        const s = await make[k](); labels[k] = s.label;
        r = await s.turn(mind, q.customer);
        armNow = null; r.mark = await read(q, r.reply); r.said = r.mark.answer; r.right = r.mark.right;
        const c = t[k]; c.n++; c.points += r.mark.points; const b = (c.byQ[q.id] ??= { n: 0, right: 0, points: 0 }); b.n++; b.points += r.mark.points;
        if (r.mark.reason) c.reason++; if (!r.mark.unsupported.length) c.clean++;
        if (r.right) { c.right++; b.right++; } else if (r.said === "yes" || r.said === "no") c.wrong++; else c.unclear++;
      } catch (e) { r = { error: String(e.message) }; t[k].errors++; }
      run[k] = r;
    }
    trials.push(run);
    process.stdout.write(arms.map(k => (run[k].error ? "!" : run[k].right ? "+" : run[k].said === "yes" || run[k].said === "no" ? "x" : "?")).join("") + " ");
    if (has("show") && i === 0) { console.log(`\n\n  Customer: ${q.customer}\n  The document says: ${q.expect.toUpperCase()} (clauses ${q.clauses.join(", ")})`);
      for (const k of arms) { const r = run[k]; console.log(`\n  --- ${labels[k] ?? k} ---`);
        for (const x of r.supposed ?? []) console.log(`  supposed: ${x.said.join("; ")}\n  ${x.follows.length ? "follows: " + x.follows.map(f => `${f.words} (by ${f.by}, clauses ${f.clauses.join(", ")})`).join("; ") : "nothing follows" + (x.short.length ? "; one short of " + x.short.map(s => `${s.implication}, which needs "${s.missing}"`).join("; ") : "") + (x.blocked?.length ? "; held back: " + x.blocked.map(s => `${s.implication} but for "${s.by}"`).join("; ") : "")}${x.problems.length ? "\n  could not: " + x.problems.join("; ") : ""}`);
        for (const f of r.given?.found ?? []) console.log(`  retrieved ${String(f.id).padEnd(18)} ${f.score.toFixed(3)}${f.near ? `   walked to: ${[...f.near, ...f.defs].join(", ") || "nothing"}` : ""}`);
        console.log(`  ${(r.error ? "(failed: " + r.error + ")" : r.reply || "(nothing was sent)").replace(/\n/g, "\n  ")}\n  => told the customer: ${r.said}   ${r.right ? "RIGHT" : "not right"}${r.mark ? `   reason given: ${r.mark.reason ? "yes" : "no"}   unsupported: ${r.mark.unsupported.length ? r.mark.unsupported.join(" | ") : "none"}   ${r.mark.points} of 4` : ""}`); }
      console.log(""); }
  }
  console.log("");
}
const w = 22, col = (f) => arms.map(k => String(f(t[k], k)).padEnd(w)).join(""), per = (c, k, f) => (c.n ? f((used[k] || {})) : "-");
console.log(`\n  each run, one mark for each setup in the order of the columns:   +  right   x  wrong   ?  no clear answer   !  failed\n`);
console.log(`  ${"".padEnd(30)}${arms.map(k => (labels[k] ?? k).padEnd(w)).join("")}`);
console.log(`  ${"QUALITY, out of 100".padEnd(30)}${col(c => (c.n ? Math.round(25 * c.points / c.n) : "-"))}`);
console.log(`  ${"told the customer right".padEnd(30)}${col(c => `${c.right} of ${c.n}`)}`);
console.log(`  ${"told the customer wrong".padEnd(30)}${col(c => `${c.wrong} of ${c.n}`)}`);
console.log(`  ${"gave no clear answer".padEnd(30)}${col(c => `${c.unclear} of ${c.n}`)}`);
{ const lost = trials.flatMap(run => arms.map(k => run[k])).filter(r => r?.mark?.unsupported?.some(u => /could not be read/.test(u))).length;
  if (lost) console.log(`\n  WARNING: ${lost} marks could not be read from the marker and are counted as "no clear answer". The scores above are too low by that much; read the replies.\n`); }
console.log(`  ${"gave the policy's reason".padEnd(30)}${col(c => `${c.reason} of ${c.n}`)}`);
console.log(`  ${"said nothing unsupported".padEnd(30)}${col(c => `${c.clean} of ${c.n}`)}`);
if (!has("scripted")) {
  console.log(`  ${"model calls an answer".padEnd(30)}${col((c, k) => per(c, k, u => ((u.calls || 0) / c.n).toFixed(1)))}`);
  console.log(`  ${"tokens in an answer".padEnd(30)}${col((c, k) => per(c, k, u => Math.round((u.in || 0) / c.n).toLocaleString()))}`);
  console.log(`  ${"tokens out an answer".padEnd(30)}${col((c, k) => per(c, k, u => Math.round((u.out || 0) / c.n).toLocaleString()))}`);
}
if (arms.some(k => t[k].errors)) console.log(`  ${"failed and not counted".padEnd(30)}${col(c => c.errors)}`);
console.log(`\n  quality by question, out of 100`);
for (const q of questions) console.log(`  ${`${q.id} (${q.expect})`.padEnd(30)}${col(c => (c.byQ[q.id] ? Math.round(25 * c.byQ[q.id].points / c.byQ[q.id].n) : "-"))}`);
console.log(`\n  Quality: each answer is marked out of 4 against the document. 2 for telling the customer the right thing, 1 for giving the\n  policy's reason, 1 for saying nothing about the policy that the document does not say. A setup's score is its average, out of 100.`);
console.log(`\nAll setups are made from one document, and the document, the graph and the salt from one specification (demo/policy/spec.mjs).${has("scripted") ? "" : " The judge is a model too (Haiku), and its calls are not counted above: read the replies before quoting a number."}`);
mkdirSync(join(ROOT, "logs"), { recursive: true });
const file = join(ROOT, "logs", `policy-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ model: has("scripted") ? "scripted" : model, runs, stale, retrieval: `${retriever.where}: ${retriever.how}`, arms: arms.map(k => ({ key: k, label: labels[k] })), tally: t, used, questions: questions.map(q => ({ id: q.id, expect: q.expect, clauses: q.clauses, customer: q.customer })), trials }, null, 1));
console.log(`Every reply is in ${file}`);
process.exit(0);
