// § 164.508 Authorizations. § 164.509 Attestations (reproductive health care). § 164.510 Opportunity to agree or object.
export function s508(m) {
  const { rule, ex, thing, kind, link, P } = m;
  const A = "a:Act", D = "a:Disclosure", AU = "d:Authorization", AT = "t:Attestation";
  link("COMBINED_WITH", "Document", "Document"); link("COVERS", "Document", "InformationKind"); link("CONDITIONS", "Document", "Purpose"); link("REVOKES", "Request", "Document");
  for (const k of ["InWriting", "ActionTakenInReliance", "InsurerMayContest", "MaterialFalsityDiscovered", "IndividualPresent", "InferredNoObjection",
    "BestInterest", "NotInconsistentWithKnownPreference", "InconsistentWithPriorPreference", "RequirementsWouldInterfere", "AttestationObtained"]) thing(k, "Circumstance");
  for (const k of ["EligibilityOrEnrollment", "CreateForThirdParty", "ResearchRelatedTreatment"]) thing(k, "Purpose");
  for (const k of ["ReligiousAffiliation", "LocationAndGeneralCondition"]) thing(k, "InformationKind");
  for (const k of ["LaterOpportunityToObject", "CopyOfAuthorization", "Retention"]) thing(k, "Requirement");
  thing("Valid", "Status"); thing("Defective", "Status");

  // ---------------------------------------------------------------- 508(a) when an authorization is required
  rule({ name: "PsychotherapyNotesNeedAuthorization", cites: ["164.508(a)(2)", "164.508(a)(2)(i)", "164.508(a)(2)(i)(A)", "164.508(a)(2)(i)(B)", "164.508(a)(2)(i)(C)", "164.508(a)(2)(ii)"],
    plain: "Any use or disclosure of psychotherapy notes needs an authorization, except use by their originator for treatment, the entity's supervised mental-health training, its defense against the individual's own action, the Secretary's investigation, or what is required by law, oversight of the originator, a coroner, or averting a serious threat.",
    of: [[A, "OF", "PsychotherapyNotes"], ["NOT", A, "WITH", "OriginatorOfNotes"], ["NOT", A, "FOR", "TrainingProgram"], ["NOT", A, "FOR", "DefendLegalAction"],
      ["NOT", A, "FOR", "ComplianceInvestigation"], ["NOT", A, "WITH", "RequiredByLaw"], ["NOT", A, "FOR", "HealthOversight"], ["NOT", A, "FOR", "DecedentIdentification"], ["NOT", A, "FOR", "AvertSeriousThreat"]],
    gen: [[A, "NEEDS", "AuthorizationRequirement"]] });
  ex("PsychotherapyNotesNeedAuthorization", { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "PsychotherapyNotes"], ["d1", "FOR", "Payment"]], expect: [["d1", "NEEDS", "AuthorizationRequirement"]] });
  for (const [w, p] of [["WITH", "OriginatorOfNotes"], ["FOR", "TrainingProgram"], ["FOR", "DefendLegalAction"], ["FOR", "HealthOversight"]])
    ex("PsychotherapyNotesNeedAuthorization", { title: `excepted: ${p}`, says: [["u1", "IS", "Use"], ["u1", "OF", "PsychotherapyNotes"], ["u1", w, p]], not: [["u1", "NEEDS", "AuthorizationRequirement"]] });
  rule({ name: "MarketingNeedsAuthorization", cites: ["164.508(a)(3)(i)", "164.508(a)(3)(i)(A)", "164.508(a)(3)(i)(B)"],
    plain: "Any use or disclosure of PHI for marketing needs an authorization, unless the communication is face to face or a promotional gift of nominal value.",
    of: [[A, "FOR", "Marketing"], ["NOT", A, "WITH", "FaceToFace"], ["NOT", A, "WITH", "PromotionalGiftOfNominalValue"]], gen: [[A, "NEEDS", "AuthorizationRequirement"]] });
  rule({ name: "MarketingRemuneration", cites: ["164.508(a)(3)(ii)"],
    plain: "If the marketing involves financial remuneration from a third party, the authorization must say so.",
    of: [[A, "FOR", "Marketing"], [A, "WITH", "FinancialRemunerationFromThirdParty"]], gen: [[A, "NEEDS", "RemunerationStatement"]] });
  ex("MarketingNeedsAuthorization", { says: [["u1", "IS", "Use"], ["u1", "FOR", "Marketing"]], expect: [["u1", "NEEDS", "AuthorizationRequirement"]] });
  ex("MarketingNeedsAuthorization", { title: "face to face", says: [["u1", "IS", "Use"], ["u1", "FOR", "Marketing"], ["u1", "WITH", "FaceToFace"]], not: [["u1", "NEEDS", "AuthorizationRequirement"]] });
  ex("MarketingNeedsAuthorization", { title: "a pen with the logo", says: [["u1", "IS", "Use"], ["u1", "FOR", "Marketing"], ["u1", "WITH", "PromotionalGiftOfNominalValue"]], not: [["u1", "NEEDS", "AuthorizationRequirement"]] });
  ex("MarketingRemuneration", { says: [["u1", "IS", "Use"], ["u1", "FOR", "Marketing"], ["u1", "WITH", "FinancialRemunerationFromThirdParty"]], expect: [["u1", "NEEDS", "RemunerationStatement"], ["u1", "NEEDS", "AuthorizationRequirement"]] });
  rule({ name: "ActConsistentWithAuthorization", cites: ["164.508(a)(1)"],
    plain: "A use or disclosure made on a valid authorization must be consistent with it.",
    of: [[A, "PURSUANT_TO", AU], [AU, "HAS_STATUS", "Valid"]], gen: [[A, "SUBJECT_TO", "AuthorizationRequirement"]] });

  // ---------------------------------------------------------------- 508(b) defects first, validity last
  // revocation
  rule({ name: "Revocation", cites: ["164.508(b)(5)", "164.508(b)(2)(iii)"],
    plain: "An individual may revoke an authorization at any time, in writing; once revoked it is defective, except to the extent the entity already acted on it.",
    of: [["r:RevocationOfAuthorization", "REVOKES", AU], ["r:RevocationOfAuthorization", "REQ_WITH", "InWriting"], ["NOT", "r:RevocationOfAuthorization", "REQ_WITH", "ActionTakenInReliance"]], gen: [[AU, "HAS_DEFECT", "Revoked"]] });
  rule({ name: "RevocationLimited", cites: ["164.508(b)(5)(i)", "164.508(b)(5)(ii)"],
    plain: "A revocation does not reach what the entity already did in reliance on the authorization, nor an insurer's right under other law to contest a claim.",
    of: [["r:RevocationOfAuthorization", "REVOKES", AU], ["r:RevocationOfAuthorization", "REQ_WITH", "ActionTakenInReliance"]], gen: [["r:RevocationOfAuthorization", "REQUEST_STATUS", "Denied"]] });
  rule({ name: "RevocationInsurer", cites: ["164.508(b)(5)(ii)"],
    plain: "An authorization obtained as a condition of insurance coverage stays good where other law lets the insurer contest a claim under the policy.",
    of: [["r:RevocationOfAuthorization", "REVOKES", AU], ["r:RevocationOfAuthorization", "REQ_WITH", "InsurerMayContest"]], gen: [["r:RevocationOfAuthorization", "REQUEST_STATUS", "Denied"]] });
  // compound and conditioned
  rule({ name: "CompoundAuthorization", cites: ["164.508(b)(3)", "164.508(b)(3)(i)", "164.508(b)(2)(iv)"],
    plain: "An authorization may not be combined with another document, except another authorization, or (for a research study) other written permission for research.",
    of: [[AU, "COMBINED_WITH", "x:Document"], ["NOT", "x:Document", "IS", "Authorization"], ["NOT", AU, "FOR_PURPOSE", "Research"]], gen: [[AU, "HAS_DEFECT", "ImproperlyCompound"]] });
  rule({ name: "CompoundPsychotherapyNotes", cites: ["164.508(b)(3)(ii)"],
    plain: "An authorization for psychotherapy notes may be combined only with another authorization for psychotherapy notes.",
    of: [[AU, "COVERS", "PsychotherapyNotes"], [AU, "COMBINED_WITH", "x:Authorization"], ["NOT", "x:Authorization", "COVERS", "PsychotherapyNotes"]], gen: [[AU, "HAS_DEFECT", "ImproperlyCompound"]] });
  rule({ name: "CompoundWithConditioned", cites: ["164.508(b)(3)(iii)"],
    plain: "Authorizations may be combined, except where one of them conditions treatment, payment, enrollment or eligibility (research aside).",
    of: [[AU, "COMBINED_WITH", "x:Authorization"], ["x:Authorization", "CONDITIONS", "p:Purpose"], ["NOT", AU, "FOR_PURPOSE", "Research"]], gen: [[AU, "HAS_DEFECT", "ImproperlyCompound"]] });
  rule({ name: "ImproperConditioning", cites: ["164.508(b)(4)", "164.508(b)(4)(i)", "164.508(b)(4)(ii)", "164.508(b)(4)(ii)(A)", "164.508(b)(4)(iii)", "164.508(b)(2)(iv)"],
    plain: "An entity may not condition treatment, payment, enrollment or eligibility on signing, except research-related treatment, a health plan's pre-enrollment eligibility or underwriting, or care solely to create PHI for a third party.",
    of: [[AU, "CONDITIONS", "p:Purpose"], ["NOT", AU, "FOR_PURPOSE", "ResearchRelatedTreatment"], ["NOT", AU, "FOR_PURPOSE", "Underwriting"], ["NOT", AU, "FOR_PURPOSE", "EligibilityOrEnrollment"], ["NOT", AU, "FOR_PURPOSE", "CreateForThirdParty"]],
    gen: [[AU, "HAS_DEFECT", "ImproperlyConditioned"]] });
  rule({ name: "ConditioningPsychotherapyNotes", cites: ["164.508(b)(4)(ii)(B)"],
    plain: "A health plan may not condition enrollment on an authorization for psychotherapy notes.",
    of: [[AU, "CONDITIONS", "p:Purpose"], [AU, "COVERS", "PsychotherapyNotes"]], gen: [[AU, "HAS_DEFECT", "ImproperlyConditioned"]] });
  // the elements: a missing one is a defect
  const CORE = [["DescriptionOfInformation", "164.508(c)(1)(i)"], ["WhoMayDisclose", "164.508(c)(1)(ii)"], ["WhoMayReceive", "164.508(c)(1)(iii)"],
    ["DescriptionOfPurpose", "164.508(c)(1)(iv)"], ["ExpirationDateOrEvent", "164.508(c)(1)(v)"], ["SignatureAndDate", "164.508(c)(1)(vi)"],
    ["RightToRevokeStatement", "164.508(c)(2)(i)"], ["ConditioningStatement", "164.508(c)(2)(ii)"], ["RedisclosureStatement", "164.508(c)(2)(iii)"], ["PlainLanguage", "164.508(c)(3)"]];
  for (const [e, cfr] of CORE) rule({ name: `AuthorizationLacks_${e}`, cites: ["164.508(b)(2)(ii)", cfr, ...(e === "RightToRevokeStatement" ? ["164.508(c)(2)(i)(A)", "164.508(c)(2)(i)(B)"] : e === "ConditioningStatement" ? ["164.508(c)(2)(ii)(A)", "164.508(c)(2)(ii)(B)"] : e.startsWith("Description") || e.startsWith("Who") || e.startsWith("Exp") || e.startsWith("Sig") ? ["164.508(c)(1)"] : e === "PlainLanguage" ? [] : ["164.508(c)(2)"])],
    plain: `An authorization without this element (${cfr}) has not been filled out completely, and is defective.`,
    of: [[AU, "IS", "Authorization"], ["NOT", AU, "HAS_ELEMENT", e]], gen: [[AU, "HAS_DEFECT", "Incomplete"]] });
  rule({ name: "SaleAuthorizationStatesRemuneration", cites: ["164.508(a)(4)(i)", "164.508(b)(1)(i)"],
    plain: "An authorization for a sale of PHI that does not say the entity will be paid is defective.",
    of: [[D, "FOR", "Sale"], [D, "PURSUANT_TO", AU], ["NOT", AU, "HAS_ELEMENT", "RemunerationStated"]], gen: [[AU, "HAS_DEFECT", "Incomplete"]] });
  rule({ name: "MarketingAuthorizationStatesRemuneration", cites: ["164.508(a)(3)(ii)", "164.508(b)(1)(i)"],
    plain: "An authorization for paid marketing that does not say remuneration is involved is defective.",
    of: [[A, "NEEDS", "RemunerationStatement"], [A, "PURSUANT_TO", AU], ["NOT", AU, "HAS_ELEMENT", "RemunerationStated"]], gen: [[AU, "HAS_DEFECT", "Incomplete"]] });
  for (const [x, n] of [["Expired", "i"], ["Revoked", "iii"], ["KnownFalse", "v"], ["Incomplete", "ii"], ["ImproperlyCompound", "iv"], ["ImproperlyConditioned", "iv"]])
    rule({ name: `AuthorizationDefect_${x}`, cites: ["164.508(b)(2)", `164.508(b)(2)(${n})`],
      plain: `An authorization ${{ Expired: "whose expiration date has passed or whose expiration event is known to have occurred", Revoked: "known to have been revoked", KnownFalse: "with material information known to be false", Incomplete: "not filled out completely", ImproperlyCompound: "improperly combined with another document", ImproperlyConditioned: "on which treatment, payment, enrollment or eligibility was improperly conditioned" }[x]} is not valid.`,
      of: [[AU, "HAS_DEFECT", x]], gen: [[AU, "HAS_STATUS", "Defective"]] });
  rule({ name: "AuthorizationValid", cites: ["164.508(b)(1)(i)", "164.508(b)(1)(ii)", "164.508(c)(1)", "164.508(c)(2)"],
    plain: "An authorization with every core element and required statement, in plain language, and no defect, is valid (it may say more, if nothing more is inconsistent).",
    of: [...CORE.map(([e]) => [AU, "HAS_ELEMENT", e]), ["NOT", AU, "HAS_DEFECT", "x:Defect"]], gen: [[AU, "HAS_STATUS", "Valid"]] });
  rule({ name: "AuthorizationDuties", cites: ["164.508(b)(6)", "164.508(c)(4)"],
    plain: "A covered entity that seeks an authorization must give the individual a copy of the signed form, and must document and retain it.",
    of: [[AU, "ISSUED_BY", "e:CoveredEntity"]], gen: [["e:CoveredEntity", "OWES", P("164.508(c)(4)")], ["e:CoveredEntity", "OWES", P("164.508(b)(6)")]] });

  function complete(d) { return CORE.map(([e]) => [d, "HAS_ELEMENT", e]); }
  ex("ActConsistentWithAuthorization", { says: [["auth1", "IS", "Authorization"], ...complete("auth1"), ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "auth1"]], expect: [["d1", "SUBJECT_TO", "AuthorizationRequirement"]] });
  const au = (d = "auth1") => [[d, "IS", "Authorization"], ...complete(d)];
  ex("AuthorizationValid", { says: au(), expect: [["auth1", "HAS_STATUS", "Valid"]] });
  ex("AuthorizationValid", { title: "one defect stated", says: [...au(), ["auth1", "HAS_DEFECT", "Expired"]], expect: [["auth1", "HAS_STATUS", "Defective"]], not: [["auth1", "HAS_STATUS", "Valid"]] });
  for (const [e] of CORE) ex(`AuthorizationLacks_${e}`, { says: au().filter(x => x[2] !== e), expect: [["auth1", "HAS_DEFECT", "Incomplete"], ["auth1", "HAS_STATUS", "Defective"]], not: [["auth1", "HAS_STATUS", "Valid"]] });
  ex("AuthorizationDefect_Incomplete", { says: [...au(), ["auth1", "HAS_DEFECT", "Incomplete"]], expect: [["auth1", "HAS_STATUS", "Defective"]] });
  for (const x of ["Expired", "KnownFalse"]) ex(`AuthorizationDefect_${x}`, { says: [...au(), ["auth1", "HAS_DEFECT", x]], expect: [["auth1", "HAS_STATUS", "Defective"]] });
  ex("Revocation", { says: [...au(), ["rev", "IS", "RevocationOfAuthorization"], ["rev", "REVOKES", "auth1"], ["rev", "REQ_WITH", "InWriting"]], expect: [["auth1", "HAS_DEFECT", "Revoked"]], not: [["auth1", "HAS_STATUS", "Valid"]] });
  ex("AuthorizationDefect_Revoked", { says: [...au(), ["rev", "IS", "RevocationOfAuthorization"], ["rev", "REVOKES", "auth1"], ["rev", "REQ_WITH", "InWriting"]], expect: [["auth1", "HAS_STATUS", "Defective"]] });
  ex("Revocation", { title: "by phone", says: [...au(), ["rev", "IS", "RevocationOfAuthorization"], ["rev", "REVOKES", "auth1"]], expect: [["auth1", "HAS_STATUS", "Valid"]], not: [["auth1", "HAS_DEFECT", "Revoked"]] });
  ex("RevocationLimited", { says: [...au(), ["rev", "IS", "RevocationOfAuthorization"], ["rev", "REVOKES", "auth1"], ["rev", "REQ_WITH", "InWriting"], ["rev", "REQ_WITH", "ActionTakenInReliance"]], expect: [["rev", "REQUEST_STATUS", "Denied"]], not: [["auth1", "HAS_DEFECT", "Revoked"]] });
  ex("RevocationInsurer", { says: [...au(), ["rev", "IS", "RevocationOfAuthorization"], ["rev", "REVOKES", "auth1"], ["rev", "REQ_WITH", "InsurerMayContest"]], expect: [["rev", "REQUEST_STATUS", "Denied"]] });
  ex("CompoundAuthorization", { says: [...au(), ["form", "IS", "Notice"], ["auth1", "COMBINED_WITH", "form"]], expect: [["auth1", "HAS_DEFECT", "ImproperlyCompound"], ["auth1", "HAS_STATUS", "Defective"]], not: [["auth1", "HAS_STATUS", "Valid"]] });
  ex("CompoundAuthorization", { title: "research with research consent", says: [...au(), ["auth1", "FOR_PURPOSE", "Research"], ["form", "IS", "Consent"], ["auth1", "COMBINED_WITH", "form"]], expect: [["auth1", "HAS_STATUS", "Valid"]] });
  ex("AuthorizationDefect_ImproperlyCompound", { says: [...au(), ["form", "IS", "Notice"], ["auth1", "COMBINED_WITH", "form"]], expect: [["auth1", "HAS_STATUS", "Defective"]] });
  ex("CompoundPsychotherapyNotes", { says: [...au(), ...au("auth2"), ["auth1", "COVERS", "PsychotherapyNotes"], ["auth1", "COMBINED_WITH", "auth2"]], expect: [["auth1", "HAS_DEFECT", "ImproperlyCompound"]], not: [["auth2", "HAS_DEFECT", "ImproperlyCompound"]] });
  ex("CompoundWithConditioned", { says: [...au(), ...au("auth2"), ["auth2", "CONDITIONS", "Treatment"], ["auth2", "FOR_PURPOSE", "ResearchRelatedTreatment"], ["auth1", "COMBINED_WITH", "auth2"]], expect: [["auth1", "HAS_DEFECT", "ImproperlyCompound"]] });
  ex("ImproperConditioning", { says: [...au(), ["auth1", "CONDITIONS", "Treatment"], ["auth1", "FOR_PURPOSE", "Marketing"]], expect: [["auth1", "HAS_DEFECT", "ImproperlyConditioned"]], not: [["auth1", "HAS_STATUS", "Valid"]] });
  ex("ImproperConditioning", { title: "a health plan's pre-enrollment underwriting", says: [...au(), ["auth1", "CONDITIONS", "EnrollmentStatus"], ["auth1", "FOR_PURPOSE", "Underwriting"]], not: [["auth1", "HAS_DEFECT", "ImproperlyConditioned"]] });
  ex("AuthorizationDefect_ImproperlyConditioned", { says: [...au(), ["auth1", "CONDITIONS", "Treatment"]], expect: [["auth1", "HAS_STATUS", "Defective"]] });
  ex("ConditioningPsychotherapyNotes", { says: [...au(), ["auth1", "CONDITIONS", "EnrollmentStatus"], ["auth1", "FOR_PURPOSE", "Underwriting"], ["auth1", "COVERS", "PsychotherapyNotes"]], expect: [["auth1", "HAS_DEFECT", "ImproperlyConditioned"]] });
  ex("SaleAuthorizationStatesRemuneration", { says: [...au(), ["d1", "IS", "Disclosure"], ["d1", "WITH", "Remuneration"], ["d1", "PURSUANT_TO", "auth1"]], expect: [["auth1", "HAS_DEFECT", "Incomplete"]], not: [["auth1", "HAS_STATUS", "Valid"], ["d1", "PERMITTED_UNDER", "S164_502_a_1_iv"]] });
  ex("SaleAuthorizationStatesRemuneration", { title: "it says so", says: [...au(), ["auth1", "HAS_ELEMENT", "RemunerationStated"], ["d1", "IS", "Disclosure"], ["d1", "WITH", "Remuneration"], ["d1", "PURSUANT_TO", "auth1"]], expect: [["auth1", "HAS_STATUS", "Valid"], ["d1", "PERMITTED_UNDER", "S164_502_a_1_iv"]] });
  ex("MarketingAuthorizationStatesRemuneration", { says: [...au(), ["u1", "IS", "Use"], ["u1", "FOR", "Marketing"], ["u1", "WITH", "FinancialRemunerationFromThirdParty"], ["u1", "PURSUANT_TO", "auth1"]], expect: [["auth1", "HAS_DEFECT", "Incomplete"]] });
  ex("AuthorizationDuties", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ...au(), ["auth1", "ISSUED_BY", "clinic"]], expect: [["clinic", "OWES", "S164_508_c_4"], ["clinic", "OWES", "S164_508_b_6"]] });

  // ---------------------------------------------------------------- § 164.509 attestations
  for (const [p, n] of [["HealthOversight", "d"], ["JudicialProceeding", "e"], ["LawEnforcement", "f"], ["DecedentIdentification", "g"]])
    rule({ name: `AttestationRequired_${p}`, cites: ["164.509(a)(1)"],
      plain: `A use or disclosure of PHI potentially related to reproductive health care for ${{ HealthOversight: "health oversight", JudicialProceeding: "a judicial or administrative proceeding", LawEnforcement: "law enforcement", DecedentIdentification: "a coroner or medical examiner" }[p]} (164.512(${n})) needs a valid attestation from the requester.`,
      of: [[A, "OF", "ReproductiveHealthCareInformation"], [A, "FOR", p]], gen: [[A, "NEEDS", "AttestationRequirement"]] });
  const ACORE = [["DescriptionOfInformation", "164.509(c)(1)(i)"], ["NameOrClassOfIndividuals", "164.509(c)(1)(i)(A)"], ["WhoMayDisclose", "164.509(c)(1)(ii)"], ["WhoMayReceive", "164.509(c)(1)(iii)"],
    ["NotForProhibitedPurposeStatement", "164.509(c)(1)(iv)"], ["CriminalPenaltyStatement", "164.509(c)(1)(v)"], ["SignatureAndDate", "164.509(c)(1)(vi)"], ["PlainLanguage", "164.509(c)(2)"]];
  for (const [e, cfr] of ACORE) rule({ name: `AttestationLacks_${e}`, cites: ["164.509(b)(2)(i)", "164.509(c)(1)", cfr, ...(e === "NameOrClassOfIndividuals" ? ["164.509(c)(1)(i)(B)"] : [])],
    plain: `An attestation without this element (${cfr}) is defective.`,
    of: [[AT, "IS", "Attestation"], ["NOT", AT, "HAS_ELEMENT", e]], gen: [[AT, "HAS_DEFECT", "Incomplete"]] });
  rule({ name: "AttestationCompound", cites: ["164.509(b)(3)", "164.509(b)(2)(iii)"],
    plain: "An attestation may not be combined with another document, except one needed to support its statement of purpose.",
    of: [[AT, "COMBINED_WITH", "x:Document"], ["NOT", "x:Document", "IS", "Evidence"]], gen: [[AT, "HAS_DEFECT", "ImproperlyCompound"]] });
  for (const [x, n] of [["Incomplete", "i"], ["UnrequiredElement", "ii"], ["ImproperlyCompound", "iii"], ["KnownFalse", "iv"], ["UnbelievablePurposeStatement", "v"]])
    rule({ name: `AttestationDefect_${x}`, cites: ["164.509(b)(2)", `164.509(b)(2)(${n})`],
      plain: `An attestation ${{ Incomplete: "lacking a required element", UnrequiredElement: "containing an element not required", ImproperlyCompound: "combined with another document", KnownFalse: "with material information the entity knows is false", UnbelievablePurposeStatement: "whose purpose statement a reasonable entity would not believe" }[x]} is not valid.`,
      of: [[AT, "HAS_DEFECT", x]], gen: [[AT, "HAS_STATUS", "Defective"]] });
  rule({ name: "AttestationValid", cites: ["164.509(b)(1)(i)", "164.509(b)(1)(ii)", "164.509(b)(1)(iii)"],
    plain: "An attestation with every required element and no defect is valid (electronic is fine): it verifies the use or disclosure is not for a prohibited purpose.",
    of: [...ACORE.map(([e]) => [AT, "HAS_ELEMENT", e]), ["NOT", AT, "HAS_DEFECT", "x:Defect"]], gen: [[AT, "HAS_STATUS", "Valid"]] });
  rule({ name: "AttestationObtained", cites: ["164.502(a)(1)(vi)(B)", "164.509(a)(1)", "164.509(b)(1)(ii)"],
    plain: "A use or disclosure made on a valid attestation has the attestation it needs.",
    of: [[A, "PURSUANT_TO", AT], [AT, "HAS_STATUS", "Valid"]], gen: [[A, "WITH", "AttestationObtained"]] });
  rule({ name: "RelianceOnDefectiveAttestation", cites: ["164.509(a)(2)"],
    plain: "A use or disclosure made in reliance on a defective attestation is not in compliance.",
    of: [[A, "PURSUANT_TO", AT], [AT, "HAS_STATUS", "Defective"]], gen: [[A, "PROHIBITED_UNDER", P("164.509(a)(2)")]] });
  rule({ name: "AttestationMisrepresentation", cites: ["164.509(d)"],
    plain: "If, relying on a facially valid attestation, the entity discovers that a representation in it was materially false, it must stop.",
    of: [[A, "PURSUANT_TO", AT], [A, "WITH", "MaterialFalsityDiscovered"]], gen: [[A, "NEEDS", "CeaseUse"]] });
  const at = (t = "att1") => [[t, "IS", "Attestation"], ...ACORE.map(([e]) => [t, "HAS_ELEMENT", e])];
  for (const p of ["HealthOversight", "JudicialProceeding", "LawEnforcement", "DecedentIdentification"])
    ex(`AttestationRequired_${p}`, { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "ReproductiveHealthCareInformation"], ["d1", "FOR", p]], expect: [["d1", "NEEDS", "AttestationRequirement"]] });
  ex("AttestationValid", { says: at(), expect: [["att1", "HAS_STATUS", "Valid"]] });
  for (const [e] of ACORE) ex(`AttestationLacks_${e}`, { says: at().filter(x => x[2] !== e), expect: [["att1", "HAS_DEFECT", "Incomplete"], ["att1", "HAS_STATUS", "Defective"]], not: [["att1", "HAS_STATUS", "Valid"]] });
  for (const x of ["UnrequiredElement", "KnownFalse", "UnbelievablePurposeStatement", "Incomplete"]) ex(`AttestationDefect_${x}`, { says: [...at(), ["att1", "HAS_DEFECT", x]], expect: [["att1", "HAS_STATUS", "Defective"]] });
  ex("AttestationCompound", { says: [...at(), ["auth9", "IS", "Authorization"], ["att1", "COMBINED_WITH", "auth9"]], expect: [["att1", "HAS_DEFECT", "ImproperlyCompound"]], not: [["att1", "HAS_STATUS", "Valid"]] });
  ex("AttestationDefect_ImproperlyCompound", { says: [...at(), ["auth9", "IS", "Authorization"], ["att1", "COMBINED_WITH", "auth9"]], expect: [["att1", "HAS_STATUS", "Defective"]] });
  ex("AttestationObtained", { says: [...at(), ["d1", "IS", "Disclosure"], ["d1", "OF", "ReproductiveHealthCareInformation"], ["d1", "FOR", "LawEnforcement"], ["d1", "PURSUANT_TO", "att1"]], expect: [["d1", "NEEDS", "AttestationRequirement"], ["d1", "WITH", "AttestationObtained"]] });
  ex("RelianceOnDefectiveAttestation", { says: [...at(), ["att1", "HAS_DEFECT", "KnownFalse"], ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "att1"]], expect: [["d1", "PROHIBITED_UNDER", "S164_509_a_2"]], not: [["d1", "WITH", "AttestationObtained"]] });
  ex("AttestationMisrepresentation", { says: [...at(), ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "att1"], ["d1", "WITH", "MaterialFalsityDiscovered"]], expect: [["d1", "NEEDS", "CeaseUse"]] });

  // ---------------------------------------------------------------- § 164.510 agree or object
  const PRV = "p:CoveredHealthCareProvider";
  rule({ name: "DirectoryNeedsOpportunity", cites: ["164.510", "164.510(a)(2)"],
    plain: "Before listing someone in a facility directory, the provider must tell them what it will include and to whom, and let them restrict or prohibit it.",
    of: [[A, "FOR", "FacilityDirectory"]], gen: [[A, "NEEDS", "OpportunityToAgreeOrObject"]] });
  rule({ name: "DirectoryObjected", cites: ["164.510(a)(1)", "164.510(a)(2)"],
    plain: "A directory use or disclosure the individual objected to is not permitted.",
    of: [[A, "FOR", "FacilityDirectory"], [A, "WITH", "IndividualObjected"]], gen: [[A, "PROHIBITED_UNDER", P("164.510(a)(1)")]] });
  rule({ name: "DirectoryMaintain", cites: ["164.510(a)(1)", "164.510(a)(1)(i)", "164.510(a)(1)(i)(A)", "164.510(a)(1)(i)(B)", "164.510(a)(1)(i)(C)", "164.510(a)(1)(i)(D)"],
    plain: "Unless the individual objected, a covered provider may keep a directory of name, location in the facility, general condition and religious affiliation.",
    of: [["a:Use", "BY", PRV], ["a:Use", "FOR", "FacilityDirectory"], ["a:Use", "OF", "DirectoryInformation"], ["a:Use", "WITH", "OpportunityGiven"], ["NOT", "a:Use", "WITH", "IndividualObjected"]], gen: [["a:Use", "PERMITTED_UNDER", P("164.510(a)(1)(i)")]] });
  rule({ name: "DirectoryToClergy", cites: ["164.510(a)(1)(ii)", "164.510(a)(1)(ii)(A)"],
    plain: "Directory information, religious affiliation included, may go to members of the clergy.",
    of: [[D, "BY", PRV], [D, "FOR", "FacilityDirectory"], [D, "TO", "c:Clergy"], [D, "WITH", "OpportunityGiven"], ["NOT", D, "WITH", "IndividualObjected"]], gen: [[D, "PERMITTED_UNDER", P("164.510(a)(1)(ii)")]] });
  rule({ name: "DirectoryByName", cites: ["164.510(a)(1)(ii)", "164.510(a)(1)(ii)(B)"],
    plain: "Directory information, except religious affiliation, may go to anyone who asks for the individual by name.",
    of: [[D, "BY", PRV], [D, "FOR", "FacilityDirectory"], [D, "WITH", "AskedByName"], [D, "WITH", "OpportunityGiven"], ["NOT", D, "WITH", "IndividualObjected"], ["NOT", D, "OF", "ReligiousAffiliation"]], gen: [[D, "PERMITTED_UNDER", P("164.510(a)(1)(ii)")]] });
  rule({ name: "DirectoryEmergency", cites: ["164.510(a)(3)(i)", "164.510(a)(3)(i)(A)", "164.510(a)(3)(i)(B)", "164.510(a)(3)(ii)"],
    plain: "If incapacity or emergency treatment makes the opportunity to object impracticable, the provider may list the individual consistent with any known preference and in their best interest, and must offer the chance to object once it can.",
    of: [[A, "BY", PRV], [A, "FOR", "FacilityDirectory"], [A, "WITH", "IndividualIncapacitated"], [A, "WITH", "NotInconsistentWithKnownPreference"], [A, "WITH", "ProfessionalJudgment"]],
    gen: [[A, "PERMITTED_UNDER", P("164.510(a)(3)(i)")], [A, "NEEDS", "LaterOpportunityToObject"]] });
  const dir = [["er", "IS", "CoveredHealthCareProvider"], ["d1", "IS", "Disclosure"], ["d1", "BY", "er"], ["d1", "FOR", "FacilityDirectory"]];
  ex("DirectoryNeedsOpportunity", { says: dir, expect: [["d1", "NEEDS", "OpportunityToAgreeOrObject"]] });
  ex("DirectoryObjected", { says: [...dir, ["d1", "WITH", "IndividualObjected"]], expect: [["d1", "PROHIBITED_UNDER", "S164_510_a_1"]] });
  ex("DirectoryMaintain", { says: [["er", "IS", "CoveredHealthCareProvider"], ["u1", "IS", "Use"], ["u1", "BY", "er"], ["u1", "FOR", "FacilityDirectory"], ["u1", "OF", "DirectoryInformation"], ["u1", "WITH", "OpportunityGiven"]], expect: [["u1", "PERMITTED_UNDER", "S164_510_a_1_i"]] });
  ex("DirectoryToClergy", { says: [...dir, ["rev", "IS", "Clergy"], ["d1", "TO", "rev"], ["d1", "OF", "ReligiousAffiliation"], ["d1", "WITH", "OpportunityGiven"]], expect: [["d1", "PERMITTED_UNDER", "S164_510_a_1_ii"]] });
  ex("DirectoryByName", { says: [...dir, ["d1", "WITH", "AskedByName"], ["d1", "WITH", "OpportunityGiven"], ["d1", "OF", "DirectoryInformation"]], expect: [["d1", "PERMITTED_UNDER", "S164_510_a_1_ii"]] });
  ex("DirectoryByName", { title: "religious affiliation to a caller", says: [...dir, ["d1", "WITH", "AskedByName"], ["d1", "WITH", "OpportunityGiven"], ["d1", "OF", "ReligiousAffiliation"]], not: [["d1", "PERMITTED_UNDER", "S164_510_a_1_ii"]] });
  ex("DirectoryEmergency", { says: [...dir, ["d1", "WITH", "IndividualIncapacitated"], ["d1", "WITH", "NotInconsistentWithKnownPreference"], ["d1", "WITH", "ProfessionalJudgment"]], expect: [["d1", "PERMITTED_UNDER", "S164_510_a_3_i"], ["d1", "NEEDS", "LaterOpportunityToObject"]] });

  for (const [p, n] of [["InvolvementInCare", "i"], ["NotifyFamily", "ii"]]) {
    const who = n === "i" ? "a family member, relative, close friend or anyone the individual identifies, what bears on their involvement in care or payment" : "a family member, personal representative or person responsible for care, the individual's location, general condition or death";
    rule({ name: `${p}_NeedsOpportunity`, cites: ["164.510", `164.510(b)(1)(${n})`],
      plain: `A disclosure to ${who.split(",")[0]} for ${n === "i" ? "involvement in care" : "notification"} needs the individual's agreement or a chance to object, unless (b)(3) applies.`,
      of: [[D, "FOR", p]], gen: [[D, "NEEDS", "OpportunityToAgreeOrObject"]] });
    for (const [w, k] of [["IndividualAgreed", "i"], ["IndividualNotObjecting", "ii"], ["InferredNoObjection", "iii"]])
      rule({ name: `${p}_Present_${k}`, cites: ["164.502(a)(1)(v)", `164.510(b)(1)(${n})`, "164.510(b)(2)", `164.510(b)(2)(${k})`],
        plain: `With the individual present, a covered entity may disclose to ${who} if it ${{ i: "obtains their agreement", ii: "gives them the opportunity to object and they do not", iii: "reasonably infers, in professional judgment, that they do not object" }[k]}.`,
        of: [[D, "BY", "e:CoveredEntity"], [D, "FOR", p], [D, "WITH", "IndividualPresent"], [D, "WITH", w], ["NOT", D, "WITH", "IndividualObjected"]], gen: [[D, "PERMITTED_UNDER", P("164.510(b)(2)")]] });
    rule({ name: `${p}_Absent`, cites: [`164.510(b)(1)(${n})`, "164.510(b)(3)"],
      plain: `If the individual is absent or incapacitated, or in an emergency, the entity may in professional judgment disclose to ${who.split(",")[0]} what is directly relevant, if it is in their best interest.`,
      of: [[D, "BY", "e:CoveredEntity"], [D, "FOR", p], [D, "WITH", "IndividualIncapacitated"], [D, "WITH", "ProfessionalJudgment"], [D, "WITH", "BestInterest"], ["NOT", D, "WITH", "IndividualPresent"]], gen: [[D, "PERMITTED_UNDER", P("164.510(b)(3)")]] });
    rule({ name: `${p}_Objected`, cites: [`164.510(b)(1)(${n})`, "164.510(b)(2)"],
      plain: `If the individual objects, the covered entity may not make the disclosure ${n === "i" ? "to people involved in their care" : "for notification"}.`,
      of: [[D, "FOR", p], [D, "WITH", "IndividualObjected"]], gen: [[D, "PROHIBITED_UNDER", P("164.510(b)(2)")]] });
    const fam = [["clinic", "IS", "CoveredHealthCareProvider"], ["sis", "IS", "FamilyMember"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "sis"], ["d1", "FOR", p]];
    ex(`${p}_NeedsOpportunity`, { says: fam, expect: [["d1", "NEEDS", "OpportunityToAgreeOrObject"]], not: [["d1", "PERMITTED_UNDER", "S164_510_b_2"]] });
    for (const [w, k] of [["IndividualAgreed", "i"], ["IndividualNotObjecting", "ii"], ["InferredNoObjection", "iii"]])
      ex(`${p}_Present_${k}`, { says: [...fam, ["d1", "WITH", "IndividualPresent"], ["d1", "WITH", w]], expect: [["d1", "PERMITTED_UNDER", "S164_510_b_2"]] });
    ex(`${p}_Absent`, { says: [...fam, ["d1", "WITH", "IndividualIncapacitated"], ["d1", "WITH", "ProfessionalJudgment"], ["d1", "WITH", "BestInterest"]], expect: [["d1", "PERMITTED_UNDER", "S164_510_b_3"]] });
    ex(`${p}_Objected`, { says: [...fam, ["d1", "WITH", "IndividualPresent"], ["d1", "WITH", "IndividualAgreed"], ["d1", "WITH", "IndividualObjected"]], expect: [["d1", "PROHIBITED_UNDER", "S164_510_b_2"]], not: [["d1", "PERMITTED_UNDER", "S164_510_b_2"]] });
  }
  rule({ name: "DisasterRelief", cites: ["164.510(b)(4)", "164.510(b)(1)(ii)"],
    plain: "A covered entity may disclose PHI to an entity authorized to assist in disaster relief, to coordinate notification; the agree-or-object requirements apply only so far as they do not interfere with the emergency response.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "r:DisasterReliefEntity"], [D, "FOR", "DisasterRelief"]], gen: [[D, "PERMITTED_UNDER", P("164.510(b)(4)")]] });
  rule({ name: "DisasterReliefNeedsOpportunity", cites: ["164.510(b)(4)"],
    plain: "Unless honoring them would interfere with responding to the emergency, disaster-relief disclosures still need the agree-or-object steps.",
    of: [[D, "FOR", "DisasterRelief"], ["NOT", D, "WITH", "RequirementsWouldInterfere"]], gen: [[D, "NEEDS", "OpportunityToAgreeOrObject"]] });
  rule({ name: "DeceasedInvolved", cites: ["164.510(b)(5)", "164.510(b)(1)(i)"],
    plain: "After death, a covered entity may disclose to family or others who were involved in the individual's care or payment what is relevant to that involvement, unless inconsistent with a known prior preference.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "ABOUT", "i:DeceasedIndividual"], [D, "TO", "f:Person"], ["f:Person", "CIRCUMSTANCE", "InvolvedInCare"], ["NOT", D, "WITH", "InconsistentWithPriorPreference"]], gen: [[D, "PERMITTED_UNDER", P("164.510(b)(5)")]] });
  const rc = [["clinic", "IS", "CoveredHealthCareProvider"], ["redcross", "IS", "DisasterReliefEntity"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "redcross"], ["d1", "FOR", "DisasterRelief"]];
  ex("DisasterRelief", { says: rc, expect: [["d1", "PERMITTED_UNDER", "S164_510_b_4"]] });
  ex("DisasterReliefNeedsOpportunity", { says: rc, expect: [["d1", "NEEDS", "OpportunityToAgreeOrObject"]] });
  ex("DisasterReliefNeedsOpportunity", { title: "would interfere with the response", says: [...rc, ["d1", "WITH", "RequirementsWouldInterfere"]], not: [["d1", "NEEDS", "OpportunityToAgreeOrObject"]] });
  const dec = [["clinic", "IS", "CoveredHealthCareProvider"], ["grandpa", "IS", "DeceasedIndividual"], ["aunt", "IS", "FamilyMember"], ["aunt", "CIRCUMSTANCE", "InvolvedInCare"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "ABOUT", "grandpa"], ["d1", "TO", "aunt"]];
  ex("DeceasedInvolved", { says: dec, expect: [["d1", "PERMITTED_UNDER", "S164_510_b_5"]] });
  ex("DeceasedInvolved", { title: "against his known wishes", says: [...dec, ["d1", "WITH", "InconsistentWithPriorPreference"]], not: [["d1", "PERMITTED_UNDER", "S164_510_b_5"]] });
}
