// THE RECORD IN AURA: the review app publishes every review to the "deid" world (server/stack.mjs). The shape is the
// global record's (server/push.mjs): each statement is a typed edge between concepts, and a :Relationship node
// {world, author, pred, seq, firing}; a :Firing {world, author, premises} joins the statements it made (SALT_BY) to the
// ones it rested on (SALT_PREMISE); its rule is the implies statement, whose subject pattern carries the rule's label.

// R1. Every violation in the record: which draft (named by its text's SHA-256), which clause, which rule, the span.
MATCH (x:Relationship {world: 'deid', pred: 'VIOLATES'})-[:SALT_BY]->(f:Firing)-[:OF_RULE]->(:Relationship)-[:SALT_OF]->(p:Pattern)
MATCH (x)-[:SALT_OF]->(v), (x)-[:SALT_TO]->(clause)
OPTIONAL MATCH (v)-[:FROM]->(o)-[:SPAN]->(span)
OPTIONAL MATCH (v)-[:FOUND_IN]->(d)
RETURN d.name AS draft, clause.name AS clause, replace(p.label, '_of', '') AS rule, span.text AS span, size(f.premises) AS premises, toString(x.at) AS at
ORDER BY at DESC;

// R2. What each violation rested on, statement by statement, with who said it: the reader, the census, the roster, the policy.
MATCH (x:Relationship {world: 'deid', pred: 'VIOLATES'})-[:SALT_BY]->(f:Firing)-[:SALT_PREMISE]->(p:Relationship)
MATCH (x)-[:SALT_OF]->(v), (p)-[:SALT_OF]->(s), (p)-[:SALT_TO]->(o)
RETURN v.name AS violation, p.author AS said_by, s.name AS subject, p.pred AS link, coalesce(o.text, toString(o.value), o.name) AS target
ORDER BY violation, said_by;

// R3. The same, as a graph: a violation, its firing, and its premises.
MATCH (x:Relationship {world: 'deid', pred: 'VIOLATES'})-[b:SALT_BY]->(f:Firing)-[sp:SALT_PREMISE]->(p:Relationship)-[so:SALT_OF]->(s)
RETURN x, b, f, sp, p, so, s LIMIT 300;

// R4. Who has said what in the deid world.
MATCH (x:Relationship {world: 'deid'}) RETURN x.author AS author, x.pred AS link, count(*) AS statements ORDER BY author, statements DESC;

// THE OLDER STORE (engine/cypher-store.mjs, a chunk settled by Cypher rules), for the queries below.
// Audit queries over the Cypher store (engine/cypher-store.mjs shape: (:Concept)-[:TRIPLE {pred, author}]->, Relationship nodes, Firings).
// 1. Every violation, with its clause, the observation it rests on, who observed it, and in which content.
MATCH (v)-[:VIOLATES]->(c)
MATCH (v)-[:FROM|GROUNDED_ON]->(o)
MATCH (v)-[:FOUND_IN]->(d)
OPTIONAL MATCH (o)-[t:OF_TYPE]->(ty)
RETURN d.name AS content, c.name AS clause, ty.name AS type, o.name AS observation, t.author AS observer
ORDER BY content, clause;

// 2. Violations of (A) names, by author of the content.
MATCH (v)-[:VIOLATES]->(c) WHERE c.name IN ['Clause_A', 'Clause_A_Derivative']
MATCH (v)-[:FOUND_IN]->(d)
RETURN d.author AS content_author, count(v) AS name_violations ORDER BY name_violations DESC;

// 3. The provider-name non-violation, explained: observations of a Name that completed no pattern, and why.
MATCH (o)-[:OF_TYPE]->(:Concept {name: 'Name'})
WHERE NOT EXISTS { (:Concept)-[:FROM]->(o) }
OPTIONAL MATCH (o)-[:NAMES]->(p)-[h:HOLDS]->(r)
RETURN o.name AS observation, p.name AS person, r.name AS role, h.author AS said_by;

// 4. Violations resting on a census figure that has since been superseded (re-settle beat).
MATCH (v)-[:FROM]->(o)-[:MENTIONS_PREFIX]->(z)
MATCH (z)-[pop:POPULATION]->(n)
MATCH (x:Relationship)-[:SALT_OF]->(z) WHERE x.pred = 'POPULATION'
OPTIONAL MATCH (newer:Relationship)-[:SUPERSEDES]->(x)
RETURN z.name AS prefix, n.value AS population_then, pop.author AS by, newer IS NOT NULL AS superseded, v.name AS violation;
