# Salt on Neo4j

**AI decisions you can audit against the policy in force when they were made.** Salt is declarative physics for
accountable AI: the language model translates a request into statements, and a very small loop runs the policy's
patterns and implications until the graph settles. The answer comes back with its premises and its rule, committed
to an append-only record in Neo4j.

**See it live: [brandonjcampbell.github.io/Salt/neo4j](https://brandonjcampbell.github.io/Salt/neo4j/)** (the explainer, the policy browser and the comparison report, in the browser).

![The challenge: a likely answer, or an auditable one](docs/img/explainer-challenge.jpg)

This folder is the Neo4j build of [Salt](../README.md): the same formalism as the single-file editor at the root of
this repository, ported to Node, kept in a local graph (Neo4j Relate) and published to a shared one (Neo4j Aura).

## The race

Six drafts, thirty known findings, three runs each, the same model (Claude Haiku) and the same prompt, through five
setups. The question each time: can this go out under HIPAA Safe Harbor?

| Setup | Right / 90 | False alarms | Quality |
|---|---|---|---|
| The model alone, whole policy in context | 55 | 26 | 32 |
| RAG | 64 | 42 | 24 |
| GraphRAG (neo4j-graphrag) | 70 | 0 | 78 |
| Salt | 87 | 3 | 93 |
| **GraphRAG (neo4j-graphrag) + Salt** | **87** | **2** | **94** |

In the last lane, Neo4j's own GraphRAG pipeline retrieves and the model reports what it sees; a pattern decides.
**[More on the race →](docs/race.md)**

![The race, run in the explainer](docs/img/explainer-race.jpg)

## Why Neo4j

Salt alone and GraphRAG + Salt finish a point apart here. What Neo4j adds is mostly not in that table:

- **Aura is the record.** The policy, the world facts and every published statement and firing live in one shared,
  ACID, append-only graph. *Why was this decided* is a walk from the answer to its rule and its premises.
- **A past decision keeps its policy.** A change is a new statement that supersedes the old one, so an audit years
  later sees the policy as it stood on the day.
- **A rule is a Cypher match.** Each pattern is a read-only Cypher query, kept beside the data it governs.
- **Many runners, one graph.** Clients settle locally in Neo4j Relate and publish to Aura in any order. Every sync is
  a union, so they agree without a coordinator.
- **Retrieval for policies too large to read whole.** GraphRAG puts the relevant part of the policy in front of the
  model and Salt still decides. This race does not test that scale.

**[More on Relate, Aura and many runners →](docs/neo4j.md)**

## The components

<table>
<tr>
<td width="50%" valign="top"><a href="docs/explainer.md"><img src="docs/img/explainer-policy.jpg" alt="The explainer"></a>
<b><a href="docs/explainer.md">The explainer</a></b><br>A live slide deck: every slide makes statements and runs the runner in front of you. Works offline.</td>
<td width="50%" valign="top"><a href="docs/race.md"><img src="docs/img/race-report.jpg" alt="The comparison report"></a>
<b><a href="docs/race.md">The race and its report</a></b><br>Five setups on the same drafts, with each draft marked up and the physics drawn as a graph.</td>
</tr>
<tr>
<td valign="top"><a href="docs/policy-browser.md"><img src="docs/img/policy-section.jpg" alt="The policy browser"></a>
<b><a href="docs/policy-browser.md">The policy browser and the Privacy Rule</a></b><br>The regulation beside the salt that enforces it: 535 rules covering all 922 paragraphs of Subpart E.</td>
<td valign="top"><a href="docs/salt-viewer.md"><img src="docs/img/viewer-implication.jpg" alt="The Salt viewer"></a>
<b><a href="docs/salt-viewer.md">The Salt viewer</a></b><br>Any bundle's concepts, verbs, patterns and implications, each rule beside its Cypher.</td>
</tr>
<tr>
<td valign="top"><a href="docs/engine.md"><img src="docs/img/explainer-runner.jpg" alt="The engine"></a>
<b><a href="docs/engine.md">The engine</a></b><br>Statements, patterns, implications and firings; one small runner; the fifty-six-line formalism.</td>
<td valign="top"><a href="docs/neo4j.md"><img src="docs/img/explainer-scopes.jpg" alt="Relate and Aura"></a>
<b><a href="docs/neo4j.md">On Neo4j: Relate, Aura, many runners</a></b><br>Three scopes, one graph. Every sync is a union, so runners agree without a coordinator.</td>
</tr>
<tr>
<td valign="top"><a href="docs/support-bots.md"><img src="docs/img/airline.jpg" alt="Support bots"></a>
<b><a href="docs/support-bots.md">Support bots made from a policy</a></b><br>The bereavement-fare case: a support desk and five airline bots, side by side.</td>
<td valign="top"><a href="docs/room.md"><img src="docs/img/room.jpg" alt="The room"></a>
<b><a href="docs/room.md">The room</a></b><br>The smallest multiplayer world: every move a statement, every player a client of the same record.</td>
</tr>
</table>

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
once: `.\scripts\deid-run-all.ps1 -SkipIngest`. The explainer, the policy browser and the reports are plain HTML files
and open from disk with nothing running.

## What is here

| | |
|---|---|
| `engine/` | The runner (`neosalt.mjs`), the formalism (`formalism.mjs`), bundles (`bundle.mjs`), sync, and patterns as Cypher (`cypher-rules.mjs`) |
| `server/`, `cypher/` | The shared record in Aura: append-only pushes, pulls, firings with their premises, one record per world |
| `demo/deid/` | HIPAA Safe Harbor as salt: the race, the review page, the explainer and the policy browser |
| `demo/privacy/` | The whole HIPAA Privacy Rule (45 CFR 164 Subpart E) as salt |
| `demo/desk/`, `demo/policy/` | Support bots whose decisions are made by a salt policy |
| `explorer/` | The Salt viewer |
| `game/` | The room |
| `data/hipaa-corpus/raw/` | The regulation (eCFR), the HHS de-identification guidance and the ZIP3 census table |
| `test/` | `npm test`: 211 tests, no database needed |

## The ideas, briefly

- **Statements are forever.** Every fact is a statement by an author. Nothing is overwritten: a change is a new
  statement that supersedes the old one, so a past decision still shows the policy in force when it was made.
- **A rule is a pattern implying a pattern.** Where the left-hand pattern is found, the runner realizes the
  right-hand one, once, and records the firing: the rule, and the statements it rested on.
- **The runner is small.** One imperative loop runs to quiescence, in the browser, in Node, and (in the games Salt was
  first built for) in Rust. Runners with the same policy agree without a coordinator, because merging append-only
  records is a union.
- **The model translates; the graph decides.** A wrong claim by the model is a statement on the record. Where the
  world already holds the fact (the census, the roster), the claim binds nothing.
