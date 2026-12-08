import { test } from "node:test";
import assert from "node:assert/strict";
import { bundle, desk, physicsText, physicsConversation, rules } from "../demo/desk/physics.mjs";

const claim = (when, fare = "BereavementFare") => [{ subject: "claim1", link: "IS", target: "Claim" }, { subject: "claim1", link: "CLAIM_UNDER", target: fare }, { subject: "claim1", link: "CLAIMED", target: when }];

test("the policy is the physics: a claim is granted when statements complete an implication, and otherwise nothing happens", async () => {
  const d = await desk({ policy: "now" });
  const before = await d.suppose(claim("BeforeTravel"));
  assert.deepEqual(before.follows, [{ words: "claim1 is Granted", by: "BereavementFare_BeforeTravel" }]);
  const after = await d.suppose(claim("AfterTravel"));
  assert.deepEqual(after.follows, [], "nothing forbids it; it completes no pattern");
  assert.equal(after.problems.length, 0);
  // nothing supposed is kept: the same supposition can be made again, from nothing
  assert.deepEqual((await d.suppose(claim("BeforeTravel"))).follows.length, 1);
  // under the old policy the same statements complete an implication that has since gone
  const old = await desk({ policy: "old" });
  assert.equal((await old.suppose(claim("AfterTravel"))).follows[0].by, "BereavementFare_AfterTravel");
  assert.deepEqual((await old.suppose(claim("BeforeTravel"))).follows, []);
});

test("a statement that cannot be made says why, and what is near", async () => {
  const d = await desk({ policy: "now", size: 30 });
  const r = await d.suppose([{ subject: "c", link: "IS", target: "Claim" }, { subject: "c", link: "CLAIM_UNDER", target: "Bereavement" }, { subject: "c", link: "REFUNDS", target: "x" }, { subject: "q", link: "CLAIMED", target: "AfterTravel" }]);
  assert.equal(r.problems.length, 3);
  assert.match(r.problems[0], /no Fare called Bereavement; nearest: BereavementFare/);
  assert.match(r.problems[1], /no link REFUNDS/);
  assert.match(r.problems[2], /q has not been said to be anything/);
});

test("what the bot is shown: the shape is the same whatever the policy; the implications are the policy", async () => {
  assert.equal(physicsText(bundle("now")), physicsText(bundle("old")));
  assert.notEqual(physicsText(bundle("now"), { show: "full" }), physicsText(bundle("old"), { show: "full" }));
  assert.match(physicsText(bundle("now"), { show: "full" }), /BereavementFare_BeforeTravel:  c:Claim CLAIM_UNDER BereavementFare; c:Claim CLAIMED BeforeTravel; NOT c:Claim IS Granted  =>  c:Claim IS Granted/);
  assert.equal(rules("now", 200).length, 202);
  const few = physicsText(bundle("now", 200), { show: "full", fares: ["BereavementFare", "RefundableFare"] }), all = physicsText(bundle("now", 200), { show: "full" });
  assert.ok(few.length < 900 && all.length > 20000, "narrowed to the fares in hand, it does not grow with the policy");
});

test("a conversation: the bot supposes the customer's case and tells them what followed", async () => {
  const mind = async ({ system, messages }) => {
    const last = messages[messages.length - 1];
    if (typeof last.content === "string") { const content = [{ type: "tool_use", id: "a", name: "suppose", input: { statements: claim("AfterTravel") } }]; return { content, text: "", uses: content }; }
    const content = [{ type: "tool_use", id: "b", name: "reply", input: { text: /\bis Granted/i.test(last.content[0].content) ? "Yes, you can claim it afterwards." : "No: nothing at the desk grants that." } }];
    return { content, text: "", uses: content };
  };
  const now = await physicsConversation({ policy: "now" }), old = await physicsConversation({ policy: "old" });
  assert.equal(now.system, old.system, "shown only the shape, the bot is given the same thing under either policy");
  assert.equal((await now.turn(mind, "Customer: can I claim afterwards?")).reply, "No: nothing at the desk grants that.");
  assert.equal((await old.turn(mind, "Customer: can I claim afterwards?")).reply, "Yes, you can claim it afterwards.");
});

test("the implications and the statements GraphRAG retrieves are one policy: each statement has its implication and no other", async () => {
  const { graphFacts } = await import("../demo/desk/desk.mjs");
  for (const [policy, size] of [["now", 0], ["old", 0], ["now", 120]]) {
    const facts = (await graphFacts(policy, size)).map(l => l.replace("(policy desk) ", "")).sort();
    const b = bundle(policy, size), bodies = new Map(b.patterns.map(p => [p.name, p.body]));
    const fromPhysics = b.implications.map(i => { const of = bodies.get(i.of); return `${of[0][2]} CLAIMABLE ${of[1][2]}`; }).sort();
    assert.deepEqual(fromPhysics, facts, `${policy}, ${size}`);
    // and it is not only the names that agree: supposing each stated case is granted, by that implication
    const d = await desk({ policy, size });
    for (const f of facts.slice(0, 12)) {
      const [fare, , when] = f.split(" ");
      const r = await d.suppose([{ subject: "c", link: "IS", target: "Claim" }, { subject: "c", link: "CLAIM_UNDER", target: fare }, { subject: "c", link: "CLAIMED", target: when }]);
      assert.equal(r.follows[0]?.by, `${fare}_${when}`);
    }
  }
});
