// Join firings to the Triple records they rested on. Run after the triples of
// the same push have landed, because a firing may rest on triples that were
// pushed with it. Safe to repeat.
//
// Params:
//   $ids  [firingId]

UNWIND $ids AS fid
MATCH (f:Firing {id: fid})
UNWIND f.premises AS pid
MATCH (p:Relationship {id: pid})
MERGE (f)-[:SALT_PREMISE]->(p)
RETURN count(*) AS n
