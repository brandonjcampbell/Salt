// A decision record kept by several reviewers, each a client of its own with its own chunk of the graph.
//
// What is said:   ann   Datastore CHOOSES Postgres                    a statement: a relationship, r
//                 cara  cara VOUCHES r                                a triple about a triple
//                 bob   bob DOUBTS r                                  another; itself a relationship, d
//                 bob   d BECAUSE "..."                               and a triple about that one
// What follows:   a vouch and a doubt over one statement open a Dispute; whoever concedes settles it.
//
// Every reviewer runs the same implications over what it has pulled. Nobody is the server of the rules:
// whichever reviewer syncs next carries the record forward, and the others pull what it derived.
import { readFileSync } from "node:fs";
import { nounVerbsOf } from "../../engine/formalism.mjs";
import { buildStandardLibrary, fireToQuiescence, matchBody, resolveBody, parseCid, cid, text, textOf, isText, ruleLabel } from "../../engine/neosalt.mjs";
import { pullInto } from "../../engine/sync.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { pushMine } from "../../engine/bundle.mjs";
import { translate, prepareRule } from "../../engine/cypher-rules.mjs";

export const AUTHOR = "review";
export const bundle = () => JSON.parse(readFileSync(new URL("./review.salt.json", import.meta.url), "utf8"));

// Puts the bundle in the global graph: its concepts, links, patterns and implications. Safe to repeat.
export async function publish(global, b = bundle()) {
  const { g } = loadBundle(b, AUTHOR);
  return pushMine(g, global);
}
// The bundle's implications as Cypher, for a reviewer that reasons in Relate.
export function cypherRules(b = bundle()) {
  const bodies = new Map(b.patterns.map(p => [p.name, p.body]));
  return b.implications.map(r => prepareRule(translate(r.name, bodies.get(r.of), bodies.get(r.generates), AUTHOR, { not: "pattern", types: "match", nouns: nounVerbsOf(b.formalism) }), "type"));   // (a statement asked for by its noun is, in the database, a record whose verb is that noun's)
}

const bare = (id) => (typeof id === "string" ? (isText(id) ? textOf(id) : parseCid(id).name) : id);

// One reviewer. `reason(graph)` may return something with settle() (a Relate reasoner) to think there instead.
export async function reviewer(name, global, { reason = null, b = bundle() } = {}) {
  const g = buildStandardLibrary(name);
  g.runs.add(AUTHOR);
  await pullInto(g, global);
  const V = (n) => g.resolve(n) ?? cid(n, AUTHOR);
  const me = g.addConcept(name, [V("Reviewer")], "content").id;
  const reasoner = reason ? reason(g) : null;
  const views = new Map(b.patterns.map(p => [p.name, p.body]));
  const say = (pred, s, t) => g.addContext(V(pred), s, t, "content");
  const R = {
    name, me, graph: g,
    // Pull what the others said, work out what follows, push what is mine. One call; any reviewer may make it.
    async sync() {
      await pullInto(g, global);
      const run = reasoner ? await reasoner.settle() : fireToQuiescence(g);
      const pushed = await pushMine(g, global);
      return { fires: run.fires ?? run.fired ?? 0, pushed };
    },
    // Say what a decision chooses. Returns the relationship that statement is.
    state(decision, option) { return g.relationshipOf(say("CHOOSES", V(decision), V(option))); },
    vouch(rel) { return g.relationshipOf(say("VOUCHES", me, rel)); },
    doubt(rel, why = null) {
      const d = g.relationshipOf(say("DOUBTS", me, rel));
      if (why) say("BECAUSE", d, text(why));
      return d;
    },
    concede(dispute) { return g.relationshipOf(say("CONCEDES", me, dispute)); },
    // A named pattern of the bundle, asked of this reviewer's own chunk.
    ask(view) { return matchBody(g, resolveBody(g, views.get(view), AUTHOR)); },
    // A relationship in words, with who said it.
    words(rel) {
      const c = g.relationship(rel);
      if (!c) return `${bare(rel)} (not here yet)`;
      const end = (x) => (g.relationship(x) ? `[${R.words(x)}]` : isText(x) ? JSON.stringify(textOf(x)) : bare(x));
      return `${c.author}: ${end(c.subject)} ${bare(c.name)} ${end(c.target)}`;
    },
    // Say what is mine without working anything out: a reviewer who only speaks.
    async post() { await pullInto(g, global); return pushMine(g, global); },
    // Why a derived triple is here: the implication that made it, who fired it, and what it rested on. Asked of
    // this chunk if the firing was made here, and of the global graph if another reviewer made it.
    async why(pred, subject) {
      const c = g.contextsFrom(subject, V(pred))[0];
      if (!c || !c.firing) return null;
      const say = (k) => { const p = g.getContext(k); return p ? R.words(g.relationshipOf(p)) : k; };
      const mine = g.firings.find(x => x.id === c.firing);
      if (mine) return { implication: ruleLabel(g, mine.rule), firedBy: mine.author, restedOn: mine.premises.map(say) };
      const f = await global.firing(c.firing);
      if (!f) return { implication: null, firedBy: c.author, restedOn: [] };
      const rows = await global.premises(c.firing);
      return { implication: ruleLabel(g, f.rule), firedBy: f.author ?? c.author, restedOn: rows.map(t => say(`${t.author}|${t.pred}|${t.subject}|${t.target}`)) };
    },
    disputes() { return g.contextsNamed(V("DISPUTE_OVER")).map(c => ({ dispute: c.subject, over: c.target, by: c.author })); },
    because(rel) { return g.contextsFrom(rel, V("BECAUSE")).map(c => bare(c.target)); },
    bare,
  };
  return R;
}
