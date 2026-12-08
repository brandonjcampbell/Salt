// Store pattern bodies. One transaction, run before the triples that point at
// the patterns.
//
// Params:
//   $author    verified by the server; a client pushes only its own patterns
//   $patterns  [{name, body, label}]
//
// A pattern is a Concept whose name is the hash of its body, so the body can
// never change. If a triple reached the node first, the body is filled in
// once and then left alone.

UNWIND $patterns AS p
MERGE (n:Concept {author: $author, name: p.name})
ON CREATE SET n.body = p.body, n.label = p.label
ON MATCH SET n.body = coalesce(n.body, p.body), n.label = coalesce(n.label, p.label)
SET n:Pattern
RETURN count(n) AS n
