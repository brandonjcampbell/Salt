// The room: a grid, and one avatar per player.
//
// All state is triples in the global graph. A move is a new Step by the
// player, AT a Cell, UPDATES their previous Step. Nothing is overwritten:
// where a player is now is their latest Step. The room itself (the cells, the
// vocabulary and the rules) is authored by the room and pulled like
// everything else.
//
// Each player is a node they author, with an Inbox and an Outbox. The room's
// rules have each player say "hi" to everyone they were on a cell with. The
// game code decides nothing about that: the rules run in each client's salt,
// over the record.
//
// No DOM in here, so it runs in a browser and in tests.

import { buildStandardLibrary, addImplication, isSuperseded, cid, parseCid } from "../engine/neosalt.mjs";
import { settleAndPush, pullInto, unpushed } from "../engine/sync.mjs";

export const ROOM = "room";
export const WIDTH = 12, HEIGHT = 8;
const STEP = cid("Step", ROOM), CELL = cid("Cell", ROOM);
const AT = cid("AT", ROOM), UPDATES = cid("UPDATES", ROOM);
const PLAYER = cid("Player", ROOM), INBOX = cid("Inbox", ROOM), OUTBOX = cid("Outbox", ROOM);
const IN = cid("IN", ROOM), SAYS = cid("SAYS", ROOM);
const cellId = (x, y) => cid(`Cell_${x}_${y}`, ROOM);
// Coordinates are read from the cell's name. Numbers cannot be pushed as
// triple slots yet; when they can, a cell should carry its x and y as triples.
function cellXY(id) {
  const m = /^Cell_(\d+)_(\d+)$/.exec(parseCid(id).name);
  return m ? { x: +m[1], y: +m[2] } : null;
}

// The room publishes itself. Safe to run every time the server starts.
export async function publishRoom(global) {
  const g = buildStandardLibrary(ROOM);
  await pullInto(g, global);
  g.addConcept("Cell", ["Concept"], "rule");
  g.addConcept("Step", ["Concept"], "rule");
  g.addConcept("AT", ["Link"], "rule");
  g.addConcept("UPDATES", ["Link"], "rule");
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) g.addConcept(`Cell_${x}_${y}`, ["Cell"], "content");

  // Players, their boxes, and messages.
  for (const k of ["Player", "Inbox", "Outbox", "Message", "Text"]) g.addConcept(k, ["Concept"], "rule");
  for (const k of ["IN", "SAYS", "GREETS"]) g.addConcept(k, ["Link"], "rule");
  g.addConcept("Hi", ["Text"], "content");

  // Saying hi. Two players met if their steps onto the same cell overlapped
  // in the global order: the second one arrived before the first one left.
  // Each player says hi to everyone they met.
  //
  // These rules read the record, not the moment. They ask only about triples
  // whose seq is at or below the two steps involved, and a client that holds
  // both steps numbered holds all of those. So it does not matter when a
  // client looks, how often it syncs, or whether it was even running at the
  // time: the first time its salt sees the two steps, it derives the same hi.
  //
  // "?me" is the client firing the rule, so I author my message and the
  // triples that file it in my outbox and their inbox. (s GREETS t) marks the
  // meeting as greeted by me. There is no OR in a pattern, so the two orders
  // of arrival are two rules.
  const SEND = [
    ["MINT", "m:Message"],
    ["m:Message", "FROM", "p:Player"],
    ["m:Message", "TO", "q:Player"],
    ["m:Message", "IN", "o:Outbox"],
    ["m:Message", "IN", "i:Inbox"],
    ["m:Message", "SAYS", "Hi"],
    ["s:Step", "GREETS", "t:Step"]];
  const US = [
    ["p:Player", "IS", "Player", { by: "?me" }],
    ["o:Outbox", "OF", "p:Player"],
    ["s:Step", "AT", "c:Cell", { by: "?me", seq: "mine" }],
    ["t:Step", "AT", "c:Cell", { by: "?them", seq: "theirs" }],
    ["q:Player", "IS", "Player", { by: "?them" }],
    ["i:Inbox", "OF", "q:Player"],
    ["NEQ", "?me", "?them"],
    ["NOT", "s:Step", "GREETS", "t:Step"]];
  const current = [
    // I was there first, and had not left when they arrived.
    addImplication(g, "HiWhenTheyArrive",
      [...US, ["LT", "mine", "theirs"], ["NOT", "n:Step", "UPDATES", "s:Step", { before: "theirs" }]], SEND),
    // They were there first, and had not left when I arrived.
    addImplication(g, "HiWhenIArrive",
      [...US, ["LT", "theirs", "mine"], ["NOT", "k:Step", "UPDATES", "t:Step", { before: "mine" }]], SEND),
  ].map(c => c.id);

  // Earlier versions of the room's rules may still be in the graph. They are
  // not removed: the room supersedes them, and clients stop running them.
  // (a rule is its implies statement, so that is what is superseded)
  for (const c of g.contextsNamed("implies")) {
    const old = g.relationshipOf(c);
    if (c.author !== ROOM || !g.patterns.has(c.subject) || !g.patterns.has(c.target) || current.includes(old) || isSuperseded(g, old)) continue;
    g.addContext("supersedes", current[0], old, "rule");
  }
  return settleAndPush(g, global);
}

export class RoomClient {
  // `graph` is a chunk to carry on from (see engine/relate-store.mjs); without
  // one the client starts empty and holds its chunk in memory only.
  // `onChange` is called whenever the chunk has changed, for saving it.
  constructor(author, global, { graph = null, onChange = null } = {}) {
    this.author = author;
    this.global = global;
    this.graph = graph || buildStandardLibrary(author);
    this.graph.runs.add(ROOM);
    this.onChange = onChange;
    this.changedAt = this.graph._log.length;
    this.session = Date.now().toString(36);
    this.count = 0;
    this.queue = Promise.resolve();   // pushes and pulls run one at a time
    this.lastPush = null;
    this.settledAt = -1;              // graph size when rules last ran
  }

  // Everything that touches the global graph goes through here, in order.
  _serial(fn) {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }
  // Pull what is new. If anything arrived, the room's rules may have
  // something to say about it, so settle and push what they derive.
  sync() {
    return this._serial(async () => {
      // A chunk that is ahead of the global graph was cloned from a graph that
      // has since been wiped: the clock went backward. Nothing it holds can be
      // trusted against the new one, and it would never see another triple.
      if (!this.checked) {
        const head = await this.global.head();
        if (head < this.graph.asOf) {
          throw new Error(`this chunk is at T ${this.graph.asOf} but the global graph is only at ${head}. ` +
                          "The global graph was reset. Discard this chunk and start again.");
        }
        this.checked = true;
      }
      // Whatever happens, tell the owner if the chunk changed: a move made
      // while the server is unreachable must still be saved.
      try {
        const added = await pullInto(this.graph, this.global);
        await this._settle();
        return added;
      } finally { this._changed(); }
    });
  }
  flush() {
    return this._serial(async () => {
      try { return await this._settle(); }
      finally { this._changed(); }
    });
  }
  _changed() {
    if (!this.onChange || this.graph._log.length === this.changedAt) return;
    this.changedAt = this.graph._log.length;
    this.onChange();
  }
  // Rules only need to run when the graph has changed since they last did.
  async _settle() {
    const g = this.graph;
    if (g.contexts.length === this.settledAt && unpushed(g).length === 0) return null;
    const t0 = Date.now();
    let r = await settleAndPush(g, this.global);
    // A rule may need what was just pushed to have its seq. Give the rules a
    // second look now that it has come back numbered.
    if (r.pushed > 0) {
      const again = await settleAndPush(g, this.global);
      r = { ...again, pushed: r.pushed + again.pushed };
    }
    this.settledAt = g.contexts.length;
    if (r.pushed > 0) this.lastPush = { ms: Date.now() - t0, triples: r.pushed, T: g.asOf };
    return r.pushed > 0 ? this.lastPush : null;
  }

  // A player is a node the player authors, with an inbox and an outbox.
  // Adding them again changes nothing, so this is safe on every join.
  ensurePlayer() {
    const g = this.graph;
    g.addConcept("self", [PLAYER], "content");
    g.addConcept("inbox", [INBOX], "content");
    g.addConcept("outbox", [OUTBOX], "content");
    g.addContext("OF", "inbox", "self", "content");
    g.addContext("OF", "outbox", "self", "content");
  }
  // The messages in one of my boxes, newest first.
  _box(name) {
    const g = this.graph, box = cid(name, this.author);
    return (g._byTarget.get(box) || []).filter(c => c.name === IN).map(c => {
      const m = c.subject;
      const one = (pred) => { const x = g.contextsFrom(m, pred)[0]; return x ? x.target : null; };
      const from = one("FROM"), to = one("TO"), says = one(SAYS);
      return {
        id: m, seq: c.seq, at: c.at, firing: c.firing,
        from: from ? parseCid(from).author : null,
        to: to ? parseCid(to).author : null,
        text: says ? parseCid(says).name.toLowerCase() : "",
      };
    }).sort((a, b) => (b.seq ?? Infinity) - (a.seq ?? Infinity));
  }
  inbox() { return this._box("inbox"); }
  outbox() { return this._box("outbox"); }

  // Where everyone is: each author's latest Step. A step of mine that has
  // not been numbered yet is newer than anything that has.
  positions() {
    const latest = new Map();
    this.graph.contextsNamed(AT).forEach((c, i) => {
      const xy = cellXY(c.target);
      if (!xy) return;
      const rank = c.seq ?? 1e15 + i;
      const cur = latest.get(c.author);
      if (!cur || rank > cur.rank) latest.set(c.author, { ...xy, rank, seq: c.seq, at: c.at, step: c.subject });
    });
    return latest;
  }
  me() { return this.positions().get(this.author) || null; }

  _step(x, y) {
    const prev = this.me();
    const name = `s_${this.session}_${++this.count}`;
    this.graph.addConcept(name, [STEP], "content");
    this.graph.addContext(AT, name, cellId(x, y));
    if (prev) this.graph.addContext(UPDATES, name, prev.step);
    return { x, y };
  }

  // Enter the room: make sure this player has their node and boxes, and put
  // them on a cell if they have never been in the room.
  spawn() {
    this.ensurePlayer();
    if (this.me()) return this.me();
    let h = 0;
    for (const ch of this.author) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const taken = new Set([...this.positions().values()].map(p => `${p.x},${p.y}`));
    for (let i = 0; i < WIDTH * HEIGHT; i++) {
      const n = (h + i * 7) % (WIDTH * HEIGHT), x = n % WIDTH, y = Math.floor(n / WIDTH);
      if (!taken.has(`${x},${y}`)) return this._step(x, y);
    }
    return this._step(0, 0);
  }

  // Move one cell. The step is in the local graph at once, so the caller can
  // draw it immediately; flush() sends it. Returns null at a wall.
  move(dx, dy) {
    const p = this.me();
    if (!p) return null;
    const x = p.x + dx, y = p.y + dy;
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return null;
    return this._step(x, y);
  }
}

// The world this client was in has been wiped and started again. Everything
// it holds is from a graph that no longer exists.
export class WorldReset extends Error {
  constructor(epoch) {
    super("The world was reset. What this player had is gone; rejoin to start again.");
    this.name = "WorldReset"; this.reset = true; this.epoch = epoch;
  }
}

// A global that talks to the game server, which talks to Aura.
//
// It remembers which life of the graph (which epoch) it is talking to and
// says so on every call. If the server has started a new one, the call fails
// with WorldReset: a client must not pull into, or push from, a chunk that
// came from the old graph. `epoch` is the one a stored chunk came from.
export function httpGlobal(base = "", { epoch = null } = {}) {
  let known = epoch;
  const call = async (path, init = {}) => {
    const headers = { ...(init.headers || {}) };
    if (known) headers["X-Neosalt-Epoch"] = known;
    const res = await fetch(`${base}${path}`, { ...init, headers });
    const body = await res.json();
    if (res.status === 409 && body.reset) throw new WorldReset(body.epoch);
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    if (!known) known = res.headers.get("X-Neosalt-Epoch") || null;
    return body;
  };
  return {
    push: (author, triples, firings = [], patterns = []) =>
      call("/api/push", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author, triples, firings, patterns }),
      }),
    pull: (cursor = 0) => call(`/api/pull?cursor=${cursor}`),
    head: () => call("/api/head").then(r => r.head),
    where: () => call("/api/head").then(r => r.where),
    epoch: () => known,
  };
}
