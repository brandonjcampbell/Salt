// A salt bundle, loaded into a graph; and what a graph's own author has said, pushed to the global graph.
//
// A bundle is JSON: concepts, contexts (links), patterns, implications, seed facts, and optionally lines that
// extend the formalism. loadBundle builds a graph holding all of it under one author: vocabulary and rules in the
// rule layer, seed facts in the content layer. Free text (titles, notes) is kept as text values; no rule reads them.
import { coin, extend } from "./formalism.mjs";
import { buildStandardLibrary, addImplication, parseCid, text, engineName } from "./neosalt.mjs";
import { pullInto, unpushed } from "./sync.mjs";

// Which of a bundle's types are things that happen is the bundle's to say: each such type IS Event.
// What an Event means is the engine's: see EVENTS in engine/neosalt.mjs.
const declaresEvent = (t) => engineName(t[1]) === "is" && t[2] === "Event";
export const eventTypes = (bundle) => bundle.seed.triples.filter(declaresEvent).map(t => t[0]);

export function loadBundle(bundle, author, { events = true } = {}) {
  if (!author) throw new Error("loadBundle: a bundle is loaded under an author");
  const g = buildStandardLibrary(author);
  const stats = { concepts: 0, triples: 0, text: 0, rules: 0 };
  // (a concept the engine already has, such as Event, is the engine's)
  for (const c of bundle.concepts) if (!g.resolve(c.name)) g.addConcept(c.name, [], "rule");
  for (const x of bundle.contexts) if (!g.resolve(x.name)) g.addConcept(x.name, ["Link"], "rule");
  // A BUNDLE MAY EXTEND THE FORMALISM. Each of its links is said to be a verb ("FEELS specifies is"), which makes
  // every statement made with one an existence, and so an assertion with an author. Beyond that the bundle may
  // carry lines of its own under `formalism`, in the formalism's notation. They are the bundle author's
  // statements; the fifty-six lines are untouched.
  for (const x of bundle.contexts) { const v = g.resolve(x.name); if (v && parseCid(v).author === author) coin(g, v, {}, author); }
  if (bundle.formalism) extend(g, bundle.formalism, author);
  // What sort of thing each predicate joins to what, said as facts, so a reader of the graph can tell how a
  // statement is put together without being told by anyone else.
  for (const k of ["TAKES_SUBJECT", "TAKES_TARGET"]) if (!g.resolve(k)) g.addConcept(k, ["Link"], "rule");
  for (const x of bundle.contexts) for (const [k, t] of [["TAKES_SUBJECT", x.subject_type], ["TAKES_TARGET", x.target_type]]) if (t && g.resolve(t)) g.addContext(k, x.name, t, "rule");
  for (const c of bundle.seed.concepts) { g.addConcept(c.name, c.types || [], "content"); stats.concepts++; }
  for (const [s, p, t] of bundle.seed.triples) {
    if (!events && declaresEvent([s, p, t])) { stats.undeclared = (stats.undeclared || 0) + 1; continue; }
    // (a target that names nothing is words: a title, a note, what the store says of a thing)
    if (typeof t === "string" && !g.resolve(t)) { g.addContext(p, s, text(t), "content"); stats.text++; continue; }
    g.addContext(p, s, t, "content"); stats.triples++;
  }
  const bodies = new Map(bundle.patterns.map(p => [p.name, p.body]));
  for (const r of bundle.implications) { addImplication(g, r.name, bodies.get(r.of), bodies.get(r.generates)); stats.rules++; }
  return { g, stats };
}

// Pushes what this graph's author has said and the global graph does not have yet, with the firings that made
// any of it and the author's own patterns, then pulls what everyone else has said.
export async function pushMine(graph, global, chunk = 400) {
  const mine = unpushed(graph);
  if (!mine.length) return 0;
  const ids = new Set(mine.map(c => c.firing).filter(Boolean));
  const firings = graph.firings.filter(f => ids.has(f.id))
    .map(f => ({ id: f.id, rule: f.rule, author: f.author, asOf: f.asOf, premises: f.premises, bindings: f.bindings }));
  const patterns = [...new Set(mine.flatMap(c => [c.subject, c.target]))].map(id => graph.patterns.get(id))
    .filter(p => p && p.author === graph.author).map(p => ({ id: p.id, body: p.body, label: p.label }));
  for (let i = 0; i < mine.length; i += chunk) {
    const part = mine.slice(i, i + chunk).map(c => ({ pred: c.name, subject: c.subject, target: c.target, layer: c.layer, firing: c.firing }));
    await global.push(graph.author, part, i === 0 ? firings : [], i === 0 ? patterns : []);
  }
  await pullInto(graph, global);
  return mine.length;
}
