# The Salt viewer

A window onto any salt bundle. It reads; it never writes.

```
npm run explore            # then open http://127.0.0.1:4747
npm run explore:app        # the same in a window of its own (needs Electron)
```

It finds every `*.salt.json` in the repository and opens a folder's bundles together, so the de-identification
physics and its world (the census, the roster, the registry) are read as one salt. The layout follows salt's layers:
engine, physics, content and runtime. The address keeps where you are, so a link opens the same view.

## Physics: patterns and implications

Each implication is drawn as the pattern it is *of* and the pattern it *generates*, with the implications it feeds,
is fed by, and stops (by making a `NOT` false). Below the drawing, the rule as written in salt and as the Cypher the
engine would ask Relate.

![An implication: Zip_SmallUnit](img/viewer-implication.jpg)

For the de-identification rules, three links open Neo4j Browser on Aura: everywhere the pattern was found and fired,
everything the implication made, and both together with each firing between.

The concepts tab draws what there can be as a map: here, observations, content, violations and the clauses they
violate.

![The concept map](img/viewer-concepts.jpg)

The same view over the whole Privacy Rule: 535 implications, each one a permitted use or disclosure, a requirement,
or a right.

![A Privacy Rule implication](img/viewer-privacy.jpg)

## Engine: what salt is made of

The engine layer shows salt's own library with the same views as any bundle. Its concepts and verbs are the
formalism: *is*, *isn't*, *bond*, *relation*, *scope*, *inclusion*, *implication*, *specification*, *supersession*,
and the assertion package that gives every statement an author.

![The engine's concepts](img/viewer-engine.jpg)

The Formalism tab sets its fifty-six lines beside what the engine actually holds for each, so the spec and the
implementation can be read against each other.

![The formalism: 56 lines](img/viewer-formalism.jpg)
