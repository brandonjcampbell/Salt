// Per-draft, per-finding view of one comparison run, for the explainer's horserace scene.
// Pairs each arm's reported violations with the gold the same way score() in arms.mjs does,
// and checks the pairing against score() before writing anything.
// usage: node scripts/deid-race.mjs demo/deid/runs/compare-<when>.json > demo/deid/race.json
import fs from "node:fs";
import path from "node:path";
import { score } from "../demo/deid/arms.mjs";
import { CLAUSES } from "../demo/deid/deid.physics.mjs";

const file = process.argv[2];
const run = JSON.parse(fs.readFileSync(file, "utf8"));
const DRAFTS = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "../demo/deid/drafts");

// the same helpers as arms.mjs
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
const overlaps = (a, b) => { a = norm(a); b = norm(b); return !!(a && b && (a.includes(b) || b.includes(a))); };
const clausePath = (s) => String(s).replace(/§|\s/g, "").replace(/^45CFR/i, "");
const cfrMatch = (reported, goldName) => { const g = CLAUSES[goldName]?.cfr ?? "", r = clausePath(reported); return !!r && (g.startsWith(r) || r.startsWith(g)); };

function pair(draft, violations) {
  const gold = draft.gold.observations.map((o) => ({ ...o, hit: null })), used = new Set();
  const exact = (a, b) => norm(a) === norm(b);
  for (const pass of [(g, v) => exact(g.value, v.span), (g, v) => overlaps(g.value, v.span) && (!g.violation || cfrMatch(v.clause, g.violation)), (g, v) => overlaps(g.value, v.span)])
    for (const g of gold) { if (g.hit) continue; const i = violations.findIndex((v, j) => !used.has(j) && pass(g, v)); if (i >= 0) { g.hit = violations[i]; used.add(i); } }
  const cells = gold.map((g) => {
    const v = g.hit;
    if (!g.violation) return v ? { st: "fp", v } : { st: "clear" };
    if (!v) return { st: "miss" };
    return cfrMatch(v.clause, g.violation) ? { st: "hit", v } : { st: "wrong", v };
  });
  const extra = [];
  violations.forEach((v, j) => { if (used.has(j)) return;
    const g = gold.find((x) => overlaps(x.value, v.span));
    if (g && g.hit && g.violation && cfrMatch(v.clause, g.violation)) return;   // a duplicate, not counted
    extra.push(v); });
  return { cells, extra };
}

const slim = (v) => v && { span: v.span, clause: v.clause, reason: v.reason ?? null, name: v.name ?? null, observation: v.observation ?? null };
const arms = [...new Set(run.results.map((r) => r.arm))], ids = [...new Set(run.results.map((r) => r.draft))];
const out = { source: path.basename(file), when: run.when, model: run.model, runs: run.runs, arms, totals: run.totals, drafts: [] };
let checked = 0;
for (const id of ids) {
  const d = JSON.parse(fs.readFileSync(path.join(DRAFTS, id + ".json"), "utf8"));
  const D = { id, title: d.title, text: d.text, traps: d.gold.traps ?? [], gold: d.gold.observations.map((o) => ({ type: o.type, value: o.value, violation: o.violation, why: o.why ?? null })), arms: {} };
  for (const arm of arms) {
    D.arms[arm] = run.results.filter((r) => r.arm === arm && r.draft === id).sort((a, b) => a.run - b.run).map((r) => {
      const p = pair(d, r.violations), s = score(d, r.violations);
      const right = p.cells.filter((c) => c.st === "hit").length, wrong = p.cells.filter((c) => c.st === "wrong").length;
      const fp = p.cells.filter((c) => c.st === "fp").length + p.extra.length;
      if (right !== s.right || wrong !== s.wrongClause || fp !== s.falsePos) throw new Error(`pairing disagrees with score() on ${arm}/${id}/run ${r.run}`);
      checked++;
      return { run: r.run, cells: p.cells.map((c) => ({ st: c.st, v: slim(c.v) })), extra: p.extra.map(slim), right, wrong, fp, expected: s.expected,
        observations: r.observations ? r.observations.map((o) => ({ id: o.id, type: o.type, span: o.span, resolved: o.resolved ?? null })) : null };
    });
  }
  out.drafts.push(D);
}
console.error(`${checked} results paired; every one agrees with score()`);
process.stdout.write(JSON.stringify(out));
