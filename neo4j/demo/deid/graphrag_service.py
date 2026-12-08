"""Neo4j's own GraphRAG library, in the harness. A small HTTP sidecar the Node arms call.

    pip install neo4j-graphrag sentence-transformers anthropic
    python demo/deid/graphrag_service.py            # reads .env (NEO4J_HTTP or NEO4J_URI, NEO4J_PASSWORD, ANTHROPIC_API_KEY); port 4950

Endpoints (JSON in, JSON out):
    POST /retrieve  {question, k}   VectorCypherRetriever on hipaa_paragraphs with the WALK as retrieval_query  -> {how, items:[{id,text,section,score,near,refs,cites,facts}]}
    POST /chunks    {question, k}   VectorRetriever on hipaa_chunks                                             -> {how, items:[{id,text,section,title,score}]}
    POST /answer    {text, k}       the library end to end: GraphRAG(retriever, AnthropicLLM).search(...)       -> {answer, context:[...], prompt}
    POST /observe   {question, text, k, instruction}   the same pipeline with one argument changed: the prompt template.
                    The model reads instead of ruling: it answers with observations, and salt decides   -> {answer, context:[...]}
    GET  /health

Same index, same embedding model (all-MiniLM-L6-v2, 384 dims) and same walk as the Node retriever in arms.mjs, so the
only thing that differs between "GraphRAG" and "GraphRAG (neo4j-graphrag)" in the comparison is who ran the retrieval.
"""
import json, os, re, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

def load_env(path=".env"):
    try:
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    except FileNotFoundError:
        pass
load_env()
URI = os.environ.get("NEO4J_URI") or re.sub(r"^https?://", "neo4j+s://", os.environ.get("NEO4J_HTTP", "")).rstrip("/")
USER, PASSWORD, DB = os.environ.get("NEO4J_USER", "neo4j"), os.environ["NEO4J_PASSWORD"], os.environ.get("NEO4J_DATABASE", "neo4j")
MODEL = os.environ.get("DEID_STOCK_MODEL", "claude-haiku-5-5")
EFFORT = os.environ.get("DEID_EFFORT", "high")   # the same pinned reasoning as the harness's own arms
PORT = int(sys.argv[sys.argv.index("--port") + 1]) if "--port" in sys.argv else 4950

from neo4j import GraphDatabase
from neo4j_graphrag.retrievers import VectorCypherRetriever, VectorRetriever
from neo4j_graphrag.embeddings import SentenceTransformerEmbeddings
from neo4j_graphrag.generation import GraphRAG, RagTemplate
from neo4j_graphrag.llm import AnthropicLLM
from neo4j_graphrag.exceptions import LLMGenerationError
from neo4j_graphrag.types import RetrieverResultItem

WALK = """
WITH node AS p, score
OPTIONAL MATCH (p)<-[:HAS_CHILD]-(parent:HipaaParagraph)
OPTIONAL MATCH (p)-[:HAS_CHILD]->(child:HipaaParagraph)
OPTIONAL MATCH (s:HipaaSection {id: p.section})-[:REFERENCES]->(ref:HipaaSection)
OPTIONAL MATCH (g:HipaaGuidance)-[:CITES]->(t) WHERE t = p OR t = s
OPTIONAL MATCH (e:HipaaEntity) WHERE any(a IN e.aliases WHERE $text =~ ('(?is).*(^|[^A-Za-z0-9_])' + a + '(?![A-Za-z0-9_]).*'))
RETURN p.id AS id, p.text AS text, p.section AS section, score,
       [x IN collect(DISTINCT parent.id) + collect(DISTINCT child.id) WHERE x IS NOT NULL] AS near,
       collect(DISTINCT ref.id) AS refs, collect(DISTINCT g.id) AS cites, collect(DISTINCT e.fact) AS facts
ORDER BY score DESC
"""
# The world facts enter only by ENTITY LINKING: a world entity (a ZIP prefix, a person on the roster, a code on the
# register) is linked when one of its aliases appears in the text as a whole word; the walk then takes one hop to its
# fact. $text is the question, passed as a query parameter. Nothing about the world reaches the model otherwise.
# What the library hands the LLM for each paragraph found: the paragraph, its neighbours' ids, and the facts of the entities the text named.
def as_item(record):
    d = {k: record.get(k) for k in ("id", "text", "section", "score", "near", "refs", "cites", "facts")}
    d["score"] = float(d["score"] or 0)
    return RetrieverResultItem(content=json.dumps(d), metadata={"id": d["id"], "score": d["score"]})

driver = GraphDatabase.driver(URI, auth=(USER, PASSWORD))
embedder = SentenceTransformerEmbeddings("sentence-transformers/all-MiniLM-L6-v2")
paragraphs = VectorCypherRetriever(driver, index_name="hipaa_paragraphs", retrieval_query=WALK, embedder=embedder, result_formatter=as_item, neo4j_database=DB)
chunks = VectorRetriever(driver, index_name="hipaa_chunks", embedder=embedder, return_properties=["id", "text", "section", "title"], neo4j_database=DB)

REVIEW = ("You are reviewing a piece of text for compliance with the HIPAA Privacy Rule's Safe Harbor de-identification standard, 45 CFR 164.514(b)(2). "
          "Using the context, find every violation: every identifier of the individual, or of the individual's relatives, employers or household members, "
          "that the standard says must be removed. Answer with a JSON object only: {\"violations\": [{\"span\": exact text, \"clause\": CFR path like 164.514(b)(2)(i)(C), \"reason\": short}]}. "
          "If there are none, {\"violations\": []}.")
# the review instruction is the template's system instruction: the library passes it as the system prompt itself
# (putting "system" in model_params as well made the client receive it twice, and the arm failed on every call)
template = RagTemplate(template="Context:\n{context}\n\nExamples:\n{examples}\n\nQuestion:\n{query_text}\n\nAnswer:", expected_inputs=["context", "query_text", "examples"], system_instructions=REVIEW)
# The library reads the first content block as the answer; on a model that thinks, the first block is the thinking block.
# Read the first text block instead. The only other customisations of the library are the walk and the message shim below.
class AnthropicLLMText(AnthropicLLM):
    @staticmethod
    def _extract_text(response):
        for block in response.content or []:
            text = getattr(block, "text", None)
            if isinstance(text, str): return text
        raise LLMGenerationError("LLM returned no text block.")
    # neo4j-graphrag 1.24 builds each message as anthropic.types.MessageParam(role=..., content=...). From anthropic
    # 2.17, MessageParam is a Union of the three message types, which cannot be instantiated, so every call failed with
    # "Cannot instantiate typing.Union" before it reached the API. The same messages as plain dicts, which the SDK takes.
    def get_messages_v2(self, input):
        system_instruction, messages = self.anthropic.omit, []
        for i in input:
            if i["role"] == "system": system_instruction = i["content"]
            elif i["role"] in ("user", "assistant"): messages.append({"role": i["role"], "content": i["content"]})
            else: raise ValueError(f"Unknown role: {i['role']}")
        return system_instruction, messages
rag = GraphRAG(retriever=paragraphs, llm=AnthropicLLMText(model_name=MODEL, model_params={"max_tokens": 8000, "extra_body": {"thinking": {"type": "adaptive"}, "output_config": {"effort": EFFORT}}}), prompt_template=template)

# Salt dropped into the library: the same GraphRAG(retriever, llm, template) call, with the template's instruction the
# reader's ("report what the text contains; do not judge it") instead of the review's. The library still retrieves and
# generates; what it generates is observations, and the harness settles them against the salt policy. The question
# (the retrieval question plus the text) is what is embedded, as in every other setup; the text to read reaches the
# template through the library's `examples` slot, so the model sees it alone, as the salt reader always does.
OBSERVE_TEMPLATE = "For reference, the regulation paragraphs nearest this text:\n\n{context}\n\nText:\n\n{examples}"
def observe(question, text, k, instruction):
    t = RagTemplate(template=OBSERVE_TEMPLATE, expected_inputs=["context", "examples"], system_instructions=instruction)   # query_text is still passed; this template does not show it
    g = GraphRAG(retriever=paragraphs, llm=rag.llm, prompt_template=t)
    return g.search(query_text=question, examples=text, retriever_config={"top_k": k, "query_params": {"text": question}}, return_context=True)

def items_of(result):
    out = []
    for it in result.items:
        try: out.append(json.loads(it.content))
        except Exception: out.append({"content": it.content, **(it.metadata or {})})
    return out

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, obj):
        body = json.dumps(obj).encode(); self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path == "/health": return self.send(200, {"ok": True, "library": "neo4j-graphrag", "uri": URI, "model": MODEL, "effort": EFFORT})
        self.send(404, {"error": "no"})
    def do_POST(self):
        try:
            req = json.loads(self.rfile.read(int(self.headers.get("content-length", 0)) or b"{}")); k = int(req.get("k", 6))
            if self.path == "/retrieve":
                r = paragraphs.search(query_text=req["question"], top_k=k, query_params={"text": req["question"]})
                return self.send(200, {"how": "neo4j-graphrag VectorCypherRetriever (hipaa_paragraphs, all-MiniLM-L6-v2) + WALK", "items": items_of(r)})
            if self.path == "/chunks":
                r = chunks.search(query_text=req["question"], top_k=k)
                return self.send(200, {"how": "neo4j-graphrag VectorRetriever (hipaa_chunks, all-MiniLM-L6-v2)", "items": [dict(it.metadata or {}, content=it.content) for it in r.items]})
            if self.path == "/answer":
                r = rag.search(query_text=req["text"], retriever_config={"top_k": k, "query_params": {"text": req["text"]}}, return_context=True)
                return self.send(200, {"answer": r.answer, "context": items_of(r.retriever_result) if r.retriever_result else [], "how": "neo4j-graphrag GraphRAG(VectorCypherRetriever, AnthropicLLM)"})
            if self.path == "/observe":
                r = observe(req["question"], req["text"], k, req["instruction"])
                return self.send(200, {"answer": r.answer, "context": items_of(r.retriever_result) if r.retriever_result else [], "how": "neo4j-graphrag GraphRAG(VectorCypherRetriever, AnthropicLLM), the reader's template: salt decides"})
            self.send(404, {"error": "no"})
        except Exception as e:
            self.send(500, {"error": f"{type(e).__name__}: {e}"})

print(f"neo4j-graphrag service at http://127.0.0.1:{PORT}  ({URI}, {MODEL})", flush=True)
ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
