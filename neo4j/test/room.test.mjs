import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryGlobal } from "../engine/sync.mjs";
import { RoomClient, publishRoom, WIDTH, HEIGHT, ROOM } from "../game/room.mjs";

async function room() {
  const global = memoryGlobal();
  await publishRoom(global);
  return global;
}
async function enter(global, name) {
  const c = new RoomClient(name, global);
  await c.sync(); c.spawn(); await c.flush();
  return c;
}
const xy = (p) => p && [p.x, p.y];

test("the room publishes its cells once", async () => {
  const global = memoryGlobal();
  const first = await publishRoom(global);
  assert.ok(first.pushed >= WIDTH * HEIGHT);
  const again = await publishRoom(global);
  assert.equal(again.pushed, 0);
});

test("a player enters, moves, and the move is in the global graph", async () => {
  const global = await room(), ann = await enter(global, "ann");
  const start = ann.me();
  const dx = start.x + 1 < WIDTH ? 1 : -1;
  ann.move(dx, 0);
  assert.deepEqual(xy(ann.me()), [start.x + dx, start.y], "drawn before it is pushed");
  assert.equal(ann.me().seq, null);
  await ann.flush();
  assert.ok(ann.me().seq > 0, "numbered once pushed");
});

test("players see each other after a sync", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  assert.deepEqual(xy(ann.positions().get("bob")), xy(bob.me()));
  const before = bob.me();
  const dy = before.y + 1 < HEIGHT ? 1 : -1;
  bob.move(0, dy); await bob.flush();
  assert.deepEqual(xy(ann.positions().get("bob")), [before.x, before.y], "not until ann syncs");
  await ann.sync();
  assert.deepEqual(xy(ann.positions().get("bob")), [before.x, before.y + dy]);
});

test("two players do not spawn on the same cell", async () => {
  const global = await room(), a = await enter(global, "ann"), b = await enter(global, "ann2"), c = await enter(global, "bob");
  const cells = [a, b, c].map(p => xy(p.me()).join(","));
  assert.equal(new Set(cells).size, 3);
});

test("a wall stops a move and adds nothing", async () => {
  const global = await room(), ann = await enter(global, "ann");
  for (let i = 0; i < WIDTH + 2; i++) ann.move(-1, 0);
  await ann.flush();
  assert.equal(ann.me().x, 0);
  const head = await global.head();
  assert.equal(ann.move(-1, 0), null);
  await ann.flush();
  assert.equal(await global.head(), head);
});

test("a burst of moves goes up in one push and lands in order", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  const start = ann.me();
  const dir = start.x + 3 < WIDTH ? 1 : -1;
  ann.move(dir, 0); ann.move(dir, 0); ann.move(dir, 0);
  const r = await ann.flush();
  assert.equal(r.triples, 9, "three steps, three triples each");
  await bob.sync();
  assert.deepEqual(xy(bob.positions().get("ann")), [start.x + 3 * dir, start.y]);
});

test("a player who comes back is where they left off", async () => {
  const global = await room(), ann = await enter(global, "ann");
  const dir = ann.me().x + 1 < WIDTH ? 1 : -1;
  ann.move(dir, 0); await ann.flush();
  const left = xy(ann.me());
  const back = new RoomClient("ann", global);
  await back.sync();
  assert.deepEqual(xy(back.me()), left);
  back.spawn(); await back.flush();
  assert.deepEqual(xy(back.me()), left, "spawn does nothing for a returning player");
});

test("every step is authored by its player and chained to the one before", async () => {
  const global = await room(), ann = await enter(global, "ann");
  const dir = ann.me().x + 1 < WIDTH ? 1 : -1;
  const first = ann.me().step;
  ann.move(dir, 0); await ann.flush();
  const g = ann.graph, second = ann.me().step;
  assert.equal(g.contextsFrom(second, `UPDATES#${ROOM}`)[0].target, first);
  assert.ok(g.contextsFrom(second).every(c => c.author === "ann"));
  assert.equal(g.isA(second, `Step#${ROOM}`), true);
});

// --- the runner --------------------------------------------------------------
import { loopCells, startRunner } from "../game/runner.mjs";

test("a 3x3 loop is the eight cells round the edge, clockwise", () => {
  assert.deepEqual(loopCells(2, 1, 3),
    [[2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [3, 3], [2, 3], [2, 2]]);
  assert.equal(loopCells(0, 0, 2).length, 4);
});

test("the runner goes round its loop one cell at a time and never leaves it", async () => {
  const global = await room(), ann = await enter(global, "ann");
  const visited = [];
  const me = { me: () => ann.me(), move: (dx, dy) => ann.move(dx, dy) };
  const run = startRunner(me, { size: 3, rate: 20, seconds: 0, onTick: ({ at }) => visited.push([at.x, at.y]) });
  while (visited.length < 20) await new Promise(r => setTimeout(r, 10));
  run.stop(); await run.done;

  const onLoop = new Set(run.cells.map(c => c.join(",")));
  const firstOn = visited.findIndex(v => onLoop.has(v.join(",")));
  const lap = visited.slice(firstOn);
  assert.ok(lap.every(v => onLoop.has(v.join(","))), "stays on the edge of the square");
  for (let i = 1; i < visited.length; i++) {
    const d = Math.abs(visited[i][0] - visited[i - 1][0]) + Math.abs(visited[i][1] - visited[i - 1][1]);
    assert.equal(d, 1, "one cell per step");
  }
  assert.deepEqual(lap[8], lap[0], "back where it started after eight steps");
  await ann.flush();
  assert.equal(ann.me().seq !== null, true);
});

test("the runner holds its rate", async () => {
  const global = await room(), ann = await enter(global, "ann");
  const me = { me: () => ann.me(), move: (dx, dy) => ann.move(dx, dy) };
  const run = startRunner(me, { size: 3, rate: 20, seconds: 1 });
  const r = await run.done;
  assert.ok(r.steps >= 18 && r.steps <= 21, `${r.steps} steps in a second at 20 a second`);
});

test("a square that would cross a wall is pulled in to fit", async () => {
  const global = await room(), ann = await enter(global, "ann");
  for (let i = 0; i < 20; i++) { ann.move(1, 0); ann.move(0, 1); }   // bottom-right corner
  const me = { me: () => ann.me(), move: (dx, dy) => ann.move(dx, dy) };
  const run = startRunner(me, { size: 3, rate: 20, seconds: 0 });
  run.stop(); await run.done;
  assert.deepEqual(run.cells[0], [WIDTH - 3, HEIGHT - 3]);
});

// --- messages ----------------------------------------------------------------
import { ruleLabel, ruleNamed, cid, isSuperseded, buildStandardLibrary, addImplication } from "../engine/neosalt.mjs";
import { settleAndPush } from "../engine/sync.mjs";

// Walk a player to a cell, one step at a time, pushing each step.
// Only the walker's client does anything here; `after` runs after each step.
async function walkTo(c, x, y, after = async () => {}) {
  for (let guard = 0; guard < 40; guard++) {
    const p = c.me();
    const dx = Math.sign(x - p.x), dy = dx ? 0 : Math.sign(y - p.y);
    if (!dx && !dy) return;
    c.move(dx, dy); await c.flush(); await after();
  }
}
const texts = (box) => box.map(m => `${m.from}>${m.to}:${m.text}`);
async function everyone(...cs) { for (let i = 0; i < 2; i++) for (const c of cs) await c.sync(); }

test("every player has a node, an inbox and an outbox they authored", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  const g = ann.graph;
  for (const who of ["ann", "bob"]) {
    assert.equal(g.isA(cid("self", who), `Player#${ROOM}`), true);
    assert.equal(g.isA(cid("inbox", who), `Inbox#${ROOM}`), true);
    assert.deepEqual(g.authorsOf("OF", cid("outbox", who), cid("self", who)), [who]);
  }
  assert.deepEqual(ann.inbox(), []); assert.deepEqual(ann.outbox(), []);
});

test("two players on the same cell each say hi to the other", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  const b = bob.me();
  await walkTo(ann, b.x, b.y);
  await everyone(ann, bob);

  // Each has the hi they sent in their outbox and the one they got in their inbox.
  for (const c of [ann, bob]) {
    assert.deepEqual(texts(c.outbox()), [c === ann ? "ann>bob:hi" : "bob>ann:hi"]);
    assert.deepEqual(texts(c.inbox()), [c === ann ? "bob>ann:hi" : "ann>bob:hi"]);
    assert.ok(c.inbox()[0].seq > 0 && c.outbox()[0].seq > 0);
  }
  // And each sees the same two messages the other does.
  assert.equal(ann.outbox()[0].id, bob.inbox()[0].id);
  assert.equal(bob.outbox()[0].id, ann.inbox()[0].id);
});

test("each message is authored by its sender, in both boxes", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  await walkTo(ann, bob.me().x, bob.me().y);
  await everyone(ann, bob);
  const g = bob.graph, msg = bob.inbox()[0].id;
  assert.equal(parseAuthor(msg), "ann.runner", "ann's runner named the one in bob's inbox");
  for (const c of g.contextsFrom(msg)) assert.equal(c.author, "ann");
  assert.deepEqual(g.authorsOf(`IN#${ROOM}`, msg, cid("inbox", "bob")), ["ann"], "ann put it in bob's inbox");
  assert.deepEqual(g.authorsOf(`IN#${ROOM}`, msg, cid("outbox", "ann")), ["ann"], "and in her own outbox");
  assert.equal(g.isA(msg, `Message#${ROOM}`), true);
  assert.equal(parseAuthor(bob.outbox()[0].id), "bob.runner");
});
const parseAuthor = (id) => id.slice(id.indexOf("#") + 1);

test("standing together does not send it again", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  await walkTo(ann, bob.me().x, bob.me().y);
  await everyone(ann, bob); await everyone(ann, bob);
  const head = await global.head();
  await everyone(ann, bob); await everyone(ann, bob);
  assert.equal(await global.head(), head, "nothing more is pushed");
  assert.equal(bob.inbox().length, 1); assert.equal(ann.inbox().length, 1);
});

test("meeting again is a new hi each way", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  const b = bob.me(), away = b.x + 1 < WIDTH ? 1 : -1;
  await walkTo(ann, b.x, b.y); await everyone(ann, bob);
  await walkTo(ann, b.x + away, b.y); await everyone(ann, bob);    // ann steps away: no meeting
  assert.equal(bob.inbox().length, 1);
  await walkTo(ann, b.x, b.y); await everyone(ann, bob);           // and comes back
  for (const c of [ann, bob]) { assert.equal(c.inbox().length, 2); assert.equal(c.outbox().length, 2); }
});

test("someone walking through an empty cell sends nothing", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  const b = bob.me(), away = b.x + 1 < WIDTH ? 1 : -1;
  await walkTo(bob, b.x + away, b.y); await everyone(ann, bob);   // bob has left that cell
  await walkTo(ann, b.x, b.y); await everyone(ann, bob);          // ann steps where bob used to be
  assert.deepEqual(ann.outbox(), []); assert.deepEqual(bob.outbox(), []);
});

test("three on a cell: everyone has said hi to everyone", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob"), cat = await enter(global, "cat");
  await everyone(ann, bob, cat);
  const b = bob.me();
  await walkTo(ann, b.x, b.y); await everyone(ann, bob, cat);
  await walkTo(cat, b.x, b.y); await everyone(ann, bob, cat); await everyone(ann, bob, cat);
  assert.deepEqual(texts(cat.outbox()).sort(), ["cat>ann:hi", "cat>bob:hi"]);
  assert.deepEqual(texts(cat.inbox()).sort(), ["ann>cat:hi", "bob>cat:hi"]);
  assert.deepEqual(texts(bob.inbox()).sort(), ["ann>bob:hi", "cat>bob:hi"]);
  assert.deepEqual(texts(bob.outbox()).sort(), ["bob>ann:hi", "bob>cat:hi"]);
});

test("the hi says why it exists: the room's rule, fired by the sender", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  await walkTo(ann, bob.me().x, bob.me().y); await everyone(ann, bob);
  const firing = await global.firing(bob.inbox()[0].firing);
  assert.equal(ruleLabel(ann.graph, firing.rule), "HiWhenIArrive", "ann arrived second");
  assert.equal(firing.author, "ann");
  assert.equal((await global.firing(ann.inbox()[0].firing)).rule, ruleNamed(ann.graph, "HiWhenTheyArrive", ROOM), "bob was there first");
  const because = await global.premises(firing.id);
  assert.ok(because.some(t => t.author === "bob" && t.pred === `AT#${ROOM}`), "bob's step is a premise");
  assert.ok(because.some(t => t.author === "ann" && t.pred === `AT#${ROOM}`), "and so is ann's");
});

test("the one standing still says hi to a passer-by it only hears about later", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync(); await bob.sync();
  const a = ann.me(), away = a.x + 1 < WIDTH ? 1 : -1;
  await walkTo(bob, a.x + away, a.y);
  await bob.sync();
  // Bob steps onto ann's cell and off again. Ann's client sees none of it until after.
  bob.move(-away, 0); await bob.flush();
  bob.move(away, 0); await bob.flush();
  assert.deepEqual(texts(bob.outbox()), ["bob>ann:hi"]);
  assert.deepEqual(ann.outbox(), [], "ann has not looked yet");
  await everyone(ann, bob);
  assert.deepEqual(texts(ann.outbox()), ["ann>bob:hi"], "ann says hi once she hears, though bob has gone");
  assert.deepEqual(texts(bob.inbox()), ["ann>bob:hi"]);
});

test("a runner lapping past a standing player: a hi each way on every pass", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync(); await bob.sync();
  const a = ann.me(), away = a.x + 1 < WIDTH ? 1 : -1;
  await walkTo(bob, a.x + away, a.y); await bob.sync();
  for (let lap = 0; lap < 5; lap++) {                 // five passes, ann never syncing in between
    bob.move(-away, 0); await bob.flush();
    bob.move(away, 0); await bob.flush();
  }
  await everyone(ann, bob);
  for (const c of [ann, bob]) { assert.equal(c.outbox().length, 5); assert.equal(c.inbox().length, 5); }
});

test("a player who was not running at the time says hi when they come back", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await bob.sync();
  const a = ann.me(), away = a.x + 1 < WIDTH ? 1 : -1;
  // Ann's client is gone. Bob walks onto her cell, off, and far away.
  await walkTo(bob, a.x, a.y);
  await walkTo(bob, a.x + away, a.y);
  await bob.sync();
  assert.deepEqual(texts(bob.outbox()), ["bob>ann:hi"]);
  assert.deepEqual(bob.inbox(), []);

  const back = new RoomClient("ann", global);          // a new session, much later
  await back.sync(); back.spawn(); await back.flush(); await back.sync();
  assert.deepEqual(texts(back.outbox()), ["ann>bob:hi"], "the meeting is in the record, so her salt finds it");
  assert.deepEqual(texts(back.inbox()), ["bob>ann:hi"]);
  await bob.sync();
  assert.deepEqual(texts(bob.inbox()), ["ann>bob:hi"]);
});

test("stepping onto a cell someone has already left sends nothing, however late it is heard", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync(); await bob.sync();
  const b = bob.me(), away = b.x + 1 < WIDTH ? 1 : -1;
  await walkTo(ann, b.x - away >= 0 && b.x - away < WIDTH ? b.x - away : b.x, b.y === 0 ? 1 : b.y - 1);
  // Bob leaves his cell. Ann has not heard, and walks onto it.
  bob.move(away, 0); await bob.flush();
  const stale = ann.positions().get("bob");
  assert.deepEqual([stale.x, stale.y], [b.x, b.y], "ann still thinks bob is there");
  await walkTo(ann, b.x, b.y);
  await everyone(ann, bob);
  assert.deepEqual(ann.outbox(), [], "by the record he had left before she arrived");
  assert.deepEqual(bob.outbox(), []);
});

test("who says hi does not depend on when anyone syncs", async () => {
  // The same moves in the same global order, with clients looking at very
  // different times: in one, only whoever is moving syncs; in the other,
  // everyone syncs after every step. The meetings greeted must be identical.
  const play = async (eager) => {
    const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob"), cat = await enter(global, "cat");
    await everyone(ann, bob, cat);
    const look = async () => { if (eager) await everyone(ann, bob, cat); };
    const b = bob.me();
    await walkTo(ann, b.x, b.y, look);
    await walkTo(cat, b.x, b.y, look);
    const away = b.x + 1 < WIDTH ? 1 : -1;
    bob.move(away, 0); await bob.flush(); await look();
    bob.move(-away, 0); await bob.flush(); await look();
    ann.move(0, b.y + 1 < HEIGHT ? 1 : -1); await ann.flush(); await look();
    await everyone(ann, bob, cat); await everyone(ann, bob, cat);
    const cell = (step) => { const p = [...ann.graph.contextsFrom(step, `AT#${ROOM}`)][0]; return p.target; };
    return ann.graph.contextsNamed(`GREETS#${ROOM}`)
      .map(c => `${c.author} greets ${parseAuthor(c.target)} at ${cell(c.subject)}`).sort();
  };
  const lazy = await play(false), eager = await play(true);
  assert.ok(lazy.length >= 6, `${lazy.length} greetings`);
  assert.deepEqual(lazy, eager);
});

test("earlier versions of the room's rules are superseded, not removed", async () => {
  const global = memoryGlobal();
  // A room that published an older rule under the room's name.
  const old = buildStandardLibrary(ROOM);
  old.addConcept("Thing", ["Concept"], "rule");
  addImplication(old, "Greet", [["a:Thing", "IS", "Thing"]], [["a:Thing", "IS", "Thing"]]);
  await settleAndPush(old, global);
  await publishRoom(global);

  const ann = await enter(global, "ann");
  const g = ann.graph, v1 = g.contextsNamed("implies").map(c => g.relationshipOf(c)).find(id => ruleLabel(g, id) === "Greet" && isSuperseded(g, id));
  assert.ok(v1, "still in the graph");
  assert.ok(g.patterns.has(g.relationship(v1).subject), "with its pattern");
  assert.equal(isSuperseded(g, v1), true);
  assert.equal(isSuperseded(g, cid("HiWhenIArrive", ROOM)), false);
  assert.equal((await publishRoom(global)).pushed, 0, "publishing again changes nothing");
});

test("a returning player keeps their boxes", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  await ann.sync();
  await walkTo(ann, bob.me().x, bob.me().y); await everyone(ann, bob);
  const back = new RoomClient("bob", global);
  await back.sync(); back.spawn(); await back.flush();
  assert.deepEqual(texts(back.inbox()), ["ann>bob:hi"]);
  assert.deepEqual(texts(back.outbox()), ["bob>ann:hi"]);
});

test("the rule stays quick with a long history", async () => {
  const global = await room(), ann = await enter(global, "ann"), bob = await enter(global, "bob");
  const dir = () => (ann.me().x + 1 < WIDTH ? 1 : -1);
  for (let i = 0; i < 1500; i++) ann.move(i % 2 ? -dir() : dir(), 0);   // 1500 steps back and forth
  await ann.flush(); await bob.sync();
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) { bob.move(0, bob.me().y + 1 < HEIGHT ? 1 : -1); await bob.flush(); }
  const per = (performance.now() - t0) / 5;
  assert.ok(per < 150, `${per.toFixed(1)} ms a move with ${ann.graph.contexts.length} triples in the graph`);
});

test("a chunk from before the global graph was reset is refused", async () => {
  const old = await room(), ann = await enter(old, "ann");
  for (let i = 0; i < 3; i++) { ann.move(ann.me().x + 1 < WIDTH ? 1 : -1, 0); await ann.flush(); }
  const T = ann.graph.asOf;
  // The same chunk, pointed at a graph that has started again from nothing.
  const reset = memoryGlobal();
  const stale = new RoomClient("ann", reset, { graph: ann.graph });
  await assert.rejects(stale.sync(), new RegExp(`at T ${T} but the global graph is only at 0`));
  // A chunk that is merely behind is fine.
  const bob = new RoomClient("bob", old);
  await bob.sync();
  assert.equal(bob.graph.asOf, await old.head());
});
