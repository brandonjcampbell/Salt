// The Review demo: three reviewers keep one decision record, each from a chunk of its own.
//
//   node scripts/review.mjs              in memory: nothing leaves this machine
//   node scripts/review.mjs --relate     each reviewer reasons in a local Relate database (the implications as Cypher)
//   node scripts/review.mjs --aura       the record is kept in Aura (reads .env); reviewers are named for this run
//   node scripts/review.mjs --overturn   the voucher concedes instead of the doubter
//
// What it shows: a triple said of a triple (a doubt of a statement, and a reason for the doubt); an implication
// that rests on the statement itself; a record that moves on with whichever reviewer is there; and "why is this
// here" answered as a walk from a derived triple back to what three people said.
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryGlobal } from "../engine/sync.mjs";
import { publish, reviewer, cypherRules, AUTHOR } from "../demo/review/review.mjs";

const has = (f) => process.argv.includes("--" + f);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), RUN = Date.now().toString(36);
let global, where, tag = "";
if (has("aura")) {
  const { loadEnv, connect } = await import("../server/aura.mjs"); loadEnv();
  const { auraGlobal } = await import("../server/push.mjs");
  global = auraGlobal(connect()); where = "Aura"; tag = "-" + RUN;
} else { global = memoryGlobal(); where = "memory"; }

let reason = null, how = "the engine's own matcher";
if (has("relate")) {
  const { createRequire } = await import("node:module");
  let relate;
  try { relate = createRequire(import.meta.url)("@relate/relate"); }
  catch (e) { console.log("Relate could not be loaded: " + String(e.message).split("\n")[0]); process.exit(2); }
  const { relateReasoner } = await import("../engine/relate-reasoner.mjs");
  mkdirSync(join(ROOT, "chunks"), { recursive: true });
  const rules = cypherRules();
  reason = (g) => relateReasoner({ relate, path: join(ROOT, "chunks", `review-${g.author}-${RUN}.rl`), graph: g, rules, vocabulary: AUTHOR });
  how = "Cypher in a local Relate database";
  console.log("OpenDispute, as Relate is asked it:\n\n" + rules[0].match.split("\n").map(l => "    " + l).join("\n") + "\n");
}

const say = (who, what) => console.log(`  ${who.padEnd(5)} ${what}`);
const step = (t) => console.log(`\n${t}`);
console.log(`The record is kept in ${where}. Each reviewer reasons with ${how}.`);

await publish(global);
const names = ["ann", "bob", "cara"].map(n => n + tag);
const [ann, bob, cara] = await Promise.all(names.map(n => reviewer(n, global, { reason })));
const short = (s) => s.replaceAll(tag, "");

step("1. Ann states what the decision chooses.");
const r = ann.state("Datastore", "Postgres"); await ann.sync();
say("ann", short(ann.words(r)));

step("2. Cara vouches for that statement, and leaves. She works nothing out.");
await cara.post(); const v = cara.vouch(r); await cara.post();
say("cara", short(cara.words(v)));

step("3. Bob doubts it, says why, and leaves too. The reason is said of the doubt itself.");
await bob.post(); const d = bob.doubt(r, "nobody on call has run it in production"); await bob.post();
say("bob", short(bob.words(d)));
say("bob", `[that doubt] BECAUSE ${JSON.stringify(bob.because(d)[0])}`);
say("", `disputes anyone knows of: ${bob.disputes().length}`);

step("4. Ann comes back. Hers is the only chunk running, and the record moves on.");
await ann.sync();
const [x] = ann.disputes();
say("ann", `${ann.bare(x.dispute)} DISPUTE_OVER [${short(ann.words(x.over))}]   (worked out by ${short(x.by)})`);
const why = await ann.why("DISPUTE_OVER", x.dispute);
say("", `why: ${why.implication}, resting on`);
for (const w of why.restedOn) say("", "   " + short(w));

const yielder = has("overturn") ? cara : bob, outcome = has("overturn") ? "OVERTURNS" : "UPHOLDS";
step(`5. ${has("overturn") ? "Cara" : "Bob"} pulls, sees the dispute, and concedes.`);
await yielder.sync(); yielder.concede(yielder.disputes()[0].dispute); await yielder.sync();
const end = await yielder.why(outcome, x.dispute);
say(short(yielder.name), `${yielder.bare(x.dispute)} ${outcome} [${short(yielder.words(r))}]   (${end.implication})`);

step("6. What each reviewer's own chunk now says.");
for (const p of [ann, bob, cara]) {
  await p.post();
  const standing = p.ask("Standing").map(b => `${p.bare(b.d)} CHOOSES ${p.bare(b.o)}`);
  say(short(p.name), `stated ${p.ask("Stated").length}, standing ${standing.length ? standing.join("; ") : "nothing"}, open disputes ${p.ask("OpenDisputes").length}, triples held ${p.graph.contexts.length}`);
}
console.log(`\nNothing was changed or deleted to get here: every line above is still in the record, with its author.`);
if (has("aura")) {
  console.log(`\nIn Aura, the doubt and what it is of:\n
  MATCH (k)-[:DOUBTS]->(r:Relationship)-[:SALT_OF]->(d), (r)-[:SALT_TO]->(o)
  WHERE k.author = '${bob.name}'
  RETURN k.name AS doubter, r.author AS stated_by, d.name AS decision, r.pred AS link, o.name AS option`);
  process.exit(0);
}
