// THE FORMALISM. Fifty-two lines in the notation they define, stated in every graph by the engine and read back
// from the graph. Nothing here is a table of behaviour: what a statement's product is, what narrows what, what
// counts as a verb, and whether a statement has an author, are all answered from the lines once they are
// published. Take a line out and the behaviour it gives goes with it.
//
// Lines 1 to 42 are the core. Lines 43 to 52 are the assertion package: an ontology could leave it out, and
// Salt cannot. `buildStandardLibrary(author, { assertion: false })` publishes the core alone.
//
// The lines are read by a grammar (below), written on 29 November 2026 to test how well they stand. All 52
// parse, each one way. See docs/FORMALISM-REVIEW.md.
import { ENGINE_AUTHOR, cid, parseCid, text, isText, textOf } from "./ids.mjs";

const E = ENGINE_AUTHOR;
const RELATIONSHIP = cid("relation", E);

// The engine's names are the spec's words, so each word is its own name.
export const WORDS = Object.fromEntries(["is", "isn't", "specifies", "implies", "includes", "observes", "instantiates", "assert",
  "concept", "scope", "bond", "of", "to", "relation", "existence", "specification", "implication", "distinction",
  "inclusion", "pattern", "observation", "instantiation", "author", "assertion", "supersedes", "supersession"].map(w => [w, w]));
// The verbs the formalism itself gives. Assert is named and is not one. An author may coin more: a verb is
// any word that narrows is (see isVerb).
export const FORMS = ["is", "isn't", "specifies", "implies", "includes", "observes", "instantiates", "supersedes"];

const P = (name, part, optional, lines) => ({ name, part, optional, lines });
export const PACKAGES = [
  P("Is and concept", "core", false, ["is is is", "isn't is isn't", "isn't isn't is", "is isn't isn't", "concept is concept", "scope is concept", "concept is scope"]),
  P("Connection", "core", false, ["bond is concept", "bond is concept concept"]),
  P("Relation", "core", false, ["of is bond", "to is bond", "relation is bond", "relation is of concept", "relation is to concept"]),
  P("Specification, implication and existence", "core", false, ["specifies specifies is", "implies specifies is", "existence is concept", "specification is relation", "implication is relation", "specification specifies existence", "implication specifies existence", "is implies existence", "specifies implies specification", "implies implies implication"]),
  P("Distinction", "core", false, ["distinction is relation", "isn't implies distinction"]),
  P("Inclusion", "core", false, ["includes specifies is", "inclusion is relation", "inclusion specifies existence", "inclusion is of scope", "inclusion is to concept", "includes implies inclusion"]),
  P("Pattern, observation and instantiation", "core", false, ["pattern specifies scope", "observes specifies is", "observation specifies scope", "observes implies observation", "instantiates specifies specifies", "instantiation is relation", "instantiation specifies specification", "instantiation is of observation", "instantiation is to pattern", "instantiates implies instantiation"]),
  P("Assertion", "assertion", true, ["author is concept", "assert is assert", "is specifies assert", "isn't specifies assert", "assertion is relation", "assertion is of author", "assertion is to concept", "existence specifies assertion", "distinction specifies assertion", "assert implies assertion"]),
  P("Supersession", "core", false, ["supersedes specifies is", "supersession is relation", "supersession specifies existence", "supersedes implies supersession"]),
];
// (Supersession was proposed outside the lines on 29 November and numbered in the same day, on Brandon's word:
// lines 53 to 56. It is placed last so that no earlier line changes its number. Nothing is proposed now.)
export const PROPOSED = [];
export const SPEC = [];
for (const p of PACKAGES) for (const t of p.lines) SPEC.push({ n: SPEC.length + 1, text: t, package: p.name, part: p.part });

const id = (word) => { if (!(word in WORDS)) throw new Error(`not a word of the formalism: ${word}`); return cid(word, E); };
export const wordId = id;
const IS = id("is"), ISNT = id("isn't"), SPECIFIES = id("specifies"), IMPLIES = id("implies"), INCLUDES = id("includes");
const OBSERVES = id("observes"), INSTANTIATES = id("instantiates"), OF = id("of"), TO = id("to");
const ASSERTION = id("assertion"), SCOPE = id("scope"), CONCEPT = id("concept");

// THE GRAMMAR.
//   statement ::= term verb object
//   object    ::= end term | term term | term
//   end       ::= "of" | "to"
//   term, verb ::= word
// Three rules make every statement read one way:
//   1. A statement is three or four words, and the second word is the verb. A verb word anywhere else is a
//      name, which is how "is is is" and "specifies specifies is" need no special case.
//   2. In four words, a third word of "of" or "to" names an end of the subject: "relation is of concept" says
//      relation's of-end is a concept.
//   3. Otherwise four words end in a pair: "bond is concept concept" says a bond is a pair of concepts.
// Names and verbs are open: the grammar does not know the formalism's words. Whether a word is a verb is said
// by a line (isVerb), not here.
export function parseStatement(words) {
  const w = String(words).trim().split(/\s+/);
  if (w.length !== 3 && w.length !== 4) throw new Error(`a statement is three or four words: ${words}`);
  const [subject, verb] = w;
  if (w.length === 3) return { shape: "plain", subject, verb, object: w[2] };
  if (w[2] === "of" || w[2] === "to") return { shape: "end", subject, verb, end: w[2], object: w[3] };
  return { shape: "pair", subject, verb, object: w[2], second: w[3] };
}

// The statement the engine holds for a line of the formalism.
//   plain  the verb, of the subject, to the object.
//   end    the engine holds "x is of y" as the triple x OF y. Stating a triple is saying that it is, so the
//          "is" is the stating. It is the same thing the engine means when asked what a relationship is OF.
//   pair   one triple has one target, so the engine cannot hold a pair. It keeps the two words. (Review q. 4.)
export function statementOf(line) {
  const s = parseStatement(typeof line === "string" ? line : line.text);
  if (s.shape === "plain") return { pred: id(s.verb), subject: id(s.subject), target: id(s.object) };
  if (s.shape === "end") return { pred: id(s.end), subject: id(s.subject), target: id(s.object) };
  return { pred: id(s.verb), subject: id(s.subject), target: text(`${s.object} ${s.second}`) };
}
// And back: the line a held statement says. A line, read by the grammar, held, and printed, comes back as it was.
export function lineOf(statement) {
  const nm = (x) => isText(x) ? textOf(x) : parseCid(x).name;
  const s = nm(statement.subject), o = nm(statement.target);
  if (statement.name === OF) return `${s} is of ${o}`;
  if (statement.name === TO) return `${s} is to ${o}`;
  return `${s} ${nm(statement.name)} ${o}`;
}

// Publish the lines into a graph, as the engine's own statements, and let the graph answer by them.
export function withFormalism(g, { assertion = true, proposed = true } = {}) {
  const published = [];
  for (const line of SPEC) {
    if (line.part === "assertion" && !assertion) continue;
    // (a word becomes a concept when a published line first uses it, so the core alone never makes an author)
    for (const word of line.text.split(" ")) if (!g.concepts.has(cid(WORDS[word], E))) g.addConcept(WORDS[word], [], "engine", E);
    const s = statementOf(line);
    g.addContext(s.pred, s.subject, s.target, "engine", E);
    published.push(line.n);
  }
  if (proposed) for (const p of PROPOSED) for (const t of p.lines) {
    for (const word of t.split(" ")) if (!g.concepts.has(cid(word, E))) g.addConcept(word, [], "engine", E);
    const s = statementOf(t);
    g.addContext(s.pred, s.subject, s.target, "engine", E);
  }
  g.formalism = { assertion, proposed, published };
  // What a statement is, besides a relationship: asked by Graph.isA, answered from the lines.
  g.kindsOf = (relId) => { const c = g.relationship(relId); return c ? productKinds(g, c.name) : []; };
  // Every noun some verb leaves behind: a pattern may ask for a statement by any of them.
  nounsOf(g);
  return g;
}
// Every noun some verb leaves behind, the formalism's and any an author has added: a pattern may ask for a
// statement by any of them ("r:inclusion", "r:boarding"). Read from the lines "verb implies noun".
// (Asked as the graph stands, so that lines pulled from another client count as soon as they are held.)
function nounsOf(g) {
  let kept = null;
  g.productTypes = { has(t) {
    const mark = (g._byName.get(SPECIFIES)?.length || 0) + (g._byName.get(IMPLIES)?.length || 0);
    if (!kept || kept.mark !== mark) {
      const out = new Set();
      for (const c of g._byName.get(IMPLIES) || []) if (!isText(c.target) && !g.patterns.has(c.target)) for (const k of closure(g, c.target, SPECIFIES)) out.add(k);
      kept = { mark, out };
    }
    return kept.out.has(t);
  } };
}

// Each noun and the verb that leaves it, by bare name: { inclusion: "includes", feeling: "FEELS" }. The Cypher
// runner needs it, because the graph database keeps a statement's verb as an edge of its own.
export function nounVerbs(g) {
  const out = {};
  for (const c of g._byName.get(IMPLIES) || []) if (!isText(c.target) && !g.patterns.has(c.target) && !g.patterns.has(c.subject)) out[parseCid(c.target).name] = parseCid(c.subject).name;
  return out;
}
// The same, read from a bundle's own lines without loading it.
export function nounVerbsOf(lines = []) {
  const out = {};
  for (const line of lines) { const p = parseStatement(line); if (p.shape === "plain" && p.verb === "implies") out[p.object] = p.subject; }
  return out;
}

// EXTENDING THE FORMALISM. An author adds lines of their own, in the same notation and read by the same grammar:
// "feels specifies is", "feeling is relation", "feeling specifies existence", "feels implies feeling",
// "feeling is of Player". They are the author's statements, not the engine's: the fifty-six lines are unchanged,
// and anyone who includes the author's scope, or does not, takes the extension or leaves it. A word the
// formalism already has (is, relation, existence) is the formalism's; any other word is the author's own, and
// is made if the author has not made it yet. Returns the statements made.
export function extend(g, lines, author = g.author, layer = "rule") {
  const word = (w) => (w in WORDS && g.concepts.has(id(w))) ? id(w) : (g.resolve(w, author) ?? g.addConcept(w, [], layer, author).id);
  const said = [];
  for (const line of lines) {
    const p = parseStatement(line);
    const c = p.shape === "plain" ? g.addContext(word(p.verb), word(p.subject), word(p.object), layer, author)
      : p.shape === "end" ? g.addContext(id(p.end), word(p.subject), word(p.object), layer, author)
      : g.addContext(word(p.verb), word(p.subject), text(`${p.object} ${p.second}`), layer, author);
    if (c) said.push(c);
  }
  nounsOf(g);
  return said;
}

function held(g, line) {
  const s = statementOf(line);
  return g.contextsFrom(s.subject, s.pred).find(c => c.target === s.target && c.author === E);
}
export const holdsLine = (g, line) => !!held(g, line);
export const heldLine = (g, line) => { const c = held(g, line); return c ? lineOf(c) : null; };
// The lines the graph does not hold. Empty when the whole formalism (or the whole core) is published.
export function missingLines(g, { assertion = true } = {}) {
  return SPEC.filter(l => (assertion || l.part === "core") && !holdsLine(g, l)).map(l => l.n);
}

// Everything `from` reaches by following one verb, itself included. Is carries through, and so does specifies:
// the spec relies on both and states neither. This is how the runner evaluates them.
function closure(g, from, verb) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) {
    const x = todo.pop();
    for (const c of g._bySubject.get(x) || []) {
      if (c.name !== verb || seen.has(c.target) || isText(c.target)) continue;
      seen.add(c.target); todo.push(c.target);
    }
  }
  return seen;
}
// True if a narrows b: a does b's job for a narrower case. Verbs narrow verbs and nouns narrow nouns.
export function narrows(g, a, b) { const A = g.ref(a, E), B = g.ref(b, E); return A !== B && closure(g, A, SPECIFIES).has(B); }
// A VERB is is, isn't, or any word that narrows is. Nothing else decides it: an author coins a verb by saying
// that it specifies is, the way the formalism says it of includes. Assert narrows nothing, and is not one.
export function isVerb(g, word) { const w = g.ref(word, E); return w === IS || w === ISNT || closure(g, w, SPECIFIES).has(IS); }

// COINING A VERB. An author's verb is declared the way the formalism declares includes, in the author's own
// statements: "boards specifies is" makes the word a verb. Given a noun, the rest follows the same six lines:
// "boarding is relation", "boarding specifies existence", "boards implies boarding", and, where the ends are
// named, "boarding is of passenger" and "boarding is to flight". Nothing is checked against these lines: the
// spec says what things are, never what they can be. `narrows` names another verb to narrow instead of is.
export function coin(g, verb, { noun = null, of = null, to = null, narrows = IS, layer = "rule" } = {}, author = g.author) {
  const said = [], say = (v, a, b) => { const c = g.addContext(v, a, b, layer, author); if (c) said.push(c); };
  if (!g.resolve(verb, author)) g.addConcept(verb, [], layer, author);
  say(SPECIFIES, verb, narrows);
  if (noun) {
    if (!g.resolve(noun, author)) g.addConcept(noun, [], layer, author);
    say(IS, noun, id("relation")); say(SPECIFIES, noun, id("existence")); say(IMPLIES, verb, noun);
    if (of) say(id("of"), noun, of);
    if (to) say(id("to"), noun, to);
    nounsOf(g);
  }
  return said;
}
// The ends a verb's noun is said to have, read from "noun is of x" and "noun is to y". Null where not said.
export function endsOf(g, verb, author = g.author) {
  const v = g.ref(verb, author), out = { noun: null, of: null, to: null };
  for (const c of g._bySubject.get(v) || []) {
    if (c.name !== IMPLIES || !g.holds(IS, c.target, id("relation"))) continue;
    out.noun = c.target;
    for (const e of g._bySubject.get(c.target) || []) { if (e.name === id("of")) out.of = e.target; if (e.name === id("to")) out.to = e.target; }
    break;
  }
  return out;
}

// What stating something with this verb leaves behind. Read from the lines "verb implies noun": the verb's own
// noun, the noun of every verb it narrows, and every noun those narrow. So an includes statement is an
// inclusion, an existence and, with the package, an assertion: one statement, one product, of several kinds.
// A verb the formalism says nothing about leaves nothing the formalism can name.
export function productKinds(g, verb) {
  // (asked for every statement a pattern looks at, so it is kept until a specifies or implies line is added)
  const v0 = g.ref(verb, E), mark = (g._byName.get(SPECIFIES)?.length || 0) + (g._byName.get(IMPLIES)?.length || 0);
  if (!g._kinds || g._kinds.mark !== mark) g._kinds = { mark, of: new Map() };
  if (!g._kinds.of.has(v0)) g._kinds.of.set(v0, computeKinds(g, v0));
  return g._kinds.of.get(v0);
}
function computeKinds(g, verb) {
  const out = new Set();
  for (const v of closure(g, verb, SPECIFIES)) {
    for (const c of g._bySubject.get(v) || []) {
      if (c.name !== IMPLIES || isText(c.target)) continue;
      for (const k of closure(g, c.target, SPECIFIES)) out.add(k);
    }
  }
  return [...out];
}
export const isProduct = (g, statement, kind) => productKinds(g, statement.name).includes(g.ref(kind, E));

// AN ASSERTION, read from a statement. With the package in, an existence is a narrower assertion, and an
// assertion runs from an author to a concept. The author is not a stored concept: like OF and TO it is answered
// and not stored. (Review question 3.) Without the package there is no assertion to read, and this is null.
export function assertionOf(g, statement) {
  if (!isProduct(g, statement, ASSERTION)) return null;
  // What is asserted is the thing the statement is about: the scope's member for includes, where the scope
  // comes first, and the subject for every other verb. (Review question 5.)
  const about = statement.name === INCLUDES ? statement.target : statement.subject;
  return { of: statement.author, to: about, statement: g.relationshipOf(statement) };
}

// SCOPE. Every concept is a scope: a whole, with nothing in it until its Scoper includes something. It is not
// a set of one and does not hold itself. The Scoper is the author of the scope. Anyone may state that your
// scope includes something. That is their assertion, and it changes nothing in your scope: it is `claimed`.
export const scoper = (scopeId) => parseCid(scopeId).author;
const stated = (g, verb, subject) => (g._bySubject.get(subject) || []).filter(c => c.name === verb);
export function include(g, scope, concept) { return g.addContext(INCLUDES, scope, concept); }
export function members(g, scope) {
  const s = g.ref(scope), own = [], claimed = [];
  for (const c of stated(g, INCLUDES, s)) {
    if (c.author === scoper(s)) { if (!own.includes(c.target)) own.push(c.target); }
    else claimed.push({ concept: c.target, by: c.author });
  }
  return { scope: s, scoper: scoper(s), own, claimed };
}

// DISTINCTION. A relation, so it runs one way: a isn't b says nothing about b isn't a.
export function distinguish(g, a, b) { return g.addContext(ISNT, a, b); }
export function isDistinct(g, a, b) { const A = g.ref(a), B = g.ref(b); return stated(g, ISNT, A).some(c => c.target === B); }

export { IS, ISNT, SPECIFIES, IMPLIES, INCLUDES, OBSERVES, INSTANTIATES, ASSERTION, SCOPE, CONCEPT, RELATIONSHIP };
