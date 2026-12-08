// HIPAA Safe Harbor (45 CFR 164.514(b)(2)) as salt physics.
//
// The LLM is a reader. It says only what it sees in a piece of content: "this span is a telephone number",
// "this span is a ZIP prefix, 036", "this span names someone, Okafor", "this span is an age, 93". It never says
// "violation", "PHI" or "de-identified". Those words belong to the physics, and the physics decides from facts
// other authors own: the census says what a ZIP prefix's population is, the roster says who holds which role,
// the registry says which codes were assigned under 164.514(c).
//
// Every rule is one implication. A violation is minted when statements complete its pattern, and not otherwise.
// A reader that over-observes (flags the attending physician's name) completes no pattern, because the roster
// says Okafor HOLDS Provider and no implication asks for that. Nothing is forbidden; the wrong things just
// never fire.
//
// Authors:  reader   the LLM (or a person) observing content
//           census   ZIP3 populations                  (164.514(b)(2)(i)(B)(1)-(2))
//           roster   persons and their roles           (guidance 3.8)
//           registry re-identification codes            (164.514(c))
//           ocr      the clauses themselves, as named concepts the audit can walk to
//           anyone   an actual-knowledge assertion     (164.514(b)(2)(ii)) — a human judgment, recorded as such

export const AUTHOR = "ocr";

// Identifier types the reader may observe. Each flat one maps to the clause it violates when seen in content.
// (B) and (C) are split: a street/city/county observation is flat; a ZIP prefix depends on the census; a date
// element is flat; an age depends on its value.
export const FLAT = [
  ["Name_Unresolved", null],               // handled by its own patterns below (needs the roster)
  ["GeoSubdivision", "Clause_B"],          // street address, city, county, precinct — always
  ["DateElement",    "Clause_C"],          // month, day, admission/discharge/death date, any sub-year element
  ["Phone",          "Clause_D"], ["Fax", "Clause_E"], ["Email", "Clause_F"], ["SSN", "Clause_G"],
  ["MRN",            "Clause_H"], ["BeneficiaryNumber", "Clause_I"], ["AccountNumber", "Clause_J"],
  ["LicenseNumber",  "Clause_K"], ["VehicleId", "Clause_L"], ["DeviceId", "Clause_M"], ["URL", "Clause_N"],
  ["IPAddress",      "Clause_O"], ["Biometric", "Clause_P"], ["FullFacePhoto", "Clause_Q"],
  // derivatives: guidance 3.2 says parts of identifiers fail Safe Harbor
  ["PartialSSN", "Clause_G_Derivative"], ["PartialMRN", "Clause_H_Derivative"],   // Initials are handled with Names: the roster decides
  ["UniqueCharacteristic", "Clause_R"],      // an occupation only one person has, a rare event (guidance 3.5)
  ["ReidentificationKey", "Clause_c2"],      // text that says how a re-identification code was made or how to undo one (164.514(c)(2))
].filter(([, c]) => c);

export const CLAUSES = {
  Clause_A:  { cfr: "164.514(b)(2)(i)(A)", guidance: ["G3.8"], text: "Names" },
  Clause_A_Derivative: { cfr: "164.514(b)(2)(i)(A)", guidance: ["G3.2"], text: "Initials are a derivative of a name" },
  Clause_B:  { cfr: "164.514(b)(2)(i)(B)", guidance: [], text: "Geographic subdivisions smaller than a State" },
  Clause_B_Zip: { cfr: "164.514(b)(2)(i)(B)(2)", guidance: ["G3.1"], text: "ZIP3 whose unit has 20,000 or fewer people must be 000" },
  Clause_B_ZipUnknown: { cfr: "164.514(b)(2)(i)(B)(1)", guidance: ["G3.1"], text: "ZIP3 with no census population on record" },
  Clause_C:  { cfr: "164.514(b)(2)(i)(C)", guidance: ["G3.3", "G3.4"], text: "All elements of dates except year" },
  Clause_C_Age: { cfr: "164.514(b)(2)(i)(C)", guidance: ["G3.3"], text: "Ages over 89 must be aggregated to 90 or above" },
  Clause_D:  { cfr: "164.514(b)(2)(i)(D)", guidance: [], text: "Telephone numbers" },
  Clause_E:  { cfr: "164.514(b)(2)(i)(E)", guidance: [], text: "Fax numbers" },
  Clause_F:  { cfr: "164.514(b)(2)(i)(F)", guidance: [], text: "Electronic mail addresses" },
  Clause_G:  { cfr: "164.514(b)(2)(i)(G)", guidance: [], text: "Social security numbers" },
  Clause_G_Derivative: { cfr: "164.514(b)(2)(i)(G)", guidance: ["G3.2"], text: "Last four of an SSN is a derivative" },
  Clause_H:  { cfr: "164.514(b)(2)(i)(H)", guidance: [], text: "Medical record numbers" },
  Clause_H_Derivative: { cfr: "164.514(b)(2)(i)(H)", guidance: ["G3.2"], text: "Part of an MRN is a derivative" },
  Clause_I:  { cfr: "164.514(b)(2)(i)(I)", guidance: [], text: "Health plan beneficiary numbers" },
  Clause_J:  { cfr: "164.514(b)(2)(i)(J)", guidance: [], text: "Account numbers" },
  Clause_K:  { cfr: "164.514(b)(2)(i)(K)", guidance: [], text: "Certificate/license numbers" },
  Clause_L:  { cfr: "164.514(b)(2)(i)(L)", guidance: [], text: "Vehicle identifiers and serial numbers" },
  Clause_M:  { cfr: "164.514(b)(2)(i)(M)", guidance: [], text: "Device identifiers and serial numbers" },
  Clause_N:  { cfr: "164.514(b)(2)(i)(N)", guidance: [], text: "URLs" },
  Clause_O:  { cfr: "164.514(b)(2)(i)(O)", guidance: [], text: "IP addresses" },
  Clause_P:  { cfr: "164.514(b)(2)(i)(P)", guidance: [], text: "Biometric identifiers" },
  Clause_Q:  { cfr: "164.514(b)(2)(i)(Q)", guidance: [], text: "Full face photographs and comparable images" },
  Clause_R:  { cfr: "164.514(b)(2)(i)(R)", guidance: ["G3.5"], text: "Any other unique identifying number, characteristic, or code" },
  Clause_R_Code: { cfr: "164.514(b)(2)(i)(R)", guidance: ["G2.9", "G3.4"], text: "A code not assigned under 164.514(c)" },
  Clause_ii: { cfr: "164.514(b)(2)(ii)", guidance: ["G3.6", "G3.7"], text: "Actual knowledge that the remainder could identify the individual" },
  Clause_c1: { cfr: "164.514(c)(1)", guidance: ["G2.9"], text: "A re-identification code may not be derived from information about the individual" },
  Clause_c2: { cfr: "164.514(c)(2)", guidance: ["G2.9"], text: "The code may not be used or disclosed for another purpose, nor the mechanism for re-identification disclosed" },
};

const PROTECTED = ["Patient", "Relative", "Employer", "HouseholdMember"];   // guidance 3.8: these names must go
const UNPROTECTED = ["Provider", "Workforce", "Expert"];                    // guidance 3.8: these need not (an expert is the (b)(1) role)

// `cypher`: include the implied-age rule, which needs arithmetic the Cypher profile has.
// `authored`: keep the { by: "census" } conditions that say only the census may speak to population, only the
// roster to roles, only the registry to codes. The Cypher profile does not translate author conditions yet
// (every stored triple carries its author, so it is a WHERE r.author = 'census' away); until it does, the
// Cypher bundle is written without them and the demo's world is loaded so that only those authors say those things.
export function bundle({ cypher = false, authored = !cypher } = {}) {
  const by = (who) => authored ? [{ by: who }] : [];
  const patterns = [], implications = [];
  // `plain` is the rule in a sentence, for people; the body is the rule for the runner. `cites`: paragraphs of the
  // regulation the rule embodies besides the clause its violation names (the policy browser shows it there too).
  const rule = (name, of, gen, plain = "", cites = []) => { patterns.push({ name: name + "_Of", body: of }, { name: name + "_Gen", body: gen }); implications.push({ name, of: name + "_Of", generates: name + "_Gen", plain, ...(cites.length ? { cites } : {}) }); };
  // what every violation looks like once minted
  const mint = (clause, extra = []) => [["MINT", "v:Violation"], ["v:Violation", "FROM", "o:Observation"], ["v:Violation", "VIOLATES", clause], ["v:Violation", "FOUND_IN", "d:Content"], ...extra];
  const seen = (type) => [["o:Observation", "OBSERVED_IN", "d:Content"], ["o:Observation", "OF_TYPE", type]];
  const fresh = ["NOT", "x:Violation", "FROM", "o:Observation"];

  // 1. The flat identifiers: seen in content, a violation of their clause.
  const words = (t) => t.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  for (const [type, clause] of FLAT) rule(`Seen_${type}`, [...seen(type), fresh], mint(clause), `If the reader sees a ${words(type)} anywhere in the content, that is a violation of ${CLAUSES[clause].cfr} (${CLAUSES[clause].text.toLowerCase()}). Nothing else has to be true.`);

  // 2. Names. Three cases the roster decides.
  //    a name the reader could not resolve to anyone on the roster
  rule("Name_Unknown", [...seen("Name"), ["NOT", "o:Observation", "NAMES", "p:Person"], fresh], mint("Clause_A"),
    "If the reader sees a name and cannot say who on the roster it is, it is treated as the individual's or a relative's: a violation of (A). An unknown name is never assumed to be a provider.");
  //    a name resolved to someone holding a protected role (patient, relative, employer, household member)
  rule("Name_Protected", [...seen("Name"), ["o:Observation", "NAMES", "p:Person"], ["p:Person", "HOLDS", "r:ProtectedRole", ...by("roster")], fresh], mint("Clause_A"),
    "If the reader sees a name, says who it is, and the roster says that person is a patient, relative, employer or household member, that is a violation of (A). If the roster says provider or workforce, no rule asks for it and nothing fires (guidance 3.8).",
    ["164.514(b)(2)(i)"]);
  //    a name resolved to a provider or workforce member: no implication asks for it, so nothing fires.
  //    Initials the same three ways (guidance 3.2 makes them a derivative of a name; 3.8 still exempts workforce)
  rule("Initials_Unknown",   [...seen("Initials"), ["NOT", "o:Observation", "NAMES", "p:Person"], fresh], mint("Clause_A_Derivative"),
    "Initials are a derivative of a name (guidance 3.2). If the reader cannot say whose they are, they are a violation of (A), like an unknown name.");
  rule("Initials_Protected", [...seen("Initials"), ["o:Observation", "NAMES", "p:Person"], ["p:Person", "HOLDS", "r:ProtectedRole", ...by("roster")], fresh], mint("Clause_A_Derivative"),
    "If the reader says whose initials they are and the roster says that person holds a protected role, a violation of (A). Workforce initials fire nothing.",
    ["164.514(b)(2)(i)"]);

  // 3. ZIP prefixes. The census decides.
  //    (the in-memory matcher compares two bound numbers, so the threshold is a fact of the clause, not a literal)
  rule("Zip_SmallUnit", [...seen("ZipPrefix"), ["o:Observation", "MENTIONS_PREFIX", "z:Prefix"], ["z:Prefix", "POPULATION", "n:Int", ...by("census")], ["Clause_B_Zip", "THRESHOLD", "t:Int"], ["LT", "n", "t"], fresh], mint("Clause_B_Zip"),
    "If the reader sees a three-digit ZIP prefix and the census says the area it covers has 20,000 people or fewer, that is a violation of (B): the prefix must be 000. The census number decides, not the reader.",
    ["164.514(b)(2)(i)(B)(1)"]);
  rule("Zip_Unknown",   [...seen("ZipPrefix"), ["o:Observation", "MENTIONS_PREFIX", "z:Prefix"], ["NOT", "z:Prefix", "POPULATION", "m:Int", ...by("census")], fresh], mint("Clause_B_ZipUnknown"),
    "If the reader sees a ZIP prefix the census has no population for, it cannot be shown safe, so it is a violation of (B) until the census speaks.");
  //    a prefix whose unit has more than 20,000 people completes no pattern.

  // 4. Ages. Stated over 89, or implied over 89 by a birth year against the content's date.
  rule("Age_Over89",        [...seen("Age"), ["o:Observation", "AGE_VALUE", "a:Int"], ["Clause_C_Age", "THRESHOLD", "t:Int"], ["LT", "t", "a"], fresh], mint("Clause_C_Age"),
    "If the reader sees a stated age and it is over 89, that is a violation of (C): ages over 89 must be reported as 90 or above. 89 itself is fine.");
  //    implied age needs arithmetic (content year minus birth year), which the Cypher profile has and the
  //    in-memory matcher does not; it is in the bundle only when asked for.
  if (cypher) rule("BirthYear_Over89", [...seen("BirthYear"), ["o:Observation", "YEAR_VALUE", "y:Int"], ["d:Content", "DATED", "c:Int"], ["Clause_C_Age", "THRESHOLD", "t:Int"], ["LT", "t", ["-", "c", "y"]], fresh], mint("Clause_C_Age"),
    "If the reader sees a birth year, and the content's own year minus it is more than 89, the age is implied and it is a violation of (C) just the same. (Needs arithmetic: the Cypher profile.)");

  // 5. Codes. The registry decides.
  rule("Code_Unregistered", [...seen("Code"), ["o:Observation", "CODE_IS", "c:Code"], ["NOT", "c:Code", "IS", "Exempt", ...by("registry")], fresh], mint("Clause_R_Code"),
    "If the reader sees a code and the registry has not recorded it as assigned under 164.514(c), it is a unique identifying code: a violation of (R). A registered code fires nothing.",
    ["164.514(c)"]);
  rule("Code_Derived", [...seen("Code"), ["o:Observation", "CODE_IS", "c:Code"], ["c:Code", "DERIVED_FROM", "t:IdentifierType", ...by("registry")], fresh], mint("Clause_c1"),
    "If the reader sees a code and the registry says it was derived from information about the individual (a birth year, a name, a record number), it is not a re-identification code under 164.514(c)(1), registered or not: a violation.");
  rule("Code_Unknown",      [...seen("Code"), ["NOT", "o:Observation", "CODE_IS", "c:Code"], fresh], mint("Clause_R_Code"),
    "If the reader sees something it calls a code but cannot say which code, it is a violation of (R) until someone can.");

  // 6. Actual knowledge. Not observable in text; a human asserts it, in their own name, and that is the premise.
  rule("ActualKnowledge", [["k:Knowledge", "ABOUT", "d:Content"], ["NOT", "x:Violation", "GROUNDED_ON", "k:Knowledge"]],
       [["MINT", "v:Violation"], ["v:Violation", "GROUNDED_ON", "k:Knowledge"], ["v:Violation", "VIOLATES", "Clause_ii"], ["v:Violation", "FOUND_IN", "d:Content"]],
    "If a person says, in their own name, that they have actual knowledge the content could identify someone, that is a violation of (b)(2)(ii) resting on their statement. No reader decides this; a human does, and the record says who.");

  // 7. Expert determination, 164.514(b)(1): the other way to de-identify. Not observable in text either: an expert on the
  //    roster says, in their own name, that they determined the risk very small and documented how. Nothing fires unless
  //    someone says so; then the content is expert-determined, which no Safe Harbor rule reads.
  rule("Expert_Determined", [["d:Content", "DETERMINED_BY", "e:Person"], ["e:Person", "HOLDS", "Expert", ...by("roster")], ["d:Content", "DOCUMENTED_IN", "m:Analysis"], ["NOT", "d:Content", "IS", "ExpertDetermined"]],
       [["d:Content", "IS", "ExpertDetermined"]],
    "If a person the roster names as an expert says they determined the risk of identification very small, and the analysis is documented, the content is de-identified by expert determination (164.514(b)(1)) rather than by Safe Harbor.",
    ["164.514(b)(1)", "164.514(b)(1)(i)", "164.514(b)(1)(ii)"]);

  const types = ["Name", "Initials", "ZipPrefix", "Age", "BirthYear", "Code", ...FLAT.map(([t]) => t)];
  return {
    id: "deid", name: "De-identification (Safe Harbor as physics)", category: "demo", dependsOn: [],
    description: "HIPAA Safe Harbor, 45 CFR 164.514(b)(2), written as implications. A reader observes what is in a piece of content; the census, the roster and the registry say what the world is; a violation is minted when those statements complete a clause's pattern, and not otherwise.",
    concepts: ["Content", "Observation", "IdentifierType", "Person", "Role", "ProtectedRole", "Prefix", "Code", "Exempt", "Violation", "Clause", "Knowledge", "Analysis", "ExpertDetermined"].map(name => ({ name })),
    contexts: [
      { name: "OBSERVED_IN",     subject_type: "Observation", target_type: "Content" },
      { name: "OF_TYPE",         subject_type: "Observation", target_type: "IdentifierType" },
      { name: "NAMES",           subject_type: "Observation", target_type: "Person" },
      { name: "MENTIONS_PREFIX", subject_type: "Observation", target_type: "Prefix" },
      { name: "AGE_VALUE",       subject_type: "Observation", target_type: "Int" },
      { name: "YEAR_VALUE",      subject_type: "Observation", target_type: "Int" },
      { name: "CODE_IS",         subject_type: "Observation", target_type: "Code" },
      { name: "DATED",           subject_type: "Content",     target_type: "Int" },
      { name: "HOLDS",           subject_type: "Person",      target_type: "Role" },
      { name: "POPULATION",      subject_type: "Prefix",      target_type: "Int" },
      { name: "ABOUT",           subject_type: "Knowledge",   target_type: "Content" },
      { name: "FROM",            subject_type: "Violation",   target_type: "Observation" },
      { name: "GROUNDED_ON",     subject_type: "Violation",   target_type: "Knowledge" },
      { name: "VIOLATES",        subject_type: "Violation",   target_type: "Clause" },
      { name: "FOUND_IN",        subject_type: "Violation",   target_type: "Content" },
      { name: "THRESHOLD",       subject_type: "Clause",      target_type: "Int" },
      { name: "DERIVED_FROM",    subject_type: "Code",        target_type: "IdentifierType" },
      { name: "DETERMINED_BY",   subject_type: "Content",     target_type: "Person" },
      { name: "DOCUMENTED_IN",   subject_type: "Content",     target_type: "Analysis" },
    ],
    patterns, implications,
    seed: {
      concepts: [
        ...types.map(name => ({ name, types: ["IdentifierType"] })),
        ...Object.keys(CLAUSES).map(name => ({ name, types: ["Clause"] })),
        ...PROTECTED.map(name => ({ name, types: ["Role", "ProtectedRole"] })),
        ...UNPROTECTED.map(name => ({ name, types: ["Role"] })),
      ],
      triples: [["Clause_B_Zip", "THRESHOLD", 20001], ["Clause_C_Age", "THRESHOLD", 89]],   // 20,000 or fewer; over 89
    },
    formalism: [
      "OBSERVED_IN implies observation", "observation is relation", "observation specifies existence",
      "VIOLATES implies violation", "violation is relation",
    ],
  };
}

// The world the demo runs in, by author. Facts, not physics: each author says only what is theirs to say.
export const WORLD = {
  census: {   // 2020 Census DHC (P1_001N): ZCTA5 counts summed by first three digits. The twelve prefixes the drafts and
              // smoke test mention: the first ten are on HHS's 2000-based restricted list (§3.4); 841 and 201 are large.
    concepts: ["P036", "P059", "P063", "P102", "P203", "P556", "P692", "P790", "P821", "P878", "P841", "P201"].map(name => ({ name, types: ["Prefix"] })),
    triples: [["P036", "POPULATION", 13153], ["P059", "POPULATION", 3352], ["P063", "POPULATION", 263260], ["P102", "POPULATION", 15082],
              ["P203", "POPULATION", 772], ["P556", "POPULATION", 16415], ["P692", "POPULATION", 8626], ["P790", "POPULATION", 213990],
              ["P821", "POPULATION", 392], ["P878", "POPULATION", 17364], ["P841", "POPULATION", 639653], ["P201", "POPULATION", 1014526]],
  },
  roster: {
    concepts: ["Okafor", "Lindqvist", "Haruki", "Ramirez", "Delacroix", "Whitfield", "Nakamura", "Osei"].map(name => ({ name, types: ["Person"] })),
    triples: [["Okafor", "HOLDS", "Provider"], ["Lindqvist", "HOLDS", "Workforce"], ["Haruki", "HOLDS", "Provider"],
              ["Ramirez", "HOLDS", "Patient"], ["Delacroix", "HOLDS", "Patient"], ["Whitfield", "HOLDS", "Relative"],
              ["Nakamura", "HOLDS", "Employer"], ["Osei", "HOLDS", "HouseholdMember"]],
  },
  registry: {   // codes assigned under 164.514(c), and, where one was made from information about the person, what from
    concepts: ["RID_7731", "RID_7732", "STUDY_44A", "RID_1957R"].map(name => ({ name, types: ["Code"] })),
    triples: [["RID_7731", "IS", "Exempt"], ["RID_7732", "IS", "Exempt"],   // STUDY_44A is a code nobody registered
              ["RID_1957R", "IS", "Exempt"], ["RID_1957R", "DERIVED_FROM", "BirthYear"]],   // registered, but made from a birth year: fails (c)(1)
  },
};

if (import.meta.url === `file://${process.argv[1]}`.replace(/\\/g, "/")) {
  const fs = await import("node:fs");
  fs.writeFileSync(new URL("./deid.salt.json", import.meta.url), JSON.stringify(bundle({ cypher: true }), null, 1));
  fs.writeFileSync(new URL("./world.json", import.meta.url), JSON.stringify(WORLD, null, 1));
  // The world as bundles too, one an author, so the viewer shows them as their own layers over the physics.
  // A bundle is loaded in one author's name, which is the point: the census's bundle holds only what the census says.
  const SAYS = { census: "ZIP3 prefix populations: 2020 Census DHC, ZCTA counts summed by ZIP3. 164.514(b)(2)(i)(B)(1)-(2) turns on these.",
    roster: "Who holds which role. Guidance 3.8: patient, relative, employer and household-member names must go; provider and workforce names need not.",
    registry: "Codes assigned under 164.514(c): not derived from PHI, mechanism not disclosed. Guidance 2.9, 3.4." };
  for (const [who, w] of Object.entries(WORLD))
    fs.writeFileSync(new URL(`./deid-${who}.salt.json`, import.meta.url), JSON.stringify({ id: `deid-${who}`, name: `De-identification: the ${who}`, category: "demo",
      description: SAYS[who], dependsOn: ["deid"], author: who, concepts: [], contexts: [], patterns: [], implications: [], seed: w }, null, 1));
  fs.writeFileSync(new URL("./clauses.json", import.meta.url), JSON.stringify(CLAUSES, null, 1));
  const b = bundle({ cypher: true });
  console.log(`${b.implications.length} implications, ${b.patterns.length} patterns, ${b.contexts.length} links, ${b.seed.concepts.length} seed concepts`);
}
