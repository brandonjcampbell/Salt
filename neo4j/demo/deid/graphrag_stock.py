"""The GraphRAG retrieval through Neo4j's own library, against the same Aura index scripts/deid-ingest.mjs built.

    pip install neo4j-graphrag sentence-transformers
    NEO4J_URI=neo4j+s://… NEO4J_USER=neo4j NEO4J_PASSWORD=… python demo/deid/graphrag_stock.py "text under review"

It uses VectorCypherRetriever with the same retrieval_query (WALK in demo/deid/arms.mjs) and the same embedding model
(all-MiniLM-L6-v2), so what it returns is what the Node harness's GraphRAG arm was shown. Not run in the harness; it is
here so nobody has to take the harness's word for what the library would have retrieved."""
import os, sys
from neo4j import GraphDatabase
from neo4j_graphrag.retrievers import VectorCypherRetriever
from neo4j_graphrag.embeddings import SentenceTransformerEmbeddings

WALK = """
WITH node AS p, score
OPTIONAL MATCH (p)<-[:HAS_CHILD]-(parent:HipaaParagraph)
OPTIONAL MATCH (p)-[:HAS_CHILD]->(child:HipaaParagraph)
OPTIONAL MATCH (s:HipaaSection {id: p.section})-[:REFERENCES]->(ref:HipaaSection)
OPTIONAL MATCH (g:HipaaGuidance)-[:CITES]->(t) WHERE t = p OR t = s
OPTIONAL MATCH (f:HipaaFact)-[:ABOUT]->(u) WHERE u = p OR u = parent OR u = child OR u = g
RETURN p.id AS id, p.text AS text, score,
       [x IN collect(DISTINCT parent.text) + collect(DISTINCT child.text) WHERE x IS NOT NULL] AS near,
       collect(DISTINCT ref.title) AS refs, collect(DISTINCT g.title) AS cites, collect(DISTINCT f.text) AS facts
ORDER BY score DESC
"""
QUESTION = ("Safe Harbor de-identification 164.514(b)(2): identifiers of the individual, relatives, employers, household members "
            "that must be removed — names, geographic subdivisions, ZIP codes, dates, ages over 89, telephone, fax, email, SSN, medical "
            "record numbers, beneficiary and account numbers, license, vehicle, device identifiers, URLs, IP addresses, biometrics, "
            "photographs, other unique codes; actual knowledge. Text under review: ")

text = sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read()
driver = GraphDatabase.driver(os.environ["NEO4J_URI"], auth=(os.environ.get("NEO4J_USER", "neo4j"), os.environ["NEO4J_PASSWORD"]))
retriever = VectorCypherRetriever(driver, index_name="hipaa_paragraphs", retrieval_query=WALK,
                                  embedder=SentenceTransformerEmbeddings("sentence-transformers/all-MiniLM-L6-v2"))
for item in retriever.search(query_text=QUESTION + text, top_k=6).items:
    print(item.content, "\n")
