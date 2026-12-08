// The reader against the six drafts, scored against gold, then through the physics.
//
//   node scripts/deid-read.mjs                 Haiku, one pass over every draft (needs ANTHROPIC_API_KEY in .env)
//   node scripts/deid-read.mjs --model claude-sonnet-5-5 --only referral --runs 3
//
// Writes demo/deid/runs/<stamp>.json: every observation the reader made, what gold expected, and the violations.
import { mkdirSync, writeFileSync } from "node:fs";
import { fireToQuiescence, parseCid } from "../engine/neosalt.mjs";
import { loadBundle } from "../engine/bundle.mjs";
import { claude } from "../demo/desk/desk.mjs";
import { bundle, WORLD, AUTHOR, CLAUSES } from "../demo/deid/deid.physics.mjs";
import { drafts, read, assertObservations } from "../demo/deid/reader.mjs";

const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
const apiKey = process.env.ANTHROPIC_API_KEY; if (!apiKey) { console.log("No ANTHROPIC_API_KEY in .env"); process.exit(1); }
const model = arg("model", "claude-haiku-5-5"), runs = Number(arg("runs", 1)), only = arg("only", null);
let tokens = { in: 0, out: 0, calls: 0 };
const mind = claude({ apiKey, model, onUse: (u) => { tokens.calls++; tokens.in += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0); tokens.out += u.output_tokens || 0; } });
const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
const overlaps = (a, b) => { a = norm(a); b = norm(b); return a && b && (a.includes(b) || b.includes(a)); };

function world() { const { g } = loadBundle(bundle(), AUTHOR); for (const [who, w] of Object.entries(WORLD)) { for (const c of w.concepts) g.addConcept(c.name, c.types, "content", who); for (const [s, p, t] of w.triples) g.addContext(p, s, t, "content", who); } return g; }

const out = { model, runs, when: new Date().toISOString(), drafts: [] };
const totals = { gold: 0, found: 0, extra: 0, typeWrong: 0, violGold: 0, violGot: 0, violRight: 0, violExtra: 0 };
for (const d of drafts()) {
  if (only && d.id !== only) continue;
  for (let r = 0; r < runs; r++) {
    const obs = await read(mind, d);
    // score observations: each gold matched by span overlap; type agreement counted separately
    const gold = d.gold.observations.map(o => ({ ...o, matched: null }));
    const extra = [];
    for (const o of obs) { const m = gold.find(x => !x.matched && overlaps(x.value, o.span)); if (m) { m.matched = o; } else extra.push(o); }
    const found = gold.filter(x => x.matched).length, typeWrong = gold.filter(x => x.matched && x.matched.type !== x.type).length;
    // physics on what the reader actually said
    const g = world(); assertObservations(g, d, obs); const before = g.contexts.length; fireToQuiescence(g);
    const got = {}; for (const c of g.contexts.slice(before)) if (bare(c.name) === "VIOLATES") { const f = g.contexts.find(x => x.subject === c.subject && bare(x.name) === "FROM"); if (f) got[bare(f.target)] = bare(c.target); }
    // violations vs gold: by the gold observation each reader observation matched
    const byObs = new Map(obs.map(o => [o.id, o])); let violRight = 0, violExtra = 0;
    const violGold = gold.filter(x => x.violation && !/Cypher profile only/.test(x.why ?? "")).length;
    for (const [oid, clause] of Object.entries(got)) { const o = byObs.get(oid), gm = gold.find(x => x.matched === o); if (gm && gm.violation === clause) violRight++; else if (!gm || !gm.violation) violExtra++; }
    const missed = gold.filter(x => x.violation && !/Cypher profile only/.test(x.why ?? "") && !(x.matched && got[x.matched.id] === x.violation));
    console.log(`\n${d.id} (run ${r + 1}): reader found ${found}/${gold.length} gold spans (${typeWrong} wrong type), ${extra.length} extra; violations ${violRight}/${violGold} right, ${violExtra} false${missed.length ? `; missed: ${missed.map(x => `${x.type} "${x.value}"`).join(", ")}` : ""}`);
    for (const o of extra) console.log(`   extra: ${o.type.padEnd(20)} "${o.span}"${got[o.id] ? `  -> ${got[o.id]} (FALSE POSITIVE)` : "  -> nothing fired"}`);
    for (const x of gold.filter(x => x.matched && x.matched.type !== x.type)) console.log(`   type:  "${x.value}" gold ${x.type}, reader ${x.matched.type}`);
    Object.assign(totals, { gold: totals.gold + gold.length, found: totals.found + found, extra: totals.extra + extra.length, typeWrong: totals.typeWrong + typeWrong, violGold: totals.violGold + violGold, violGot: totals.violGot + Object.keys(got).length, violRight: totals.violRight + violRight, violExtra: totals.violExtra + violExtra });
    out.drafts.push({ id: d.id, run: r + 1, observations: obs, violations: got, gold: gold.map(x => ({ type: x.type, value: x.value, violation: x.violation, matched: x.matched?.id ?? null })) });
  }
}
console.log(`\nTOTAL: spans ${totals.found}/${totals.gold} found, ${totals.extra} extra, ${totals.typeWrong} wrong type; violations ${totals.violRight}/${totals.violGold} right, ${totals.violExtra} false positives; ${tokens.calls} calls, ${tokens.in} in / ${tokens.out} out`);
mkdirSync(new URL("../demo/deid/runs/", import.meta.url), { recursive: true });
const stamp = out.when.replace(/[:.]/g, "-"); writeFileSync(new URL(`../demo/deid/runs/${stamp}.json`, import.meta.url), JSON.stringify({ ...out, totals, tokens }, null, 1));
console.log(`written demo/deid/runs/${stamp}.json`);
