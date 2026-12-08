# The explainer

[`demo/deid/salt-explainer.html`](../demo/deid/salt-explainer.html) is a single self-contained page: a slide deck in
which every slide is live. The statements, the runner and the race data are all inside it, so it works offline. Open
it straight from disk, or from the hub at `http://localhost:4949/explainer`, where each slide also links to the
running apps, the code and the graph in Aura.

Arrow keys step through it. Buttons on a slide make statements; **run the runner** settles them in front of you.

![The title slide](img/explainer-cover.jpg)

## Where the conversation can go

Slide 1 is a map rather than an agenda. Four paths leave the salt node, and each one jumps to where its part of the
deck begins. The bold one is the default.

![Four directions from here](img/explainer-paths.jpg)

## Act I: the challenge and the opportunity

**A deterministic model for a deterministic policy.** RAG and GraphRAG retrieve, but the model still decides, and a
model can only make an answer likely. With Salt, the model translates the request into statements, a very small loop
runs the policy until the graph settles, and what comes back is an auditable answer.

![The challenge](img/explainer-challenge.jpg)

**Put the decision in the graph.** The rule as salt beside the Cypher it becomes, the walk it takes, and the ACID
transaction that commits the verdict with its premises. GraphRAG retrieves. The LLM translates. Salt decides. The
graph remembers.

![The opportunity](img/explainer-opportunity.jpg)

**The race.** Five setups, the same drafts, the same model. Press *run the race* and watch the lanes fill; click a
cell for the photo finish. See [the race](race.md).

![The race](img/explainer-race.jpg)

## Act II: why it wins

**A real policy.** HIPAA Safe Harbor, 45 CFR 164.514(b)(2)(i)(B): a three-digit ZIP prefix may stay only if its area
holds more than 20,000 people. The reader (the model) says what it sees; the census says how many live there; the
policy's pattern decides. The graph has three lanes: the world, the candidate for release, and the policy.

![The HIPAA Safe Harbor in salt](img/explainer-policy.jpg)

**Forensics.** Every firing is drawn as what it rested on, the rule, and what it made. A candidate that drew no firing
gets a clause ladder showing exactly where its pattern stopped, and what the graph says instead.

![Forensics](img/explainer-forensics.jpg)

**Bad assertions stay inert.** The reader adds a confident, wrong fact: that 059 holds 52,000 people. It goes on the
record, authored by the reader, and binds nothing. The rule asks for the population *by census*, and the census says
12,300.

![A wrong claim binds nothing](img/explainer-honest.jpg)

## Act III: how it works

**Statements are forever.** A statement is subject, predicate, object, author and sequence. A change is a new
statement that supersedes the old one, so the graph is its own history.

![Assertion and supersession](img/explainer-assertion.jpg)

**Inside the runner.** One small imperative, function by function: the JavaScript port bundled into the page, each
stage showing what it did on the last run.

![Inside the runner](img/explainer-runner.jpg)

## Act IV: built for Neo4j

**Three scopes, one graph.** The runner sits next to the model; Neo4j Relate keeps the working graph on the device;
Neo4j Aura is the shared, append-only record. Promote and publish are both a union.

![Three scopes](img/explainer-scopes.jpg)

![Promote, then publish](img/explainer-promotion.jpg)

**Many runners, no coordinator.** Three runners in three places settle locally and publish in any order. Because
statements are authored, sequenced and immutable, every runner re-settles to the same graph.

![Many runners](img/explainer-runners.jpg)

## Backup

Eight more slides for questions: finding versus deciding on a toy bill, the division of labor on the real
regulation, how the corpus and graph were built, the model working next to the runner, a census revision that
changes the answer without changing the rule, AI players as first-class citizens, where Salt came from, and
counting, comparing and negating.
