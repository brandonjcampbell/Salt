import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARKETS, decide } from "../demo/policy/spec.mjs";
import { CLAUSES, DOCUMENT, GRAPH, QUESTIONS, EXAMPLES, statementsFor, saltBundle, physicsText, cites, clause } from "../demo/policy/model.mjs";
import { supposer, localRetriever, graphragContext, ragContext, setups, chunks, policyFor } from "../demo/policy/arms.mjs";

const TOPICS = Object.keys(EXAMPLES);

test("one document of about a hundred pages, made from the specification, and the file on disk is that document", () => {
  const words = DOCUMENT.split(/\s+/).length;
  assert.ok(words > 45000 && words < 65000, `${words} words`);
  assert.equal(readFileSync(new URL("../demo/policy/policy.md", import.meta.url), "utf8").replace(/\r\n/g, "\n"), DOCUMENT, "run: npm run policy:build");   // (a Windows checkout has CRLF)
  assert.equal(new Set(CLAUSES.map(c => c.id)).size, CLAUSES.length);
  for (const m of MARKETS) for (const t of TOPICS) assert.ok(CLAUSES.some(c => c.market === m.name && c.about === t), `${m.name} has a section on ${t}`);
});

test("every rule in the graph and every implication in the salt is made from the document's clauses", () => {
  assert.deepEqual(Object.keys(GRAPH.rules), CLAUSES.map(c => c.id), "the graph has a rule for each clause and no others");
  for (const r of Object.values(GRAPH.rules)) for (const id of [...r.exceptionTo, ...r.refersTo]) assert.ok(clause(id), id);
  for (const t of GRAPH.terms) assert.ok(clause(t.definedBy));
  const b = saltBundle();
  assert.equal(b.implications.length, MARKETS.length * (b.implications.filter(i => i.market === "Domestic").length) - MARKETS.filter(m => m.refund.standard !== "credit").length - MARKETS.filter(m => !m.refund.businessAfter).length + 1);
  for (const i of b.implications) { assert.ok(cites[i.name].length, i.name); for (const id of cites[i.name]) { assert.ok(clause(id), `${i.name} cites ${id}`); assert.ok(!clause(id).market || clause(id).market === i.market, `${i.name} cites another market's clause ${id}`); } }
  assert.equal(chunks().filter(c => c.kind === "policy").length, CLAUSES.length);
});

test("the questions come in pairs that the markets answer differently, about half yes and half no", () => {
  assert.equal(QUESTIONS.length, 53);
  const yes = QUESTIONS.filter(q => q.expect === "yes").length;
  assert.ok(yes >= 20 && yes <= 33, `${yes} yes`);
  for (const q of QUESTIONS) { assert.ok(q.clauses.length && q.clauses.every(clause), q.id); assert.ok(q.customer.length > 60, q.id); }
});

test("the salt gives the specification's answer: to every question, and to every worked example in every market", async () => {
  const suppose = await supposer();
  const check = async (c, label) => {
    const r = await suppose(statementsFor(c)), d = decide(c);
    assert.deepEqual(r.problems, [], label);
    assert.equal(r.follows.some(f => / is Granted$/.test(f.words)), d.granted, `${label}: ${JSON.stringify(r.follows.map(f => f.words))}`);
    if (d.granted && d.as) assert.ok(r.follows.some(f => f.words.endsWith(" " + d.as)), `${label}: as ${d.as}`);
    if (d.granted) for (const f of r.follows) assert.ok(f.clauses.every(id => !clause(id).market || clause(id).market === c.market), `${label}: granted from ${c.market}'s own clauses`);
    return d.granted;
  };
  for (const q of QUESTIONS) await check(q.case, q.id);
  let granted = 0, n = 0;
  for (const m of MARKETS) for (const t of TOPICS) for (const [, c] of EXAMPLES[t]) { n++; if (await check({ market: m.name, kind: t, ...c }, `${m.name} ${t}`)) granted++; }
  assert.equal(n, MARKETS.length * TOPICS.length * 2);
  assert.ok(granted > n / 4 && granted < (3 * n) / 4, `${granted} of ${n} examples granted`);
});

test("when nothing follows, the desk says which implication was one statement short, and of what, in that market only", async () => {
  const suppose = await supposer(), by = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));
  const after = await suppose(by["bereavement-after-domestic"].statements);
  assert.deepEqual(after.short.map(s => [s.implication, s.missing]), [["Domestic_BereavementFare", "r MADE (a BeforeTravel: WhenBooking, OnExistingBookingBeforeTravel)"]]);
  assert.match((await suppose(by["bereavement-uncle-northern"].statements)).short[0].missing, /r FOR_DEATH_OF \(a ImmediateFamily: Spouse, Partner/);
  assert.match((await suppose(by["bereavement-standard-atlantic"].statements)).short[0].missing, /b FARE \(a FaresFB: Flex, Business\)/);
  assert.ok((await suppose(by["refund-24h-10-days-atlantic"].statements)).short.some(s => s.implication === "Atlantic_RefundWithin24Hours" && /b BOOKED \(a LeadAtLeast14Days/.test(s.missing)));
  // every statement there, but something said holds it back
  const carried = await suppose(statementsFor({ ...by["bereavement-after-pacific"].case, carries: "MilitaryConcession" }));
  assert.deepEqual(carried.blocked.map(s => [s.implication, s.by]), [["Pacific_BereavementFare", "b CARRIES a Concession"]]);
  // a case with no market said completes nothing, and the desk says why
  const nowhere = await suppose(by["bereavement-after-pacific"].statements.filter(s => s.link !== "MARKET"));
  assert.equal(nowhere.follows.length, 0); assert.match(nowhere.problems.join(" "), /no MARKET was said/);
  // the same facts, two markets, two answers
  assert.ok((await suppose(by["bereavement-after-pacific"].statements)).follows.length && !after.follows.length);
});

test("retrieval: RAG finds clauses; GraphRAG finds rules and walks to the rest of their section and their definitions", async () => {
  const r = localRetriever(), q = QUESTIONS.find(x => x.id === "bereavement-after-pacific");
  const flat = await r.chunks(q.customer), walked = await r.rules(q.customer);
  assert.equal(flat.found.length, 8);
  assert.match(ragContext(flat), /^Retrieved from the fare rules:\nPart /);
  const context = graphragContext(walked);
  assert.match(context, /Rules nearest the question/); assert.match(context, /Rules connected to those in the policy graph/);
  const hit = walked.found.find(x => x.market);
  assert.ok(hit && hit.near.some(id => clause(id).section === hit.section), "the walk brings the rest of the section");
  assert.match(graphragContext(await r.rules("bereavement fare on the death of immediate family")), /immediate family: includes spouse or partner/);
  assert.ok(!flat.found.some(c => c.kind === "stale"));
  assert.ok(policyFor(q).length < DOCUMENT.length / 8, "the marker reads one market's chapter, not the whole document");
});

test("the shape the bot is shown does not give the policy away; the full physics does", () => {
  const shape = physicsText(), full = physicsText(saltBundle(), { show: "full", market: "Pacific" });
  assert.ok(!/ImmediateFamily|FaresSFB|Within30DaysAfter|implications/.test(shape));
  assert.ok(shape.length < 6000, `${shape.length} characters`);
  assert.match(shape, /Always say which Market/);
  assert.match(full, /ImmediateFamily: Spouse, Partner, Child, Parent, Sibling, Grandparent, Grandchild, ParentInLaw/);
  assert.match(full, /Within14DaysAfter: Days1To7AfterTravel, Days8To14AfterTravel/);
  assert.match(full, /Pacific_BereavementFare \(clauses M4\.2\.1/);
  assert.ok(!/Atlantic_BereavementFare/.test(full));
});

test("five setups, one customer: each is a conversation that answers", async () => {
  const q = QUESTIONS[0];
  let bareSystem = null;
  const mind = async ({ system, messages, tools }) => {
    const last = messages[messages.length - 1];
    if (!tools) { if (system.length > 100000) bareSystem = system; return { text: "Yes, you can.", uses: [] }; }
    if (typeof last.content === "string") { const content = [{ type: "tool_use", id: "a", name: "suppose", input: { statements: q.statements } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: /\bis Granted/i.test(last.content[0].content) ? "Yes." : "No, that would not be granted." } }];
    return { content, text: "", uses: content };
  };
  const all = await setups(localRetriever(), { stale: true });
  for (const k of ["bare", "rag", "graphrag", "salt", "graphrag-salt", "salt-shown"]) {
    const r = await (await all[k]()).turn(mind, q.customer);
    assert.ok(r.reply, k);
    if (k.includes("salt")) { assert.equal(r.reply, "No, that would not be granted."); assert.match(r.supposed[0].short[0].missing, /^r MADE \(a BeforeTravel/); }
  }
  assert.ok(bareSystem.includes(DOCUMENT), "the bare chatbot is given the whole document, in the system text where it can be cached");
});

test("GraphRAG and salt together: the bot is given the walked rules to read and supposes the case to answer", async () => {
  const q = QUESTIONS.find(x => x.id === "bereavement-uncle-northern");
  let seen = null;
  const mind = async ({ system, messages, tools }) => {
    const last = messages[messages.length - 1];
    if (typeof last.content === "string") { seen = { system, first: last.content, tools: tools.map(t => t.name) }; const content = [{ type: "tool_use", id: "a", name: "suppose", input: { statements: q.statements } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: /\bis Granted/i.test(last.content[0].content) ? "Yes." : "No, that would not be granted." } }];
    return { content, text: "", uses: content };
  };
  const r = await (await (await setups(localRetriever()))["graphrag-salt"]()).turn(mind, q.customer);
  assert.match(seen.first, /Rules nearest the question/); assert.match(seen.system, /What can be said at this desk/); assert.match(seen.system, /go by what follows/);
  assert.deepEqual(seen.tools, ["suppose", "reply"]);
  assert.equal(r.reply, "No, that would not be granted.");
  assert.ok(r.given.context && r.given.physics);
});

test("quality: an answer is marked out of 4 against the document", async () => {
  const { marked, score } = await import("../demo/policy/arms.mjs"), q = QUESTIONS.find(x => x.id === "bereavement-uncle-northern");
  assert.equal(marked(q, { answer: "no", reason: true, unsupported: [] }).points, 4);
  assert.equal(marked(q, { answer: "no", reason: false, unsupported: ["uncles qualify in some regions"] }).points, 2);
  assert.equal(marked(q, { answer: "yes", reason: false, unsupported: [] }).points, 1, "a wrong answer that invents nothing still earns that point");
  assert.equal(marked(q, { answer: "unclear", reason: true, unsupported: [] }).points, 2);
  const marker = async () => ({ text: 'Here you go: {"answer": "no", "reason": true, "unsupported": []}' });
  assert.deepEqual(await score(marker, q, "No: an uncle is not immediate family under our rules."), { answer: "no", reason: true, unsupported: [], right: true, points: 4 });
  assert.equal((await score(marker, q, "")).points, 0);
});

test("markets are scopes: a desk answers for the markets it includes, and for no other", async () => {
  const pick = (market) => QUESTIONS.find(q => q.case.market === market && decide(q.case).granted);
  const home = pick("Domestic"), away = QUESTIONS.find(q => q.case.market !== "Domestic" && decide(q.case).granted);
  assert.ok(home && away);
  const granted = (r) => r.follows.some(f => / is Granted$/.test(f.words));
  const all = await supposer();
  assert.equal(granted(await all(statementsFor(home.case))), true);
  assert.equal(granted(await all(statementsFor(away.case))), true);
  const domesticOnly = await supposer({ serves: ["Domestic"] });
  assert.equal(granted(await domesticOnly(statementsFor(home.case))), true, "its own market");
  assert.equal(granted(await domesticOnly(statementsFor(away.case))), false, `not ${away.case.market}: that market's rules are not in this desk's scope`);
  const none = await supposer({ serves: [] });
  assert.equal(granted(await none(statementsFor(home.case))), false, "a desk that includes nothing runs no rule of the airline's");
});

test("the airline says of each of its verbs that it is one", async () => {
  const { saltBundle, AUTHOR } = await import("../demo/policy/model.mjs");
  const { loadBundle } = await import("../engine/bundle.mjs");
  const F = await import("../engine/formalism.mjs");
  const b = saltBundle(), { g } = loadBundle(b, AUTHOR);
  assert.equal(b.contexts.every(c => F.isVerb(g, g.resolve(c.name, AUTHOR))), true, "loading a bundle says of each of its links that it specifies is");
});

test("an author coins a verb in the formalism's own lines, and its ends are read back", async () => {
  const { buildStandardLibrary } = await import("../engine/neosalt.mjs");
  const F = await import("../engine/formalism.mjs");
  const g = buildStandardLibrary("ann");
  g.addConcept("Passenger"); g.addConcept("Flight");
  assert.equal(F.coin(g, "boards", { noun: "boarding", of: "Passenger", to: "Flight" }).length, 6);
  assert.equal(F.isVerb(g, g.resolve("boards")), true);
  assert.deepEqual(F.endsOf(g, "boards"), { noun: "boarding#ann", of: "Passenger#ann", to: "Flight#ann" });
  assert.deepEqual(F.endsOf(g, "includes", "salt"), { noun: "inclusion#salt", of: "scope#salt", to: "concept#salt" });
  g.addConcept("Rex");
  assert.ok(g.addContext("boards", "Rex", "Flight"), "nothing is checked: the lines say what a boarding is, not who can board");
});

test("a bundle may extend the formalism with lines of its own, and they are its author's, not the engine's", async () => {
  const { loadBundle } = await import("../engine/bundle.mjs");
  const F = await import("../engine/formalism.mjs");
  const { matchBody, resolveBody } = await import("../engine/neosalt.mjs");
  const b = { concepts: [{ name: "Player" }], contexts: [{ name: "FEELS", subject_type: "Player", target_type: "Player" }], patterns: [], implications: [],
    seed: { concepts: [{ name: "a", types: ["Player"] }, { name: "b", types: ["Player"] }], triples: [["a", "FEELS", "b"]] },
    formalism: ["FEELS implies feeling", "feeling is relation", "feeling specifies existence", "feeling is of Player", "feeling is to Player", "ADORES specifies FEELS"] };
  const { g } = loadBundle(b, "game");
  assert.deepEqual(F.missingLines(g), [], "the fifty-six lines are untouched");
  assert.equal(F.isVerb(g, g.resolve("FEELS")), true);
  assert.deepEqual(F.endsOf(g, "FEELS"), { noun: "feeling#game", of: "Player#game", to: "Player#game" });
  assert.equal(g.contextsFrom(g.resolve("FEELS"), "implies")[0].author, "game", "the line is the bundle author's statement");
  assert.equal(matchBody(g, resolveBody(g, [["r:feeling", "OF", "x:Player"]])).length, 1, "a pattern asks for a statement by the author's noun");
  g.addContext("ADORES", "b", "a");
  assert.equal(matchBody(g, resolveBody(g, [["r:feeling", "OF", "x:Player"]])).length, 2, "and a verb that narrows FEELS leaves a feeling too");
  assert.deepEqual(F.nounVerbsOf(b.formalism), { feeling: "FEELS" });
});
