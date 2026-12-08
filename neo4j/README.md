# Salt on Neo4j

**Declarative physics for accountable AI.** The language model translates a request into statements. A very
small loop runs the policy's patterns and implications until the graph settles. The answer comes back with its
premises and its rule, committed to an append-only record in Neo4j.

This folder is the Neo4j build of [Salt](../README.md): the same formalism as the single-file editor at the root of
this repository, ported to Node, kept in a local graph (Neo4j Relate) and published to a shared one (Neo4j Aura).

## What is here

| | |
|---|---|
| `engine/` | The runner (`neosalt.mjs`), the formalism (`formalism.mjs`), bundles (`bundle.mjs`), sync, and the translation of patterns into Cypher (`cypher-rules.mjs`) |
| `server/`, `cypher/` | The global graph in Aura: append-only pushes, pulls, firings with their premises, one record per world |
| `demo/deid/` | **HIPAA Safe Harbor as salt**: the de-identification race, the review page, the explainer (`salt-explainer.html`) and the policy browser |
| `demo/privacy/` | The whole HIPAA Privacy Rule (45 CFR 164 Subpart E) as salt: 535 rules covering all 922 paragraphs |
| `demo/desk/`, `demo/policy/` | Support bots whose decisions are made by a salt policy |
| `explorer/` | The Salt viewer: any bundle's concepts, verbs, patterns and implications, with each pattern as Cypher |
| `game/` | The room: a small multiplayer world whose rules run in each client's salt |
| `data/hipaa-corpus/raw/` | The regulation (eCFR), HHS de-identification guidance and the ZIP3 census table the demos are built from |
| `test/` | `npm test` |

## The race

The same 30 drafts, three runs each, the same model (Claude Haiku) and the same prompt, through five setups:

| Setup | Right / 90 | False alarms |
|---|---|---|
| The model alone, whole policy in context | 55 | 26 |
| RAG | 64 | 42 |
| GraphRAG (neo4j-graphrag) | 70 | 0 |
| Salt | 87 | 3 |
| **GraphRAG (neo4j-graphrag) + Salt** | **87** | **2** |

In the last lane, Neo4j's own GraphRAG pipeline retrieves and the model reports what it sees; a pattern decides.
The run files and reports are in `demo/deid/runs/`.

## Running it (Windows, PowerShell)

```
npm install
copy .env.example .env        # Aura's URI and password; ANTHROPIC_API_KEY for the models
.\start.ps1                   # the Salt viewer, the GraphRAG sidecar, and the hub with the explainer
```

Then open http://localhost:4949/explainer. From the hub: the review page (`/`), the policy browser (`/policy`),
the run reports (`/runs`) and the three scopes (`/relate`). `.\start.ps1 -Only desk,airline` adds the support bots;
`-Memory` keeps everything off Aura. `.\start.ps1 -Stop` closes it all.

Without a key the bots run on fixed habits (`-Scripted`). The neo4j-graphrag sidecar needs its virtual environment
once: `.\scripts\deid-run-all.ps1 -SkipIngest`.

## The ideas, briefly

- **Statements are forever.** Every fact is a statement by an author. Nothing is overwritten: a change is a new
  statement that supersedes the old one, so a past decision still shows the policy in force when it was made.
- **A rule is a pattern implying a pattern.** Where the left-hand pattern is found, the runner realizes the
  right-hand one, once, and records the firing: the rule, and the statements it rested on.
- **The runner is small.** One imperative loop runs to quiescence. The same loop runs in the browser, in Node and
  (in the games Salt was first built for) in Rust; many runners with the same policy agree without a coordinator,
  because merging append-only records is a union.
- **The model translates; the graph decides.** A wrong claim by the model is a statement on the record. Where the
  world already holds the fact (the census, the roster), the claim binds nothing.
