# The engine

`engine/neosalt.mjs` is salt's graph, matcher and runner, ported to plain JavaScript with no dependencies. It runs
in a browser (the explainer bundles it unchanged) and in Node. A Rust runner with the same semantics runs in the
games Salt was first built for; the two are parity-checked against the same bundles.

![The runner, function by function](img/explainer-runner.jpg)

## Principles

1. **Nothing mutates.** Statements are never changed or deleted in the shared graph. Change is supersession: a new
   statement, and a statement saying what it replaces.
2. **Everything is authored.** Author is part of identity. A concept is `(author, name)`; a statement is
   `(author, subject, predicate, target)`. Two authors asserting the same thing make two statements.
3. **Size is the clock.** A statement's `seq` is the count of statements when it lands. "As of T" means the graph
   when it had T statements; there is no counter node.
4. **`NOT` means not as of T.** A negation is evaluated against the graph as of a T, and records that T, so it stays
   true forever.
5. **Clients settle, then push.** A client fires its rules to a true fixpoint and pushes what follows. A run halted
   by its budget is not a fixpoint and is not pushed.
6. **Patterns are versioned by content.** A pattern's identity is the hash of its body, and each firing points at
   the exact version that produced it.

## Statements, patterns, implications

- A **pattern** is a set of clauses with placeholders: `o:Observation MENTIONS_PREFIX z:Prefix`, `NOT ...`,
  comparisons such as `n < t`.
- An **implication** says one pattern implies another. Where the first is found, the runner realizes the second,
  once, minting new concepts where it says `MINT`.
- A **firing** records the rule, the T it was evaluated at, the statements its positive clauses matched, and the
  bindings. Its id is a hash of that content, so the same firing has the same id on any client.

The runner: match every implication against what changed since it last looked, realize what is new, and repeat until
a pass adds nothing. `fireToQuiescence` returns `settled: true` only at a real fixpoint.

## The formalism

`engine/formalism.mjs` holds the fifty-six lines Salt is built on, from `is is is` through supersession, and checks
that the engine's own library says each of them. A bundle may extend the formalism with lines of its own (a verb
that narrows another, a noun for a verb), and those are the bundle author's statements.

## Patterns as Cypher

`engine/cypher-rules.mjs` translates a pattern into a read-only Cypher query: clauses become `MATCH`, a `NOT`
becomes `WHERE NOT EXISTS { ... }`, a type test narrows a node to its label. The same rule can then be asked of Relate
or Aura directly. The explainer and the Salt viewer both show a rule beside its Cypher.

## Bundles

`engine/bundle.mjs` loads a bundle (concepts, verbs, patterns, implications, seed facts) into a graph under one
author, and pushes what a graph's author has said to the shared record, with its firings and patterns.

```
npm test        # 211 tests, no database needed
```
