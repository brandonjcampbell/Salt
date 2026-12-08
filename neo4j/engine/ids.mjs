// Names and ids. A leaf module: the engine and the formalism both stand on it, and it imports nothing.
export const ENGINE_AUTHOR = "salt";

export const SEP = "#";

// THE ENGINE'S WORDS ARE THE FORMALISM'S. The spec says is, concept, bond, relation, of, to, implication and
// assertion, in lower case. The engine used to say IS, Concept, Link, Relationship, OF, TO, Implication and
// Assertion. The old words are still understood wherever a name is given, and every id is made with the new one,
// so nothing that says "IS" has to change and nothing the engine says back uses it. (A graph stored before the
// rename holds the old ids, and the ids of its relationships and patterns are hashes over them: rebuild it.)
export const RENAMED = { IS: "is", Concept: "concept", Link: "bond", Relationship: "relation", OF: "of", TO: "to", Implication: "implication", Assertion: "assertion",
  ISNT: "isn't", SPECIFIES: "specifies", IMPLIES: "implies", INCLUDES: "includes", OBSERVES: "observes", INSTANTIATES: "instantiates",
  // (the engine's Pattern is the formalism's pattern: the scope on the end of an implication, whose cases are observed)
  Pattern: "pattern",
  // (lines 53 to 56: the runner's word for one thing taking another's place)
  SUPERSEDES: "supersedes",
  // (synonyms, on Brandon's word of 29 November: a verb's SUBJECT is its of-end and its TARGET is its to-end)
  SUBJECT: "of", TARGET: "to" };
export const engineName = (name) => Object.hasOwn(RENAMED, name) ? RENAMED[name] : name;
export function cid(name, author) { return `${author === ENGINE_AUTHOR ? engineName(name) : name}${SEP}${author}`; }

// TEXT. A triple's target may be a concept, a number, or a piece of text. Text is a value, as a number is: it
// has no author and is no concept, and two triples that say the same words point at the same thing. In a graph
// it is held as a string that begins with a double quote, which no concept id can. It is kept to one line of at
// most 400 characters, with no "|" in it, so that a triple's key stays a key.
export const isText = (x) => typeof x === "string" && x.charCodeAt(0) === 34;
export const text = (words) => '"' + String(words).replace(/[|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 400);
export const textOf = (x) => x.slice(1);
export function isCid(x) { return typeof x === "string" && x.includes(SEP); }
export function parseCid(id) {
  const i = id.indexOf(SEP);
  return { name: id.slice(0, i), author: id.slice(i + 1) };
}
