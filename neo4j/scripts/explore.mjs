// The salt explorer: a window onto any salt bundle. It reads; it never writes.
//
//   node scripts/explore.mjs                 serve it at http://127.0.0.1:4747 and say so
//   node scripts/explore.mjs --port 5000     somewhere else
//   node scripts/explore.mjs --root ../Salt  look for bundles under another folder as well (may be given twice)
//
// It serves the explorer's own files, the engine's translation of patterns into Cypher, and the bundles it finds (*.salt.json under this repository and any
// --root), and nothing else. It does not talk to Aura and needs no .env.

import http from "node:http";
import path from "node:path";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildStandardLibrary, parseCid } from "../engine/neosalt.mjs";
import { PACKAGES, SPEC, WORDS, statementOf, parseStatement, holdsLine, productKinds, FORMS } from "../engine/formalism.mjs";
import { VERBS, UNKEYED } from "../engine/inventory.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png" };
const SKIP = new Set(["node_modules", ".git", "chunks", "logs", "target", ".godot"]);

export function options(argv) {
  const roots = [ROOT]; let port = 4747;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port") port = Number(argv[++i]) || port;
    if (argv[i] === "--root" && argv[i + 1]) roots.push(path.resolve(argv[++i]));
  }
  return { roots, port };
}

// The formalism: the fifty-six lines by package, each with the statement the engine holds for it and whether it
// holds it, and what each verb leaves behind. Read out of a graph the lines were published into.
export function formalismReport() {
  const g = buildStandardLibrary("explorer"), nm = (x) => typeof x === "string" && x.includes("#") ? parseCid(x).name : String(x).replace(/^"/, "");
  const lines = Object.fromEntries(SPEC.map(l => [l.text, l]));
  return {
    count: SPEC.length, words: WORDS,
    packages: PACKAGES.map(p => ({ name: p.name, part: p.part, optional: p.optional,
      lines: p.lines.map(t => { const s = statementOf(t); return { n: lines[t].n, text: t, said: holdsLine(g, t), shape: parseStatement(t).shape, as: [nm(s.subject), nm(s.pred), nm(s.target)] }; }) })),
    products: FORMS.map(v => ({ verb: v, leaves: productKinds(g, WORDS[v]).map(nm) })),
    // how the runner evaluates each verb, and what it treats specially outside the lines (engine/inventory.mjs)
    runner: VERBS.map(v => ({ verb: v.verb, does: v.does, keyed: v.keyed, note: v.note ?? "" })),
    outside: UNKEYED.map(u => ({ what: u.what, question: u.question ?? "", decided: u.decided ?? null, found: u.found ?? null })),
  };
}

// What salt itself says before any bundle is loaded: the engine's own library, read out of the engine (not
// written down a second time here) and shaped as a bundle, so the explorer shows it as it shows any other.
export function engineBundle() {
  const g = buildStandardLibrary("explorer"), nm = (id) => parseCid(id).name;
  const triples = g.contexts.map(c => [nm(c.subject), nm(c.name), nm(c.target)]);
  const isA = (x, t) => triples.some(([s, p, o]) => s === x && p === "is" && o === t);
  const names = [...g.concepts.values()].map(c => c.name);
  const contexts = names.filter(n => isA(n, "bond") && n !== "relation");      // (a relation is a kind of bond, not one to write between two things)
  const end = (ctx, which) => triples.find(([s, p]) => s === ctx && p === which)?.[2] ?? "concept";
  return { name: "salt", description: "What salt itself declares: the concepts and links every bundle is written with.",
    concepts: names.filter(n => !contexts.includes(n)).map(name => ({ name })),
    contexts: contexts.map(name => ({ name, subject_type: end(name, "of"), target_type: end(name, "to") })),
    patterns: [], implications: [],
    seed: { concepts: [...contexts.map(name => ({ name, types: ["bond"] })), ...names.filter(n => !contexts.includes(n) && isA(n, "concept")).map(name => ({ name, types: ["concept"] }))], triples } };
}

// Every *.salt.json under the roots, and for a folder that holds more than one, the folder as a whole: a
// bundle and its overlays, opened together.
export async function findBundles(roots) {
  const files = [];
  async function walk(dir, depth) {
    if (depth > 6) return;
    let names; try { names = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const n of names) {
      if (n.isDirectory()) { if (!SKIP.has(n.name) && !n.name.startsWith(".")) await walk(path.join(dir, n.name), depth + 1); }
      else if (n.name.endsWith(".salt.json")) files.push(path.join(dir, n.name));
    }
  }
  for (const r of roots) await walk(r, 0);
  files.sort();
  const short = (f) => path.basename(f).replace(/\.salt\.json$/, "");
  const byDir = new Map();
  for (const f of files) { const d = path.dirname(f); if (!byDir.has(d)) byDir.set(d, []); byDir.get(d).push(f); }
  const entries = [];
  for (const [, fs] of byDir) {
    // the shortest name is the bundle the others are laid over
    const ordered = [...fs].sort((a, b) => short(a).length - short(b).length || short(a).localeCompare(short(b)));
    if (fs.length > 1) entries.push({ label: ordered.map(short).join(" + "), files: ordered });
    for (const f of ordered) entries.push({ label: short(f), files: [f] });
  }
  return { files, entries };
}

const AURA_BUNDLES = { deid: { module: "../demo/deid/deid.physics.mjs", world: "deid" } }, auraCache = {};
async function auraInfo(id) {
  let aura = null;
  try { const r = await fetch("http://127.0.0.1:4949/api/live", { signal: AbortSignal.timeout(1500) }); if (r.ok) aura = (await r.json()).aura || null; } catch { /* the hub is not running */ }
  const spec = AURA_BUNDLES[id]; if (!spec) return { aura, world: null, rules: {} };
  if (!auraCache[id]) {
    const { bundle, AUTHOR } = await import(spec.module), { loadBundle } = await import("../engine/bundle.mjs");
    const { g } = loadBundle(bundle(), AUTHOR), rules = {};
    for (const c of g.contexts) { if (!/^implies#/.test(c.name) || c.author !== AUTHOR) continue; const l = g.patterns.get(c.subject)?.label; if (l && /_of$/.test(l)) rules[l.replace(/_of$/, "")] = parseCid(g.relationshipOf(c)).name; }
    auraCache[id] = { world: spec.world, rules };
  }
  return { aura, ...auraCache[id] };
}

export async function serve({ roots, port }) {
  const send = (res, status, body, type = "application/json") => { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://x");
      if (req.method !== "GET") return send(res, 405, { error: "this only reads" });
      if (url.pathname === "/api/engine") return send(res, 200, engineBundle());
      if (url.pathname === "/api/formalism") return send(res, 200, formalismReport());
      // Aura, for the rules a runner publishes firings of: where Aura is (asked of the hub on :4949, which reads .env;
      // this server still never connects to Aura) and each rule's statement id, which is how a firing in Aura names
      // its rule. Worked out the way the runner does it: the bundle loaded under its author.
      if (url.pathname === "/api/aura") return send(res, 200, await auraInfo(url.searchParams.get("bundle") || ""));
      if (url.pathname === "/api/bundles") { const { entries } = await findBundles(roots); return send(res, 200, { entries }); }
      if (url.pathname === "/api/bundle") {
        const want = url.searchParams.get("file"), { files } = await findBundles(roots);
        if (!files.includes(want)) return send(res, 404, { error: "not a bundle this explorer found" });
        return send(res, 200, await readFile(want));
      }
      const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      // (the two engine files that say how a pattern is written as Cypher are served as they are, so the
      // window shows exactly what Relate would be asked)
      const shared = ["engine/cypher-rules.mjs", "engine/sha256.mjs"].includes(rel);
      const file = shared ? path.join(ROOT, rel) : path.resolve(ROOT, "explorer", rel);
      if (!shared && (!file.startsWith(path.join(ROOT, "explorer") + path.sep) || !TYPES[path.extname(file)])) return send(res, 404, { error: "not found" });
      return send(res, 200, await readFile(file), TYPES[path.extname(file)]);
    } catch (e) { send(res, e.code === "ENOENT" ? 404 : 500, { error: String(e.message) }); }
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", ok); });
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = options(process.argv.slice(2));
  const { entries } = await findBundles(opts.roots);
  await serve(opts);
  console.log(`salt explorer: http://127.0.0.1:${opts.port}`);
  console.log(entries.length ? `found: ${entries.map(e => e.label).join(", ")}` : "found no *.salt.json here; open one from the window, or pass --root <folder>");
}
