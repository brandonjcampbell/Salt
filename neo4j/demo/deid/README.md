# De-identification: HIPAA Safe Harbor as salt physics

The second panel demo. Same thesis as the Desk, in the other direction: the Desk governs what a bot may *say*;
this governs what a human's content may *contain*. The policy is 45 CFR 164.514(b)(2) and HHS's 2012 guidance
(the corpus for the RAG and GraphRAG setups is in `data/hipaa-corpus/`: the sources in `raw/` are in git; everything else is rebuilt from them by `python scripts/deid-corpus.py`, and the vectors on first ingest).

## The model

| who says it | what they say | link |
|---|---|---|
| **reader** (the LLM) | this span in this content is a `Name` / `ZipPrefix` / `Phone` / `Age` / ... | `OBSERVED_IN`, `OF_TYPE`, and for the conditional ones `NAMES`, `MENTIONS_PREFIX`, `AGE_VALUE`, `YEAR_VALUE`, `CODE_IS` |
| **census** | a ZIP3 prefix's population | `POPULATION` |
| **roster** | who holds which role (patient, relative, employer, household member; provider, workforce) | `HOLDS` |
| **registry** | which codes were assigned under 164.514(c) | `IS Exempt` |
| **ocr** | the clauses, and the physics | `THRESHOLD`; the implications |
| **anyone** | "I have actual knowledge about this content" | `ABOUT` |
| **the runner** | a Violation, minted when a clause's pattern is complete | `FROM`, `VIOLATES`, `FOUND_IN`, `GROUNDED_ON` |

The reader never says violation, PHI or de-identified. 30 implications (`deid.physics.mjs`):

- 19 flat identifiers: seen in content → Violation of that clause (D–Q, plus B for street/city/county, C for
  sub-year date elements, R for a unique characteristic, and partial SSN/MRN from guidance 3.2).
- Names, three ways: unresolved to the roster → A; resolved to a protected role → A; resolved to a provider or
  workforce member → *nothing fires* (guidance 3.8). This is the over-observation beat. Initials go the same
  three ways, as a derivative of a name (3.2).
- ZIP prefixes: population ≤ 20,000 by the census → B(2); no census figure → B(1); otherwise nothing.
- Ages: stated over 89 → C; birth year implying over 89 against the content's date → C (Cypher profile only;
  it needs arithmetic).
- Codes: not registered under 164.514(c) → R; unresolved → R; registered → nothing.
- Actual knowledge: a human's assertion → (b)(2)(ii), grounded on that assertion, in that human's name.

`world.json` is the demo's world by author. `clauses.json` maps each clause concept to its CFR path and the
guidance sections that gloss it, for the audit query.

## The beats

1. Same draft, same LLM, with and without salt. Without: "is this de-identified?" and a plausible paragraph.
   With: observations in, violations out, each with clause, span and author.
2. Over-observation. The reader flags "Dr. Okafor". The roster says Okafor HOLDS Provider. No pattern
   completes. No false positive — not because anything filtered it, because nothing asked for it.
3. Time. The census says P036 has 13,153 people (2020) → violation. A newer census says 21,000 → re-settle → the
   violation's premise is superseded. The reader was never re-run.
4. The audit. Every violation of (A) this quarter by author of the content; every violation that rested on a
   census figure since superseded.

## Status

- [x] physics, world, clauses; `node smoke.mjs` passes (in-memory matcher)
- [x] all 30 implications translate to the Cypher profile (`translate` in engine/cypher-rules.mjs)
- [x] reader prompt and tool contract (`reader.mjs`): one tool, `observe`; `assertObservations()` turns its output into statements
- [x] six content drafts with gold observations and the traps seeded (`drafts/`); `node gold.mjs` — 42/42 as expected
- [x] the reader on Haiku, three passes (`scripts/deid-read.mjs --runs 3`): 124/126 gold spans, 0 wrong type, 1 duplicate; physics 85/87 on what it was told
- [x] the five setups (`arms.mjs`, `scripts/deid-compare.mjs`; `deid-rescore.mjs` re-scores a saved run). First pass on Haiku, quality of 100:
      Bare 73 (758k tokens in) · RAG 67 · GraphRAG 63 · **Salt 97** · GraphRAG + salt 90. Every LLM setup's false positives are facts outside the text
      (registered codes, a provider's name, a large ZIP3); every LLM setup missed the unregistered code and the initials. Salt's one miss is the
      implied age, which needs the Cypher profile's arithmetic.
- [ ] Aura: load the corpus graph (`data/hipaa-corpus/load_graphrag.cypher`) and the physics; audit queries (`audit.cypher`)
- [ ] author conditions in the Cypher profile (`{ by: "census" }`) — not translated yet; the bundle for Cypher is
      written without them and the world is loaded so only those authors say those things

## Run

    npm run deid:ui                    # review page at http://127.0.0.1:4949 — paste or drop a text; clauses, recommendation, sanitized version
    npm run deid:policy                # writes policy-browser.html: the regulation on the left, its graph (and the rules on it) on the right
    node scripts/deid-report.mjs demo/deid/runs/compare-<stamp>.json   # a page to read a comparison run case by case, with the rules explorer

    node demo/deid/deid.physics.mjs    # writes deid.salt.json, world.json, clauses.json
    node demo/deid/smoke.mjs           # 15 observations + 1 knowledge assertion → 9 violations, all expected
    node demo/deid/gold.mjs            # the six drafts' gold observations through the physics → 42/42
