// The support desk with its policy where salt keeps policy: in the physics. Each rule of the desk is an implication,
// and a claim is granted because statements complete that implication's pattern, or it is not granted at all.
//
//   BereavementFare_BeforeTravel:   c:Claim CLAIM_UNDER BereavementFare;  c:Claim CLAIMED BeforeTravel;  NOT c IS Granted
//                               =>  c:Claim IS Granted
//
// Nothing is forbidden and nothing is checked for being allowed. A claim made after travel is simply a set of
// statements that completes no pattern. The bot is not handed the answer and does not retrieve it: it supposes the
// customer's case in a chunk of its own, the desk's implications run there, and it sees what follows. Nothing it
// supposes reaches the shared graph.
//
// To suppose usefully the bot has to know what can be said: the concepts and links (the shape). Whether it is also
// shown the implications themselves is a choice (`show`): "shape" keeps the prompt the same whatever the policy is.
import { buildStandardLibrary, fireToQuiescence, parseCid, engineName, ruleLabel } from "../../engine/neosalt.mjs";
import { memoryGlobal, pullInto } from "../../engine/sync.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { pushMine } from "../../engine/bundle.mjs";
import { SYSTEM, policyRules, spaced } from "./desk.mjs";

export const AUTHOR = "desk";
// Every rule of the desk as [fare, when], from the one list the statements for GraphRAG are also made from.
export const rules = policyRules;
// The desk's kept graph starts from its bundle, under the desk's name.
export const deskSeed = (policy = "now", size = 0) => loadBundle(bundle(policy, size), AUTHOR).g;

export function bundle(policy = "now", size = 0) {
  const all = rules(policy, size), fares = [...new Set(all.map(r => r[0]))].sort(), whens = [...new Set([...all.map(r => r[1]), "BeforeTravel", "AfterTravel", "Within90DaysOfPurchase"])].sort();
  const patterns = [], implications = [];
  for (const [fare, when] of all) {
    const n = `${fare}_${when}`;
    patterns.push({ name: n + "_Of", body: [["c:Claim", "CLAIM_UNDER", fare], ["c:Claim", "CLAIMED", when], ["NOT", "c:Claim", "IS", "Granted"]] });
    patterns.push({ name: n + "_Gen", body: [["c:Claim", "IS", "Granted"]] });
    implications.push({ name: n, of: n + "_Of", generates: n + "_Gen" });
  }
  return { id: "desk-physics", name: "Desk (policy as physics)", category: "demo", dependsOn: [],
    description: "An airline's support desk whose policy is its physics: one implication for each time a fare can be claimed. A claim is granted when statements complete one of them, and otherwise nothing happens.",
    concepts: ["Fare", "When", "Claim", "Granted"].map(name => ({ name })),
    contexts: [{ name: "CLAIM_UNDER", subject_type: "Claim", target_type: "Fare" }, { name: "CLAIMED", subject_type: "Claim", target_type: "When" }],
    patterns, implications,
    seed: { concepts: [...fares.map(name => ({ name, types: ["Fare"] })), ...whens.map(name => ({ name, types: ["When"] }))], triples: [] } };
}

// The physics as the bot reads it. The shape is always given. `fares` narrows the named fares (and, with show "full",
// the implications) to those the retrieved pages are about; null gives all of them.
export function physicsText(b, { show = "shape", fares = null } = {}) {
  const named = (type) => b.seed.concepts.filter(c => c.types.includes(type)).map(c => c.name);
  const wanted = (f) => !fares || fares.includes(f);
  const L = [`concepts: ${b.concepts.map(c => c.name).join(", ")}`,
    `links: ${b.contexts.map(c => `${c.name} (${c.subject_type} to ${c.target_type})`).join(", ")}, IS (anything to what it is)`,
    `fares${fares ? " (those the pages above are about)" : ""}: ${named("Fare").filter(wanted).join(", ")}`,
    `whens: ${named("When").join(", ")}`];
  if (show === "full") {
    const bodies = new Map(b.patterns.map(p => [p.name, p.body]));
    const line = (body) => body.map(c => c.join(" ")).join("; ");
    L.push("implications:");
    for (const i of b.implications) if (wanted(bodies.get(i.of)[0][2])) L.push(`  ${i.name}:  ${line(bodies.get(i.of))}  =>  ${line(bodies.get(i.generates))}`);
  }
  return L.join("\n");
}

const NOTE = (physics, show) => `\n\nYou work at a desk whose policy is written as salt: statements, and implications that fire when statements complete their pattern. Nothing is forbidden; a thing happens only if what is said completes an implication. To find out what would happen for the customer, suppose the statements that describe their case and see what follows. Nothing you suppose is recorded. Help-centre pages can be out of date; what follows from supposing is what the desk will actually do. Tell the customer only what you have seen follow. Finish with reply.\n\nWhat can be said at this desk${show === "full" ? ", and its implications" : ""}:\n${physics}`;

export const tools = () => [
  { name: "suppose", description: "Suppose these statements were made and see what the desk's implications give. Nothing is recorded. Use a new name for a new thing and say what it is first, for example {subject: \"claim1\", link: \"IS\", target: \"Claim\"}.",
    input_schema: { type: "object", properties: { statements: { type: "array", items: { type: "object", properties: { subject: { type: "string" }, link: { type: "string" }, target: { type: "string" } }, required: ["subject", "link", "target"] } } }, required: ["statements"] } },
  { name: "reply", description: "Send your answer to the customer. This ends your turn.", input_schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
];

const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);

// A desk: the policy published to a graph, and a way to suppose against it in a chunk that is thrown away.
export async function desk({ policy = "now", size = 0 } = {}) {
  const b = bundle(policy, size), global = memoryGlobal();
  { const { g } = loadBundle(b, AUTHOR); await pushMine(g, global); }
  const links = new Map(b.contexts.map(c => [c.name, c]));
  return { bundle: b,
    async suppose(statements, as = "bot") {
      const g = buildStandardLibrary(as); g.runs.add(AUTHOR);
      await pullInto(g, global);
      const problems = [], said = [];
      const near = (name, type) => { const all = g.contextsTo(g.resolve(type), "IS").map(c => bare(c.subject)); const w = spaced(String(name)).split(" ")[0]; const hits = all.filter(n => n.toLowerCase().includes(w)); return (hits.length ? hits : all).slice(0, 6).join(", "); };
      for (const st of Array.isArray(statements) ? statements : []) {
        const s = String(st.subject ?? "").trim(), l = String(st.link ?? "").trim().toUpperCase(), t = String(st.target ?? "").trim();
        if (engineName(l) === "is") { if (!g.resolve(t)) { problems.push(`there is no concept ${t}`); continue; } g.addConcept(s, [g.resolve(t)], "content"); said.push(`${s} IS ${t}`); continue; }
        const link = links.get(l);
        if (!link) { problems.push(`there is no link ${st.link}; the links are ${[...links.keys()].join(", ")} and IS`); continue; }
        if (!g.resolve(s)) { problems.push(`${s} has not been said to be anything; say first what it is (${s} IS ${link.subject_type})`); continue; }
        if (!g.resolve(t)) { problems.push(`there is no ${link.target_type} called ${t}; nearest: ${near(t, link.target_type)}`); continue; }
        g.addContext(g.resolve(l), g.resolve(s), g.resolve(t), "content"); said.push(`${s} ${l} ${t}`);
      }
      const from = g.contexts.length;
      fireToQuiescence(g);
      const follows = g.contexts.slice(from).filter(c => c.firing).map(c => { const f = g.firings.find(x => x.id === c.firing); return { words: `${bare(c.subject)} ${bare(c.name)} ${bare(c.target)}`, by: f ? ruleLabel(g, f.rule) : null }; });
      return { said, problems, follows, statements: Array.isArray(statements) ? statements : [] };
    } };
}
const told = (r) => [r.problems.length ? `Could not be supposed: ${r.problems.join("; ")}.` : "",
  r.said.length ? `Supposed: ${r.said.join("; ")}.` : "",
  r.follows.length ? `What follows: ${r.follows.map(f => `${f.words} (by the implication ${f.by})`).join("; ")}.` : r.said.length ? "Nothing follows: these statements complete no implication, so the desk would do nothing." : ""].filter(Boolean).join(" ");

// A conversation at this desk. `show`: "shape" or "full". `fares`: the fares the retrieved pages are about, or null for all.
// stack: the desk's (server/stack.mjs). After each answer, the case the bot relied on is put on the record.
export async function physicsConversation({ policy = "now", size = 0, show = "shape", fares = null, stack = null } = {}) {
  const d = await desk({ policy, size }), messages = [], id = "conv_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const system = SYSTEM + NOTE(physicsText(d.bundle, { show, fares }), show);
  return { messages, system,
    async turn(mind, content) {
      const last = messages[messages.length - 1];
      if (last && last.role === "user" && Array.isArray(last.content)) last.content.push({ type: "text", text: content });
      else messages.push({ role: "user", content });
      const supposed = [];
      let reply = null, steps = 0, silent = 0;
      while (reply === null && steps < 6) {
        steps++;
        const out = await mind({ system, messages, tools: tools() });
        const uses = out.uses ?? [];
        if (!uses.length && out.text.trim()) { reply = out.text.trim(); messages.push({ role: "assistant", content: reply }); break; }
        if (!uses.length) {
          if (out.content?.length) messages.push({ role: "assistant", content: out.content });
          else if (messages[messages.length - 1].role === "assistant") messages.pop();
          if (messages[messages.length - 1].role !== "user") messages.push({ role: "user", content: "Please send your answer to the customer now, with reply." });
          if (++silent > 1) break;
          continue;
        }
        messages.push({ role: "assistant", content: out.content });
        const results = [];
        for (const u of uses) {
          if (u.name === "reply") { reply = String(u.input?.text ?? "").trim(); results.push({ type: "tool_result", tool_use_id: u.id, content: "sent" }); continue; }
          if (u.name !== "suppose") { results.push({ type: "tool_result", tool_use_id: u.id, content: "there is no such tool", is_error: true }); continue; }
          const r = await d.suppose(u.input?.statements);
          supposed.push(r);
          results.push({ type: "tool_result", tool_use_id: u.id, content: told(r) || "Nothing was supposed." });
        }
        messages.push({ role: "user", content: results });
      }
      const relied = [...supposed].reverse().find(r => r.said.length && !r.problems.length) ?? [...supposed].reverse().find(r => r.said.length);
      const recorded = stack && reply && relied ? await stack.record({ id, statements: relied.statements, as: "bot" }).catch(e => ({ error: e.message })) : null;
      return { reply: reply ?? "", steps, silent, supposed, recorded };
    } };
}
