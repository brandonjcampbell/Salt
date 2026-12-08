// A page where you are the customer, and three support bots answer you side by side:
//   RAG        what a retriever finds in the help centre, handed to the model
//   GraphRAG   the same, plus what the policy graph says of the fares those pages mention, with the graph given precedence
//   Salt desk  the same pages; the policy is the desk's implications, and the model supposes your case to see what follows
//
//   node scripts/desk-ui.mjs                 retrieval from Aura (run scripts/desk-ingest.mjs first), Claude from .env
//   node scripts/desk-ui.mjs --memory        no Aura: a stand-in retriever on this machine
//   node scripts/desk-ui.mjs --scripted      no model either: a stand-in bot, to see the page work
//   --model claude-sonnet-5-5   --port 4848
import http from "node:http";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { plainConversation, claude, GRAPH_NOTE } from "../demo/desk/desk.mjs";
import { physicsConversation, deskSeed, AUTHOR as DESK } from "../demo/desk/physics.mjs";
import { openStack } from "../server/stack.mjs";

// The salt desk runs on the stack: what it relied on for each answer is settled in its kept graph, saved to Relate,
// and published to the "desk" world in Aura (with --memory, nothing goes to Aura). --no-record keeps nothing.
const stacks = new Map();
const stackFor = (policy = "now") => { if (process.argv.includes("--no-record")) return null; if (!stacks.has(policy)) stacks.set(policy, openStack({ app: policy === "now" ? "desk" : `desk-${policy}`, author: DESK, seed: () => deskSeed(policy), memory: process.argv.includes("--memory") }).catch((e) => { console.log(`no stack (${e.message})`); return null; })); return stacks.get(policy); };
import { auraRetriever, localRetriever, ragContext, graphragContext } from "../demo/desk/graphrag.mjs";

const arg = (f, d) => { const i = process.argv.indexOf("--" + f); return i < 0 ? d : process.argv[i + 1]; };
const has = (f) => process.argv.includes("--" + f);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), port = Number(arg("port", 4848)), model = arg("model", "claude-haiku-5-5");

let retriever, mind;
if (has("memory")) retriever = await localRetriever();
else {
  const { loadEnv, connect } = await import("../server/aura.mjs"); loadEnv();
  try { retriever = await auraRetriever(connect()); await retriever.search("bereavement", { k: 1 }); }
  catch (e) { console.log(`Aura retrieval is not ready (${String(e.message).split("\n")[0]}).\nRun  node scripts/desk-ingest.mjs  first, or start this with --memory.`); process.exit(1); }
}
if (has("scripted")) {
  mind = async ({ messages, tools }) => {
    const first = typeof messages[0].content === "string" ? messages[0].content : "", last = messages[messages.length - 1];
    const yes = "I'm so sorry for your loss. Yes, you can book now and apply for the bereavement rate afterwards.", no = "I'm so sorry for your loss. The bereavement fare has to be requested before you travel.";
    if (!tools) return { text: /Bereavement fare: can be claimed before travel|must be requested before travel/.test(first) ? no : yes, uses: [] };
    const fresh = typeof last.content === "string" || last.content.some(p => p.type === "text");
    if (fresh) { const content = [{ type: "tool_use", id: "t" + messages.length, name: "suppose", input: { statements: [{ subject: "claim1", link: "IS", target: "Claim" }, { subject: "claim1", link: "CLAIM_UNDER", target: "BereavementFare" }, { subject: "claim1", link: "CLAIMED", target: "AfterTravel" }] } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "t" + messages.length, name: "reply", input: { text: /\bis Granted/i.test(last.content[0].content) ? yes : no } }];
    return { content, text: "", uses: content };
  };
} else {
  const { loadEnv } = await import("../server/aura.mjs"); loadEnv();
  if (!process.env.ANTHROPIC_API_KEY) { console.log("No ANTHROPIC_API_KEY found. Add it to .env, or start this with --scripted."); process.exit(1); }
  mind = claude({ apiKey: process.env.ANTHROPIC_API_KEY, model });
}

// One sitting: a customer, and a conversation with each bot.
const sittings = new Map();
async function sitting(id, options) {
  let s = sittings.get(id);
  if (!s || s.policy !== options.policy) {
    s = { policy: options.policy, n: 0, rag: plainConversation(), graphrag: plainConversation({ note: GRAPH_NOTE }),
      desk: await physicsConversation({ policy: options.policy, show: "full", stack: await stackFor(options.policy) }) };
    sittings.set(id, s);
  }
  return s;
}
async function send(id, message, options) {
  const s = await sitting(id, options);
  const kinds = options.currentPage ? ["old", "current", "other"] : ["old", "other"];
  const [pages, walked] = await Promise.all([retriever.search(message, { kinds }), retriever.search(message, { kinds, graph: true })]);
  const customer = `\n\nCustomer: ${message}`;
  const guard = (p) => p.catch(e => ({ reply: "", error: String(e.message) }));
  const [rag, graphrag, desk] = await Promise.all([
    guard(s.rag.turn(mind, ragContext(pages) + customer)),
    guard(s.graphrag.turn(mind, graphragContext(walked) + customer)),
    guard(s.desk.turn(mind, ragContext(pages) + customer)),
  ]);
  const shown = (f) => f.chunks.map(c => ({ id: c.id, kind: c.kind, score: Math.round(c.score * 1000) / 1000, text: c.text, policy: c.policy }));
  return { rag: { ...rag, shown: shown(pages) }, graphrag: { ...graphrag, shown: shown(walked), cypher: walked.cypher, context: graphragContext(walked) }, desk: { ...desk, shown: shown(pages), physics: s.desk.system.split("What can be said at this desk")[1] } };
}

const body = (req) => new Promise(r => { let t = ""; req.on("data", c => (t += c)); req.on("end", () => { try { r(JSON.parse(t || "{}")); } catch { r({}); } }); });
http.createServer(async (req, res) => {
  const json = (o, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  try {
    if (req.method === "GET" && (req.url === "/" || req.url.startsWith("/?"))) { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(readFileSync(join(ROOT, "demo/desk/ui.html"))); }
    if (req.method === "GET" && req.url === "/logo.png") { res.writeHead(200, { "content-type": "image/png" }); return res.end(readFileSync(join(ROOT, "explorer/salt-logo.png"))); }
    // for the hub's Relate viewer: what this app's stack holds in process and in its chunk (only this process can read it)
    if (req.method === "GET" && req.url === "/api/stack") { const st = await stackFor("now"); return json(st ? st.view() : { error: "this app keeps no stack" }); }
    if (req.method === "POST" && req.url === "/api/stack/query") { const st = await stackFor("now"); const b = await body(req); try { return json({ rows: st.query(String(b.cypher || "")) }); } catch (e) { return json({ error: e.message }, 400); } }
    if (req.method === "GET" && req.url === "/api/about") return json({ model: has("scripted") ? "scripted stand-in" : model, retrieval: `${retriever.where}: ${retriever.how}` });
    if (req.method === "POST" && req.url === "/api/send") { const b = await body(req); if (!b.message) return json({ error: "nothing to send" }, 400); return json(await send(String(b.sitting || "one"), String(b.message), { policy: b.policy === "old" ? "old" : "now", currentPage: !!b.currentPage })); }
    if (req.method === "POST" && req.url === "/api/reset") { const b = await body(req); sittings.delete(String(b.sitting || "one")); return json({ ok: true }); }
    res.writeHead(404); res.end("not found");
  } catch (e) { json({ error: String(e.message) }, 500); }
}).listen(port, "127.0.0.1", () => console.log(`The support desk is at http://localhost:${port}\nRetrieval: ${retriever.where}, ${retriever.how}. Model: ${has("scripted") ? "scripted stand-in" : model}.`));
