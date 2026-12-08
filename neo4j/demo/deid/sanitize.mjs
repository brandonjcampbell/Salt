// From settled violations to a sanitized text, and a recommendation. Deterministic: every change is one violation's
// span replaced according to its clause. Nothing is changed that no rule fired on. The LLM may be asked afterwards
// to smooth the prose (`smooth`), and is shown only the sanitized text — it never sees what was removed.
import { CLAUSES } from "./deid.physics.mjs";

// what to put in place of a span, by the clause that was violated
export function replacement(v, obs) {
  const c = v.name, t = obs?.type;
  if (c === "Clause_A" || c === "Clause_A_Derivative") return t === "Initials" ? "[initials removed]" : "[name removed]";
  if (c === "Clause_B") return "[location removed]";
  if (c === "Clause_B_Zip" || c === "Clause_B_ZipUnknown") return "000";
  if (c === "Clause_C") return "[date removed]";
  if (c === "Clause_C_Age") return t === "BirthYear" ? "[birth year removed]" : "90+";
  if (c === "Clause_R" || c === "Clause_R_Code") return t === "Code" ? "[code removed]" : "[identifying detail removed]";
  if (c === "Clause_ii") return null;    // actual knowledge is about the whole, not a span
  const by = { Clause_D: "[phone removed]", Clause_E: "[fax removed]", Clause_F: "[email removed]", Clause_G: "[SSN removed]", Clause_G_Derivative: "[SSN removed]", Clause_H: "[MRN removed]", Clause_H_Derivative: "[MRN removed]",
    Clause_I: "[beneficiary number removed]", Clause_J: "[account number removed]", Clause_K: "[license number removed]", Clause_L: "[vehicle identifier removed]", Clause_M: "[device identifier removed]",
    Clause_N: "[URL removed]", Clause_O: "[IP address removed]", Clause_P: "[biometric removed]", Clause_Q: "[photograph removed]" };
  return by[c] ?? "[removed]";
}

// Replace every violated span, longest first so a name inside an email does not get cut out from under it.
export function sanitize(text, violations, observations) {
  const byObs = new Map((observations || []).map(o => [o.id, o]));
  const edits = violations.map(v => ({ span: v.span, to: replacement(v, byObs.get(v.observation)), clause: v.clause })).filter(e => e.to !== null && e.span);
  edits.sort((a, b) => b.span.length - a.span.length);
  const changes = []; let out = text;
  for (const e of edits) { let i = out.indexOf(e.span); if (i < 0) { const re = new RegExp(e.span.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); const m = out.match(re); if (!m) continue; i = m.index; }
    while (i >= 0) { out = out.slice(0, i) + e.to + out.slice(i + e.span.length); changes.push({ from: e.span, to: e.to, clause: e.clause }); i = out.indexOf(e.span, i + e.to.length); } }
  return { text: out, changes };
}

// The recommendation, from what settled: the clauses, their count, and whether a human's actual-knowledge statement is in play.
export function recommend(violations, observations) {
  const n = violations.length, clauses = [...new Set(violations.map(v => v.clause))].sort();
  const knowledge = violations.some(v => v.name === "Clause_ii");
  const allowed = (observations || []).filter(o => !violations.some(v => v.observation === o.id));
  if (!n) return { verdict: "releasable", title: "No Safe Harbor identifier found", text: `The reader observed ${allowed.length} thing(s) and none completed a pattern. Under 164.514(b)(2)(i) the text may be treated as de-identified, provided no one has actual knowledge that it could identify the individual (b)(2)(ii).`, clauses };
  if (knowledge) return { verdict: "withhold", title: "Not de-identified: actual knowledge asserted", text: `Someone has stated actual knowledge that this content could identify the individual (164.514(b)(2)(ii)). Removing identifiers does not cure that; the statement has to be withdrawn or the content changed in substance.`, clauses };
  return { verdict: "sanitize", title: `Not de-identified as written: ${n} identifier${n > 1 ? "s" : ""} under ${clauses.length} clause${clauses.length > 1 ? "s" : ""}`, text: `Safe Harbor fails on ${clauses.map(c => c.replace("164.514(b)(2)(i)", "")).join(", ")}. The sanitized version below replaces exactly those spans and nothing else; after it, the text meets (b)(2)(i), and (b)(2)(ii) still needs a human to say no one knows better.`, clauses };
}

export const SMOOTH = `You are given a de-identified text in which identifiers have been replaced by bracketed placeholders like [name removed] or 000. Rewrite it so it reads naturally — a placeholder may become a generic phrase ("the patient", "her daughter", "a local area") — but you must not add, guess or restore any name, place, date, age, number, code or other identifier, and you must keep every other fact and the tone. Return only the rewritten text.`;
