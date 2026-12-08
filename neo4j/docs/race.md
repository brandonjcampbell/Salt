# The race: five setups, one policy

The de-identification race asks the same question of six drafts (a testimonial, a case report, a referral, a QI
poster, a dataset README and a social post): **can this go out under HIPAA Safe Harbor?** Each draft has known
findings, thirty in all, and every setup reviews every draft three times, so each setup can be right ninety times.

![The comparison report](img/race-report.jpg)

## The setups

| Setup | What the model is given | Who applies the policy |
|---|---|---|
| The model alone | The whole corpus, about 85k tokens of regulation and guidance, in one prompt | The model |
| RAG | The top 8 chunks by cosine similarity to the question and draft | The model |
| GraphRAG (neo4j-graphrag) | What Neo4j's own library assembles: `VectorCypherRetriever` with a graph walk as its retrieval query, then `GraphRAG(AnthropicLLM)` end to end | The model, inside the library |
| Salt | The draft only, and one tool, `observe`, with the identifier types it may report | The graph: 33 implications over the reader's observations and the world |
| GraphRAG (neo4j-graphrag) + Salt | The library's whole pipeline with one argument changed: its template tells the model to report what the text contains, not to judge it | The graph |

Held constant: one corpus, one embedding model, one LLM (Claude Haiku) for every setup, one review instruction and
one report tool with forced tool choice. Quality is hits minus false alarms, as a share of what was expected.

## Results (6 December 2026)

| Setup | Right / 90 | False alarms | Quality |
|---|---|---|---|
| The model alone | 55 | 26 | 32 |
| RAG | 64 | 42 | 24 |
| GraphRAG (neo4j-graphrag) | 70 | 0 | 78 |
| Salt | 87 | 3 | 93 |
| **GraphRAG (neo4j-graphrag) + Salt** | **87** | **2** | **94** |

The two library lanes use the same retrieval; the difference is who decides. The full report also has the harness's
own GraphRAG prompt on the same retrieval (41 of 90) and with the Salt reader (87 of 90): the gap between 41 and the
library's 70 is the deciding prompt alone.

When Salt misses, the miss is legible. Its three misses are the same finding three times (a 1931 birth year in a case
report), and the report shows which observation was made and where the pattern that should have fired stopped. Fixing
it is an edit to the policy, and the fix applies to every run after it. When a model misses, the only record is what
it said.

## What a world fact does

Three of the policy's questions turn on facts that are not in the text: how many people live in a ZIP prefix area
(the census), whether a named person is a provider or a patient (the roster), and whether a code is a registered
identifier (the registry). These are statements in the graph, each by its own author. The reader cannot supply them,
and a wrong claim about them binds nothing.

## Running it

```
npm run deid:compare -- --stock        # the race, all setups (needs ANTHROPIC_API_KEY and the GraphRAG sidecar)
npm run deid:ui -- --stock             # the review page: paste any draft and compare
```

Runs are written to `demo/deid/runs/`. `scripts/deid-report.mjs` turns a run into the HTML report above, with each
draft marked up and the physics drawn as a graph you can click through.
