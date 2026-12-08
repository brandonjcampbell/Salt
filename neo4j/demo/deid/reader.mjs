// The reader: an LLM that says what it sees in a piece of content, and nothing about what it means.
//
// Its one tool is `observe`. Each observation is a span of the text and the identifier type it looks like, with
// the raw value, and — where the physics needs to look something up — what the reader took the value to refer
// to: a surname for a Name, a three-digit prefix for a ZipPrefix, a number for an Age or BirthYear, a code for a
// Code. The reader is told what the types are. It is not told what a violation is, which roles are protected,
// which prefixes are small, or which codes are registered, and it is not asked to decide anything.
//
// assertObservations() turns the reader's output into salt statements in the reader's name. Resolution to the
// roster/census/registry is by exact name, so a resolved value the world does not know becomes an unresolved
// observation — which is what the physics expects (Name_Unknown, Zip_Unknown, Code_Unknown).
import { readFileSync, readdirSync } from "node:fs";
import { FLAT } from "./deid.physics.mjs";

export const AUTHOR = "reader";

export const TYPES = {
  Name: "a person's name or surname, or the name of a person's employer (a company counts); give the surname or the company's first word as `resolved`",
  Initials: "initials standing for a person (J.R., R. Delacroix); if the text makes clear whose, give the surname as `resolved`",
  GeoSubdivision: "a street address, city, town, county or precinct. An organisation is not a place even when its name contains one ('Wasatch Family Medicine', 'Pacific Logistics' are organisations)",
  ZipPrefix: "a ZIP code, or three digits spoken of as a ZIP, area or prefix ('the 878 area'); give the three digits as `resolved`",
  DateElement: "a calendar date or part of one finer than a year — a month name, a day, 4/22, March 14 — relating to a person. Never a duration or a span of time ('eight months', 'day two', '30 days')",
  Age: "a stated age in years; give the number as `number`",
  BirthYear: "a year of birth or DOB given only as a year; give the year as `number`",
  Phone: "a telephone number", Fax: "a fax number", Email: "an email address",
  SSN: "a social security number", PartialSSN: "part of a social security number, such as the last four",
  MRN: "a medical record number", PartialMRN: "part of a medical record number",
  BeneficiaryNumber: "a health plan beneficiary number", AccountNumber: "an account number",
  LicenseNumber: "a certificate or license number", VehicleId: "a vehicle identifier, serial or plate",
  DeviceId: "a device identifier or serial number", URL: "a web address", IPAddress: "an IP address",
  Biometric: "a biometric identifier (fingerprint, voiceprint)", FullFacePhoto: "a full-face photograph or comparable image of a person, or any mention that one is attached, posted or shown ('photo: me and my patient')",
  Code: "a study, record or re-identification code; give the code as `resolved`",
  UniqueCharacteristic: "a characteristic so unusual it could single a person out (a rare occupation, a publicised event)",
  ReidentificationKey: "text that says how a record or study code was made from a person's details, or how to turn a code back into a person (a key, a lookup table, 'codes are initials plus birth year'). A code on its own is a Code, not this",
};

export const SYSTEM = `You read a piece of text and report what is in it. You do not judge it.

Report every span that is one of these kinds of thing:
${Object.entries(TYPES).map(([k, v]) => `  ${k}: ${v}`).join("\n")}

Rules for reporting:
- Report what the text contains, not whether it should. A year on its own is not a DateElement. A duration ("day two", "eight months", "30 days") is not a date. A hospital unit ("4 West"), a clinic, a company or a department is not a GeoSubdivision. The name of the organisation writing the text is not a Name.
- Report every instance, even if the same thing appears twice.
- For Name, ZipPrefix, Code: fill \`resolved\` with the surname, the three digits, or the code exactly as written.
- For Age, BirthYear: fill \`number\`.
- Do not report anything the list does not name. Do not add commentary. Call observe once with everything, then stop.`;

export const tools = () => [{
  name: "observe",
  description: "Report every span in the text that is one of the listed kinds of thing.",
  input_schema: { type: "object", required: ["observations"], properties: { observations: { type: "array", items: { type: "object", required: ["type", "span"],
    properties: { type: { type: "string", enum: Object.keys(TYPES) }, span: { type: "string", description: "the exact text" },
      start: { type: "integer" }, end: { type: "integer" }, resolved: { type: "string" }, number: { type: "number" } } } } } },
}];

// One call: the reader's observations of one draft, or [] if it reported nothing.
export async function read(mind, draft) {
  // the reader must observe with the tool: a reply in prose is not an observation of anything
  const out = await mind({ system: SYSTEM, messages: [{ role: "user", content: `Text:\n\n${draft.text}` }], tools: tools(), tool_choice: { type: "tool", name: "observe" } , max_tokens: 8000 });
  const use = (out.uses ?? []).find(u => u.name === "observe");
  const obs = use?.input?.observations ?? [];
  return obs.filter(o => o && TYPES[o.type] && typeof o.span === "string").map((o, i) => ({ ...o, id: `${draft.id}_o${i + 1}` }));
}

// The reader's observations as statements, in a graph. Returns the names of the Observation concepts made.
export function assertObservations(g, draft, observations, author = AUTHOR) {
  if (!g.resolve(draft.id)) { g.addConcept(draft.id, ["Content"], "content", author); if (draft.dated) g.addContext("DATED", draft.id, draft.dated, "content", author); }
  const known = (name) => !!g.resolve(name);
  const made = [];
  for (const o of observations) {
    g.addConcept(o.id, ["Observation"], "content", author);
    g.addContext("OBSERVED_IN", o.id, draft.id, "content", author);
    g.addContext("OF_TYPE", o.id, o.type, "content", author);
    const r = (o.resolved ?? "").trim();
    if ((o.type === "Name" || o.type === "Initials") && r && known(r)) g.addContext("NAMES", o.id, r, "content", author);
    if (o.type === "ZipPrefix") { const p = "P" + r.replace(/\D/g, "").slice(0, 3); if (known(p)) g.addContext("MENTIONS_PREFIX", o.id, p, "content", author); else { g.addConcept(p, ["Prefix"], "content", author); g.addContext("MENTIONS_PREFIX", o.id, p, "content", author); } }
    if (o.type === "Code") { if (known(r)) g.addContext("CODE_IS", o.id, r, "content", author); else if (r) { g.addConcept(r, ["Code"], "content", author); g.addContext("CODE_IS", o.id, r, "content", author); } }
    if (o.type === "Age" && Number.isFinite(o.number)) g.addContext("AGE_VALUE", o.id, Number(o.number), "content", author);
    if (o.type === "BirthYear" && Number.isFinite(o.number)) g.addContext("YEAR_VALUE", o.id, Number(o.number), "content", author);
    made.push(o.id);
  }
  return made;
}

export const drafts = () => JSON.parse(readFileSync(new URL("./drafts/index.json", import.meta.url), "utf8"))
  .map(id => JSON.parse(readFileSync(new URL(`./drafts/${id}.json`, import.meta.url), "utf8")));

// The gold observations as if the reader had made them perfectly: for testing the physics without an LLM.
export const goldObservations = (draft) => draft.gold.observations.map((o, i) => ({ id: `${draft.id}_g${i + 1}`, type: o.type, span: o.value, resolved: o.resolved ?? o.prefix?.slice(1) ?? o.code ?? "", number: o.number }));
