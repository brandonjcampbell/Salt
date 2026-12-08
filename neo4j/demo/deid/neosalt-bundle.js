// ===== the NeoSalt engine, as it is in the repo (engine/*.mjs), bundled for the page: ids, sha256, formalism, neosalt =====
const NEOSALT = (() => {
const M_ids = (() => {
// Names and ids. A leaf module: the engine and the formalism both stand on it, and it imports nothing.
const ENGINE_AUTHOR = "salt";

const SEP = "#";

// THE ENGINE'S WORDS ARE THE FORMALISM'S. The spec says is, concept, bond, relation, of, to, implication and
// assertion, in lower case. The engine used to say IS, Concept, Link, Relationship, OF, TO, Implication and
// Assertion. The old words are still understood wherever a name is given, and every id is made with the new one,
// so nothing that says "IS" has to change and nothing the engine says back uses it. (A graph stored before the
// rename holds the old ids, and the ids of its relationships and patterns are hashes over them: rebuild it.)
const RENAMED = { IS: "is", Concept: "concept", Link: "bond", Relationship: "relation", OF: "of", TO: "to", Implication: "implication", Assertion: "assertion",
  ISNT: "isn't", SPECIFIES: "specifies", IMPLIES: "implies", INCLUDES: "includes", OBSERVES: "observes", INSTANTIATES: "instantiates",
  // (the engine's Pattern is the formalism's pattern: the scope on the end of an implication, whose cases are observed)
  Pattern: "pattern",
  // (lines 53 to 56: the runner's word for one thing taking another's place)
  SUPERSEDES: "supersedes",
  // (synonyms, on Brandon's word of 29 November: a verb's SUBJECT is its of-end and its TARGET is its to-end)
  SUBJECT: "of", TARGET: "to" };
const engineName = (name) => Object.hasOwn(RENAMED, name) ? RENAMED[name] : name;
function cid(name, author) { return `${author === ENGINE_AUTHOR ? engineName(name) : name}${SEP}${author}`; }

// TEXT. A triple's target may be a concept, a number, or a piece of text. Text is a value, as a number is: it
// has no author and is no concept, and two triples that say the same words point at the same thing. In a graph
// it is held as a string that begins with a double quote, which no concept id can. It is kept to one line of at
// most 400 characters, with no "|" in it, so that a triple's key stays a key.
const isText = (x) => typeof x === "string" && x.charCodeAt(0) === 34;
const text = (words) => '"' + String(words).replace(/[|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
const textOf = (x) => x.slice(1);
function isCid(x) { return typeof x === "string" && x.includes(SEP); }
function parseCid(id) {
  const i = id.indexOf(SEP);
  return { name: id.slice(0, i), author: id.slice(i + 1) };
}

return { ENGINE_AUTHOR, SEP, RENAMED, engineName, cid, isText, text, textOf, isCid, parseCid };
})();
const M_sha256 = (() => {
// SHA-256, synchronous, no dependencies. The engine needs content ids while
// it is adding a pattern, and the browser's own SHA-256 is asynchronous.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

function sha256hex(text) {
  const msg = new TextEncoder().encode(text);
  const bits = msg.length * 8;
  const padded = new Uint8Array(((msg.length + 9 + 63) >> 6) << 6);
  padded.set(msg);
  padded[msg.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bits / 0x100000000));
  view.setUint32(padded.length - 4, bits >>> 0);

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return [...h].map(x => x.toString(16).padStart(8, "0")).join("");
}

return { sha256hex };
})();
const M_formalism = (() => {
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
const { ENGINE_AUTHOR, cid, parseCid, text, isText, textOf } = M_ids;

const E = ENGINE_AUTHOR;
const RELATIONSHIP = cid("relation", E);

// The engine's names are the spec's words, so each word is its own name.
const WORDS = Object.fromEntries(["is", "isn't", "specifies", "implies", "includes", "observes", "instantiates", "assert",
  "concept", "scope", "bond", "of", "to", "relation", "existence", "specification", "implication", "distinction",
  "inclusion", "pattern", "observation", "instantiation", "author", "assertion", "supersedes", "supersession"].map(w => [w, w]));
// The verbs the formalism itself gives. Assert is named and is not one. An author may coin more: a verb is
// any word that narrows is (see isVerb).
const FORMS = ["is", "isn't", "specifies", "implies", "includes", "observes", "instantiates", "supersedes"];

const P = (name, part, optional, lines) => ({ name, part, optional, lines });
const PACKAGES = [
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
const PROPOSED = [];
const SPEC = [];
for (const p of PACKAGES) for (const t of p.lines) SPEC.push({ n: SPEC.length + 1, text: t, package: p.name, part: p.part });

const id = (word) => { if (!(word in WORDS)) throw new Error(`not a word of the formalism: ${word}`); return cid(word, E); };
const wordId = id;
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
function parseStatement(words) {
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
function statementOf(line) {
  const s = parseStatement(typeof line === "string" ? line : line.text);
  if (s.shape === "plain") return { pred: id(s.verb), subject: id(s.subject), target: id(s.object) };
  if (s.shape === "end") return { pred: id(s.end), subject: id(s.subject), target: id(s.object) };
  return { pred: id(s.verb), subject: id(s.subject), target: text(`${s.object} ${s.second}`) };
}
// And back: the line a held statement says. A line, read by the grammar, held, and printed, comes back as it was.
function lineOf(statement) {
  const nm = (x) => isText(x) ? textOf(x) : parseCid(x).name;
  const s = nm(statement.subject), o = nm(statement.target);
  if (statement.name === OF) return `${s} is of ${o}`;
  if (statement.name === TO) return `${s} is to ${o}`;
  return `${s} ${nm(statement.name)} ${o}`;
}

// Publish the lines into a graph, as the engine's own statements, and let the graph answer by them.
function withFormalism(g, { assertion = true, proposed = true } = {}) {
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
function nounVerbs(g) {
  const out = {};
  for (const c of g._byName.get(IMPLIES) || []) if (!isText(c.target) && !g.patterns.has(c.target) && !g.patterns.has(c.subject)) out[parseCid(c.target).name] = parseCid(c.subject).name;
  return out;
}
// The same, read from a bundle's own lines without loading it.
function nounVerbsOf(lines = []) {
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
function extend(g, lines, author = g.author, layer = "rule") {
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
const holdsLine = (g, line) => !!held(g, line);
const heldLine = (g, line) => { const c = held(g, line); return c ? lineOf(c) : null; };
// The lines the graph does not hold. Empty when the whole formalism (or the whole core) is published.
function missingLines(g, { assertion = true } = {}) {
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
function narrows(g, a, b) { const A = g.ref(a, E), B = g.ref(b, E); return A !== B && closure(g, A, SPECIFIES).has(B); }
// A VERB is is, isn't, or any word that narrows is. Nothing else decides it: an author coins a verb by saying
// that it specifies is, the way the formalism says it of includes. Assert narrows nothing, and is not one.
function isVerb(g, word) { const w = g.ref(word, E); return w === IS || w === ISNT || closure(g, w, SPECIFIES).has(IS); }

// COINING A VERB. An author's verb is declared the way the formalism declares includes, in the author's own
// statements: "boards specifies is" makes the word a verb. Given a noun, the rest follows the same six lines:
// "boarding is relation", "boarding specifies existence", "boards implies boarding", and, where the ends are
// named, "boarding is of passenger" and "boarding is to flight". Nothing is checked against these lines: the
// spec says what things are, never what they can be. `narrows` names another verb to narrow instead of is.
function coin(g, verb, { noun = null, of = null, to = null, narrows = IS, layer = "rule" } = {}, author = g.author) {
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
function endsOf(g, verb, author = g.author) {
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
function productKinds(g, verb) {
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
const isProduct = (g, statement, kind) => productKinds(g, statement.name).includes(g.ref(kind, E));

// AN ASSERTION, read from a statement. With the package in, an existence is a narrower assertion, and an
// assertion runs from an author to a concept. The author is not a stored concept: like OF and TO it is answered
// and not stored. (Review question 3.) Without the package there is no assertion to read, and this is null.
function assertionOf(g, statement) {
  if (!isProduct(g, statement, ASSERTION)) return null;
  // What is asserted is the thing the statement is about: the scope's member for includes, where the scope
  // comes first, and the subject for every other verb. (Review question 5.)
  const about = statement.name === INCLUDES ? statement.target : statement.subject;
  return { of: statement.author, to: about, statement: g.relationshipOf(statement) };
}

// SCOPE. Every concept is a scope: a whole, with nothing in it until its Scoper includes something. It is not
// a set of one and does not hold itself. The Scoper is the author of the scope. Anyone may state that your
// scope includes something. That is their assertion, and it changes nothing in your scope: it is `claimed`.
const scoper = (scopeId) => parseCid(scopeId).author;
const stated = (g, verb, subject) => (g._bySubject.get(subject) || []).filter(c => c.name === verb);
function include(g, scope, concept) { return g.addContext(INCLUDES, scope, concept); }
function members(g, scope) {
  const s = g.ref(scope), own = [], claimed = [];
  for (const c of stated(g, INCLUDES, s)) {
    if (c.author === scoper(s)) { if (!own.includes(c.target)) own.push(c.target); }
    else claimed.push({ concept: c.target, by: c.author });
  }
  return { scope: s, scoper: scoper(s), own, claimed };
}

// DISTINCTION. A relation, so it runs one way: a isn't b says nothing about b isn't a.
function distinguish(g, a, b) { return g.addContext(ISNT, a, b); }
function isDistinct(g, a, b) { const A = g.ref(a), B = g.ref(b); return stated(g, ISNT, A).some(c => c.target === B); }


return { WORDS, FORMS, PACKAGES, PROPOSED, SPEC, wordId, parseStatement, statementOf, lineOf, withFormalism, nounVerbs, nounVerbsOf, extend, holdsLine, heldLine, missingLines, narrows, isVerb, coin, endsOf, productKinds, isProduct, assertionOf, scoper, include, members, distinguish, isDistinct, IS, ISNT, SPECIFIES, IMPLIES, INCLUDES, OBSERVES, INSTANTIATES, ASSERTION, SCOPE, CONCEPT, RELATIONSHIP };
})();
const M_neosalt = (() => {
// NeoSalt engine core.
//
// A headless port of salt's Graph, matcher, instantiate and Runner, with one
// change that runs through all of it: every node and every triple is authored,
// and the author is part of its identity.
//
//   node identity    (author, name)                       id: "name#author"
//   triple identity  (author, predicate, subject, target)
//
// No dependencies. Runs in a browser or in Node.
//
//   pattern identity (author, hash of its body)
//
// Not ported yet: pattern references (outer:Pattern:inner), parameterised
// implications, removal and compost, pepper events.

const { sha256hex } = M_sha256;

const { ENGINE_AUTHOR, SEP, RENAMED, engineName, cid, isText, text, textOf, isCid, parseCid } = M_ids;

const { withFormalism } = M_formalism;
const LAYER_RANK = { engine: 0, rule: 1, content: 2, runtime: 3 };
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_'-]*$/;   // (the apostrophe is for isn't)
const AUTHOR_RE = /^[^#:|\s?][^#:|\s]*$/;

function assertAuthor(a) {
  if (typeof a !== "string" || !AUTHOR_RE.test(a)) {
    throw new Error(`invalid author ${JSON.stringify(a)}: must be non-empty with no "#", ":", "|" or whitespace, and not start with "?"`);
  }
}

// ===========================================================================
// PRIMITIVES
// ===========================================================================
class Concept {
  constructor(name, author, types = [], layer = "rule") {
    this.name = name; this.author = author; this.id = cid(name, author);
    this.types = types; this.layer = layer;
  }
}

// A triple. `name` is the predicate's concept id. `subject` and `target` are
// concept ids, or numbers for value-typed slots.
class Context {
  constructor(name, subject, target, author, layer = "content") {
    this.name = name; this.subject = subject; this.target = target;
    this.author = author; this.layer = layer;
    this.stamp = 0;      // local order of change: set when added, again when numbered
    this.seq = null;     // position in the global graph; null until pushed
    this.at = null;      // when the global graph accepted it; null until pushed
    this.firing = null;  // id of the Firing that derived it; null if asserted by hand
  }
  // Identity. Author is part of it: two authors asserting the same thing make
  // two triples.
  key() { return `${this.author}|${this.spo()}`; }
  // What is asserted, regardless of who asserted it.
  spo() { return `${this.name}|${this.subject}|${this.target}`; }
  toString() { return `(${this.subject} —${this.name}→ ${this.target}) by ${this.author}`; }
}

// A pattern's name is the hash of its body, so a pattern cannot change: a
// different body is a different pattern. `label` is what a person called it
// and is not part of its identity. `body` is stored resolved, every name
// already an id, so it means the same thing on every client.
class Pattern {
  constructor(name, author, body, label = "") {
    this.name = name; this.author = author; this.id = cid(name, author);
    this.body = body; this.label = label;
  }
}

// A firing's identity is its content: who fired which rule, as of when, on
// which premises, under which bindings. The same firing always gets the same
// id, on any client and in any session.
function canonFiring(f) {
  return JSON.stringify([f.author, f.rule, f.asOf, f.premises,
    Object.entries(f.bindings || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))]);
}
function firingId(f) { return sha256hex(canonFiring(f)); }

// One spelling per body: meta objects have their keys in order.
function canonBody(body) {
  return JSON.stringify(body, (_, v) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}
function patternName(body) { return "P_" + sha256hex(canonBody(body)).slice(0, 32); }

// ===========================================================================
// GRAPH
// ===========================================================================
class Graph {
  // `author` is whoever is working in this graph: the client. Everything it
  // adds, by hand or by firing a rule, is authored by it unless stated.
  constructor(author) {
    assertAuthor(author);
    this.author = author;
    this.concepts = new Map();   // id → Concept
    this.patterns = new Map();   // id → Pattern
    this.contexts = [];
    this._ctxKeys = new Map();   // author|pred|subject|target → Context
    this._rels = new Map();      // a relationship's id → the Context it is (filled as ids are asked for)
    this._relsDone = 0;          // how many of this.contexts have been given their id
    // Whose rules this client executes. Pulling a rule is not running it: by
    // default a client runs only what it authored, and opts in to others.
    this.runs = new Set([author]);
    this.asOf = 0;               // T: the highest global seq this chunk has seen
    // Every triple in the order it last changed here: added, or given its
    // seq. Rules use it to look only at what is new since they last ran.
    this._tick = 0;
    this._log = [];
    this._fired = new Map();     // implication id → where in the log it last ran
    this.firings = [];           // rule firings made in this graph
    this._spo = new Map();       // pred|subject|target → number of authors asserting it
    this._byBare = new Map();    // bare name → [id]
    this._byName = new Map();    // pred id → Context[]
    this._bySubject = new Map();
    this._byTarget = new Map();
    this._mintCounts = new Map();
  }

  // --- names ---------------------------------------------------------------
  // Resolve a bare name to a concept or pattern id. An id passes through.
  // If several authors have something by that name, prefer `preferAuthor`,
  // then this graph's author, then the engine, then the one author among them
  // whose rules this client runs. Otherwise it is ambiguous and the caller
  // must qualify it as "name#author".
  resolve(token, preferAuthor = this.author) {
    if (typeof token !== "string" || isText(token)) return token;
    if (isCid(token)) return token;
    // (an old engine word, where nobody has a concept of their own by that name, is the new one)
    if (!this._byBare.has(token) && Object.hasOwn(RENAMED, token) && this._byBare.has(RENAMED[token])) token = RENAMED[token];
    const ids = this._byBare.get(token);
    if (!ids || ids.length === 0) return null;
    if (ids.length === 1) return ids[0];
    for (const a of [preferAuthor, this.author, ENGINE_AUTHOR]) {
      const id = cid(token, a);
      if (ids.includes(id)) return id;
    }
    // Opting in to an author's rules also makes their vocabulary the default.
    const trusted = ids.filter(i => this.runs.has(parseCid(i).author));
    if (trusted.length === 1) return trusted[0];
    throw new Error(`ambiguous name "${token}": authored by ${ids.map(i => parseCid(i).author).join(", ")}. Qualify it as "${token}#author".`);
  }
  // Like resolve, but a name nobody has authored yet is taken to be the
  // caller's own.
  ref(token, author = this.author) {
    if (typeof token !== "string" || isText(token)) return token;
    return this.resolve(token, author) ?? cid(token, author);
  }
  _indexBare(name, id) {
    let arr = this._byBare.get(name);
    if (!arr) { arr = []; this._byBare.set(name, arr); }
    if (!arr.includes(id)) arr.push(id);
  }

  // --- writes --------------------------------------------------------------
  addConcept(name, types = [], layer = "rule", author = this.author) {
    assertAuthor(author);
    if (author === ENGINE_AUTHOR) name = engineName(name);
    if (!NAME_RE.test(name)) throw new Error(`invalid concept name ${JSON.stringify(name)}`);
    const id = cid(name, author);
    let c = this.concepts.get(id);
    if (!c) {
      c = new Concept(name, author, [], layer);
      this.concepts.set(id, c);
      this._indexBare(name, id);
    }
    // Declared types are facts: materialise them as IS triples.
    for (const t of types) {
      const tid = this.ref(t, author);
      if (tid === id) continue;
      if (!c.types.includes(tid)) c.types.push(tid);
      this.addContext("IS", id, tid, layer, author);
    }
    return c;
  }

  // Returns the new Context, or null if this author already asserted it.
  addContext(name, subject, target, layer = "content", author = this.author) {
    assertAuthor(author);
    const p = this.ref(name, author);
    const s = this.ref(subject, author);
    const t = this.ref(target, author);
    layer = highestLayerOf(this, s, t, layer);
    const c = new Context(p, s, t, author, layer);
    const k = c.key();
    if (this._ctxKeys.has(k)) return null;
    this._ctxKeys.set(k, c);
    c.stamp = ++this._tick;
    this._log.push(c);
    this._spo.set(c.spo(), (this._spo.get(c.spo()) || 0) + 1);
    c.born = this.contexts.length;   // the order this client learned of it; never changes
    this.contexts.push(c);
    addToIndex(this._byName, p, c);
    addToIndex(this._bySubject, s, c);
    addToIndex(this._byTarget, t, c);
    return c;
  }

  // (There was a say() here that left a separate Assertion concept for each act of saying, joined to the statement
  // by ASSERTS. It is gone, on Brandon's word of 29 November: the formalism models authorship at a more
  // fundamental level. A statement is an existence, an existence is a narrower assertion, and its author is the
  // statement's author. What a statement was said for, or to whom, is said of the statement.)

  // Adds a pattern. Names in the body are resolved now, against this graph,
  // so the concepts it refers to should already be here.
  addPattern(label, body, author = this.author) {
    assertAuthor(author);
    const resolved = resolveBody(this, body, author);
    const id = cid(patternName(resolved), author);
    return this.patterns.get(id) || this._setPattern(id, resolved, label);
  }
  // Takes a pattern that came from elsewhere, body already resolved. Refuses
  // a body that does not hash to the name it arrived under.
  loadPattern(id, body, label = "") {
    const { name } = parseCid(id);
    if (patternName(body) !== name) throw new Error(`pattern body does not match its id: ${id}`);
    return this.patterns.get(id) || this._setPattern(id, body, label);
  }
  _setPattern(id, body, label) {
    const { name, author } = parseCid(id);
    const p = new Pattern(name, author, body, label);
    this.patterns.set(id, p);
    this._indexBare(name, id);
    return p;
  }

  getContext(key) { return this._ctxKeys.get(key) || null; }
  // A triple has changed in a way a rule could care about (it got its seq).
  touch(c) { c.stamp = ++this._tick; this._log.push(c); }

  // --- restoring a stored chunk --------------------------------------------
  // These put back exactly what was saved, with no side effects: no IS
  // triples made, no layer worked out again, no new stamp.
  restoreConcept({ id, layer }) {
    if (this.concepts.has(id)) return;
    const { name, author } = parseCid(id);
    this.concepts.set(id, new Concept(name, author, [], layer || "rule"));
    this._indexBare(name, id);
  }
  restoreContext({ pred, subject, target, author, layer, seq, at, firing, stamp }) {
    const c = new Context(pred, subject, target, author, layer || "content");
    if (this._ctxKeys.has(c.key())) return null;
    c.seq = seq ?? null; c.at = at ?? null; c.firing = firing ?? null; c.stamp = stamp || 0;
    this._ctxKeys.set(c.key(), c);
    this._spo.set(c.spo(), (this._spo.get(c.spo()) || 0) + 1);
    c.born = this.contexts.length;
    this.contexts.push(c);
    addToIndex(this._byName, pred, c);
    addToIndex(this._bySubject, subject, c);
    addToIndex(this._byTarget, target, c);
    if (c.seq !== null && c.seq > this.asOf) this.asOf = c.seq;
    return c;
  }
  // Rebuilds the change log from the stamps, once everything is restored.
  restoreLog() {
    this._log = this.contexts.slice().sort((a, b) => a.stamp - b.stamp);
    this._tick = this._log.length ? this._log[this._log.length - 1].stamp : 0;
  }

  // --- reads ---------------------------------------------------------------
  // True if anyone has asserted this.
  holds(name, subject, target) {
    return this._spo.has(`${this.ref(name)}|${this.ref(subject)}|${this.ref(target)}`);
  }
  authorsOf(name, subject, target) {
    const p = this.ref(name), s = this.ref(subject), t = this.ref(target);
    return this.contextsFrom(s, p).filter(c => c.target === t).map(c => c.author);
  }
  contextsNamed(n) { const a = this._byName.get(this.ref(n)); return a ? a.slice() : []; }
  contextsFrom(s, n) {
    if (n) { const p = this.ref(n); if (ENDS.has(p) || p === IS) return this.candidates(p, this.ref(s), undefined).slice(); }
    const arr = this._bySubject.get(this.ref(s));
    if (!arr) return [];
    if (!n) return arr.slice();
    const p = this.ref(n);
    return arr.filter(c => c.name === p);
  }
  // --- relationships -------------------------------------------------------
  // The id of the relationship a triple is.
  relationshipOf(c) {
    if (!c._rel) { c._rel = cid(relationshipName(c.name, c.subject, c.target), c.author); this._rels.set(c._rel, c); }
    return c._rel;
  }
  // The triple a relationship's id names, or null. (An id may come from another client, in a triple said of a
  // relationship: then every triple not yet given its id is given it, and the id is looked for again.)
  relationship(id) {
    if (typeof id !== "string" || !id.startsWith(REL)) return null;
    let c = this._rels.get(id);
    if (!c && this._relsDone < this.contexts.length) {
      for (; this._relsDone < this.contexts.length; this._relsDone++) this.relationshipOf(this.contexts[this._relsDone]);
      c = this._rels.get(id);
    }
    return c || null;
  }
  isRelationship(id) { return this.relationship(id) !== null; }
  isEnd(pred) { return ENDS.has(pred); }
  // What a relationship is OF or is TO, as a triple that is answered and not stored. (Which verb it was made
  // with was once answered too, as its LINK. That is gone: a statement is asked for by what it is, the verb's
  // noun, as in "r:inclusion" or an author's own "r:feeling".) It has
  // the standing of the triple it is read from (its author, its place in the record), and resting on it is
  // resting on that triple.
  _end(pred, c) {
    const target = pred === OF ? c.subject : pred === TO ? c.target : RELATIONSHIP;
    const subject = this.relationshipOf(c);
    return { name: pred, subject, target, author: c.author, layer: c.layer, stamp: c.stamp, seq: c.seq, at: c.at, firing: null, answered: true,
      key: () => c.key(), spo: () => `${pred}|${subject}|${target}` };
  }
  // The answered triples of one kind among `from` (triples as stored), narrowed to a subject or a target.
  ends(pred, from, subject, target) {
    if (pred === IS && target !== RELATIONSHIP) return [];
    const out = [];
    for (const c of from) { if (c.answered) continue; const v = this._end(pred, c); if ((subject === undefined || v.subject === subject) && (target === undefined || v.target === target)) out.push(v); }
    return out;
  }
  _ends(pred, subject, target) {
    if (subject !== undefined) { const c = this.relationship(subject); return c ? this.ends(pred, [c], subject, target) : []; }
    if (pred === IS) return [];        // "everything that is a relationship" is every triple: ask for it by an end
    if (target === undefined) return this.ends(pred, this.contexts, undefined, undefined);
    const from = pred === OF ? this._bySubject.get(target) : pred === TO ? this._byTarget.get(target) : this._byName.get(target);
    return from ? this.ends(pred, from, undefined, target) : [];
  }
  contextsTo(t, n) {
    const arr = this._byTarget.get(this.ref(t));
    if (!arr) return [];
    if (!n) return arr.slice();
    const p = this.ref(n);
    return arr.filter(c => c.name === p);
  }
  // One triple per distinct (subject, target) for a predicate. The matcher
  // uses this so that a fact asserted by several authors is still one fact to
  // a rule, and does not multiply rows.
  distinctNamed(n) {
    const seen = new Set(), out = [];
    for (const c of this._byName.get(this.ref(n)) || []) {
      const k = `${c.subject}|${c.target}`;
      if (seen.has(k)) continue;
      seen.add(k); out.push(c);
    }
    return out;
  }
  isA(name, type, seen = new Set()) {
    const id = this.ref(name), tid = this.ref(type);
    if (seen.has(id)) return false;
    seen.add(id);
    if (id === tid) return true;
    if (tid === RELATIONSHIP) return this.isRelationship(id);
    // (with the formalism published, a statement is also what its verb leaves behind: an existence, an
    // inclusion, an assertion. engine/formalism.mjs answers that from the lines.)
    if (this.kindsOf && this.isRelationship(id)) {
      for (const k of this.kindsOf(id)) if (this.isA(k, tid, seen)) return true;
    }
    for (const ctx of this.contextsFrom(id, IS)) {
      if (this.isA(ctx.target, tid, seen)) return true;
    }
    // (a triple is a relationship, so it is whatever a relationship is: a link, and a concept)
    if (this.isRelationship(id)) return this.isA(RELATIONSHIP, tid, seen);
    return false;
  }
  hasSubtypes(name) { return this.contextsTo(name, IS).length > 0; }
  // Instances of a type: leaves only, excluding the type and intermediate types.
  // Walks IS edges down from the type, so the cost is the number of things
  // of that type, not the number of things in the graph.
  conceptsOfType(t) {
    const tid = this.ref(t), seen = new Set([tid]), out = [];
    const walk = (id) => {
      for (const ctx of this._byTarget.get(id) || []) {
        if (ctx.name !== IS || seen.has(ctx.subject)) continue;
        seen.add(ctx.subject);
        const below = (this._byTarget.get(ctx.subject) || []).some(c => c.name === IS);
        if (below) walk(ctx.subject);
        else { const c = this.concepts.get(ctx.subject); if (c) out.push(c); }
      }
    };
    walk(tid);
    return out;
  }
  // The triples that could match a clause, using whichever end is already
  // known. `subject` and `target` are concrete values or undefined.
  // `ofRelationships`: the subject must be a relationship (the pattern says so). Without it, and with no
  // subject given, only what was stored is answered: OF and TO are also words bundles use between their own
  // concepts, and "everything TO this tank" must not become every triple that ends at the tank.
  candidates(pred, subject, target, ofRelationships = false) {
    if ((ENDS.has(pred) || (pred === IS && target === RELATIONSHIP)) && (ofRelationships || (subject !== undefined && this.isRelationship(subject)))) {
      // (an end line of the formalism, "inclusion is of scope", is held as a stored triple too; it is about a kind
      // of statement and is not itself a statement's end, so it is not offered where a statement is asked for)
      const stored = this._stored(pred, subject, target).filter(c => this.isRelationship(c.subject)), more = this._ends(pred, subject, target);
      return more.length ? stored.concat(more) : stored;
    }
    return this._stored(pred, subject, target);
  }
  // Does this slot of a pattern ask for a relationship?
  // (with the formalism published, a variable typed as a product, such as r:Absence, asks for a statement too)
  asksRelationship(v) {
    if (!v || !v.isVar || typeof v.type !== "string") return false;
    const t = this.ref(v.type);
    return t === RELATIONSHIP || !!(this.productTypes && this.productTypes.has(t));
  }
  _stored(pred, subject, target) {
    if (subject !== undefined) return (this._bySubject.get(subject) || []).filter(c => c.name === pred);
    if (target !== undefined) return (this._byTarget.get(target) || []).filter(c => c.name === pred);
    return this._byName.get(pred) || [];
  }
  // The same, less the triples that `dead` says can never match again, kept under `key` so that each of those is
  // looked at once and then never again. Only for a test that, once true of a triple, stays true: the graph only
  // grows, so "something UPDATES this" and "this IS Applied" are such tests. Without it a rule about how a thing
  // stands now reads through everything it ever was, and a long history makes every firing slower than the last.
  liveCandidates(pred, subject, target, key, dead) {
    const all = subject !== undefined ? this._bySubject.get(subject) : target !== undefined ? this._byTarget.get(target) : this._byName.get(pred);
    if (!all) return [];
    const live = (this._live ||= new Map());
    let e = live.get(key);
    if (!e) live.set(key, e = { kept: [], taken: 0 });
    const kept = [];
    for (const c of e.kept) if (!dead(c)) kept.push(c);
    for (let i = e.taken; i < all.length; i++) { const c = all[i]; if (c.name === pred && !dead(c)) kept.push(c); }
    e.kept = kept; e.taken = all.length;
    return kept;
  }
}

const IS = cid("IS", ENGINE_AUTHOR);
// RELATIONSHIPS. A Link is a kind of joining (FEELS). A Relationship is one stated joining: this of that, by
// someone. Every triple is one, and is a concept in its own right, so that it can itself be of or to another
// ("Opus DOUBTS [Lume_3 FEELS Lume_5]"). What a relationship is OF, what it is TO, and what its LINK is are
// answered from the triple itself and never stored: if they were stored, each would be three more
// relationships, without end. A relationship's id is made from what it says and who said it, so every client
// names the same statement the same way.
const OF = cid("OF", ENGINE_AUTHOR), TO = cid("TO", ENGINE_AUTHOR);
const RELATIONSHIP = cid("Relationship", ENGINE_AUTHOR);
const ENDS = new Set([OF, TO]);
const ASSERTION = cid("Assertion", ENGINE_AUTHOR);
const REL = "Rel_";
// The name of the relationship that says pred, subject, target (ids, or a number, or text). With its author it is the id.
function relationshipName(pred, subject, target) { return REL + sha256hex(`${pred}|${subject}|${target}`).slice(0, 24); }
const isRelationshipId = (id) => typeof id === "string" && id.startsWith(REL);
const IMPLIES = cid("implies", ENGINE_AUTHOR);
const INCLUDES = cid("includes", ENGINE_AUTHOR);
const INSTANTIATES = cid("instantiates", ENGINE_AUTHOR), OBSERVATION = cid("observation", ENGINE_AUTHOR);
const IMPLICATION = cid("Implication", ENGINE_AUTHOR);
const SUPERSEDES = cid("SUPERSEDES", ENGINE_AUTHOR);

function addToIndex(map, key, ctx) {
  let arr = map.get(key);
  if (!arr) { arr = []; map.set(key, arr); }
  arr.push(ctx);
}

function highestLayerOf(graph, subject, target, fallback) {
  let best = null;
  for (const n of [subject, target]) {
    const c = typeof n === "string" ? graph.concepts.get(n) : null;
    if (!c) continue;
    const l = c.layer || "rule";
    if (best === null || (LAYER_RANK[l] ?? 1) > (LAYER_RANK[best] ?? 1)) best = l;
  }
  return best || fallback || "content";
}

// ===========================================================================
// PATTERN BODIES
// ===========================================================================
// A body is a list of clauses:
//   [subject, predicate, target]          positive
//   ["NOT", subject, predicate, target]   negative
//   ["NEQ", var, var]                     the older way to write ["a:T", "isn't", "b:T"], which is preferred
//   ["LT", var, var]                      both bound to numbers, first smaller
//   ["MINT", "x:Type"]
//
// A positive or negative clause may end with a meta object that looks at the
// triple itself, not just what it says:
//   [subject, predicate, target, { by: "?who", seq: "n" }]
//   by   "?name" binds the triple's author to a variable; any other string is
//        that exact author. "?me" is always the client firing the rule.
//   seq  binds the triple's position in the global graph to a number variable.
//        A triple the global graph has not numbered yet does not match.
//   before, after
//        the triple's position must be below, or above, a number variable
//        bound elsewhere in the pattern. This is how a NOT says "nothing
//        happened before that": ["NOT", "n:Step", "UPDATES", "s:Step",
//        { before: "theirs" }]. An unnumbered triple counts as after
//        everything.
// Without a meta object a clause means "someone asserted this" and a fact
// asserted by several authors is one row. With one, each author's triple is
// its own row.
// A slot token is "x:Type" (variable), a bare name (that exact concept), a
// number, or an expression array such as ["+", "r", 1].
//
// Bodies are written with bare names. resolveBody turns every name into an id,
// preferring the pattern author's own concepts when a name is ambiguous.
function resolveBody(graph, body, author) {
  const slot = (tok) => {
    if (typeof tok !== "string") return tok;
    const i = tok.indexOf(":");
    if (i < 0) return graph.ref(tok, author);
    const name = tok.slice(0, i).trim(), type = tok.slice(i + 1).trim();
    return type === "Int" ? `${name}:Int` : `${name}:${graph.ref(type, author)}`;
  };
  const pred = (p) => graph.ref(p, author);
  return body.map(item => {
    if (item[0] === "NOT") {
      const out = ["NOT", slot(item[1]), pred(item[2]), slot(item[3])];
      if (isMeta(item[4])) out.push(item[4]);
      return out;
    }
    if (item[0] === "NEQ" || item[0] === "LT") return item.slice();
    if (item[0] === "MINT") return ["MINT", slot(item[1])];
    const out = [slot(item[0]), pred(item[1]), slot(item[2])];
    if (isMeta(item[3])) out.push(item[3]);
    return out;
  });
}

const isMeta = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const isAuthorVar = (x) => typeof x === "string" && x.startsWith("?");

// Checks a triple against a clause's meta object, binding what it names.
// Returns the bindings, or null if the triple does not fit.
function bindMeta(meta, c, bindings) {
  if (!meta) return bindings;
  let b = bindings;
  if (meta.by !== undefined) {
    if (isAuthorVar(meta.by)) {
      if (meta.by in b) { if (b[meta.by] !== c.author) return null; }
      else b = { ...b, [meta.by]: c.author };
    } else if (c.author !== meta.by) return null;
  }
  if (meta.seq !== undefined) {
    if (c.seq === null) return null;
    if (meta.seq in b) { if (b[meta.seq] !== c.seq) return null; }
    else b = { ...b, [meta.seq]: c.seq };
  }
  // A triple not yet numbered comes after everything that is.
  const seq = c.seq === null ? Infinity : c.seq;
  for (const key of ["before", "after"]) {
    if (meta[key] === undefined) continue;
    const bound = typeof meta[key] === "number" ? meta[key] : b[meta[key]];
    if (typeof bound !== "number") return null;
    if (key === "before" ? !(seq < bound) : !(seq > bound)) return null;
  }
  return b;
}

function evalExpr(expr, bindings) {
  if (typeof expr === "number") return expr;
  if (typeof expr === "string") {
    const v = bindings[expr];
    return typeof v === "number" ? v : undefined;
  }
  if (Array.isArray(expr)) {
    const [op, ...args] = expr;
    const vals = args.map(a => evalExpr(a, bindings));
    if (vals.some(v => v === undefined)) return undefined;
    switch (op) {
      case "+": return vals[0] + vals[1];
      case "-": return vals[0] - vals[1];
      case "*": return vals[0] * vals[1];
      case "/": return vals[0] / vals[1];
      case "%": return vals[0] % vals[1];
      case "max": return Math.max(...vals);
      case "min": return Math.min(...vals);
      default:  return undefined;
    }
  }
  return undefined;
}

// Parses a resolved slot token.
function parseVar(s) {
  if (Array.isArray(s)) return { name: "<expr>", type: "Int", isVar: false, isLiteral: false, isExpr: true, expr: s };
  if (typeof s === "number") return { name: String(s), type: "Int", isVar: false, isLiteral: true, value: s };
  if (typeof s !== "string") return { name: String(s), type: "", isVar: false, isLiteral: true, value: s };
  const i = s.indexOf(":");
  if (i >= 0) return { name: s.slice(0, i), type: s.slice(i + 1), isVar: true };
  return { name: s, type: s, isVar: false };
}

// HOW THE RUNNER EVALUATES ISN'T, in a pattern. A distinction between two placeholders, ["a:Player", "isn't",
// "b:Player"], asks that the two be different things. Two names are two concepts, which the formalism relies on
// and does not state, so the runner answers it from the names: nobody has to assert that each pair differs.
// ("NEQ" is the older way of writing the same thing.) Isn't between anything else is an ordinary clause, and
// is matched against the distinctions authors have stated.
const isDistinction = (item) => item.length === 3 && item[1] === cid("isn't", ENGINE_AUTHOR) && [item[0], item[2]].every(t => typeof t === "string" && !isText(t) && t.includes(":"));
function splitBody(body) {
  const pos = [], negs = [], neqs = [], mints = [], lts = [];
  for (const item of body) {
    if      (item[0] === "NOT")  negs.push(item.slice(1));
    else if (item[0] === "NEQ")  neqs.push(item.slice(1));
    else if (item[0] === "LT")   lts.push(item.slice(1));
    else if (item[0] === "MINT") mints.push(item[1]);
    else if (isDistinction(item)) neqs.push([item[0].split(":")[0], item[2].split(":")[0]]);
    else                         pos.push(item);
  }
  return { pos, negs, neqs, mints, lts };
}

function tryBind(graph, v, concrete, bindings) {
  const { name, type, isVar, isLiteral, isExpr, expr, value } = v;
  if (isExpr) {
    const r = evalExpr(expr, bindings);
    if (r === undefined) return null;
    return concrete === r ? bindings : null;
  }
  if (isLiteral) return concrete === value ? bindings : null;
  if (!isVar) return concrete === name ? bindings : null;
  if (name in bindings) return bindings[name] === concrete ? bindings : null;
  // Two placeholders may be one thing. A pattern that needs them to differ states the distinction:
  // ["a:Player", "isn't", "b:Player"]. (Until 29 November the runner held every pair apart unasked.)
  if (type === "Int") {
    if (typeof concrete !== "number") return null;
  } else if (!graph.isA(concrete, type)) return null;
  return { ...bindings, [name]: concrete };
}

// What a slot is already known to be, before looking at any triple: a
// literal, an evaluated expression, or a bound variable. Undefined if open.
function known(v, bindings) {
  if (v.isExpr) return evalExpr(v.expr, bindings);
  if (v.isLiteral) return v.value;
  if (!v.isVar) return v.name;
  return v.name in bindings ? bindings[v.name] : undefined;
}

// The variables a clause mentions: slot variables and, in a meta object, the
// author variable and the number variables.
function clauseVars(sRaw, tRaw, meta) {
  const out = [];
  for (const raw of [sRaw, tRaw]) { const v = parseVar(raw); if (v.isVar) out.push(v.name); }
  if (isMeta(meta)) {
    if (isAuthorVar(meta.by)) out.push(meta.by);
    for (const key of ["seq", "before", "after"]) if (typeof meta[key] === "string") out.push(meta[key]);
  }
  return out;
}

const ltHolds = (b, [v1, v2]) => typeof b[v1] === "number" && typeof b[v2] === "number" && b[v1] < b[v2];
// NEQ and LT, tested as far as the bindings so far allow.
function filtersHold(b, env) {
  for (const [v1, v2] of env.neqs) if (b[v1] !== undefined && b[v2] !== undefined && b[v1] === b[v2]) return false;
  for (const lt of env.lts) if (lt[0] in b && lt[1] in b && !ltHolds(b, lt)) return false;
  return true;
}

// Positive clauses are joined in the order given. Each uses an index when one
// of its ends is already known. NEQ and LT are tested as soon as their
// variables are bound, and a NOT as soon as every variable it shares with the
// positive clauses is bound, so a clause like "and they had not left yet"
// prunes rows before the next join multiplies them.
//
// `items` are { clause, only }. `only` narrows a clause to triples that are
// "new" (changed since the rule last ran) or "old" (not); see matchDelta.
// `pending` is the NOTs not yet tested on this branch.
function matchPositives(graph, items, bindings, env, pending) {
  const waiting = [];
  for (const neg of pending) {
    if (!neg.need.every(v => v in bindings)) { waiting.push(neg); continue; }
    const [sv, ct, tv, meta] = neg.clause;
    if (hasMatch(graph, sv, ct, tv, bindings, meta)) return [];
  }
  if (items.length === 0) return [bindings];
  const [{ clause: head, only }, ...rest] = items;
  const sv = parseVar(head[0]), tv = parseVar(head[2]);
  const meta = isMeta(head[3]) ? head[3] : null;
  const ks = known(sv, bindings), kt = known(tv, bindings);
  let cands;
  if (only === "new") {
    cands = env.delta.filter(c => c.name === head[1] &&
      (ks === undefined || c.subject === ks) && (kt === undefined || c.target === kt));
    // (a new triple is a new relationship: what it is of, to and by way of is new with it)
    if (graph.isEnd(head[1]) && (graph.asksRelationship(sv) || graph.isRelationship(ks))) cands = cands.concat(graph.ends(head[1], env.delta, ks, kt));
  } else {
    // A NOT that hangs on nothing but the one variable this clause is about to bind, and that has no meta, is
    // true or false of each candidate for good: those it rules out are dropped from the index's live list.
    const opens = [];
    if (!meta) for (const [v, k, end] of [[sv, ks, "subject"], [tv, kt, "target"]]) {
      if (k !== undefined || !v.isVar || v.name in bindings) continue;
      for (const neg of waiting) if (neg.need.length === 1 && neg.need[0] === v.name && !isMeta(neg.clause[3])) opens.push({ neg, name: v.name, end });
    }
    const ofRel = graph.isEnd(head[1]) && (graph.asksRelationship(sv) || graph.isRelationship(ks));
    if (opens.length && !ofRel) {
      const key = `${head[1]}|${ks ?? ""}|${kt ?? ""}|${opens.map(o => o.end + JSON.stringify(o.neg.clause)).join("&")}`;
      cands = graph.liveCandidates(head[1], ks, kt, key, (c) => opens.some(o => hasMatch(graph, o.neg.clause[0], o.neg.clause[1], o.neg.clause[2], { [o.name]: c[o.end] }, null)));
    } else cands = graph.candidates(head[1], ks, kt, ofRel);
    if (only === "old") cands = cands.filter(c => c.stamp <= env.boundary);
  }
  const out = [], seen = meta ? null : new Set();
  for (const c of cands) {
    // Without a meta object a match is "someone asserted this", and one fact
    // must give one row. With one, each author's triple is its own row.
    if (seen) {
      const k = `${c.subject}|${c.target}`;
      if (seen.has(k)) continue;
      seen.add(k);
    }
    const b0 = bindMeta(meta, c, bindings);     // cheapest tests first
    if (b0 === null || !filtersHold(b0, env)) continue;
    const b1 = tryBind(graph, sv, c.subject, b0);
    if (b1 === null) continue;
    const b2 = tryBind(graph, tv, c.target, b1);
    if (b2 === null || !filtersHold(b2, env)) continue;
    out.push(...matchPositives(graph, rest, b2, env, waiting));
  }
  return out;
}

function slotAccepts(graph, v, concrete, bindings) {
  if (v.isExpr) { const r = evalExpr(v.expr, bindings); return r !== undefined && concrete === r; }
  if (v.isLiteral) return concrete === v.value;
  if (!v.isVar) return concrete === v.name;
  if (v.name in bindings) return bindings[v.name] === concrete;
  if (v.type === "Int") return typeof concrete === "number";
  return graph.isA(concrete, v.type);
}

function hasMatch(graph, svRaw, ct, tvRaw, bindings, meta = null) {
  const sv = parseVar(svRaw), tv = parseVar(tvRaw);
  for (const c of graph.candidates(ct, known(sv, bindings), known(tv, bindings), graph.asksRelationship(sv))) {
    if (bindMeta(isMeta(meta) ? meta : null, c, bindings) === null) continue;
    if (!slotAccepts(graph, sv, c.subject, bindings) || !slotAccepts(graph, tv, c.target, bindings)) continue;
    return true;
  }
  return false;
}

function prepare(body, bindings) {
  const { pos, negs, neqs, lts } = splitBody(body);
  const posVars = new Set(Object.keys(bindings));
  for (const c of pos) for (const v of clauseVars(c[0], c[2], c[3])) posVars.add(v);
  const pending = negs.map(clause => ({
    clause, need: clauseVars(clause[0], clause[2], clause[3]).filter(v => posVars.has(v)),
  }));
  const finish = (rows) => rows
    .filter(b => neqs.every(([v1, v2]) => b[v1] === undefined || b[v2] === undefined || b[v1] !== b[v2]))
    .filter(b => lts.every(lt => ltHolds(b, lt)));
  return { pos, pending, neqs, lts, finish };
}

// Matches a resolved body against the whole graph. One bindings object per match.
function matchBody(graph, body, bindings = {}) {
  const { pos, pending, neqs, lts, finish } = prepare(body, bindings);
  const items = pos.map(clause => ({ clause, only: null }));
  return finish(matchPositives(graph, items, bindings, { neqs, lts }, pending));
}

// Matches only what is new. `since` is a place in the graph's change log. A
// match is new if at least one of its positive clauses is met by a triple
// that changed after that; so, for each clause in turn, take that clause from
// the new triples, the clauses before it from the old, and the rest from
// anything. The new clause is joined first, so the others hang off it through
// indexes. Sound because the graph only grows: a NOT can stop being true but
// can never start.
function matchDelta(graph, body, bindings, since) {
  const delta = [...new Set(graph._log.slice(since.logPos))].filter(c => c.stamp > since.tick);
  if (delta.length === 0) return [];
  const { pos, pending, neqs, lts, finish } = prepare(body, bindings);
  const env = { neqs, lts, delta, boundary: since.tick };
  const out = [];
  for (let j = 0; j < pos.length; j++) {
    const items = [{ clause: pos[j], only: "new" }];
    pos.forEach((clause, k) => { if (k !== j) items.push({ clause, only: k < j ? "old" : null }); });
    out.push(...matchPositives(graph, items, bindings, env, pending));
  }
  return finish(out);
}

// A NEWLY NAMED THING. When an implication results in a mint, the runner is the author of the new thing: it is
// named under the client's runner, "Fork1#ann.runner" (Brandon, 29 November). Each client has its own runner, so
// two clients minting in the same pass still cannot collide. What the new thing is, is a realized statement
// like any other, and carries the client's name. An author's own act (say) names its assertion under the author.
const runnerOf = (author) => `${author}.runner`;
function mintFresh(graph, type, layer = "runtime", by = runnerOf(graph.author)) {
  const base = parseCid(type).name;
  let n = (graph._mintCounts.get(type) || 0) + 1;
  while (graph.concepts.has(cid(`${base}${n}`, by))) n++;
  graph._mintCounts.set(type, n);
  const id = graph.addConcept(`${base}${n}`, [], layer, by).id;
  graph.addContext(IS, id, type, layer, graph.author);
  return id;
}

// Writes a resolved GENERATES body under the given bindings. Triples are
// authored by the graph's author. A triple that already holds, under any
// author, is not derived again.
function instantiate(graph, body, initial) {
  const { pos, negs, neqs, mints } = splitBody(body);
  let b = { ...initial };

  // A minted concept's type triple is as much a product of this firing as
  // the triples below, so it is returned with them and carries the firing.
  const mintedCtxs = [];
  for (const mv of mints) {
    const { name, type } = parseVar(mv);
    if (name in b) continue;
    b[name] = mintFresh(graph, type);
    const isCtx = graph.getContext(`${graph.author}|${IS}|${b[name]}|${type}`);
    if (isCtx) mintedCtxs.push(isCtx);
  }

  const unbound = new Set();
  for (const [sv, , tv] of pos) {
    const svP = parseVar(sv), tvP = parseVar(tv);
    if (svP.isVar && !(svP.name in b)) unbound.add(sv);
    if (tvP.isVar && !(tvP.name in b)) unbound.add(tv);
  }
  for (const varStr of unbound) {
    const { name, type } = parseVar(varStr);
    if (name in b || type === "Int") continue;
    for (const cand of graph.conceptsOfType(type).map(c => c.id)) {
      let ok = true;
      for (const [o, ov] of Object.entries(b)) {
        if (o !== name && ov === cand) { ok = false; break; }
      }
      if (!ok) continue;
      for (const [v1, v2] of neqs) {
        const l = v1 === name ? cand : b[v1];
        const r = v2 === name ? cand : b[v2];
        if (l !== undefined && r !== undefined && l === r) { ok = false; break; }
      }
      if (ok) { b[name] = cand; break; }
    }
  }

  for (const [sv, ct, tv, meta] of negs) {
    if (hasMatch(graph, sv, ct, tv, b, meta)) return [];
  }
  for (const [v1, v2] of neqs) {
    if (b[v1] !== undefined && b[v2] !== undefined && b[v1] === b[v2]) return [];
  }

  const added = [];
  for (const [svRaw, ct, tvRaw] of pos) {
    const subj = slotValue(parseVar(svRaw), b), tgt = slotValue(parseVar(tvRaw), b);
    if (subj === undefined || tgt === undefined) continue;
    if (graph.holds(ct, subj, tgt)) continue;
    const ctx = graph.addContext(ct, subj, tgt, "runtime", graph.author);
    if (ctx) added.push({ ctx, bindings: { ...b } });
  }
  return [...mintedCtxs.map(ctx => ({ ctx, bindings: { ...b } })), ...added];
}

function slotValue(v, b) {
  if (v.isExpr) return evalExpr(v.expr, b);
  if (v.isLiteral) return v.value;
  if (v.isVar) return v.name in b ? b[v.name] : undefined;
  return v.name;
}

// The triples a match rests on: one per positive clause. A clause with a meta
// object names the exact triple it bound. Otherwise, where several authors
// assert the same thing, the earliest in the global graph is named.
// (the statements a firing matched, kept beside its premise keys for a runner that records what it observed)
const MATCHED = new WeakMap();
function premiseKeys(graph, body, bindings) {
  const keys = [], statements = []; MATCHED.set(keys, statements);
  for (const clause of splitBody(body).pos) {
    const [svRaw, ct, tvRaw] = clause;
    const meta = isMeta(clause[3]) ? clause[3] : null;
    const subj = slotValue(parseVar(svRaw), bindings), tgt = slotValue(parseVar(tvRaw), bindings);
    if (subj === undefined || tgt === undefined) continue;
    const copies = graph.contextsFrom(subj, ct)
      .filter(c => c.target === tgt && bindMeta(meta, c, bindings) !== null);
    if (copies.length === 0) continue;
    copies.sort((x, y) => (x.seq ?? Infinity) - (y.seq ?? Infinity));
    keys.push(copies[0].key()); statements.push(copies[0]);
  }
  return keys;
}

// ===========================================================================
// EVENTS
// ===========================================================================
// Nothing is ever removed, so something that happened stays in the graph. An
// event must not go on answering for a world that came after it.
//
// A type is an event type when it IS Event (the engine's concept):
//   g.addContext("IS", "Claim", "Event")
// A rule that binds an event may rest only on triples that
//   - are about the event itself, or
//   - this client already held when the event was complete, or
//   - descend from the event: made by a firing that bound it, or by one that
//     bound no event and rested on such a triple. What another event made is
//     that event's doing, even if it rested on something this one made: a
//     player brought home, who then sets out again, is not brought home twice.
// "Already held" is this client's own order of learning (born), not the
// global seq. Whoever answers an event answers for what it knew when it
// heard. An event is complete at the last triple asserted about it.
const EVENT = cid("Event", ENGINE_AUTHOR);

function isEvent(graph, id) {
  if (typeof id !== "string" || graph.contextsTo(EVENT, IS).length === 0) return false;
  return id !== EVENT && !graph.contextsTo(id, IS).length && graph.isA(id, EVENT);
}
// When an event was complete: the last triple asserted (not derived) about it.
function eventBorn(graph, e) {
  let at = -1;
  for (const c of graph.contextsFrom(e)) if (!c.firing && c.born > at) at = c.born;
  return at;
}
function firingOf(graph, id) {
  if (!graph._firingIndex || graph._firingIndexed !== graph.firings.length) {
    graph._firingIndex = new Map(graph.firings.map(f => [f.id, f]));
    graph._firingIndexed = graph.firings.length;
  }
  return graph._firingIndex.get(id);
}
function descends(graph, ctx, e, seen = new Set()) {
  if (!ctx || !ctx.firing || seen.has(ctx)) return false;
  seen.add(ctx);
  const f = firingOf(graph, ctx.firing);
  if (!f) return false;          // derived by someone else: its descent is not known here
  const bound = Object.values(f.bindings || {});
  if (bound.includes(e)) return true;
  if (bound.some(v => isEvent(graph, v))) return false;   // another event's doing
  return f.premises.some(k => descends(graph, graph.getContext(k), e, seen));
}
// May a rule with these bindings rest on these premises?
function admissible(graph, bindings, premises) {
  const events = Object.values(bindings).filter(v => isEvent(graph, v));
  if (!events.length) return true;
  for (const e of events) {
    const at = eventBorn(graph, e);
    for (const k of premises) {
      const c = graph.getContext(k);
      if (!c || c.subject === e || c.target === e || c.born <= at) continue;
      if (!descends(graph, c, e)) return false;
    }
  }
  return true;
}

// ===========================================================================
// RUNNER
// ===========================================================================
class Runner {
  constructor(graph) { this.graph = graph; }
  // HOW THE RUNNER EVALUATES IMPLIES. A rule is a statement made with implies, from one pattern to another:
  // where the first has an occurrence, the runner realizes an occurrence of the second. That statement is what
  // the runner acts on. A rule may also have a name (an implication concept that says which two patterns it is
  // of, as addImplication gives it); the name is a label, how the rule is shown and asked for, and it fires only
  // if its implies statement is held and not superseded. A bare "P implies Q" with no name fires too, under the statement's own id.
  // Both are fired for the authors this client runs rules for, named rules first, in the order they were made.
  implications() {
    const g = this.graph, out = [];
    for (const x of g._byName.get(IMPLIES) || []) {
      if (!g.patterns.has(x.subject) || !g.patterns.has(x.target)) continue;
      const id = g.relationshipOf(x);
      if (this.runsHere(x.author, id) && !isSuperseded(g, id)) out.push({ id, of: x.subject, gen: x.target });
    }
    return out;
  }
  // HOW THE RUNNER EVALUATES INCLUDES, for rules. A rule runs here if it is this client's own, or if this
  // client has included it: a scope whose author is this client (its Scoper) includes the rule, by the Scoper's
  // own statement. Nobody else's inclusion counts, and an inclusion into someone else's scope changes nothing
  // here. That is "an author's assertions change nothing beyond their own scope unless they are patterned
  // after". The older way, the list of authors in graph.runs, still works: it takes an author's rules whole.
  runsHere(author, ruleId) {
    const g = this.graph;
    if (g.runs.has(author)) return true;
    const mine = (x) => x.name === INCLUDES && x.author === g.author && isCid(x.subject) && parseCid(x.subject).author === g.author;
    const into = g._byTarget.get(ruleId) || [];
    if (into.some(mine)) return true;
    // Or through a scope this client has included: a market, say, whose own Scoper included the rule. Including
    // someone's scope is taking up what they put in it. One step only: it does not carry through further.
    return into.some(x => x.name === INCLUDES && isCid(x.subject) && parseCid(x.subject).author === x.author && (g._byTarget.get(x.subject) || []).some(mine));
  }
  // HOW THE RUNNER EVALUATES INSTANTIATES, when the graph is told to keep the record (graph.records = true).
  // Observing is asserting, and the runner is the author. For each occurrence it acts on, the runner makes the
  // statements it matched into a whole: an observation, which is a scope of the runner's that includes them.
  // And it states that the observation instantiates the pattern. So "why is this here" is answered by statements
  // anyone can read, and whose observation it was is the author of those statements. Off unless asked for:
  // it adds a concept and several statements for every firing.
  // The statements that make each thing the pattern asked for the kind of thing it asked for: for "c:Claim"
  // bound to claim1, the "is" statements from claim1 to Claim. An observation is to hold every statement needed
  // to show the pattern applies, and these are needed as much as the ones its clauses matched.
  whatItIs(body, bindings) {
    const g = this.graph, out = [], done = new Set();
    for (const clause of [...splitBody(body).pos, ...splitBody(body).negs]) for (const raw of [clause[0], clause[2]]) {
      const v = parseVar(raw);
      if (!v.isVar || !v.type || v.type === "Int" || done.has(v.name)) continue;
      done.add(v.name);
      const value = slotValue(v, bindings); let type;
      try { type = g.ref(v.type); } catch { continue; }
      if (typeof value !== "string" || !isCid(value) || g.isRelationship(value)) continue;
      // (the shortest run of "is" statements from the thing to the kind)
      const from = new Map([[value, null]]), todo = [value];
      while (todo.length && !from.has(type)) { const x = todo.shift(); for (const c of g.contextsFrom(x, IS)) if (!from.has(c.target)) { from.set(c.target, c); todo.push(c.target); } }
      for (let c = from.get(type); c; c = from.get(c.subject)) out.push(c);
    }
    return out;
  }
  record(firing, ofPattern, matched) {
    const g = this.graph, who = runnerOf(g.author);
    if (!g.concepts.has(OBSERVATION)) return;                       // (the formalism is not published here)
    const name = `Observation_${firing.id.slice(0, 16)}`, o = cid(name, who);
    if (!g.concepts.has(o)) {
      g.addConcept(name, [OBSERVATION], "runtime", who);
      for (const c of matched) g.addContext(INCLUDES, o, g.relationshipOf(c), "runtime", who);
      g.addContext(INSTANTIATES, o, ofPattern, "runtime", who);
    }
    firing.observation = o;
  }
  allImplications() { return this.implications().map(r => r.id); }
  implOf(i)        { const r = this.graph.relationship(i); return r && r.name === IMPLIES ? r.subject : null; }
  implGenerates(i) { const r = this.graph.relationship(i); return r && r.name === IMPLIES ? r.target : null; }

  fireImplication(impl, budget) {
    const g = this.graph, out = [];
    const ofPat = g.patterns.get(this.implOf(impl));
    const genPat = g.patterns.get(this.implGenerates(impl));
    if (!ofPat || !genPat) return out;
    const ofBody = ofPat.body, genBody = genPat.body;   // stored resolved
    const mapping = g.concepts.get(impl)?.mapping || {};
    const hasMapping = Object.keys(mapping).length > 0;
    const ofNegs = splitBody(ofBody).negs;
    // The first time a rule runs here it looks at everything. After that it
    // looks only at what has changed since. The mark is set before firing,
    // so what this run adds is new to the next one.
    const since = g._fired.get(impl);
    g._fired.set(impl, { logPos: g._log.length, tick: g._tick });
    const init = { "?me": g.author };   // "?me" is whoever is firing the rule
    const matches = since ? matchDelta(g, ofBody, init, since) : matchBody(g, ofBody, init);
    for (const b of matches) {
      if (budget && g.concepts.size >= budget.maxConcepts) break;
      // Matches were all found before any of them fired. An earlier firing in
      // this loop may have made a later match's NOT false, so check again
      // against the graph as it is now. Without this, symmetric matches
      // ((a, b) and (b, a)) each fire a rule that was meant to fire once.
      if (!ofNegs.every(([sv, ct, tv, meta]) => !hasMatch(g, sv, ct, tv, b, meta))) continue;
      let remapped = b;
      if (hasMapping) {
        remapped = {};
        for (const [k, v] of Object.entries(b)) if (k in mapping) remapped[mapping[k]] = v;
      }
      // An event answers only for what was here when it happened, and for
      // what came of it.
      const premises = premiseKeys(g, ofBody, b);
      if (!admissible(g, b, premises)) continue;
      const added = instantiate(g, genBody, remapped);
      if (added.length === 0) continue;
      // Record why these triples exist: the rule, the T it was evaluated at
      // (which is what every NOT in the body was true as of), and the triples
      // its positive clauses matched.
      const firing = {
        rule: impl, author: g.author, asOf: g.asOf,
        premises,
        bindings: { ...b },
      };
      firing.id = firingId(firing);
      g.firings.push(firing);
      if (g.records) this.record(firing, ofPat.id, [...(MATCHED.get(premises) || []), ...this.whatItIs(ofBody, b)]);
      for (const { ctx, bindings } of added) {
        ctx.firing = firing.id;
        out.push({ impl, bindings, generated: ctx, firing });
      }
    }
    return out;
  }
  fireAll(budget) {
    const out = [];
    for (const impl of this.allImplications()) {
      out.push(...this.fireImplication(impl, budget));
      if (budget && this.graph.concepts.size >= budget.maxConcepts) break;
    }
    return out;
  }
}

// Fires until a pass adds nothing, or a budget stops it. `settled` is true
// only for a real fixpoint. A halted run is not settled and must not be pushed.
function fireToQuiescence(graph, { maxPasses = 5, maxNewConcepts = 200 } = {}) {
  const runner = new Runner(graph);
  const cap = graph.concepts.size + maxNewConcepts;
  let fires = 0, newC = 0, newX = 0, passes = 0, halted = null, fixpoint = false;
  for (let i = 0; i < maxPasses; i++) {
    const beforeC = graph.concepts.size, beforeX = graph.contexts.length;
    const fired = runner.fireAll({ maxConcepts: cap });
    const dC = graph.concepts.size - beforeC, dX = graph.contexts.length - beforeX;
    passes++;
    if (fired.length === 0 && dC === 0 && dX === 0) { fixpoint = true; break; }
    fires += fired.length; newC += dC; newX += dX;
    if (graph.concepts.size >= cap) { halted = `concept budget (${maxNewConcepts})`; break; }
  }
  if (!fixpoint && !halted) halted = `pass limit (${maxPasses})`;
  return { fires, newC, newX, passes, halted, settled: fixpoint };
}
// The spec's word for it: a graph is unsettled while an implication is waiting to be realized.
const settle = fireToQuiescence;

// ===========================================================================
// STANDARD LIBRARY
// ===========================================================================
const STD_CONCEPTS = ["Implication", "Event", "Assertion"];
const STD_CONTEXTS = ["OF", "TO", "FROM", "SUBJECT", "TARGET", "HAS", "PLACED", "IS", "SUPERSEDES"];
const STD_CONTEXT_TYPES = {
  OF: ["Concept", "Concept"],
  FROM: ["Concept", "Concept"], SUBJECT: ["Concept", "Concept"], TARGET: ["Concept", "Concept"],
  HAS: ["Concept", "Concept"], TO: ["Concept", "Concept"], PLACED: ["Concept", "Concept"],
  IS: ["Concept", "Concept"], SUPERSEDES: ["Concept", "Concept"],
};

// A graph for `author` to work in, holding the engine vocabulary. The
// vocabulary is authored by the engine, not by the client.
// Every graph holds the formalism: the fifty-six lines, published as the engine's own statements. `assertion:
// false` publishes the core alone (lines 1 to 32). `formalism: false` gives the library as it was before them.
function buildStandardLibrary(author, { formalism = true, assertion = true, proposed = true } = {}) {
  const g = new Graph(author);
  const E = ENGINE_AUTHOR;
  for (const k of ["Concept", "Link", "Pattern"]) g.addConcept(k, [], "engine", E);
  for (const k of STD_CONCEPTS) g.addConcept(k, ["Concept"], "engine", E);
  // Each is the one before it with something more said: a link is a concept that joins, and a relationship is
  // a link whose two ends are named. (Concept, salt's word for object, is the first: it only is.)
  g.addConcept("Relationship", ["Link"], "engine", E);
  for (const k of STD_CONTEXTS) g.addConcept(k, ["Link"], "engine", E);
  for (const [ctx, [s, t]] of Object.entries(STD_CONTEXT_TYPES)) {
    g.addContext("SUBJECT", ctx, s, "engine", E);
    g.addContext("TARGET", ctx, t, "engine", E);
  }
  g.addContext("IS", "Link", "Concept", "engine", E);
  g.addContext("IS", "Pattern", "Concept", "engine", E);
  if (formalism) withFormalism(g, { assertion, proposed });
  return g;
}

// A RULE IS ITS IMPLIES STATEMENT, and that statement's id is the rule's id. Nothing in the graph joins a name
// to it (Brandon, 29 November: "nothing? remember we said so if it bugs later"). The engine once kept a concept
// for each named rule, joined to its two patterns by IMPLICATION_OF and GENERATES; those are gone. What is
// left of a name is the label on the rule's first pattern ("GrantLate_of"), which is how a rule is shown and
// how it is found when asked for by name. The runner decides nothing by it.
const labelOf = (graph, statement) => { const r = graph.relationship(statement), p = r && graph.patterns.get(r.subject); return p ? String(p.label).replace(/_of$/i, "") : null; };
function ruleLabel(graph, rule) { return labelOf(graph, rule) ?? (isCid(rule) ? parseCid(rule).name : String(rule)); }
// The rule an author gave this label: the one still standing, or failing that the latest stated.
function ruleNamed(graph, name, author = graph.author) {
  const said = graph.contextsNamed(IMPLIES).filter(c => c.author === author && graph.patterns.has(c.subject) && graph.patterns.has(c.target) && labelOf(graph, graph.relationshipOf(c)) === name).map(c => graph.relationshipOf(c));
  return said.find(id => !isSuperseded(graph, id)) ?? said[said.length - 1] ?? null;
}
// A rule given as its statement's id, or as a label ("GrantLate", or "GrantLate#ann" for another author's).
function ruleStatement(graph, rule, author = graph.author) {
  if (graph.isRelationship(rule)) return rule;
  const { name, author: by } = isCid(rule) ? parseCid(rule) : { name: String(rule), author };
  return ruleNamed(graph, name, by);
}

// HOW THE RUNNER EVALUATES SUPERSEDES. Superseding is said of implies statements: "this implies statement
// supersedes that one". A statement its own author has superseded is not realized. Anyone may say they
// supersede someone else's rule; that is a claim in the graph, and it does not stop the rule.
function isSuperseded(graph, rule) {
  const st = graph.isRelationship(rule) ? rule : null, r = st && graph.relationship(st);
  return !!r && graph.contextsTo(st, SUPERSEDES).some(c => c.author === r.author);
}
// One rule supersedes another: said of their implies statements, whether either is given by label or by statement.
function supersede(graph, newer, older, author = graph.author) {
  const a = ruleStatement(graph, newer, author), b = ruleStatement(graph, older, author);
  if (!a || !b) throw new Error("supersede: both must be rules whose implies statement is held");
  if (a === b) throw new Error("supersede: a rule cannot supersede itself");
  return graph.addContext(SUPERSEDES, a, b, "rule", author);
}

// States a rule: one pattern implies another. The name labels the two patterns and nothing else.
function addImplication(graph, name, ofBody, genBody, author = graph.author) {
  const of = graph.addPattern(`${name}_of`, ofBody, author);
  const gen = graph.addPattern(`${name}_gen`, genBody, author);
  const made = implies(graph, of.id, gen.id, author);
  const said = made ?? graph.contextsFrom(of.id, IMPLIES).find(x => x.target === gen.id && x.author === author);
  return { id: graph.relationshipOf(said), name, of: of.id, gen: gen.id, author };
}
// The rule itself, as the formalism says it: one pattern implies another. This is the statement the runner
// realizes. addImplication states it and gives it a name; stated alone, it is a rule with no name.
function implies(graph, ofPattern, genPattern, author = graph.author) {
  return graph.addContext(IMPLIES, ofPattern, genPattern, "rule", author);
}

// Changes a rule without changing anything: a new implies statement between new patterns, and a statement
// that it supersedes the old one. The old rule, its patterns and everything it derived stay in the graph.
// `old` is the old rule's statement id or its label.
function reviseImplication(graph, old, ofBody, genBody, author = graph.author) {
  const was = ruleStatement(graph, old, author);
  if (!was) throw new Error(`reviseImplication: no rule ${old}`);
  const now = addImplication(graph, ruleLabel(graph, was), ofBody, genBody, author);
  if (now.id !== was) graph.addContext(SUPERSEDES, now.id, was, "rule", author);
  return now;
}

return { LAYER_RANK, Concept, Context, Pattern, canonFiring, firingId, canonBody, patternName, Graph, RELATIONSHIP, relationshipName, isRelationshipId, highestLayerOf, resolveBody, matchBody, matchDelta, runnerOf, EVENT, admissible, Runner, fireToQuiescence, settle, buildStandardLibrary, ruleLabel, ruleNamed, ruleStatement, isSuperseded, supersede, addImplication, implies, reviseImplication, ENGINE_AUTHOR, RENAMED, engineName, cid, isText, text, textOf, isCid, parseCid };
})();
return M_neosalt;
})();