// Load the HIPAA corpus as a document/section/paragraph graph for GraphRAG.
// Copy the graph/*.csv files to the Neo4j import directory (or serve them over http) and run:
CREATE CONSTRAINT IF NOT EXISTS FOR (s:Section) REQUIRE s.id IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (p:Paragraph) REQUIRE p.id IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (g:Guidance) REQUIRE g.id IS UNIQUE;
CREATE CONSTRAINT IF NOT EXISTS FOR (d:Document) REQUIRE d.id IS UNIQUE;
LOAD CSV WITH HEADERS FROM 'file:///nodes_document.csv' AS r MERGE (:Document {id:r.id, title:r.title});
LOAD CSV WITH HEADERS FROM 'file:///nodes_section.csv' AS r
  MERGE (s:Section {id:r.id}) SET s.part=r.part, s.subpart=r.subpart, s.subpart_title=r.subpart_title, s.title=r.title, s.text=r.text
  WITH s MATCH (d:Document {id:'45CFR'}) MERGE (d)-[:HAS_SECTION]->(s);
LOAD CSV WITH HEADERS FROM 'file:///nodes_paragraph.csv' AS r
  MERGE (p:Paragraph {id:r.id}) SET p.section=r.section, p.path=r.path, p.text=r.text;
LOAD CSV WITH HEADERS FROM 'file:///edges_contains.csv' AS r
  MATCH (s:Section {id:r.section}),(p:Paragraph {id:r.paragraph}) MERGE (s)-[:CONTAINS]->(p);
LOAD CSV WITH HEADERS FROM 'file:///edges_parent.csv' AS r
  MATCH (c:Paragraph {id:r.paragraph}),(p:Paragraph {id:r.parent}) MERGE (p)-[:HAS_CHILD]->(c);
LOAD CSV WITH HEADERS FROM 'file:///edges_references.csv' AS r
  MATCH (a:Section {id:r.from_section}),(b:Section {id:r.to_section}) MERGE (a)-[:REFERENCES]->(b);
LOAD CSV WITH HEADERS FROM 'file:///nodes_guidance.csv' AS r
  MERGE (g:Guidance {id:r.id}) SET g.title=r.title, g.text=r.text
  WITH g MATCH (d:Document {id:'HHS-DEID-2012'}) MERGE (d)-[:HAS_SECTION]->(g);
LOAD CSV WITH HEADERS FROM 'file:///edges_cites.csv' AS r
  MATCH (g:Guidance {id:r.guidance}) OPTIONAL MATCH (p:Paragraph {id:r.target}) OPTIONAL MATCH (s:Section {id:r.target})
  WITH g, coalesce(p,s) AS t WHERE t IS NOT NULL MERGE (g)-[:CITES]->(t);
LOAD CSV WITH HEADERS FROM 'file:///edges_guidance_refs.csv' AS r
  MATCH (a:Guidance {id:r.from}),(b:Guidance {id:r.to}) MERGE (a)-[:REFERENCES]->(b);
// Vector index on paragraph + guidance text (embed with your model of choice into .embedding first):
// CREATE VECTOR INDEX para_embed IF NOT EXISTS FOR (p:Paragraph) ON (p.embedding) OPTIONS {indexConfig:{`vector.dimensions`:1536,`vector.similarity_function`:'cosine'}};
// CREATE VECTOR INDEX guid_embed IF NOT EXISTS FOR (g:Guidance) ON (g.embedding) OPTIONS {indexConfig:{`vector.dimensions`:1536,`vector.similarity_function`:'cosine'}};
