// Checks the Relate-backed chunk against the real @relate/relate package.
//
//   npm install @relate/relate
//   node scripts/relate-smoke.mjs
//
// The unit tests use a stand-in for Relate and cannot tell whether the Cypher
// in engine/relate-store.mjs is valid. This can. It writes a chunk in one
// process and reads it back in another, because a Relate store stays open
// until its process exits.

import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import path from "node:path";
import { addImplication, fireToQuiescence, cid } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto, unpushed } from "../engine/sync.mjs";
import { openChunk } from "../engine/relate-store.mjs";

const self = fileURLToPath(import.meta.url);
const phase = process.argv[2] === "--phase" ? process.argv[3] : null;
const LIB = "lib", ANN = "ann";

function loadRelate() {
  try { return createRequire(import.meta.url)("@relate/relate"); }
  catch (e) {
    console.error("Relate is not installed here. Run: npm install @relate/relate");
    console.error(`(${e.message.split("\n")[0]})`);
    process.exit(2);
  }
}

// The same little world every time, so both phases can rebuild the global.
async function world() {
  const global = memoryGlobal();
  const lib = (await import("../engine/neosalt.mjs")).buildStandardLibrary(LIB);
  for (const k of ["Position", "Moved"]) lib.addConcept(k, ["Concept"], "rule");
  lib.addConcept("UPDATES", ["Link"], "rule");
  lib.addConcept("p1", ["Position"], "content");
  addImplication(lib, "MarkMoved", [["a:Position", "UPDATES", "b:Position"]], [["b:Position", "IS", "Moved"]]);
  await settleAndPush(lib, global);
  return global;
}
const summary = (g) => ({
  author: g.author, asOf: g.asOf, concepts: g.concepts.size, patterns: g.patterns.size,
  triples: g.contexts.length, unpushed: unpushed(g).length, firings: g.firings.length,
  keys: g.contexts.map(c => `${c.key()}|${c.seq}|${c.firing}`).sort(),
  rules: [...g._fired.keys()].sort(),
});

if (phase === "write") {
  const relate = loadRelate(), file = process.argv[4];
  const global = await world();
  const chunk = openChunk({ path: file, author: ANN, relate });
  chunk.graph.runs.add(LIB);
  await pullInto(chunk.graph, global);
  chunk.graph.addConcept("a1", ["Position"], "content");
  chunk.graph.addContext("UPDATES", "a1", cid("p1", LIB));
  await settleAndPush(chunk.graph, global);                 // pushed and numbered
  chunk.graph.addConcept("a2", ["Position"], "content");
  chunk.graph.addContext("UPDATES", "a2", cid("a1", ANN));  // left unpushed
  fireToQuiescence(chunk.graph);
  const wrote = chunk.save();
  console.log(JSON.stringify({ restored: chunk.restored, wrote, ...summary(chunk.graph) }));
  process.exit(0);
}

if (phase === "read") {
  const relate = loadRelate(), file = process.argv[4];
  const chunk = openChunk({ path: file, author: ANN, relate });
  const q = (cypher, params) => chunk.query(cypher, params).rows;
  const out = { restored: chunk.restored, ...summary(chunk.graph) };
  // The same chunk, read with plain Cypher.
  out.cypherTriples = q("MATCH ()-[r:TRIPLE]->() RETURN count(r) AS n")[0].n;
  out.cypherDerived = q("MATCH (a:Concept)-[r:TRIPLE]->(b:Concept) WHERE r.firing IS NOT NULL RETURN a.name + ' ' + r.pred + ' ' + b.name AS t ORDER BY t").map(r => r.t);
  out.cypherUnnumbered = q("MATCH ()-[r:TRIPLE]->() WHERE r.seq IS NULL AND r.author = $me RETURN count(r) AS n", { me: ANN })[0].n;
  out.cypherHead = q("MATCH ()-[r:TRIPLE]->() RETURN max(r.seq) AS t")[0].t;
  // Carry on: nothing should be derived twice, and new work still fires.
  out.refire = fireToQuiescence(chunk.graph).fires;
  console.log(JSON.stringify(out));
  process.exit(0);
}

// Someone else tries to open ann's chunk. Its own process, because Relate
// will not open a store twice in one.
if (phase === "other") {
  const relate = loadRelate(), file = process.argv[4];
  let result = "opened";
  try { openChunk({ path: file, author: "bob", relate }); } catch (e) { result = e.message; }
  console.log(JSON.stringify({ result }));
  process.exit(0);
}

// --- the checks ---------------------------------------------------------------
const relate = loadRelate();
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
};
const run = (which, file) => {
  const r = spawnSync(process.execPath, [self, "--phase", which, file], { encoding: "utf8" });
  if (r.status !== 0) return { error: (r.stderr || r.stdout || "").trim().split("\n").slice(-6).join("\n") };
  try { return JSON.parse(r.stdout.trim().split("\n").pop()); }
  catch { return { error: `unexpected output: ${r.stdout.slice(0, 300)}` }; }
};

// 1. The package itself: open, parameters, the shape of a result.
try {
  const conn = relate.Database.open(":memory:").connect();
  const r = conn.query("RETURN $n AS n, $s AS s", { n: 1, s: "x" });
  check("Relate loads and answers a query with parameters", r.rows.length === 1 && r.rows[0].n === 1 && r.rows[0].s === "x", JSON.stringify(r.rows));
  conn.query("UNWIND $rows AS t MERGE (a:C {id: t.a}) MERGE (b:C {id: t.b}) MERGE (a)-[r:T {key: t.k}]->(b) SET r.seq = t.seq",
    { rows: [{ a: "x", b: "y", k: "k1", seq: null }, { a: "x", b: "y", k: "k1", seq: 5 }] });
  const got = conn.query("MATCH (:C)-[r:T]->(:C) RETURN count(r) AS n, max(r.seq) AS seq").rows[0];
  check("MERGE on a relationship key is idempotent and SET fills in a null later", got.n === 1 && got.seq === 5, JSON.stringify(got));
} catch (e) {
  check("Relate loads and answers a query", false, `${e.code || ""} ${e.message}`);
}

// 2. A chunk on disk, written by one process and read by another.
for (const [label, file] of [["a single .rl file", path.join(tmpdir(), `neosalt-${Date.now().toString(36)}.rl`)],
                             ["a directory", path.join(tmpdir(), `neosalt-${Date.now().toString(36)}-dir`)]]) {
  console.log(`\nchunk as ${label}: ${file}`);
  const w = run("write", file);
  if (w.error) { check("write the chunk", false, "\n" + w.error); continue; }
  check("write the chunk", w.restored === false && w.wrote.triples > 0, `${w.triples} triples, ${w.concepts} concepts, ${w.patterns} patterns, ${w.firings} firings`);
  check("it is on disk", existsSync(file));
  const r = run("read", file);
  if (r.error) { check("read it back in another process", false, "\n" + r.error); continue; }
  check("read it back in another process", r.restored === true);
  check("same triples, with their seq and firing", JSON.stringify(r.keys) === JSON.stringify(w.keys), `${r.triples} of ${w.triples}`);
  check("same T, concepts, patterns and firings",
    r.asOf === w.asOf && r.concepts === w.concepts && r.patterns === w.patterns && r.firings === w.firings,
    `T ${r.asOf}, ${r.concepts} concepts, ${r.patterns} patterns, ${r.firings} firings`);
  check("unpushed work is still unpushed", r.unpushed === w.unpushed && r.unpushed > 0, `${r.unpushed} triples`);
  check("rules remember where they had got to", JSON.stringify(r.rules) === JSON.stringify(w.rules) && r.refire === 0, r.rules.join(", "));
  check("plain Cypher on the chunk agrees with the engine",
    r.cypherTriples === r.triples && r.cypherHead === r.asOf && r.cypherUnnumbered === r.unpushed,
    `${r.cypherTriples} triples, head ${r.cypherHead}, ${r.cypherUnnumbered} unnumbered`);
  check("Cypher finds the derived triples", r.cypherDerived.length === 2, r.cypherDerived.join("; "));
  const o = run("other", file);
  check("another client cannot open it", /belongs to ann/.test(o.result || ""), o.error || o.result);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
