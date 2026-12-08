// Record rule firings. One transaction, run before the triples they produced.
//
// Params:
//   $author   verified by the server
//   $world    the world the firing belongs to
//   $firings  [{id, rule, ruleAuthor, asOf, premises: [tripleId]}]
//
// A Firing says why a derived triple exists: which rule fired, for whom, as of
// which T, and on which premises. Every NOT in the rule was true as of asOf.
// OF_RULE is not a TRIPLE, so firings do not advance the clock.

UNWIND $firings AS f
MERGE (x:Firing {id: f.id})
ON CREATE SET x.author = $author, x.asOf = f.asOf, x.at = datetime(), x.world = $world,
              x.rule = f.rule, x.ruleAuthor = f.ruleAuthor,
              x.premises = f.premises
MERGE (r:Concept {author: f.ruleAuthor, name: f.rule})
MERGE (x)-[:OF_RULE]->(r)
RETURN count(x) AS n
