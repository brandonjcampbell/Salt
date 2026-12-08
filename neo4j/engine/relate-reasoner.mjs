// Reasoning in Relate. A client's rules, run as Cypher against its own local
// graph database, in place of NeoSalt's JavaScript matcher.
//
// The client's chunk stays what it is: the graph it pulled, in the order it
// learned it, and what it pushes. What changes is where the thinking is done.
// Everything the chunk holds is mirrored into a Relate database, in the same
// order, under each triple's own author. When the client is to settle, each
// rule is asked as a Cypher query there (engine/cypher-rules.mjs), and what a
// rule adds is written to both: to Relate, so the next query sees it, and to
// the chunk, with the firing and the triples it rested on, so it is pushed and
// can be traced exactly as before.
//
//   const r = relateReasoner({ relate, path, graph, rules });
//   await r.settle();          // mirror what is new, fire to a fixed point
//   r.query(cypherText)        // read the local graph
//
// Words are mirrored too (a Value node with `text`): no rule reads them, but
// whoever asks the local graph a question in Cypher may. ask() is for that:
// it refuses anything the rule profile refuses (a write, a reach outside the
// graph, time or chance) and anything Relate itself does not call a read.
import { openCypherStore } from "./cypher-store.mjs";
import { fireRules, valueId, checkProfile, rewriteFriendly, translate, prepareRule } from "./cypher-rules.mjs";
import { nounVerbs } from "./formalism.mjs";
import { cid, parseCid, firingId, isText, isCid, relationshipName, engineName, Runner, ruleLabel, ruleNamed } from "./neosalt.mjs";

// HOW THIS RUNNER EVALUATES IMPLIES. The rules are read from the graph, the same way the Salt Runner reads them:
// every implies statement between two patterns that is held, that its author has not superseded, and that runs
// here (this client's own, or included by a scope this client authored). Each is written as Cypher from its two
// patterns. Nothing is taken from a bundle file: a rule that is not stated in the graph does not run, and one
// that is superseded or no longer included stops. A rule's name is a label; one with no name goes by its
// statement's id.
const written = (body) => {
  const tok = (t) => {
    if (typeof t !== "string") return t;
    const i = t.indexOf(":");
    if (i > 0 && !isCid(t)) { const type = t.slice(i + 1); return `${t.slice(0, i)}:${isCid(type) ? parseCid(type).name : type}`; }
    return isCid(t) ? parseCid(t).name : t;
  };
  return body.map(c => c[0] === "NOT" ? ["NOT", tok(c[1]), tok(c[2]), tok(c[3]), ...c.slice(4)] : c[0] === "NEQ" || c[0] === "LT" ? c.slice() : c[0] === "MINT" ? ["MINT", tok(c[1])] : [tok(c[0]), tok(c[1]), tok(c[2]), ...c.slice(3)]);
};
export function rulesFromGraph(g, { predicates = "type", style = {}, seen = new Map() } = {}) {
  const out = [];
  style = { ...style, nouns: { ...nounVerbs(g), ...(style.nouns || {}) } };
  for (const r of new Runner(g).implications()) {
    if (!seen.has(r.id)) {
      const of = g.patterns.get(r.of), gen = g.patterns.get(r.gen), { author } = parseCid(r.id);
      // (a rule goes to the database under its label, or under its statement's id where two rules share one)
      const label = ruleLabel(g, r.id), name = [...seen.values()].some(x => x.name === label) ? parseCid(r.id).name : label;
      seen.set(r.id, Object.assign(prepareRule(translate(name, written(of.body), written(gen.body), author, style), predicates), { id: r.id }));
    }
    out.push(seen.get(r.id));
  }
  return out;
}

// `plain` mirrors without saying which firing each triple came from, which lets a whole pull go over in a few large
// writes instead of one for every firing: for a copy that is only ever asked questions.
// `rules` may be given, as before (a bundle's rules, already written as Cypher). Left out, the rules are read from
// the graph each time the client settles.
export function relateReasoner({ relate, path, graph: g, rules = null, style = { not: "pattern", types: "match" }, vocabulary = "game", plain = false }) {
  const fromGraph = new Map(), ruleIds = new Map();
  const store = openCypherStore({ relate, path, author: g.author, predicates: "type", vocabulary });
  const keyOf = new Map();          // a triple's key in Relate -> its key in the chunk
  const stats = { mirrored: 0, text: 0, fires: 0, queries: 0, ms: 0, settles: 0 };
  let at = 0;                       // how much of the chunk is in Relate
  const bare = (id) => parseCid(id).name;
  const relateKey = (author, pred, s, t) => `${author}|${pred}|${s}|${typeof t === "number" ? valueId(t) : t}`;

  // What the chunk has learned since last time goes into Relate, in order, each triple under its own author.
  function mirror() {
    let run = [], who = null, why = null;
    const flush = () => { if (run.length) store.assert(run, why, who); run = []; };
    for (; at < g.contexts.length; at++) {
      const c = g.contexts[at];
      if (c.inRelate) continue;
      if (isText(c.target)) stats.text++;
      if (typeof c.target === "string" && g.patterns.has(c.target)) continue;       // a rule's body is not a fact
      const pred = bare(c.name);
      if (pred.startsWith("SALT_")) continue;
      const firing = plain ? null : c.firing ?? null;
      if (c.author !== who || firing !== why || run.length >= 2000) { flush(); who = c.author; why = firing; }
      run.push([c.subject, pred, c.target, g.relationshipOf(c)]);
      keyOf.set(relateKey(c.author, pred, c.subject, c.target), c.key());
      c.inRelate = true; stats.mirrored++;
    }
    flush();
  }

  // The store the rules write through: what they add goes to Relate and to the chunk alike.
  let made = [];
  const ensure = (id) => { if (typeof id === "string" && !g.concepts.has(id) && !g.patterns.has(id)) { const { name, author } = parseCid(id); g.addConcept(name, [], "content", author); } };
  const both = Object.assign(Object.create(store), {
    assert(triples, firing) {
      store.assert(triples.map(([s, pred, t]) => [s, pred, t, cid(relationshipName(engineName(pred) === "is" ? cid("IS", "salt") : cid(pred, vocabulary), s, t), g.author)]), firing, g.author);
      for (const [s, pred, t] of triples) {
        ensure(s); ensure(t);
        const c = g.addContext(engineName(pred) === "is" ? "IS" : cid(pred, vocabulary), s, t, "content");
        if (!c) continue;
        c.inRelate = true; made.push(c);
        keyOf.set(relateKey(g.author, pred, s, t), c.key());
      }
    },
    recordFiring({ id, rule, premises, row }) {
      store.recordFiring({ id, rule, premises, row });
      // the same firing as the chunk tells it: the rule, what it rested on (by the chunk's own keys), what it bound
      const bindings = Object.fromEntries(Object.entries(row).filter(([k]) => k !== "premises"));
      const firing = { rule: ruleIds.get(rule) ?? ruleNamed(g, rule, vocabulary) ?? cid(rule, vocabulary), author: g.author, asOf: g.asOf, premises: premises.map(k => keyOf.get(k) ?? k), bindings };
      firing.id = firingId(firing);
      g.firings.push(firing);
      for (const c of made) c.firing = firing.id;
      made = [];
    },
  });

  async function settle({ maxPasses = 20 } = {}) {
    const t = performance.now(), q0 = store.stats.queries;
    mirror();
    const now = rules ?? rulesFromGraph(g, { predicates: store.predicates, style, seen: fromGraph });
    for (const x of now) if (x.id) ruleIds.set(x.name, x.id);
    const r = await fireRules(both, now, { maxPasses });
    at = g.contexts.length;
    stats.fires += r.fires; stats.settles++; stats.queries += store.stats.queries - q0; stats.ms += performance.now() - t;
    return r;
  }
  // A question may name a predicate by the engine's old word, -[:IS]->. The database keeps the formalism's word,
  // so each predicate named is turned to it (and quoted) before the question is put. Text that cannot be read
  // as Cypher is passed as it is, for the database to refuse in its own words.
  const inWords = (text) => { try { return rewriteFriendly(String(text), "type"); } catch { return text; } };
  // A question of the local graph, from someone who may only read. Returns { rows } or { refused }.
  function ask(text, { limit = 60 } = {}) {
    const problems = checkProfile(String(text ?? ""));
    if (problems.length) return { refused: problems.slice(0, 4).join("; ") };
    if (store.onlyReads(inWords(text)) === false) return { refused: "Relate says this query does more than read" };
    try { const rows = store.query(inWords(text), { me: g.author }); return { rows: rows.slice(0, limit), more: Math.max(0, rows.length - limit) }; }
    catch (e) { return { refused: String(e.message).split("\n")[0].slice(0, 300) }; }
  }
  return { store, stats, settle, mirror, ask, query: (text, params) => store.query(inWords(text), params), onlyReads: (text) => store.onlyReads(inWords(text)) };
}
