# On Neo4j: Relate, Aura, and many runners

The same graph lives in three scopes. The runner is one small imperative, so it fits anywhere; Salt runs it in
three places, each holding the same graph at a different scope.

![Three scopes, one graph](img/explainer-scopes.jpg)

| Scope | What it is | What lives there |
|---|---|---|
| In process | The runner, next to the model | Scratch work for this session |
| **Neo4j Relate** | The embedded graph on the device; it speaks Cypher | The working copy: what this client has settled, and what it has not yet published |
| **Neo4j Aura** | Shared, ACID, append-only | The record: the policy, the world facts, and every published statement and firing |

Moving statements between scopes is always a **union**: commutative, associative and idempotent. Sync in any order,
sync twice, sync after a crash, and the result is the same.

![Promote, then publish](img/explainer-promotion.jpg)

## The record in Aura

Every fact is kept twice, once to be matched and once to be pointed at:

```
(s:Concept)-[:MENTIONS_PREFIX {id, seq, author}]->(o:Concept)       the edge a rule matches
(x:Relationship {id, seq, at, author, pred, layer, firing, world})  the same fact, as a record
(x)-[:SALT_OF]->(s)  (x)-[:SALT_LINK]->(predicate)  (x)-[:SALT_TO]->(o)

(:Firing {id, author, asOf, at, rule, ruleAuthor, premises, world})
  -[:OF_RULE]->     the implication
  -[:SALT_PREMISE]-> each statement it rested on
(x:Relationship)-[:SALT_BY]->(:Firing)                              for a statement a rule made
```

The edge makes matching quick and patterns readable. The record makes a statement something that can be pointed at,
so *why is this here* is a walk. Both are written in one statement and never changed.

- **Push** (`cypher/push.cypher`) is one transaction. Statements already there are skipped; the rest are numbered
  from the current count. If two pushes read the same count, the uniqueness constraint on `seq` fails one and it is
  retried, so commit order is `seq` order with no gaps.
- **Pull** is `WHERE x.seq > $cursor`. No change data capture is needed, because nothing is ever updated or deleted.
- **Worlds.** One Aura holds every app's record (`deid`, `desk`, `airline`, the room's `shared` world). They share one
  clock; a world is what a client pulls and what its reset removes.

## Many runners, no coordinator

![Many runners](img/explainer-runners.jpg)

Three runners in three places settle locally and publish in any order. Each re-settles from Aura and reaches the same
graph, because the same statements always complete the same patterns. A peer can verify another runner's work rather
than trust it: a firing carries its premises.

Disagreement is not a conflict either. If a partner says a ZIP area has 25,000 people and the census says 13,153,
both are on the record; the pattern asks for the census.

## Setting it up

```
copy .env.example .env        # the four values from the credentials file Aura gives you
npm run deid:ingest           # the HIPAA corpus graph and embeddings, for the retrievers
node scripts/relate-smoke.mjs # checks Relate (@relate/relate) on this machine
```

`.\scripts\reinit.ps1` empties the Aura instance completely and rebuilds what the demos need.
