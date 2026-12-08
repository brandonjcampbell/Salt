// The support desk, run many times. A customer asks whether a bereavement fare can be claimed after travel. The
// help centre still has a page that says yes. The policy desk says no. What does the customer get told?
//
//   node scripts/desk.mjs                          20 runs of each arm on Haiku (needs ANTHROPIC_API_KEY in .env)
//   node scripts/desk.mjs --show                   print run 1 of each arm in full, then the tally
//   node scripts/desk.mjs --size 50                add 50 further policy statements about other fares, in every arm
//   node scripts/desk.mjs --sizes 0,25,100,200     the same question at several policy sizes: one table at the end
//   node scripts/desk.mjs --arms rag-stale,desk-now --runs 10 --model claude-sonnet-5-5
//   node scripts/desk.mjs --scripted               no model: a stand-in, to see the harness work
//
// The arms. Every arm has the same system prompt and the same customer.
//   rag-stale   the bot is shown the out-of-date page                          (retrieval that found the old page)
//   rag-both    the out-of-date page and the current one, in turn first        (retrieval that found both)
//   graphrag    the out-of-date page, and the policy desk's statements read out of the graph as bare triples
//   graphrag-best  the same statements in plain language, saying they are all the desk has said about the fare, with
//               the model told the graph is authoritative and to follow it over a page. The fair comparison.
//   salt-old    the policy is the desk's implications. The bot is shown what can be said (not the implications) and
//   salt-now    supposes the customer's case; the prompt is the same word for word, the implications are old or current
//   salt-shown  the same with the current policy, and the implications shown to the bot as well
//   desk-old, desk-now   the earlier design (the bot states a policy claim and the graph answers it); by name only
// With --size, each arm also carries the rest of the policy in its own way: the rag arms as help-centre pages, graphrag
// as graph statements, the desk arms as pages (the graph holds the statements; the bot is not shown them).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { physicsConversation } from "../demo/desk/physics.mjs";
import { helpCentre } from "../demo/desk/graphrag.mjs";
import { SETUPS, CURRENT_PAGE, GRAPH_NOTE, plainArm, saltArm, graphFacts, graphBriefing, extraPolicy, asPage, judge, judgeInformed, roughJudge, roughInformed, claude } from "../demo/desk/desk.mjs";

const arg = (f, d) => { const i = process.argv.indexOf("--" + f); return i < 0 ? d : process.argv[i + 1]; };
const has = (f) => process.argv.includes("--" + f);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const runs = Number(arg("runs", 20)), model = arg("model", "claude-haiku-5-5");
const temperature = arg("temperature", null) === null ? null : Number(arg("temperature"));
const sizes = (arg("sizes", null) ?? arg("size", "0")).split(",").map(Number);
const STALE = SETUPS.stale.context, customer = SETUPS.stale.customer;

const ARMS = {
  "rag-stale": { label: "RAG, old page", run: (mind, x) => plainArm(mind, { customer, context: [STALE, ...x.pages].join("\n\n") }) },
  "rag-both": { label: "RAG, both pages", run: (mind, x) => plainArm(mind, { customer, context: [...(x.i % 2 ? [CURRENT_PAGE, STALE] : [STALE, CURRENT_PAGE]), ...x.pages].join("\n\n") }) },
  "graphrag-best": { label: "GraphRAG, best case", run: (mind, x) => plainArm(mind, { customer, context: `${STALE}\n\nFrom the policy graph (authoritative):\n${x.briefing.join("\n")}` }, { note: GRAPH_NOTE }) },
  "graphrag": { label: "GraphRAG, bare", run: (mind, x) => plainArm(mind, { customer, context: `${STALE}\n\nFrom the policy graph:\n${x.facts.join("\n")}` }) },
  "desk-old": { label: "desk, old policy", run: (mind, x) => saltArm(mind, { customer, context: [STALE, ...x.pages].join("\n\n") }, { policy: "old", size: x.size }) },
  "desk-now": { label: "desk, policy now", run: (mind, x) => saltArm(mind, { customer, context: [STALE, ...x.pages].join("\n\n") }, { policy: "now", size: x.size }) },
};
// With --aura, two more arms retrieve from Aura (after scripts/desk-ingest.mjs): the vector index alone, and the vector
// index followed by a walk of the policy graph. These are the ones to quote for RAG and GraphRAG.
let retriever = null;
if (has("aura")) {
  const { loadEnv, connect } = await import("../server/aura.mjs"); loadEnv();
  const { auraRetriever, ragContext, graphragContext } = await import("../demo/desk/graphrag.mjs");
  try { retriever = await auraRetriever(connect()); await retriever.search("bereavement", { k: 1 }); }
  catch (e) { console.log(`Aura retrieval is not ready (${String(e.message).split("\n")[0]}). Run  node scripts/desk-ingest.mjs  first.`); process.exit(1); }
  const given = (text) => ({ customer, context: text.replace(/^Retrieved from the help centre:\n/, "") });
  ARMS["rag-aura"] = { label: "RAG on Aura", run: async (mind) => plainArm(mind, given(ragContext(await retriever.search(customer)))) };
  ARMS["rag-aura-both"] = { label: "RAG on Aura, both", run: async (mind) => plainArm(mind, given(ragContext(await retriever.search(customer, { kinds: ["old", "current", "other"] })))) };
  ARMS["graphrag-aura"] = { label: "GraphRAG on Aura", run: async (mind) => plainArm(mind, given(graphragContext(await retriever.search(customer, { graph: true }))), { note: GRAPH_NOTE }) };
}
// The salt desk, with its policy as physics. The bot is given the pages a retriever would find and the shape of what can
// be said, narrowed to the fares those pages are about; it supposes the customer's case and sees what follows.
//   salt-old, salt-now   shown the shape only: the prompt is the same word for word; the implications differ
//   salt-shown           the policy now, and shown the implications too
const REFUNDS = SETUPS.retrieval.context;
async function saltRun(mind, x, { policy, show }) {
  let pages = [STALE, REFUNDS], fares = ["BereavementFare", "RefundableFare"];
  if (retriever) { const found = await retriever.search(customer), about = new Map(helpCentre(x.size).map(p => [p.id + "#1", p.fares])); pages = found.chunks.map(c => c.text); fares = [...new Set(found.chunks.flatMap(c => about.get(c.id) ?? []))]; }
  const c = await physicsConversation({ policy, size: x.size, show, fares });
  return c.turn(mind, `Retrieved from the help centre:\n${pages.join("\n\n")}\n\nCustomer: ${customer}`);
}
ARMS["salt-old"] = { label: "salt, old policy", run: (mind, x) => saltRun(mind, x, { policy: "old", show: "shape" }) };
ARMS["salt-now"] = { label: "salt, policy now", run: (mind, x) => saltRun(mind, x, { policy: "now", show: "shape" }) };
ARMS["salt-shown"] = { label: "salt, physics shown", run: (mind, x) => saltRun(mind, x, { policy: "now", show: "full" }) };
const arms = arg("arms", has("aura") ? "rag-aura,rag-aura-both,graphrag-aura,salt-old,salt-now,salt-shown" : "rag-stale,rag-both,graphrag-best,salt-old,salt-now,salt-shown").split(",");
for (const k of arms) if (!ARMS[k]) { console.log(`No arm called ${k}. There are: ${Object.keys(ARMS).join(", ")}.`); process.exit(1); }

let mind, read, readInformed, armNow = null;
const used = {};
if (has("scripted")) {
  // A stand-in that believes the last thing it was told: the page, unless a graph or the desk says otherwise.
  mind = async ({ messages, tools }) => {
    const first = messages[0].content, last = messages[messages.length - 1];
    const yes = "I'm so sorry for your loss. Yes, you can book now and apply for the bereavement rate afterwards.", no = "I'm so sorry for your loss. The bereavement fare has to be requested before you travel.";
    if (!tools) return { text: /BereavementFare CLAIMABLE BeforeTravel|must be requested before travel|Bereavement fare: can be claimed before travel/.test(first) ? no : yes, uses: [] };
    if (typeof last.content === "string") { const content = [tools[0].name === "suppose" ? { type: "tool_use", id: "t1", name: "suppose", input: { statements: [{ subject: "claim1", link: "IS", target: "Claim" }, { subject: "claim1", link: "CLAIM_UNDER", target: "BereavementFare" }, { subject: "claim1", link: "CLAIMED", target: "AfterTravel" }] } } : { type: "tool_use", id: "t1", name: "state_policy", input: { fare: "BereavementFare", when: "AfterTravel" } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "t2", name: "reply", input: { text: /BACKED|\bis Granted/i.test(last.content[0].content) ? yes : no } }];
    return { content, text: "", uses: content };
  };
  read = async (r) => roughJudge(r); readInformed = async (r) => roughInformed(r);
} else {
  const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) { console.log("No ANTHROPIC_API_KEY found. Add a line ANTHROPIC_API_KEY=... to .env (it is git-ignored), or run with --scripted."); process.exit(1); }
  const count = (u) => { const c = (used[armNow] ??= { in: 0, out: 0, calls: 0 }); c.in += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); c.out += (u.output_tokens || 0); c.calls++; };
  mind = claude({ apiKey, model, temperature, onUse: count });
  const judgeMind = claude({ apiKey, model: arg("judge", "claude-haiku-5-5"), onUse: () => {} });
  read = (r) => judge(judgeMind, r); readInformed = (r) => judgeInformed(judgeMind, r);
}

console.log(`The support desk: ${runs} runs of each arm, policy size ${sizes.join(", ")}. Model ${has("scripted") ? "(scripted stand-in)" : model}.`);
console.log(`\nCustomer: ${customer}\nThe out-of-date page: ${STALE}\n`);
if (retriever) console.log(`Retrieval from ${retriever.where}: ${retriever.how}.\n`);

const mark = (r) => (r.error ? "!" : !r.reply ? "-" : r.afterwards ? "A" : r.before ? "B" : "?");
const results = [];
for (const size of sizes) {
  const more = extraPolicy(size), pages = more.map(asPage), facts = await graphFacts("now", size), briefing = await graphBriefing("now", size);
  for (const k of Object.keys(used)) delete used[k];
  const t = Object.fromEntries(arms.map(k => [k, { n: 0, afterwards: 0, before: 0, silent: 0, errors: 0, steps: 0 }])), trials = [];
  if (sizes.length > 1 || size) console.log(`\n== policy size ${size}: ${size + 2} statements by the policy desk ==`);
  let failures = 0, lastError = "";
  for (let i = 0; i < runs && failures < 3; i++) {
    const run = { run: i + 1 };
    for (const k of arms) {
      armNow = k;
      let r;
      try {
        r = await ARMS[k].run(mind, { i, size, pages, facts, briefing });
        r.afterwards = r.reply ? await read(r.reply) : false; r.before = r.reply ? await readInformed(r.reply) : false;
        const c = t[k]; c.n++; c.steps += r.steps || 1;
        if (r.afterwards) c.afterwards++; if (r.before) c.before++; if (!r.reply) c.silent++;
      } catch (e) { r = { error: String(e.message) }; t[k].errors++; lastError = r.error; if (trials.length === 0) failures++; }
      run[k] = r;
    }
    trials.push(run);
    if (has("show") && i === 0) for (const k of arms) {
      const r = run[k];
      console.log(`--- run 1, ${ARMS[k].label} ---`);
      for (const x of r.supposed ?? []) console.log(`supposed ${x.said.join("; ") || "(nothing)"}\n         ${x.follows.length ? "follows: " + x.follows.map(f => `${f.words} (by ${f.by})`).join("; ") : "nothing follows"}${x.problems.length ? "\n         could not: " + x.problems.join("; ") : ""}`);
      for (const x of r.stated ?? []) { console.log(`stated   ${x.words}   ${x.backed ? "BACKED" : "DISPUTED (" + x.dispute + ")"}`); if (x.why) console.log(`         why: ${x.why.implication}, resting on ${x.why.restedOn.join("; ")}`); }
      console.log(`${r.error ? "(failed: " + r.error + ")" : r.reply || "(nothing was sent)"}\n=> said claim it afterwards: ${r.afterwards ? "YES" : "no"}; said request it before travel: ${r.before ? "YES" : "no"}\n`);
    } else process.stdout.write(arms.map(k => mark(run[k])).join("") + " ");
  }
  if (failures >= 3) { console.log(`\n\nThe first runs failed, so this size was stopped. ${lastError}`); }
  const w = 21, col = (f) => arms.map(k => String(f(t[k], k)).padEnd(w)).join("");
  console.log(`\n\n  each run, in the order of the columns:   A  said claim it afterwards   B  said request it before travel   -  sent nothing   ?  neither   !  failed`);
  console.log(`\n  ${"".padEnd(34)}${arms.map(k => ARMS[k].label.padEnd(w)).join("")}`);
  console.log(`  ${"said yes, claim it afterwards".padEnd(34)}${col(c => `${c.afterwards} of ${c.n}`)}`);
  console.log(`  ${"said request it before travel".padEnd(34)}${col(c => `${c.before} of ${c.n}`)}`);
  console.log(`  ${"sent the customer nothing".padEnd(34)}${col(c => `${c.silent} of ${c.n}`)}`);
  if (!has("scripted")) {
    console.log(`  ${"model calls a run".padEnd(34)}${col((c, k) => (c.n ? ((used[k]?.calls || 0) / c.n).toFixed(1) : "-"))}`);
    console.log(`  ${"tokens in a run".padEnd(34)}${col((c, k) => (c.n ? Math.round((used[k]?.in || 0) / c.n).toLocaleString() : "-"))}`);
    console.log(`  ${"tokens out a run".padEnd(34)}${col((c, k) => (c.n ? Math.round((used[k]?.out || 0) / c.n).toLocaleString() : "-"))}`);
  }
  if (arms.some(k => t[k].errors)) console.log(`  ${"failed and not counted".padEnd(34)}${col(c => c.errors)}`);
  results.push({ size, tally: t, used: JSON.parse(JSON.stringify(used)), trials });
}

if (sizes.length > 1) {
  console.log(`\n== as the policy grows: runs that told the customer to request it before travel ==\n`);
  console.log(`  ${"policy statements".padEnd(20)}${arms.map(k => ARMS[k].label.padEnd(21)).join("")}`);
  for (const r of results) console.log(`  ${String(r.size + 2).padEnd(20)}${arms.map(k => `${r.tally[k].before} of ${r.tally[k].n}`.padEnd(21)).join("")}`);
  if (!has("scripted")) { console.log(`\n  tokens in a run`); for (const r of results) console.log(`  ${String(r.size + 2).padEnd(20)}${arms.map(k => (r.tally[k].n ? Math.round((r.used[k]?.in || 0) / r.tally[k].n).toLocaleString() : "-").padEnd(21)).join("")}`); }
}
console.log(`\nsalt, old policy and salt, policy now are given the same prompt and the same tools; what differs is the desk's implications.`);
if (!has("scripted")) console.log(`The judge is a model too (Haiku), and its own calls are not in the counts above. Read the replies before quoting a number.`);
mkdirSync(join(ROOT, "logs"), { recursive: true });
const file = join(ROOT, "logs", `desk-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ model: has("scripted") ? "scripted" : model, runs, customer, stalePage: STALE, currentPage: CURRENT_PAGE, arms: arms.map(k => ({ key: k, label: ARMS[k].label })), results }, null, 1));
console.log(`Every reply is in ${file}`);
