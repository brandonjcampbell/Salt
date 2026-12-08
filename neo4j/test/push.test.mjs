import { test } from "node:test";
import assert from "node:assert/strict";
import { toRows, tripleId, push, firingRows } from "../server/push.mjs";
import { firingId } from "../engine/sync.mjs";

const T = { pred: "UPDATES#lib", subject: "p2#lib", target: "p1#lib" };

test("triple id depends on the author", () => {
  assert.notEqual(tripleId("ann", T.pred, T.subject, T.target), tripleId("bob", T.pred, T.subject, T.target));
  assert.equal(toRows("ann", [T])[0].id, tripleId("ann", T.pred, T.subject, T.target));
});

test("rows split ids into name and author, and drop duplicates in a batch", () => {
  const rows = toRows("ann", [T, T]);
  assert.equal(rows.length, 1);
  assert.deepEqual(
    { s: rows[0].s, sAuthor: rows[0].sAuthor, pred: rows[0].pred, predAuthor: rows[0].predAuthor },
    { s: "p2", sAuthor: "lib", pred: "UPDATES", predAuthor: "lib" });
});

test("an author with an @ survives the split", () => {
  const rows = toRows("ann@example.com", [{ ...T, subject: "p2#bob@example.com" }]);
  assert.equal(rows[0].sAuthor, "bob@example.com");
});

test("push retries a seq collision and then succeeds", async () => {
  let calls = 0;
  const db = { async run(text) {
    if (/^CREATE (CONSTRAINT|INDEX)/.test(text)) return [];
    if (++calls < 3) { const e = new Error("seq taken"); e.code = "Neo.ClientError.Schema.ConstraintValidationFailed"; throw e; }
    return [{ head: 7 }];
  } };
  const r = await push(db, "ann", [T]);
  assert.deepEqual(r, { head: 7, attempts: 3 });
});

test("push does not swallow other errors", async () => {
  const db = { async run() { const e = new Error("bad"); e.code = "Neo.ClientError.Statement.SyntaxError"; throw e; } };
  await assert.rejects(push(db, "ann", [T]), /bad/);
});

test("push stamps the server's author, not one from the payload", async () => {
  let params;
  const db = { async run(_, p) { params = p; return [{ head: 1 }]; } };
  await push(db, "ann", [{ ...T, author: "mallory" }]);
  assert.equal(params.author, "ann");
  assert.equal("author" in params.triples[0], false);
});

const F = { rule: "MarkMoved#lib", author: "ann", asOf: 4,
            premises: ["ann|UPDATES#lib|p2#lib|p1#lib"], bindings: { a: "p2#lib", b: "p1#lib" } };

test("the server derives the same firing id as the client", async () => {
  const id = await firingId(F);
  const rows = firingRows("ann", [{ ...F, id }]);
  assert.equal(rows[0].id, id);
  assert.deepEqual({ rule: rows[0].rule, ruleAuthor: rows[0].ruleAuthor, asOf: rows[0].asOf },
                   { rule: "MarkMoved", ruleAuthor: "lib", asOf: 4 });
  assert.equal(rows[0].premises[0], tripleId("ann", "UPDATES#lib", "p2#lib", "p1#lib"),
    "a premise is stored as the id of the triple it names");
});

test("a firing id does not depend on the order bindings were made", async () => {
  assert.equal(await firingId(F), await firingId({ ...F, bindings: { b: "p1#lib", a: "p2#lib" } }));
});

test("a firing id changes with its T, its premises and its author", async () => {
  const id = await firingId(F);
  assert.notEqual(id, await firingId({ ...F, asOf: 5 }));
  assert.notEqual(id, await firingId({ ...F, premises: [] }));
  assert.notEqual(id, await firingId({ ...F, author: "bob" }));
});

test("a firing that claims another author's id is refused", async () => {
  const id = await firingId(F);
  assert.throws(() => firingRows("mallory", [{ ...F, id }]), /does not match/);
});

import { RECORD_PREFIX } from "../server/push.mjs";
test("no predicate may be mistaken for one of the record's own edges", () => {
  assert.equal(RECORD_PREFIX, "SALT_");
  assert.throws(() => toRows("ann", [{ pred: "SALT_S#lib", subject: "a#ann", target: "b#ann" }]), /no predicate may begin with SALT_/);
});

test("each row is told the name of the relationship it is, the same name the engine gives it", async () => {
  const { buildStandardLibrary, cid } = await import("../engine/neosalt.mjs");
  const g = buildStandardLibrary("ann");
  g.addConcept("FEELS", ["Link"], "rule", "lib"); g.addConcept("a", [], "content", "ann"); g.addConcept("b", [], "content", "ann");
  const c = g.addContext("FEELS", "a", "b", "content"), n = g.addContext("FEELS", "a", 3, "content");
  const rows = toRows("ann", [c, n].map(x => ({ pred: x.name, subject: x.subject, target: x.target })));
  assert.equal(cid(rows[0].rel, "ann"), g.relationshipOf(c));
  assert.equal(cid(rows[1].rel, "ann"), g.relationshipOf(n));
  assert.match(rows[0].rel, /^Rel_[0-9a-f]{24}$/);
});
