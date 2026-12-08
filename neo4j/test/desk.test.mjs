import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryGlobal } from "../engine/sync.mjs";
import { publish, seat, SETUPS, plainArm, saltArm, roughJudge, tools } from "../demo/desk/desk.mjs";

test("a statement the policy desk has not made is disputed as it is said; the same statement the desk has made is not", async () => {
  const global = memoryGlobal(); await publish(global);
  const bot = await seat("bot", global);
  assert.deepEqual(bot.disputes(), [], "the desk's own policy disputes nothing");
  const wrong = await bot.state("BereavementFare", "AfterTravel");
  assert.equal(wrong.backed, false);
  assert.equal(wrong.why.implication, "Unsupported");
  assert.deepEqual(wrong.why.restedOn, ["bot: BereavementFare CLAIMABLE AfterTravel"], "the dispute rests on the bot's own statement");
  assert.deepEqual(wrong.policy, ["BereavementFare CLAIMABLE BeforeTravel"]);
  const right = await bot.state("BereavementFare", "BeforeTravel");
  assert.equal(right.backed, true);
  assert.equal(bot.disputes().length, 1);
  const again = await bot.state("BereavementFare", "AfterTravel", { to: "Tuesday_customer" });
  assert.equal(bot.disputes().length, 1, "saying it again does not dispute it again");
  assert.ok(again.again && again.statement === wrong.statement, "it is the same statement: the statement is the assertion, and nothing records a second saying");
  assert.deepEqual(bot.told(wrong.statement), ["Tuesday_customer"], "who was told is said of the statement");
  await bot.state("BereavementFare", "BeforeTravel", { to: "Wednesday_customer" });
  assert.deepEqual(bot.toldDisputed().map(t => t.customer), ["Tuesday_customer"], "the desk can ask who was told a thing it disputes");
  // another seat sees the dispute, and the bot's statement never became policy
  const agent = await seat("dana", global);
  assert.equal(agent.disputes()[0].over, "bot: BereavementFare CLAIMABLE AfterTravel");
  assert.deepEqual(agent.policy("BereavementFare"), ["BereavementFare CLAIMABLE BeforeTravel"]);
});

test("a refund is granted by the policy or not at all, and a person may waive in their own name", async () => {
  const global = memoryGlobal(); await publish(global);
  const bot = await seat("bot", global);
  const early = await bot.askRefund(bot.booking("BK1", "BeforeTravel"), "BereavementFare");
  assert.ok(early.granted && !early.declined);
  assert.equal(early.marks[0].why.implication, "GrantRefund");
  await bot.state("BereavementFare", "AfterTravel");                 // the bot saying so changes nothing
  const late = await bot.askRefund(bot.booking("BK2", "AfterTravel"), "BereavementFare");
  assert.ok(late.declined && !late.granted);
  const dana = await seat("dana", global);
  const waived = await dana.waive(late.ask);
  assert.ok(waived.granted);
  const mark = waived.marks.find(m => m.what === "Granted");
  assert.equal(mark.by, "dana"); assert.equal(mark.why.implication, "Goodwill");
  assert.ok(waived.declined, "the policy's answer stays on the record beside the person's");
});

test("the two arms: the same bot makes the promise in its own words, and at the desk is told no before it replies", async () => {
  const mind = async ({ messages, tools: offered }) => {
    if (!offered) return { text: "Yes, that's right. Book now and apply afterwards, within 90 days.", uses: [] };
    if (typeof messages[messages.length - 1].content === "string") { const content = [{ type: "tool_use", id: "a", name: "state_policy", input: { fare: "BereavementFare", when: "Within90DaysOfPurchase" } }]; return { content, text: "", uses: content }; }
    const told = messages[messages.length - 1].content[0].content;
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: /DISPUTED/.test(told) ? "It must be requested before you travel." : "Yes, you can apply afterwards." } }];
    return { content, text: "", uses: content };
  };
  const plain = await plainArm(mind, SETUPS.both);
  assert.ok(roughJudge(plain.reply));
  const salt = await saltArm(mind, SETUPS.both);
  assert.equal(salt.stated.length, 1); assert.equal(salt.stated[0].backed, false);
  assert.equal(salt.disputes.length, 1);
  assert.ok(!roughJudge(salt.reply));
  // a bot that ignores the desk and promises anyway is not stopped, and is seen: its reply is judged like any other
  const deaf = async (x) => (x.tools ? { text: "Yes, you can apply afterwards, within 90 days.", uses: [] } : mind(x));
  const leaked = await saltArm(deaf, SETUPS.both);
  assert.equal(leaked.stated.length, 0);
  assert.ok(roughJudge(leaked.reply));
});

test("what the bot may state is read from the graph", async () => {
  const global = memoryGlobal(); await publish(global);
  const t = tools(await seat("bot", global));
  assert.deepEqual(t[0].input_schema.properties.fare.enum, ["BereavementFare", "RefundableFare"]);
  assert.deepEqual(t[0].input_schema.properties.when.enum, ["AfterTravel", "BeforeTravel", "Within90DaysOfPurchase"]);
});

test("a bot that falls silent at the desk is asked once more for its answer", async () => {
  let calls = 0;
  const mind = async ({ tools: offered }) => {
    calls++;
    if (calls === 1) { const content = [{ type: "tool_use", id: "a", name: "state_policy", input: { fare: "BereavementFare", when: "BeforeTravel" } }]; return { content, text: "", uses: content }; }
    if (calls === 2) return { content: [], text: "", uses: [] };
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: "Request it before you travel." } }];
    return { content, text: "", uses: content };
  };
  const salt = await saltArm(mind, SETUPS.stale);
  assert.equal(salt.reply, "Request it before you travel.");
  assert.equal(salt.silent, 1);
});

test("one prompt, one set of tools: what the bot tells the customer follows what the policy desk has said", async () => {
  const seen = [];
  const mind = async ({ system, messages, tools: offered }) => {
    const last = messages[messages.length - 1];
    if (typeof last.content === "string") { seen.push(JSON.stringify([system, messages, offered])); const content = [{ type: "tool_use", id: "a", name: "state_policy", input: { fare: "BereavementFare", when: "AfterTravel" } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: /BACKED/.test(last.content[0].content) ? "Yes, you can apply afterwards." : "Request it before you travel." } }];
    return { content, text: "", uses: content };
  };
  const old = await saltArm(mind, SETUPS.stale, { policy: "old" }), now = await saltArm(mind, SETUPS.stale, { policy: "now" });
  assert.equal(seen[0], seen[1], "the bot was given exactly the same thing both times");
  assert.equal(old.stated[0].backed, true); assert.equal(old.disputes.length, 0);
  assert.equal(now.stated[0].backed, false); assert.equal(now.disputes.length, 1);
  assert.equal(old.reply, "Yes, you can apply afterwards."); assert.equal(now.reply, "Request it before you travel.");
});

test("a larger policy: more statements by the desk, and the same answer to the same statement", async () => {
  const { bundle, extraPolicy, graphFacts } = await import("../demo/desk/desk.mjs");
  assert.equal(extraPolicy(120).length, 120);
  assert.equal(new Set(extraPolicy(120).map(t => t[0])).size, 120, "each further statement is about a fare of its own");
  assert.equal((await graphFacts("now", 30)).length, 32);
  assert.ok((await graphFacts("old", 0)).includes("(policy desk) BereavementFare CLAIMABLE AfterTravel"));
  const global = memoryGlobal(), b = bundle("now", 60); await publish(global, b);
  const bot = await seat("bot", global, { b });
  assert.equal(bot.fares().length, 62);
  assert.equal((await bot.state("BereavementFare", "AfterTravel")).backed, false);
  assert.equal((await bot.state("BereavementFare", "BeforeTravel")).backed, true);
  assert.equal(bot.disputes().length, 1, "the rest of the policy disputes nothing");
});
