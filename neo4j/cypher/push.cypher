// Push a batch of settled triples. One transaction.
//
// Params:
//   $author   verified by the server, never taken from the client payload
//   $world    which world's record this is (shared, deid, desk, airline...): one append-only record, one clock;
//             a world is what pull, head and reset are scoped to
//   $triples  [{id, rel, s, sAuthor, t, tAuthor, num, pred, predAuthor, layer, firing}]
//             rel is the name of the relationship the triple is (Rel_ and a hash of what it says)
//             ids are unique within the batch
//             num is the number when the target is a value, else null
//             txt is the words when the target is text, else null
//
// Triples already present are skipped. The rest are numbered on from the highest
// seq in the record (every world's, so a world's reset never frees a number another holds) and stamped with the server's commit time. seq
// orders the graph; `at` says when. On a uniqueness violation on seq, the
// whole push is retried.
//
// Each triple lands twice: as an edge whose type is its link, for patterns to
// match, and as a Relationship: a node with an edge to what it is of, to its
// link's concept and to what it is to, and to the firing that made it if there
// was one. The Relationship is a Concept under the triple's author, so a triple
// said of a triple ends at it, whichever of the two lands first.

UNWIND $triples AS t
OPTIONAL MATCH (e:Relationship {id: t.id})
WITH t, e WHERE e IS NULL
WITH collect(t) AS fresh
OPTIONAL MATCH (z:Relationship)
WITH fresh, coalesce(max(z.seq), 0) AS n
UNWIND range(0, size(fresh) - 1) AS i
WITH fresh[i] AS t, n + i + 1 AS seq
MERGE (s:Concept {author: t.sAuthor, name: t.s})
MERGE (o:Concept {author: t.tAuthor, name: t.t})
MERGE (p:Concept {author: t.predAuthor, name: t.pred})
FOREACH (_ IN CASE WHEN t.num IS NULL THEN [] ELSE [1] END | SET o:Value, o.value = t.num)
FOREACH (_ IN CASE WHEN t.txt IS NULL THEN [] ELSE [1] END | SET o:Value, o.text = t.txt)
MERGE (x:Concept {author: $author, name: t.rel})
SET x:Relationship, x.id = t.id, x.seq = seq, x.at = datetime(), x.world = $world,
    x.pred = t.pred, x.predAuthor = t.predAuthor,
    x.layer = t.layer, x.firing = t.firing
CREATE (x)-[:SALT_OF]->(s)
CREATE (x)-[:SALT_LINK]->(p)
CREATE (x)-[:SALT_TO]->(o)
CREATE (s)-[:$(t.pred) {id: t.id, seq: seq, author: $author, predAuthor: t.predAuthor}]->(o)
WITH x, t, seq
OPTIONAL MATCH (f:Firing {id: t.firing})
FOREACH (_ IN CASE WHEN f IS NULL THEN [] ELSE [1] END | CREATE (x)-[:SALT_BY]->(f))
RETURN max(seq) AS head
