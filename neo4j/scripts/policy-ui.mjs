// A page where you are the customer and five support bots answer you side by side, all made from one policy document:
// the bare chatbot (the whole document), RAG (nearest chunks), GraphRAG (nearest rules, then a walk), and salt (the
// policy as implications; the bot supposes your case).
//
//   node scripts/policy-ui.mjs               retrieval from Aura (run scripts/policy-ingest.mjs first), Claude from .env
//   node scripts/policy-ui.mjs --memory      no Aura: a stand-in retriever on this machine
//   node scripts/policy-ui.mjs --scripted    no model either
//   --model claude-sonnet-5-5   --port 4849
import http from "node:http";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { claude } from "../demo/desk/desk.mjs";
import { QUESTIONS, DOCUMENT } from "../demo/policy/model.mjs";
import { setups, auraRetriever, localRetriever, score, roughScore, airlineSeed } from "../demo/policy/arms.mjs";
import { AUTHOR as AIRLINE } from "../demo/policy/model.mjs";
import { openStack } from "../server/stack.mjs";

// The salt bots run on the stack: what each relied on for an answer is settled in the airline's kept graph, saved to
// Relate, and published to the "airline" world in Aura (with --memory, nothing goes to Aura). --no-record keeps nothing.
let STACK; const theStack = () => (STACK ??= process.argv.includes("--no-record") ? Promise.resolve(null) : openStack({ app: "airline", author: AIRLINE, seed: airlineSeed, memory: process.argv.includes("--memory") }).catch((e) => { console.log(`no stack (${e.message})`); return null; }));

const arg = (f, d) => { const i = process.argv.indexOf("--" + f); return i < 0 ? d : process.argv[i + 1]; };
const has = (f) => process.argv.includes("--" + f);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), port = Number(arg("port", 4849)), model = arg("model", "claude-haiku-5-5");
const COLUMNS = ["bare", "rag", "graphrag", "salt", "both"];

let retriever, mind, mark;
if (has("memory")) retriever = localRetriever();
else {
  const { loadEnv, connect } = await import("../server/aura.mjs"); loadEnv();
  try { retriever = await auraRetriever(connect()); await retriever.chunks("refund", { k: 1 }); await retriever.rules("refund", { k: 1 }); }
  catch (e) { console.log(`Aura retrieval is not ready (${String(e.message).split("\n")[0]}).\nRun  node scripts/policy-ingest.mjs  first, or start this with --memory.`); process.exit(1); }
}
if (has("scripted")) {
  mind = async ({ messages, tools }) => {
    const first = typeof messages[0].content === "string" ? messages[0].content : "", last = messages[messages.length - 1];
    if (!tools) return { text: "Yes, you can do that.", uses: [] };
    const fresh = typeof last.content === "string" || last.content.some(p => p.type === "text");
    if (fresh) { const q = QUESTIONS.find(x => first.includes(x.customer)) ?? QUESTIONS[0]; const content = [{ type: "tool_use", id: "t" + messages.length, name: "suppose", input: { statements: q.statements } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "t" + messages.length, name: "reply", input: { text: /\bis Granted/i.test(last.content[0].content) ? "Yes, that will be granted." : "No, I'm sorry: that would not be granted." } }];
    return { content, text: "", uses: content };
  };
  mark = async (q, reply) => roughScore(q, reply);
} else {
  const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
  if (!process.env.ANTHROPIC_API_KEY) { console.log("No ANTHROPIC_API_KEY found. Add it to .env, or start this with --scripted."); process.exit(1); }
  mind = claude({ apiKey: process.env.ANTHROPIC_API_KEY, model });
  const marker = claude({ apiKey: process.env.ANTHROPIC_API_KEY, model: arg("judge", "claude-haiku-5-5") });
  mark = (q, reply) => score(marker, q, reply);
}

const sittings = new Map();
async function sitting(id, o) {
  const key = `${o.stale}|${o.shown}`;
  let s = sittings.get(id);
  if (!s || s.key !== key) {
    const make = await setups(retriever, { stale: o.stale, stack: await theStack() });
    s = { key, bare: make.bare(), rag: make.rag(), graphrag: make.graphrag(), salt: await make[o.shown ? "salt-shown" : "salt"](), both: await make["graphrag-salt"]() };
    sittings.set(id, s);
  }
  return s;
}
async function send(id, message, o) {
  const s = await sitting(id, o);
  const out = await Promise.all(COLUMNS.map(k => s[k].turn(mind, message).catch(e => ({ reply: "", error: String(e.message) }))));
  // One of the 53 questions has an answer in the document, so its replies can be marked. Anything else cannot.
  const q = QUESTIONS.find(x => x.customer === message);
  if (q) await Promise.all(out.map(async r => { if (!r.error) r.mark = await mark(q, r.reply).catch(() => null); }));
  return Object.fromEntries(COLUMNS.map((k, i) => [k, out[i]]));
}
const body = (req) => new Promise(r => { let t = ""; req.on("data", c => (t += c)); req.on("end", () => { try { r(JSON.parse(t || "{}")); } catch { r({}); } }); });
http.createServer(async (req, res) => {
  const json = (o, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  try {
    if (req.method === "GET" && (req.url === "/" || req.url.startsWith("/?"))) { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(readFileSync(join(ROOT, "demo/policy/ui.html"))); }
    if (req.method === "GET" && req.url === "/logo.png") { res.writeHead(200, { "content-type": "image/png" }); return res.end(readFileSync(join(ROOT, "explorer/salt-logo.png"))); }
    // for the hub's Relate viewer: what this app's stack holds in process and in its chunk (only this process can read it)
    if (req.method === "GET" && req.url === "/api/stack") { const st = await theStack(); return json(st ? st.view() : { error: "this app keeps no stack" }); }
    if (req.method === "POST" && req.url === "/api/stack/query") { const st = await theStack(); const b = await body(req); try { return json({ rows: st.query(String(b.cypher || "")) }); } catch (e) { return json({ error: e.message }, 400); } }
    if (req.method === "GET" && req.url === "/api/about") return json({ model: has("scripted") ? "scripted stand-in" : model, retrieval: `${retriever.where}: ${retriever.how}`, document: DOCUMENT, questions: QUESTIONS.map(q => ({ id: q.id, customer: q.customer, expect: q.expect, clauses: q.clauses })) });
    if (req.method === "POST" && req.url === "/api/send") { const b = await body(req); if (!b.message) return json({ error: "nothing to send" }, 400); return json(await send(String(b.sitting || "one"), String(b.message), { stale: !!b.stale, shown: !!b.shown })); }
    if (req.method === "POST" && req.url === "/api/reset") { const b = await body(req); sittings.delete(String(b.sitting || "one")); return json({ ok: true }); }
    res.writeHead(404); res.end("not found");
  } catch (e) { json({ error: String(e.message) }, 500); }
}).listen(port, "127.0.0.1", () => console.log(`The five setups are at http://localhost:${port}\nRetrieval: ${retriever.where}, ${retriever.how}. Model: ${has("scripted") ? "scripted stand-in" : model}.`));
