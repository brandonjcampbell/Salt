// A hard-number check of the Salt Runner against the airline's specification, with no LLM in it.
//
//   node scripts/evaluate.mjs                 20,000 generated cases
//   node scripts/evaluate.mjs --cases 2000    fewer
//   node scripts/evaluate.mjs --seed 7        a different set (the same seed gives the same cases, on any commit)
//   node scripts/evaluate.mjs --json          the result as one line of JSON, for comparing two commits
//
// The specification (demo/policy/spec.mjs) works out the answer to any case by itself: decide(case). The salt
// is the same policy written as patterns and implications. Here a case is generated, said to the runner as the
// statements a bot would suppose (statementsFor), and the runner's verdict is set beside the specification's.
// Cases are made from the worked examples and the 53 questions: one of them is taken and one to three of its
// facts are changed to other values that occur for that kind of request (a number also to one more or one less,
// to sit on the thresholds), in any of the 16 markets.
// What this does not measure: whether an LLM supposes the right statements, or tells the customer the truth.
import { performance } from "node:perf_hooks";
import { MARKETS, decide } from "../demo/policy/spec.mjs";
import { EXAMPLES, QUESTIONS, statementsFor } from "../demo/policy/model.mjs";
import { supposer } from "../demo/policy/arms.mjs";
const TOPICS = Object.keys(EXAMPLES);

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const N = Number(arg("cases", 20000)), SEED = Number(arg("seed", 1)), JSON_OUT = process.argv.includes("--json");
// (a small seeded generator, so the same cases are made everywhere)
let state = SEED >>> 0;
const rnd = () => { state = (state + 0x6D2B79F5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];

// For each kind of request: the cases known, and every value each fact takes among them (numbers also one either side).
const bases = new Map(TOPICS.map(t => [t, []])), values = new Map(TOPICS.map(t => [t, new Map()]));
const note = (kind, c) => {
  if (!bases.has(kind)) return;
  const { market, kind: _k, ...facts } = c; bases.get(kind).push(facts);
  for (const [k, v] of Object.entries(facts)) { const set = values.get(kind).get(k) ?? values.get(kind).set(k, new Set()).get(k); set.add(v); if (typeof v === "number") { set.add(v + 1); if (v > 1) set.add(v - 1); } }   // (never a made-up 0: for days after travel, 0 means "before travel", which is a different fact)
};
for (const t of TOPICS) for (const [, c] of EXAMPLES[t] ?? []) note(t, c);
for (const q of QUESTIONS) note(q.case.kind, q.case);

const suppose = await supposer();
const out = { cases: N, seed: SEED, agree: 0, disagree: 0, granted: 0, notStated: 0, problems: 0, wrongKind: 0, ms: 0, examples: [] };
const byTopic = new Map(TOPICS.map(t => [t, { n: 0, agree: 0 }]));
for (let i = 0; i < N; i++) {
  const kind = pick(TOPICS), market = pick(MARKETS).name, c = { market, kind, ...pick(bases.get(kind)) };
  for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) { const [field, set] = pick([...values.get(kind)]); c[field] = pick([...set]); }
  let d, s;
  try { d = decide(c); s = statementsFor(c); } catch { out.notStated++; continue; }
  const t0 = performance.now(), r = await suppose(s); out.ms += performance.now() - t0;
  if (r.problems.length) { out.problems++; continue; }
  const granted = r.follows.some(f => / is Granted$/i.test(f.words));
  const same = granted === d.granted && (!d.granted || !d.as || r.follows.some(f => f.words.endsWith(" " + d.as)));
  if (granted !== d.granted) { out.disagree++; if (out.examples.length < 10) out.examples.push({ case: c, specification: d, runner: r.follows.map(f => f.words) }); }
  else if (!same) { out.wrongKind++; if (out.examples.length < 10) out.examples.push({ case: c, specification: d, runner: r.follows.map(f => f.words) }); }
  else out.agree++;
  if (d.granted) out.granted++;
  const b = byTopic.get(kind); b.n++; if (same) b.agree++;
}
out.compared = out.agree + out.disagree + out.wrongKind;
out.msEach = out.compared ? out.ms / (out.compared + out.problems) : 0;
if (JSON_OUT) { console.log(JSON.stringify({ ...out, byTopic: Object.fromEntries(byTopic) })); process.exit(0); }
console.log(`The Salt Runner against the airline's specification. ${N} generated cases, seed ${SEED}. No LLM.\n`);
console.log(`  compared                         ${out.compared}`);
console.log(`  runner agrees with the spec      ${out.agree}   (${(100 * out.agree / Math.max(1, out.compared)).toFixed(3)}%)`);
console.log(`  runner disagrees                 ${out.disagree}`);
console.log(`  granted, but as the wrong thing  ${out.wrongKind}`);
console.log(`  of those compared, granted       ${out.granted}   (${(100 * out.granted / Math.max(1, out.compared)).toFixed(1)}%: the cases are not all one answer)`);
console.log(`  could not be said as statements  ${out.notStated}`);
console.log(`  said, but refused as ill-formed  ${out.problems}`);
console.log(`  time to answer one               ${out.msEach.toFixed(2)} ms\n`);
console.log("  by kind of request: agreed of compared");
for (const [t, b] of byTopic) console.log(`    ${t.padEnd(12)} ${String(b.agree).padStart(5)} of ${String(b.n).padEnd(5)}`);
for (const e of out.examples) console.log("\n  DISAGREES:", JSON.stringify(e));
