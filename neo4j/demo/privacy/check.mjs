// Settles one worked case against the Privacy Rule bundle, through the real engine.
import { fireToQuiescence, parseCid } from "../../engine/neosalt.mjs";
import { loadBundle } from "../../engine/bundle.mjs";
import { AUTHOR } from "./salt.mjs";

export const CASE = "case";
const bare = (id) => (typeof id === "string" ? parseCid(id).name : id);

export function loaded(b) { return loadBundle(b, AUTHOR).g; }

// returns { ok, missing, unwanted, settled }
export function runCase(b, c, { graph } = {}) {
  const g = graph || loaded(b);
  const known = (n) => typeof n !== "string" || g.resolve(n) !== null;
  for (const [s, p, t] of c.says) {
    if (p === "IS") { g.addConcept(s, [t], "content", CASE); continue; }
    if (!known(s)) g.addConcept(s, [], "content", CASE);
    if (typeof t === "string" && !known(t)) g.addConcept(t, [], "content", CASE);
    g.addContext(p, s, t, "content", CASE);
  }
  const r = fireToQuiescence(g, { maxPasses: 40 });
  const has = ([s, p, t]) => g.holds(p, s, t);
  const missing = (c.expect || []).filter(x => !has(x)), unwanted = (c.not || []).filter(has);
  return { ok: !missing.length && !unwanted.length && r.settled, missing, unwanted, settled: r.settled, graph: g,
    derived: () => g.contexts.filter(x => x.author !== CASE && x.layer !== "rule" && x.firing).map(x => [bare(x.subject), bare(x.name), bare(x.target)]) };
}
