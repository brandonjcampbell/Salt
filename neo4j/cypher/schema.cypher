// NeoSalt schema. Applied on AuraDB (5.27-aura or later).
//
// Every fact is kept twice:
//
//   (s:Concept)-[:FEELS {id, seq, author, predAuthor}]->(o:Concept)
//       the edge a rule matches. The predicate is the relationship type.
//
//   (x:Relationship {id, seq, at, author, pred, predAuthor, layer, firing})
//   (x)-[:SALT_OF]->(s)   (x)-[:SALT_LINK]->(the predicate's concept)   (x)-[:SALT_TO]->(o)
//       the record of the same fact. Because it is a node it can be pointed
//       at: (x)-[:SALT_BY]->(:Firing)-[:SALT_PREMISE]->(:Relationship).
//
// Both are created by one statement and never changed. No predicate may begin
// with SALT_.

// The clock: seq is the number of Triple records at landing. Unique, so
// concurrent pushes that read the same count cannot both commit.
CREATE CONSTRAINT relationship_seq IF NOT EXISTS
FOR (x:Relationship) REQUIRE x.seq IS UNIQUE;

// Triple identity: hash(author, pred, subject, target). Makes pushes idempotent.
CREATE CONSTRAINT relationship_record_id IF NOT EXISTS
FOR (x:Relationship) REQUIRE x.id IS UNIQUE;

// Node identity: author is part of the key.
CREATE CONSTRAINT concept_key IF NOT EXISTS
FOR (c:Concept) REQUIRE (c.author, c.name) IS UNIQUE;

CREATE CONSTRAINT firing_id IF NOT EXISTS
FOR (f:Firing) REQUIRE f.id IS UNIQUE;
