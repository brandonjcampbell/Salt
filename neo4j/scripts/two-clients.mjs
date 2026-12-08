// Clients sharing a world through the global graph.
//
//   node scripts/two-clients.mjs            against Aura (reads .env)
//   node scripts/two-clients.mjs --memory   against the in-memory global
//
// Writes as smoke-* authors; `node scripts/smoke.mjs --clean` removes it.

import { buildStandardLibrary, addImplication, reviseImplication, isSuperseded, cid, ruleNamed, ruleLabel } from "../engine/neosalt.mjs";
import { memoryGlobal, settleAndPush, pullInto, unpushed } from "../engine/sync.mjs";
import { addForkDetection, addEarlierWins, runGlobal } from "../engine/global.mjs";

const RUN = Date.now().toString(36);
// The library and the global are new authors each run. Clients only run rules
// by authors they opted in to, so rules left in the graph by earlier runs are
// pulled and ignored, and the script can be run again without cleaning.
const ANN = "smoke-ann", BOB = "smoke-bob", CAT = "smoke-cat";
const LIB = `smoke-lib-${RUN}`, GLOBAL = `smoke-global-${RUN}`;
const P1 = `head_${RUN}`;

let global, where;
if (process.argv.includes("--memory")) {
  global = memoryGlobal(); where = "in-memory global";
} else {
  const { connect, loadEnv } = await import("../server/aura.mjs");
  const { auraGlobal } = await import("../server/push.mjs");
  loadEnv();
  global = auraGlobal(connect()); where = "Aura";
}

let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
  if (!ok) failed++;
};
const section = (title) => console.log(`\n${title}`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const t0 = Date.now();
console.log(`global: ${where}`);
const START = await global.head();

// ---------------------------------------------------------------------------
section("The library publishes the world");
// The library is a client. It authors the vocabulary, a starting head and one
// rule, and pushes them. Nobody else sets anything up locally.
const lib = buildStandardLibrary(LIB);
await pullInto(lib, global);
for (const k of ["Position", "Moved", "Displaced"]) lib.addConcept(k, ["Concept"], "rule");
lib.addConcept("UPDATES", ["Link"], "rule");
lib.addConcept(P1, ["Position"], "content");
addImplication(lib, "MarkMoved",
  [["a:Position", "UPDATES", "b:Position"]],
  [["b:Position", "IS", "Moved"]]);
const seeded = await settleAndPush(lib, global);
check("the library settled and pushed", seeded.settled && unpushed(lib).length === 0, `${seeded.pushed} triples pushed`);
const head = cid(P1, LIB);
const RULE = ruleNamed(lib, "MarkMoved", LIB);   // (a rule is its implies statement; this is that statement's id)

// A client starts with the engine vocabulary and nothing else. It says whose
// rules it will run, and pulls.
async function join(author, trust) {
  const g = buildStandardLibrary(author);
  for (const a of trust) g.runs.add(a);
  await pullInto(g, global);
  return g;
}

// ---------------------------------------------------------------------------
section("Two clients join and move from the same head");
const ann = await join(ANN, [LIB]), bob = await join(BOB, [LIB]);
const T0 = await global.head();
check("both clients cloned as of the same T", ann.asOf === T0 && bob.asOf === T0, `T = ${T0}`);
const ofId = ann.relationship(RULE)?.subject;
check("each pulled the world and the rule's body, with no local setup",
  ann.isA(head, "Position") && bob.isA(head, "Position") && !!ann.patterns.get(ofId),
  ofId ? `${ann.patterns.get(ofId).label} is ${ofId.slice(0, 14)}…` : "");

ann.addConcept(`a1_${RUN}`, ["Position"], "content");
ann.addContext("UPDATES", `a1_${RUN}`, head);
const a = await settleAndPush(ann, global);
check("ann settled and pushed", a.settled && a.pushed > 0 && unpushed(ann).length === 0,
  `${a.fires} fired, ${a.pushed} triples pushed`);
const T1 = await global.head();
check("ann's chunk is at the new T", ann.asOf === T1, `T = ${T1}`);

// Bob has not pulled. He moves from the same head: a fork.
bob.addConcept(`b1_${RUN}`, ["Position"], "content");
bob.addContext("UPDATES", `b1_${RUN}`, head);
const b = await settleAndPush(bob, global);
check("bob pushed from the old T without a conflict", b.settled && b.pushed > 0, `${b.pushed} triples pushed`);

await pullInto(ann, global);
const T2 = await global.head();
check("both chunks converge on T", ann.asOf === T2 && bob.asOf === T2, `T = ${T2}`);
const annMove = cid(`a1_${RUN}`, ANN), bobMove = cid(`b1_${RUN}`, BOB);
const succ = (g) => g.contextsTo(head, "UPDATES").map(c => c.subject).sort();
check("both see the fork: two successors of one head",
  same(succ(ann), [annMove, bobMove].sort()) && same(succ(ann), succ(bob)));
const movedBy = ann.authorsOf("IS", head, "Moved").sort();
check("both authors derived that the head moved", same(movedBy, [ANN, BOB]), movedBy.join(", "));

// ---------------------------------------------------------------------------
section("A late client, and one that runs no rules");
const cat = await join(CAT, [LIB]);
const c3 = await settleAndPush(cat, global);
check("a late client derives nothing new", c3.settled && c3.fires === 0 && c3.pushed === 0);
check("a late client sees the same world", same(succ(cat), succ(ann)));
// Dan trusts nobody, so the library's names are not his defaults either: he
// has to say whose Position he means.
const dan = await join("smoke-dan", []);
dan.addConcept(`d1_${RUN}`, [cid("Position", LIB)], "content");
dan.addContext(cid("UPDATES", LIB), `d1_${RUN}`, annMove);
const d = await settleAndPush(dan, global);
check("pulling a rule is not running it", d.settled && d.fires === 0 && !dan.holds("IS", annMove, cid("Moved", LIB)),
  "dan holds the rule but did not opt in to the library's rules");

// ---------------------------------------------------------------------------
section("Why a derived triple exists");
const derived = bob.contexts.find(c => c.author === BOB && c.firing && c.subject === head);
const firing = await global.firing(derived.firing);
check("bob's firing is in the global graph", !!firing, derived.firing.slice(0, 12) + "…");
check("it records its rule, its author and its T",
  !!firing && firing.rule === RULE && firing.author === BOB && firing.asOf === T0,
  firing ? `rule ${firing.rule}, by ${firing.author}, as of T = ${firing.asOf}` : "");
const because = await global.premises(derived.firing);
check("its premise resolves to bob's own move",
  because.length === 1 && because[0].author === BOB && because[0].subject === bobMove,
  because.map(t => `${t.subject} ${t.pred} ${t.target} (seq ${t.seq})`).join("; "));
check("every pushed triple and the firing carry a datestamp",
  ann.contexts.filter(c => c.seq !== null).every(c => !Number.isNaN(Date.parse(c.at))) &&
  !Number.isNaN(Date.parse(firing && firing.at)), firing ? `firing at ${firing.at}` : "");
const seqs = ann.contexts.filter(c => c.seq !== null).map(c => c.seq);
check("no two triples share a seq", new Set(seqs).size === seqs.length, `${seqs.length} triples`);

// ---------------------------------------------------------------------------
section("The global's turn");
// One more client, with rules that look across authors. It pulls the world
// first, so its patterns resolve to the library's vocabulary.
async function globalSession() {
  const g = await join(GLOBAL, []);
  const chain = { node: cid("Position", LIB), link: cid("UPDATES", LIB) };
  addForkDetection(g, chain);
  addEarlierWins(g, chain);
  return g;
}
const gr = await runGlobal(await globalSession(), global);
check("the global settled and pushed its findings", gr.settled && gr.fires > 0, `${gr.fires} fired, ${gr.pushed} triples pushed`);

for (const c of [ann, bob, cat]) await pullInto(c, global);
const SUPERSEDED = cid("Superseded", GLOBAL);
const forks = ann.contextsTo(head, cid("FORKS", GLOBAL));
check("one Fork on the contested head, authored by the global",
  forks.length === 1 && forks[0].author === GLOBAL, forks.map(f => f.subject).join(", "));
const branches = forks.length ? ann.contextsFrom(forks[0].subject, "HAS").map(c => c.target).sort() : [];
check("the Fork names both branches", same(branches, [annMove, bobMove].sort()));
check("earlier wins: ann's move stands, bob's is superseded",
  !ann.holds("IS", annMove, SUPERSEDED) && ann.holds("IS", bobMove, SUPERSEDED));
check("every client holds the same verdict",
  [ann, bob, cat].every(c => c.holds("IS", bobMove, SUPERSEDED) && !c.holds("IS", annMove, SUPERSEDED)));
const verdict = bob.contextsFrom(bobMove, "IS").find(c => c.target === SUPERSEDED);
const why = verdict && await global.firing(verdict.firing);
const compared = why ? (await global.premises(why.id)).filter(t => t.pred === cid("UPDATES", LIB)) : [];
check("the verdict names its rule and the two moves it compared",
  !!why && ruleLabel(ann, why.rule) === "EarlierWins" && why.author === GLOBAL &&
  compared.length === 2 && compared[0].author === ANN && compared[1].author === BOB && compared[0].seq < compared[1].seq,
  compared.map(t => `${t.author} at seq ${t.seq}`).join(" before "));
const rerun = await runGlobal(await globalSession(), global);
check("a second global session finds nothing left to do", rerun.settled && rerun.pushed === 0);

// ---------------------------------------------------------------------------
section("The library changes its rule");
// Nothing is edited. A new rule supersedes the old one; both stay in the graph.
const v2 = reviseImplication(lib, "MarkMoved",
  [["a:Position", "UPDATES", "b:Position"]],
  [["b:Position", "IS", "Displaced"]]);
await pullInto(lib, global);
await settleAndPush(lib, global);
await pullInto(ann, global);
check("the old rule is superseded, and still in the graph",
  isSuperseded(ann, RULE) && !!ann.relationship(RULE) && !!ann.patterns.get(ofId), `${v2.name} supersedes MarkMoved`);

ann.addConcept(`a2_${RUN}`, ["Position"], "content");
ann.addContext("UPDATES", `a2_${RUN}`, annMove);
await settleAndPush(ann, global);
check("the new version fires and the old one does not",
  ann.holds("IS", annMove, "Displaced") && !ann.authorsOf("IS", annMove, "Moved").includes(ANN));
const oldFact = ann.contextsFrom(head, "IS").find(c => c.target === cid("Moved", LIB) && c.author === ANN);
const newFact = ann.contextsFrom(annMove, "IS").find(c => c.target === cid("Displaced", LIB));
const oldWhy = await global.firing(oldFact.firing), newWhy = await global.firing(newFact.firing);
check("each fact still says which version of the rule made it",
  !!oldWhy && !!newWhy && oldWhy.rule === RULE && newWhy.rule === v2.id, `${oldWhy?.rule} then ${newWhy?.rule}`);

console.log(`\n${failed ? failed + " check(s) failed" : "all checks passed"} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (where === "Aura") {
  console.log(`\nTo see this run with its reasons, in the Aura console's Query tab:\n`);
  console.log(`MATCH (a)<-[:SALT_OF]-(x:Relationship)-[:SALT_TO]->(b) WHERE x.seq > ${START}
OPTIONAL MATCH (x)-[:SALT_BY]->(f:Firing)
OPTIONAL MATCH (f)-[:SALT_PREMISE]->(p:Relationship)-[:SALT_OF]->(s), (p)-[:SALT_TO]->(o)
RETURN x.seq AS seq, toString(x.at) AS at, x.author AS author,
       coalesce(a.label, a.name) + ' ' + x.pred + ' ' + coalesce(b.label, b.name) AS triple,
       f.rule AS rule, f.asOf AS asOf, collect(s.name + ' ' + p.pred + ' ' + o.name) AS because
ORDER BY seq`);
}
process.exit(failed ? 1 : 0);
