// What if. Suppose some triples were so, and see what the rules would make
// of them, without saying anything to anyone.
//
// The supposing is done on a copy of the client's own chunk, by a client that
// exists only for the question. The copy is given the rules to run, settled,
// and then told the supposed triples; whatever the rules add after that is
// the answer. The copy is thrown away. Nothing is pushed, and the chunk the
// question was asked of is not touched.
//
// The supposed triples are written as [subject, PREDICATE, target]. A name
// already in the chunk means that thing; a name that is new stands for a new
// thing, and must be given a type by a triple of its own ([X, "IS", Type]).
// A target may be a number, or words in "quotes".
import { buildStandardLibrary, fireToQuiescence, cid, parseCid, canonBody, isText, text, engineName, ruleLabel } from "./neosalt.mjs";
import { applyPulled } from "./sync.mjs";

// A copy of a chunk, as a new client: everything it holds, in the order it learned it.
export function copyOf(g, author) { return copyInto(buildStandardLibrary(author), g); }
// Everything one chunk holds, told to another client as if it had pulled it.
export function copyInto(copy, g) {
  applyPulled(copy, g.contexts.map(c => {
    const p = typeof c.target === "string" && !isText(c.target) ? g.patterns.get(c.target) : null;
    return { author: c.author, pred: c.name, subject: c.subject, target: c.target, layer: c.layer, seq: c.seq, firing: c.firing ?? null,
      ...(p ? { targetBody: canonBody(p.body), targetLabel: p.label || "" } : {}),
      ...(g.patterns.has(c.subject) ? { subjectBody: canonBody(g.patterns.get(c.subject).body), subjectLabel: g.patterns.get(c.subject).label || "" } : {}) };
  }));
  return copy;
}

//   runs     whose rules the copy runs
//   prefer   authors whose things a bare name means, in order (the tank's, then the bundle's)
//   prepare  (copy) => void, to say things in the copy before it is settled
export function suppose(g, triples, { runs = [], prefer = [], author = "suppose", prepare = null, budget = { maxPasses: 12, maxNewConcepts: 400 } } = {}) {
  if (!Array.isArray(triples) || !triples.length || triples.some(t => !Array.isArray(t) || t.length !== 3)) return { error: "Suppose a list of triples, each [subject, PREDICATE, target]." };
  const copy = copyOf(g, author);
  for (const a of runs) copy.runs.add(a);
  const made = new Map();
  const typed = new Set(triples.filter(t => engineName(t[1]) === "is").map(t => String(t[0])));
  const find = (token, slot) => {
    if (typeof token === "number") return token;
    const s = String(token).trim();
    if (slot === "target" && /^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    if (slot === "target" && (/^".*"$/.test(s) || /\s/.test(s))) return text(s.replace(/^"|"$/g, ""));
    const [name, by] = s.split("@");
    for (const a of by ? [by] : prefer) if (copy.concepts.has(cid(name, a))) return cid(name, a);
    if (slot === "pred") return engineName(name) === "is" ? "IS" : null;
    if (made.has(name)) return made.get(name);
    if (!typed.has(s)) return null;
    try { made.set(name, copy.addConcept(name.replace(/[^A-Za-z0-9_-]/g, "_"), [], "content").id); } catch { return null; }
    return made.get(name);
  };
  try {
    if (prepare) prepare(copy, (token) => find(token, "subject"));
    fireToQuiescence(copy, budget);   // whatever was already waiting to be answered is not part of the answer
    const from = copy.contexts.length, fired = copy.firings.length, said = [];
    // (what a new thing is, first: a rule may want its type before anything else about it)
    for (const t of [...triples.filter(t => engineName(t[1]) === "is"), ...triples.filter(t => engineName(t[1]) !== "is")]) {
      const s = find(t[0], "subject"), p = find(t[1], "pred"), o = find(t[2], "target");
      if (s === null || typeof s !== "string") return { error: `Nothing is called ${t[0]}, and it is given no type. Say [${t[0]}, IS, SomeType] to suppose a new thing.` };
      if (p === null) return { error: `There is no predicate called ${t[1]}.` };
      if (o === null) return { error: `Nothing is called ${t[2]}.` };
      const c = copy.addContext(p, s, o, "content");
      if (c) said.push(c);
    }
    const r = fireToQuiescence(copy, budget);
    const added = copy.contexts.slice(from).filter(c => !said.includes(c));
    const rules = [...new Set(copy.firings.slice(fired).map(f => ruleLabel(copy, f.rule)))];
    return { copy, said, added, rules, settled: r.settled, halted: r.halted };
  } catch (e) { return { error: e.message }; }
}
