// The HIPAA Privacy Rule (45 CFR Part 164, Subpart E) as salt.
//
// A builder for the model. Every rule is one implication, names the paragraphs of the regulation it embodies
// (`cites`), says what it does in a sentence (`plain`), and carries at least one worked case that the test suite
// settles through the real engine. The rules are the regulation's author's: "hhs".
//
// THE VOCABULARY. Most of Subpart E answers one question: may this use or disclosure of protected health information
// happen, and on what conditions? An ACT is a Use or a Disclosure, said as statements:
//
//   a BY e          who uses or discloses (a CoveredEntity: HealthPlan, HealthCareProvider ...; a BusinessAssociate)
//   a TO r          to whom (an Individual, a HealthCareProvider, a PublicHealthAuthority, a LawEnforcementOfficial ...)
//   a ABOUT i       whose information
//   a OF k          what kind (PHI, PsychotherapyNotes, GeneticInformation, a LimitedDataSet, DirectoryInformation ...)
//   a FOR p         for what purpose (Treatment, Payment, HealthCareOperations, Marketing, Research, PublicHealth ...)
//   a PURSUANT_TO d on what document (an Authorization, an Attestation, a CourtOrder, a Subpoena, a DataUseAgreement)
//   a WITH c        on what circumstance (RequiredByLaw, IndividualAgreed, IndividualObjected, Emergency, Remuneration ...)
//
// and the rules conclude, citing the provision:
//
//   a PERMITTED_UNDER s      the act is permitted under provision s (a Provision concept named S164_506_c_2, whose CFR
//   a REQUIRED_UNDER s       path is said of it as text)
//   a PROHIBITED_UNDER s
//   a NEEDS q                the act needs something before it may happen (an Authorization, an Attestation, an
//                            OpportunityToAgreeOrObject, SatisfactoryAssurances ...)
//   a SUBJECT_TO q / a EXEMPT_FROM q    the minimum necessary standard applies, or does not
//
// The individual's rights (164.520 to 164.528) are REQUESTS (an AccessRequest, an AmendmentRequest ...) with the days
// that have passed, and the rules say what is owed and when it is late. The administrative requirements (164.530) are
// DUTIES: every covered entity OWES them, and MEETS one when the statement that shows it is made. Positive throughout:
// a duty owed and not met is visible as "owes and does not meet", never as a NOT that a later statement could not undo.
//
// Nothing here decides whether, all told, an act may happen. That is "permitted, and not prohibited, and nothing it
// needs is missing", and it is read from the record, not written into it: a rule that concluded it would have to know
// that nothing else fired, which a pattern cannot see until everything has settled.

export const AUTHOR = "hhs";

// S164_506_c_2 <-> 164.506(c)(2)
export const provName = (cfr) => "S" + cfr.replace(/^§\s*/, "").replace(/[^0-9A-Za-z]+/g, "_").replace(/_+$/, "");

export function model() {
  const concepts = new Map(), contexts = new Map(), seedConcepts = new Map(), seedTriples = [];
  const patterns = [], implications = [], cases = [], definitions = [];
  const kind = (name, ...supers) => { concepts.set(name, true); if (supers.length) seedConcepts.set(name, [...new Set([...(seedConcepts.get(name) || []), ...supers])]); return name; };
  const thing = (name, ...types) => { seedConcepts.set(name, [...new Set([...(seedConcepts.get(name) || []), ...types])]); return name; };
  const link = (name, subject_type, target_type) => { contexts.set(name, { name, subject_type, target_type }); return name; };
  const fact = (s, p, t) => { seedTriples.push([s, p, t]); };
  const provs = new Set();
  const P = (cfr) => { const n = provName(cfr); if (!provs.has(n)) { provs.add(n); thing(n, "Provision"); fact(n, "CFR", cfr); } return n; };
  const defines = (cfr, ...names) => { for (const n of names) definitions.push({ cfr, concept: n }); };
  const names = new Set();
  // rule({ name, cites, plain, of, gen }): `gen` may name provisions with P(); `of` is the pattern
  const rule = ({ name, cites, plain, of, gen }) => {
    if (names.has(name)) throw new Error(`two rules named ${name}`);
    if (!cites?.length) throw new Error(`${name} cites nothing`);
    names.add(name);
    for (const c of cites) P(c);
    patterns.push({ name: name + "_Of", body: of }, { name: name + "_Gen", body: gen });
    implications.push({ name, of: name + "_Of", generates: name + "_Gen", plain, cites }); byName.set(name, { of, gen });
    return name;
  };
  // ex(rule, { says, expect, not }): statements of a worked case, what must follow, and what must not
  const ex = (ruleName, c) => { cases.push({ rule: ruleName, ...c }); };
  // auto(rule): the case the pattern itself describes. Each typed variable becomes a thing of that type, each clause
  // is said, and the rule's conclusions must follow. Then, for each NOT in the pattern (each exception the
  // regulation makes), the same case with the exception said: the conclusions must not follow.
  const byName = new Map();
  const auto = (ruleName, { extra = [], gen = null } = {}) => {
    const r = byName.get(ruleName); if (!r) throw new Error(`auto: no rule ${ruleName}`);
    const inst = (t) => { if (typeof t !== "string") return [t, null]; const m = /^([a-z][A-Za-z0-9]*):([A-Za-z_][A-Za-z0-9_]*)$/.exec(t); return m ? [`${m[1]}_${m[2].toLowerCase()}`, [`${m[1]}_${m[2].toLowerCase()}`, "IS", m[2]]] : [t, null]; };
    const says = [], seen = new Set(), nots = [];
    const term = (t) => { const [n, decl] = inst(t); if (decl && !seen.has(n)) { seen.add(n); says.push(decl); } return n; };
    for (const c of r.of) {
      if (c[0] === "NOT") { nots.push(c.slice(1)); continue; }
      if (c[0] === "LT") throw new Error(`auto: ${ruleName} compares numbers; write its case by hand`);
      const [s, p, t] = c; const S = term(s), T = term(t);
      if (!says.some(x => x[0] === S && x[1] === p && x[2] === T)) says.push([S, p, T]);
    }
    const expect = (gen || r.gen).map(([s, p, t]) => [term(s), p, term(t)]).filter(([s, p, t]) => !(p === "IS"));
    const base = [...says.filter(x => x[1] === "IS"), ...says.filter(x => x[1] !== "IS"), ...extra];
    cases.push({ rule: ruleName, title: "as the pattern describes it", says: base, expect, auto: true });
    for (const [s, p, t] of nots) { const k = says.length, S = term(s), T = term(t), decls = says.slice(k);
      cases.push({ rule: ruleName, title: `except: ${S} ${p} ${T}`, says: [...decls, ...base, [S, p, T]], not: expect, auto: true }); }
  };
  return { kind, thing, link, fact, P, rule, ex, auto, defines,
    bundle: (meta) => ({
      ...meta,
      concepts: [...concepts.keys()].map(name => ({ name })),
      contexts: [...contexts.values()],
      patterns, implications,
      seed: { concepts: [...seedConcepts].map(([name, types]) => ({ name, types })), triples: seedTriples },
      definitions,
    }),
    cases, implications };
}
