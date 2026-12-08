// Reference queries.

// Pull: everything above the client's cursor.
MATCH (x:Relationship) WHERE x.seq > $cursor
MATCH (x)-[:SALT_OF]->(s), (x)-[:SALT_TO]->(o)
RETURN x, s, o
ORDER BY x.seq;

// Current head as of T: a Position with no successor as of T.
MATCH (p:Concept)-[i:IS]->(:Concept {name: 'Position'})
WHERE i.seq <= $T AND NOT EXISTS {
  MATCH (p)<-[u:UPDATES]-()
  WHERE u.seq <= $T
}
RETURN p;

// Forks: two successors of one head.
MATCH (a:Concept)-[x:UPDATES]->(h:Concept)<-[y:UPDATES]-(b:Concept)
WHERE x.id < y.id
RETURN h, a, x.author AS authorA, b, y.author AS authorB;

// Agreement: the same assertion by more than one author.
MATCH (x:Relationship)-[:SALT_OF]->(s), (x)-[:SALT_TO]->(o)
WITH s, o, x.pred AS pred, x.predAuthor AS predAuthor, collect(DISTINCT x.author) AS authors
WHERE size(authors) > 1
RETURN s, pred, o, authors;

// Blame: why a derived triple exists. A walk, not a lookup.
MATCH (x:Relationship {id: $tripleId})-[:SALT_BY]->(f:Firing)-[:OF_RULE]->(rule:Concept)
OPTIONAL MATCH (f)-[:SALT_PREMISE]->(p:Relationship)-[:SALT_OF]->(s), (p)-[:SALT_TO]->(o)
RETURN rule.name AS rule, f.author AS firedBy, f.asOf AS asOf,
       collect(s.name + ' ' + p.pred + ' ' + o.name + ' (by ' + p.author + ', seq ' + toString(p.seq) + ')') AS premises;

// Every derived triple with its reason, in commit order.
MATCH (a)<-[:SALT_OF]-(x:Relationship)-[:SALT_TO]->(b), (x)-[:SALT_BY]->(f:Firing)
OPTIONAL MATCH (f)-[:SALT_PREMISE]->(p:Relationship)-[:SALT_OF]->(s), (p)-[:SALT_TO]->(o)
RETURN x.seq AS seq, x.author AS author,
       a.name + ' ' + x.pred + ' ' + b.name AS derived,
       f.rule AS rule, f.asOf AS asOf,
       collect(s.name + ' ' + p.pred + ' ' + o.name) AS because
ORDER BY seq;

// How far back does a fact go? Every asserted triple a derived one rests on,
// through any number of firings.
MATCH (x:Relationship {id: $tripleId})-[:SALT_BY|SALT_PREMISE*]->(p:Relationship)
WHERE p.firing IS NULL
RETURN DISTINCT p.seq AS seq, p.author AS author, p.pred AS pred
ORDER BY seq;
