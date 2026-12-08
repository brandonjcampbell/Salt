// Patterns the global graph runs over what clients have pushed.
//
// The global is a client like any other: it pulls, fires to a fixpoint, and
// pushes. Its rules look across authors, and what it derives is authored by
// it. Which of these rules a world loads is that world's policy.
//
// Add these after the global has pulled the world's vocabulary: a pattern's
// names are resolved when it is added.

import { addImplication } from "./neosalt.mjs";
import { pullInto, settleAndPush } from "./sync.mjs";

// A chain is a type of thing (`node`) linked to its predecessor by a
// predicate (`link`): a Position that UPDATES a Position. Two successors of
// one predecessor are a fork.
//
// DetectFork    one Fork per contested head
// BranchOfFork  every successor of that head is a branch of the Fork
export function addForkDetection(g, { node, link }) {
  const N = (v) => `${v}:${node}`;
  g.addConcept("Fork", ["Concept"], "rule");
  g.addConcept("FORKS", ["Link"], "rule");
  addImplication(g, "DetectFork",
    [[N("a"), link, N("h")], [N("b"), link, N("h")], [N("a"), "isn't", N("b")], ["NOT", "f:Fork", "FORKS", N("h")]],
    [["MINT", "f:Fork"], ["f:Fork", "FORKS", N("h")]]);
  addImplication(g, "BranchOfFork",
    [["f:Fork", "FORKS", N("h")], [N("a"), link, N("h")]],
    [["f:Fork", "HAS", N("a")]]);
}

// A resolution policy: the branch that reached the global graph first stands,
// and every later one is Superseded. It only ever marks losers. "Current" is
// then a query: a successor that is not Superseded. Deriving the winner by
// negation would be wrong the moment an earlier branch turned up.
export function addEarlierWins(g, { node, link }) {
  const N = (v) => `${v}:${node}`;
  g.addConcept("Superseded", ["Concept"], "rule");
  addImplication(g, "EarlierWins",
    [["f:Fork", "FORKS", N("h")],
     [N("a"), link, N("h"), { seq: "sa" }],
     [N("b"), link, N("h"), { seq: "sb" }],
     ["LT", "sa", "sb"]],
    [[N("b"), "IS", "Superseded"]]);
}

// One turn of the global: catch up, settle, push. Repeats while its own
// output gives its rules more to do.
export async function runGlobal(g, global, { maxTurns = 5 } = {}) {
  let pushed = 0, fires = 0, turns = 0, settled = true;
  for (; turns < maxTurns; turns++) {
    await pullInto(g, global);
    const r = await settleAndPush(g, global);
    settled = r.settled; fires += r.fires; pushed += r.pushed;
    if (!r.settled || r.pushed === 0) break;
  }
  return { pushed, fires, turns: turns + 1, settled };
}
