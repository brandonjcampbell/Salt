// A page to review a text: paste or drop a document; see what the reader observed, which clauses fired, a
// recommendation, and a sanitized version in which exactly the violated spans are replaced.
//   node scripts/deid-ui.mjs                 Claude from .env, port 4949
//   node scripts/deid-ui.mjs --model claude-sonnet-5-5 --port 4949
//   --aura        retrieval from Aura (run scripts/deid-ingest.mjs first);  --no-world   GraphRAG without the world facts
//   --stock       retrieval through Neo4j's own library (python demo/deid/graphrag_service.py), a sixth setup, the library end to end, and a seventh, the library with the salt reader's template (salt decides)
//   --no-record   keep nothing: no Relate chunk, nothing published to Aura (the salt setups settle in a fresh graph each time)
//
// The salt setups run on the stack (server/stack.mjs): the runner in this process settles one kept graph, Relate keeps it
// on this machine (data/chunks/deid-*.rl), and every review is published to the "deid" world in Aura: the reader's
// statements with their spans, the draft's SHA-256 (never its text), and every firing with its premises.
import http from "node:http";
import { readFileSync, readdirSync, existsSync, statSync, mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import net from "node:net";
const portUp = (port) => new Promise((res) => { const c = net.connect({ host: "127.0.0.1", port, timeout: 400 }); c.once("connect", () => { c.destroy(); res(true); }); c.once("error", () => res(false)); c.once("timeout", () => { c.destroy(); res(false); }); });
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { claude } from "../demo/desk/desk.mjs";
import { read } from "../demo/deid/reader.mjs";
import { settle, arms, tracing, seedGraph } from "../demo/deid/arms.mjs";
import { openStack } from "../server/stack.mjs";
import { createHash } from "node:crypto";
import { bundle, CLAUSES, WORLD, AUTHOR as POLICY_AUTHOR } from "../demo/deid/deid.physics.mjs";
import { sanitize, recommend, SMOOTH } from "../demo/deid/sanitize.mjs";

const arg = (f, d) => { const i = process.argv.indexOf("--" + f); return i < 0 ? d : process.argv[i + 1]; };
const HERE = dirname(fileURLToPath(import.meta.url)), port = Number(arg("port", 4949)), model = arg("model", "claude-haiku-5-5");
const { loadEnv, connect: connectAura } = await import("../server/aura.mjs"); loadEnv();
if (!process.env.ANTHROPIC_API_KEY) { console.log("No ANTHROPIC_API_KEY found. Add it to .env."); process.exit(1); }
let lastUsage = null; const mind = claude({ apiKey: process.env.ANTHROPIC_API_KEY, model, onUse: (u) => { lastUsage = u; } });
const B = bundle({ cypher: true }), PLAIN = Object.fromEntries(B.implications.map(i => [i.name, i.plain || ""]));
const useAura = process.argv.includes("--aura"), world = !process.argv.includes("--no-world"), stock = process.argv.includes("--stock") ? true : null;
let STACK; async function theStack() { if (STACK === undefined) STACK = process.argv.includes("--no-record") ? null : await openStack({ app: "deid", author: POLICY_AUTHOR, seed: seedGraph }).catch((e) => { console.log(`no stack (${e.message}); reviews are not kept`); return null; }); return STACK; }
let ARMS = null; async function theArms() { if (!ARMS) { console.log("loading the corpus and retrieval for the RAG setups…"); let aura = null; if (useAura) { const { connect } = await import("../server/aura.mjs"); aura = connect(); } ARMS = await arms({ k: 8, world, aura, stock, stack: await theStack() }); if (ARMS.stockrag) LABEL.stockrag = ARMS.stockrag.label; if (ARMS.stocksalt) LABEL.stocksalt = ARMS.stocksalt.label; console.log(`retrieval: ${ARMS.how}`); } return ARMS; }
// ---- the Relate viewer's data. An app's chunk can only be read by the process that holds it: the hub reads its own
// (deid), asks the desk and the airline for theirs when they are running, and otherwise reads the newest chunk on
// disk in a short-lived process (scripts/relate-peek.mjs). The record is read from Aura here, for every world.
const VIEW_APPS = [["deid", null], ["desk", 4848], ["airline", 4849]], CHUNKS = join(HERE, "..", "data", "chunks");
const RELATE_WRITES = /\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE|DROP|LOAD|CALL|FOREACH)\b/i;
function newestChunk(app) { try { return readdirSync(CHUNKS).filter(f => f.endsWith(".rl") && (f === `${app}.rl` || f.startsWith(`${app}-`))).map(f => join(CHUNKS, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] || null; } catch { return null; } }
function peek(file, cypher) { try { return JSON.parse(execFileSync(process.execPath, [join(HERE, "relate-peek.mjs"), file, ...(cypher ? [cypher] : [])], { encoding: "utf8", timeout: 15000 })); } catch (e) { return { error: String(e.message).split("\n")[0] }; } }
let AURA_DB; function auraDb() { if (AURA_DB === undefined) { AURA_DB = null; try { if (process.env.NEO4J_HTTP) AURA_DB = connectAura(); } catch { AURA_DB = null; } } return AURA_DB; }
async function recordOf(world) {
  const db = auraDb(); if (!db) return { error: "Aura is not configured in .env" };
  try {
    const [n] = await db.run("MATCH (x:Relationship {world: $w}) RETURN count(x) AS n, max(x.seq) AS head", { w: world });
    const [f] = await db.run("MATCH (f:Firing {world: $w}) RETURN count(f) AS n", { w: world });
    const by = await db.run("MATCH (x:Relationship {world: $w}) RETURN x.author AS author, count(*) AS n ORDER BY n DESC", { w: world });
    const latest = await db.run("MATCH (x:Relationship {world: $w}) WITH x ORDER BY x.seq DESC LIMIT 30 MATCH (x)-[:SALT_OF]->(s), (x)-[:SALT_TO]->(o) RETURN x.seq AS seq, x.author AS author, s.name AS subject, x.pred AS link, coalesce(o.text, toString(o.value), o.name) AS target, x.firing IS NOT NULL AS derived ORDER BY seq DESC", { w: world });
    return { where: `Aura (${new URL(process.env.NEO4J_HTTP).host}), world "${world}"`, statements: Number(n.n), head: n.head == null ? null : Number(n.head), firings: Number(f.n), authors: by.map(r => ({ author: r.author, n: Number(r.n) })), latest: latest.map(r => ({ ...r, seq: Number(r.seq) })) };
  } catch (e) { return { error: String(e.message).split("\n")[0] }; }
}
async function relateView() {
  return Promise.all(VIEW_APPS.map(async ([app, port]) => {
    let v = null;
    if (!port) { const st = await theStack(); if (st) v = st.view(); }
    else { try { const r = await fetch(`http://127.0.0.1:${port}/api/stack`, { signal: AbortSignal.timeout(2000) }); if (r.ok) { const j = await r.json(); if (!j.error) v = j; } } catch { /* not running */ } }
    const running = !!v;
    if (!v) { const file = newestChunk(app); v = { app, world: app, process: null, local: file ? { where: `Relate, ${file.replace(join(HERE, ".."), ".")} (read from disk: ${app} is not running)`, ...peek(file) } : { where: `no chunk on this machine yet (start ${app} and use it)`, latest: [] } }; }
    return { ...v, running, port, record: await recordOf(app) };
  }));
}
async function relateQuery(app, cypher) {
  if (RELATE_WRITES.test(cypher)) return { error: "the viewer only reads: no CREATE, MERGE, DELETE, SET, REMOVE, DROP, LOAD, CALL or FOREACH" };
  const port = Object.fromEntries(VIEW_APPS)[app];
  if (port === undefined) return { error: `no app ${app}` };
  if (!port) { const st = await theStack(); if (!st) return { error: "the review keeps no stack (--no-record)" }; try { return { rows: st.query(cypher) }; } catch (e) { return { error: e.message }; } }
  try { const r = await fetch(`http://127.0.0.1:${port}/api/stack/query`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cypher }), signal: AbortSignal.timeout(5000) }); return await r.json(); }
  catch { const file = newestChunk(app); return file ? peek(file, cypher) : { error: `no chunk for ${app} on this machine` }; }
}

const LAUNCHABLE = ["desk", "airline"], launched = {};
const LABEL = { bare: "Bare (whole corpus)", rag: "RAG", graphrag: "GraphRAG (our prompt)", salt: "Salt", both: "GraphRAG + Salt (our reader)" };   // + stockrag and stocksalt when --stock
// a reported CFR path to the clause concept it names, so sanitize() knows what to put in its place
const clauseOf = (cfr) => { const x = String(cfr).replace(/§|\s/g, ""); let best = null; for (const [n, c] of Object.entries(CLAUSES)) if (x.startsWith(c.cfr) || c.cfr.startsWith(x)) if (!best || c.cfr.length > CLAUSES[best].cfr.length) best = n; return best; };

async function review({ text, id, dated, smooth, setup = "salt" }) {
  // a review's draft is named by the hash of its text and the moment, so the record can say which text without holding it
  const sha256 = createHash("sha256").update(text).digest("hex");
  const draft = { id: id || `doc_${sha256.slice(0, 12)}_${Date.now().toString(36)}`, sha256, text, dated: dated || new Date().getFullYear() };
  let observations = [], violations = [], allowed = [];
  const A = await theArms(), m = tracing(mind, () => { const u = lastUsage; lastUsage = null; return u; });
  const r = await A[setup].run(m, draft); observations = r.observations || []; violations = r.violations.map(v => v.name ? v : ({ ...v, name: clauseOf(v.clause), rule: null, observation: null }));
  const forensics = { ...r.trace, calls: m.calls };
  violations = violations.map(v => ({ ...v, plain: v.rule ? (PLAIN[v.rule] || "") : (v.reason || ""), clauseText: CLAUSES[v.name]?.text || "", guidance: CLAUSES[v.name]?.guidance || [] }));
  const fired = new Set(violations.map(v => v.observation));
  allowed = observations.filter(o => !fired.has(o.id)).map(o => ({ ...o, why: whyAllowed(o) }));
  const rec = recommend(violations, observations);
  const san = sanitize(text, violations, observations);
  let smoothed = null;
  if (smooth && san.changes.length) { const out = await mind({ system: SMOOTH, messages: [{ role: "user", content: san.text }], max_tokens: 2000 }); smoothed = out.text.trim(); }
  if (smooth && san.changes.length) forensics.smoothCall = m.calls[m.calls.length - 1];
  return { draft, setup, label: LABEL[setup], observations, violations, allowed, recommendation: rec, sanitized: san, smoothed, forensics };
}
// every setup on the same text, for the comparison strip
async function compare({ text, id, dated }) {
  const draft = { id: id || "doc_" + Date.now().toString(36), text, dated: dated || new Date().getFullYear() }, A = await theArms(), out = {};
  await Promise.all(Object.keys(LABEL).map(async (k) => { try { const r = await A[k].run(mind, draft); out[k] = r.violations.map(v => ({ span: v.span, clause: v.clause })); } catch (e) { out[k] = { error: e.message }; } }));
  return { setups: Object.keys(LABEL).map(k => ({ key: k, label: LABEL[k], violations: out[k] })) };
}
// why an observation completed no pattern, in the world's words
function whyAllowed(o) {
  const r = o.resolved || "";
  if ((o.type === "Name" || o.type === "Initials") && r) { const t = WORLD.roster.triples.find(([s]) => s === r); if (t) return `${r} holds the role ${t[2]} on the roster; guidance 3.8 does not require ${t[2] === "Provider" || t[2] === "Workforce" ? "provider or workforce" : "such"} names to be removed`; }
  if (o.type === "ZipPrefix") { const p = "P" + r.replace(/\D/g, "").slice(0, 3), t = WORLD.census.triples.find(([s]) => s === p); if (t) return `the census says prefix ${r} covers ${Number(t[2]).toLocaleString()} people, more than 20,000`; }
  if (o.type === "Age" && Number.isFinite(o.number)) return `age ${o.number} is not over 89`;
  if (o.type === "BirthYear") return `a birth year alone is allowed unless it implies an age over 89 (arithmetic: Cypher profile)`;
  if (o.type === "Code" && r) { const t = WORLD.registry.triples.find(([s]) => s === r); if (t) return `${r} is registered under 164.514(c)`; }
  return "no pattern asked for it";
}

const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".json": "application/json" };
const body = (req) => new Promise((res) => { let b = ""; req.on("data", c => b += c); req.on("end", () => res(b)); });
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/api/about") { await theArms().catch(() => {}); return res.end(JSON.stringify({ model, rules: B.implications.length, setups: LABEL, retrieval: stock ? "neo4j-graphrag on Aura" : useAura ? "Aura" : "this machine", world })); }
    if (url.pathname === "/api/compare" && req.method === "POST") { const r = await compare(JSON.parse(await body(req))); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(r)); }
    if (url.pathname === "/api/review" && req.method === "POST") { const r = await review(JSON.parse(await body(req))); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(r)); }
    if (url.pathname === "/api/drafts") { const { drafts } = await import("../demo/deid/reader.mjs"); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(drafts().map(d => ({ id: d.id, title: d.title, text: d.text, dated: d.dated })))); }
    if (url.pathname === "/explainer") { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(readFileSync(join(HERE, "../demo/deid/salt-explainer.html"))); }
    if (url.pathname === "/hub") { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(readFileSync(join(HERE, "../demo/deid/hub.html"))); }
    // what the explainer links to when the hub serves it: which apps are up, and where Aura is (host and database only)
    // the explainer's launch buttons: start.ps1 -Only <app>, for the apps that are not started unless asked for.
    // Local only: the server listens on 127.0.0.1, the Host must be local, and the custom header keeps other sites out.
    if (url.pathname === "/api/launch" && req.method === "POST") { const app = url.searchParams.get("app"); res.setHeader("content-type", "application/json");
      if (!LAUNCHABLE.includes(app) || req.headers["x-salt-live"] !== "1" || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || "")) { res.statusCode = 403; return res.end(JSON.stringify({ error: "not launchable from here" })); }
      if (process.platform !== "win32") { res.statusCode = 501; return res.end(JSON.stringify({ error: "launching runs start.ps1, on Windows" })); }
      const fresh = false;
      // A launch from the page opens a window of its own, "<app> launch", so whatever start.ps1
      // says, and any error that stops it, is on screen; the same goes to logs/launch-<app>.log. The script is handed
      // over encoded, so no quoting stands between the hub and PowerShell.
      const logf = join(HERE, "..", "logs", `launch-${app}.log`); try { mkdirSync(dirname(logf), { recursive: true }); writeFileSync(logf, `hub: launching ${app}${fresh ? " -NewGame" : ""} at ${new Date().toISOString()}\n`); } catch {}
      const q = (x) => "'" + x.replace(/'/g, "''") + "'";
      const ps = `$host.UI.RawUI.WindowTitle = '${app} launch'; Start-Transcript -Path ${q(logf)} -Append | Out-Null; ` +
        `try { & ${q(join(HERE, "..", "start.ps1"))} -Only ${app} -NoBrowser${fresh ? " -NewGame" : ""} } catch { Write-Host ("start.ps1 stopped: " + $_) -ForegroundColor Red }; ` +
        `Stop-Transcript | Out-Null; Write-Host 'Done. This window can be closed.'`;
      const b64 = Buffer.from(ps, "utf16le").toString("base64");
      spawn("cmd.exe", ["/d", "/c", `start "${app} launch" powershell -NoProfile -NoExit -ExecutionPolicy Bypass -EncodedCommand ${b64}`], { cwd: join(HERE, ".."), detached: true, stdio: "ignore", windowsVerbatimArguments: true })
        .on("error", (e) => { try { appendFileSync(logf, `hub: could not start PowerShell: ${e.message}\n`); } catch {} console.log(`launch failed: ${e.message}`); }).unref();
      launched[app] = Date.now(); console.log(`launched ${app} (start.ps1 -Only ${app}${fresh ? " -NewGame" : ""})`); return res.end(JSON.stringify({ ok: true })); }
    // the Relate viewer: each app's three scopes, the runner's graph in process, its Relate chunk, its world in Aura
    if (url.pathname === "/relate") { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(readFileSync(join(HERE, "../demo/deid/relate.html"))); }
    if (url.pathname === "/api/relate") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(await relateView(), (k, v) => typeof v === "bigint" ? Number(v) : v)); }
    if (url.pathname === "/api/relate/query" && req.method === "POST") { res.setHeader("content-type", "application/json"); const b = JSON.parse(await body(req)); const out = await relateQuery(String(b.app), String(b.cypher || "")); if (out.error) res.statusCode = 400; return res.end(JSON.stringify(out, (k, v) => typeof v === "bigint" ? Number(v) : v)); }
    if (url.pathname === "/api/live") { const ports = [4747, 4950, 4849, 4848, 8787], up = await Promise.all(ports.map(portUp));
      let aura = null; try { if (process.env.NEO4J_HTTP) aura = { host: new URL(process.env.NEO4J_HTTP).host, db: process.env.NEO4J_DATABASE || null }; } catch { /* no Aura */ }
      res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ services: Object.fromEntries(ports.map((p, i) => [p, up[i]])), aura, launched })); }
    if (url.pathname === "/api/hub") { const [viewer, graphrag, airline, desk, room] = await Promise.all([4747, 4950, 4849, 4848, 8787].map(portUp)); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ review: true, viewer, graphrag, airline, desk, room })); }
    if (url.pathname === "/policy") { const f = join(HERE, "../demo/deid/policy-browser.html"); if (!existsSync(f)) execFileSync(process.execPath, [join(HERE, "deid-policy.mjs")], { stdio: "inherit" }); res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(readFileSync(f)); }
    if (url.pathname === "/report" || url.pathname === "/runs") { const dir = join(HERE, "../demo/deid/runs"); const runs = existsSync(dir) ? readdirSync(dir).filter(f => /^compare-.*\.json$/.test(f)).sort() : [];
      if (url.pathname === "/runs") { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(`<!DOCTYPE html><meta charset=utf-8><title>runs</title><body style="font:14px sans-serif;padding:20px"><h3>Comparison runs</h3>${runs.reverse().map(f => `<div><a href="/report?run=${encodeURIComponent(f)}">${f}</a></div>`).join("") || "none yet — node scripts/deid-compare.mjs"}`); }
      const want = url.searchParams.get("run") || runs[runs.length - 1]; if (!want) { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end("<p style='font:14px sans-serif;padding:20px'>No comparison run yet. Run <code>node scripts/deid-compare.mjs</code>, then come back.</p>"); }
      const html = join(dir, want.replace(/\.json$/, ".html")); if (!existsSync(html) || statSync(html).mtimeMs < statSync(join(dir, want)).mtimeMs) execFileSync(process.execPath, [join(HERE, "deid-report.mjs"), join(dir, want)], { stdio: "inherit" });
      res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(readFileSync(html)); }
    // the scripts between the artifacts, readable: /src/<path under the repo>, source files only
    if (url.pathname.startsWith("/src/")) {
      const rel = decodeURIComponent(url.pathname.slice(5)).replace(/\.\./g, ""), p = join(HERE, "..", rel);
      if (!/^(engine|server|scripts|demo|explorer|data\/hipaa-corpus)\//.test(rel) || /(^|\/)\./.test(rel) || !/\.(mjs|js|py|ps1|cypher|json|md)$/.test(rel) || !existsSync(p)) { res.statusCode = 404; return res.end("no such source file"); }
      res.setHeader("content-type", "text/plain; charset=utf-8"); return res.end(readFileSync(p));
    }
    // the corpus behind the comparison, browsable: /corpus/ lists a folder, /corpus/<path> serves a file as text
    if (url.pathname === "/corpus" || url.pathname.startsWith("/corpus/")) {
      const { CORPUS } = await import("../demo/deid/arms.mjs");
      const rel = decodeURIComponent(url.pathname.slice("/corpus".length)).replace(/\.\./g, "").replace(/\/$/, ""), p = join(CORPUS, rel);
      if (!existsSync(p)) { res.statusCode = 404; return res.end("no such file in the corpus"); }
      if (statSync(p).isDirectory()) { res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(`<!DOCTYPE html><meta charset=utf-8><title>corpus${rel}</title><body style="font:14px ui-monospace,monospace;padding:20px;background:#1a1a1a;color:#ddd"><h3 style="color:#ff3d8b">hipaa-corpus${rel || "/"}</h3>${rel ? `<a style="color:#8ab4f8" href="/corpus${rel.replace(/\/[^/]*$/, "") || "/"}">..</a><br>` : ""}${readdirSync(p).map(f => `<a style="color:#8ab4f8" href="/corpus${rel}/${f}">${f}${statSync(join(p, f)).isDirectory() ? "/" : ""}</a>`).join("<br>")}`); }
      res.setHeader("content-type", /\.json$/.test(p) ? "application/json" : "text/plain; charset=utf-8"); return res.end(readFileSync(p));
    }
    const file = url.pathname === "/" ? "ui.html" : url.pathname.slice(1).replace(/\.\./g, "");
    const p = join(HERE, "../demo/deid", file), ext = file.slice(file.lastIndexOf("."));
    if (!TYPES[ext]) { res.statusCode = 404; return res.end("no"); }
    res.setHeader("content-type", TYPES[ext]); res.end(readFileSync(p));
  } catch (e) { res.statusCode = 500; res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ error: String(e.message) })); }
}).listen(port, "127.0.0.1", () => console.log(`De-identification review at http://127.0.0.1:${port}  (${model})`));
