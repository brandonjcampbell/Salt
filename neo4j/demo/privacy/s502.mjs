// § 164.502 Uses and disclosures of protected health information: general rules.
export function s502(m) {
  const { rule, ex, thing, kind, P, defines } = m;
  for (const k of ["ReasonableSafeguards", "AuthorityUnderLaw", "BeliefBasedOnReproductiveCare", "InconsistentWithNotice", "MoreThanFiftyYearsSinceDeath",
    "MergerOrTransfer", "MedicalAppropriateness", "LongTermCarePolicy"]) thing(k, "Circumstance");
  thing("ReidentifiedInformation", "InformationKind"); thing("PrivacyRule", "Requirement");
  kind("WhistleblowerRecipient", "Party");
  for (const k of ["HealthOversightAgency", "PublicHealthAuthority", "AccreditationOrganization", "Attorney"]) kind(k, "WhistleblowerRecipient");
  const A = "a:Act", D = "a:Disclosure";

  // (a) the standard: no use or disclosure except as permitted or required. It applies to every act on PHI.
  rule({ name: "PHI_IsGoverned", cites: ["164.502(a)"],
    plain: "Every use or disclosure of protected health information is governed by the Privacy Rule: it may happen only as this subpart permits or requires. (Whether one does is read from the permissions it has and the prohibitions it meets.)",
    of: [[A, "OF", "PHI"]], gen: [[A, "SUBJECT_TO", "PrivacyRule"]] });
  ex("PHI_IsGoverned", { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "PHI"]], expect: [["d1", "SUBJECT_TO", "PrivacyRule"]] });

  // (a)(1)(i) to the individual
  rule({ name: "ToTheIndividual", cites: ["164.502(a)(1)", "164.502(a)(1)(i)"],
    plain: "A covered entity may disclose an individual's protected health information to that individual.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "i:Individual"], [D, "ABOUT", "i:Individual"]], gen: [[D, "PERMITTED_UNDER", P("164.502(a)(1)(i)")]] });
  ex("ToTheIndividual", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["ann", "IS", "Individual"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "ann"], ["d1", "ABOUT", "ann"]],
    expect: [["d1", "PERMITTED_UNDER", "S164_502_a_1_i"]] });
  ex("ToTheIndividual", { title: "to someone else, about the individual: not this permission", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["ann", "IS", "Individual"], ["bob", "IS", "Individual"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "bob"], ["d1", "ABOUT", "ann"]],
    not: [["d1", "PERMITTED_UNDER", "S164_502_a_1_i"]] });

  // (a)(1)(iii) incidental
  rule({ name: "IncidentalUse", cites: ["164.502(a)(1)(iii)"],
    plain: "A use or disclosure incidental to a permitted one is permitted, if the entity applied minimum necessary and reasonable safeguards to the permitted one.",
    of: [[A, "FOR", "IncidentalUse"], [A, "WITH", "ReasonableSafeguards"], [A, "WITH", "MinimumNecessaryApplies"]], gen: [[A, "PERMITTED_UNDER", P("164.502(a)(1)(iii)")]] });
  ex("IncidentalUse", { says: [["u1", "IS", "Use"], ["u1", "FOR", "IncidentalUse"], ["u1", "WITH", "ReasonableSafeguards"], ["u1", "WITH", "MinimumNecessaryApplies"]], expect: [["u1", "PERMITTED_UNDER", "S164_502_a_1_iii"]] });
  ex("IncidentalUse", { title: "without safeguards", says: [["u1", "IS", "Use"], ["u1", "FOR", "IncidentalUse"], ["u1", "WITH", "MinimumNecessaryApplies"]], not: [["u1", "PERMITTED_UNDER", "S164_502_a_1_iii"]] });

  // (a)(1)(iv) a valid authorization
  rule({ name: "PursuantToAuthorization", cites: ["164.502(a)(1)(iv)", "164.508(a)(1)"],
    plain: "A use or disclosure made pursuant to, and consistent with, a valid authorization is permitted (genetic information for underwriting stays prohibited whatever is signed).",
    of: [[A, "PURSUANT_TO", "d:Authorization"], ["d:Authorization", "HAS_STATUS", "Valid"]], gen: [[A, "PERMITTED_UNDER", P("164.502(a)(1)(iv)")]] });
  ex("PursuantToAuthorization", { says: [["auth1", "IS", "Authorization"], ...["DescriptionOfInformation", "WhoMayDisclose", "WhoMayReceive", "DescriptionOfPurpose", "ExpirationDateOrEvent", "SignatureAndDate", "RightToRevokeStatement", "ConditioningStatement", "RedisclosureStatement", "PlainLanguage"].map(e => ["auth1", "HAS_ELEMENT", e]),
    ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "auth1"]], expect: [["auth1", "HAS_STATUS", "Valid"], ["d1", "PERMITTED_UNDER", "S164_502_a_1_iv"]] });

  // (a)(2) required disclosures
  rule({ name: "RequiredToIndividual", cites: ["164.502(a)(2)", "164.502(a)(2)(i)"],
    plain: "A covered entity must disclose to an individual what the individual requests under the rights of access (164.524) or accounting (164.528).",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "i:Individual"], [D, "ABOUT", "i:Individual"], [D, "FOR", "RespondToIndividual"]], gen: [[D, "REQUIRED_UNDER", P("164.502(a)(2)(i)")]] });
  ex("RequiredToIndividual", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["ann", "IS", "Individual"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "ann"], ["d1", "ABOUT", "ann"], ["d1", "FOR", "RespondToIndividual"]], expect: [["d1", "REQUIRED_UNDER", "S164_502_a_2_i"]] });
  rule({ name: "RequiredToSecretary", cites: ["164.502(a)(2)(ii)"],
    plain: "A covered entity must disclose to the Secretary what is required to investigate or determine its compliance.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "s:Secretary"], [D, "FOR", "ComplianceInvestigation"]], gen: [[D, "REQUIRED_UNDER", P("164.502(a)(2)(ii)")]] });
  ex("RequiredToSecretary", { says: [["plan", "IS", "HealthPlan"], ["hhsocr", "IS", "Secretary"], ["d1", "IS", "Disclosure"], ["d1", "BY", "plan"], ["d1", "TO", "hhsocr"], ["d1", "FOR", "ComplianceInvestigation"]], expect: [["d1", "REQUIRED_UNDER", "S164_502_a_2_ii"]] });

  // (a)(3), (a)(4) business associates
  rule({ name: "BusinessAssociatePermitted", cites: ["164.502(a)(3)"],
    plain: "A business associate may use or disclose PHI as its business associate contract permits or requires.",
    of: [[A, "BY", "b:BusinessAssociate"], [A, "WITH", "ConsistentWithBAContract"]], gen: [[A, "PERMITTED_UNDER", P("164.502(a)(3)")]] });
  ex("BusinessAssociatePermitted", { says: [["billing", "IS", "BusinessAssociate"], ["u1", "IS", "Use"], ["u1", "BY", "billing"], ["u1", "WITH", "ConsistentWithBAContract"]], expect: [["u1", "PERMITTED_UNDER", "S164_502_a_3"]] });
  rule({ name: "BusinessAssociateRequiredByLaw", cites: ["164.502(a)(3)"],
    plain: "A business associate may also use or disclose PHI as required by law.",
    of: [[A, "BY", "b:BusinessAssociate"], [A, "WITH", "RequiredByLaw"]], gen: [[A, "PERMITTED_UNDER", P("164.502(a)(3)")]] });
  ex("BusinessAssociateRequiredByLaw", { says: [["billing", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "BY", "billing"], ["d1", "WITH", "RequiredByLaw"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_a_3"]] });
  rule({ name: "BusinessAssociateToSecretary", cites: ["164.502(a)(4)", "164.502(a)(4)(i)"],
    plain: "A business associate must disclose PHI to the Secretary when required to investigate its compliance.",
    of: [[D, "BY", "b:BusinessAssociate"], [D, "TO", "s:Secretary"], [D, "FOR", "ComplianceInvestigation"]], gen: [[D, "REQUIRED_UNDER", P("164.502(a)(4)(i)")]] });
  ex("BusinessAssociateToSecretary", { says: [["billing", "IS", "BusinessAssociate"], ["hhsocr", "IS", "Secretary"], ["d1", "IS", "Disclosure"], ["d1", "BY", "billing"], ["d1", "TO", "hhsocr"], ["d1", "FOR", "ComplianceInvestigation"]], expect: [["d1", "REQUIRED_UNDER", "S164_502_a_4_i"]] });
  rule({ name: "BusinessAssociateElectronicCopy", cites: ["164.502(a)(4)(ii)"],
    plain: "A business associate must disclose PHI to the covered entity or the individual as needed for the individual's request for an electronic copy.",
    of: [[D, "BY", "b:BusinessAssociate"], [D, "FOR", "RespondToIndividual"]], gen: [[D, "REQUIRED_UNDER", P("164.502(a)(4)(ii)")]] });
  ex("BusinessAssociateElectronicCopy", { says: [["portal", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "BY", "portal"], ["d1", "FOR", "RespondToIndividual"]], expect: [["d1", "REQUIRED_UNDER", "S164_502_a_4_ii"]] });

  // (a)(5)(i) genetic information for underwriting
  defines("164.502(a)(5)(i)(A)", "Underwriting"); for (const n of [1, 2, 3, 4]) defines(`164.502(a)(5)(i)(A)(${n})`, "Underwriting"); defines("164.502(a)(5)(i)(B)", "MedicalAppropriateness");
  rule({ name: "GeneticUnderwriting", cites: ["164.502(a)(5)(i)", "164.502(a)(5)(i)(A)", "164.502(a)(5)(i)(B)"],
    plain: "A health plan may not use or disclose genetic information for underwriting (eligibility, premiums, pre-existing condition exclusions, renewals), whatever any other provision says. Long-term care policies are outside this; a determination of medical appropriateness is not underwriting.",
    of: [[A, "BY", "h:HealthPlan"], [A, "OF", "GeneticInformation"], [A, "FOR", "Underwriting"], ["NOT", A, "WITH", "LongTermCarePolicy"]], gen: [[A, "PROHIBITED_UNDER", P("164.502(a)(5)(i)")]] });
  ex("GeneticUnderwriting", { says: [["plan", "IS", "HealthPlan"], ["u1", "IS", "Use"], ["u1", "BY", "plan"], ["u1", "OF", "GeneticInformation"], ["u1", "FOR", "Underwriting"]], expect: [["u1", "PROHIBITED_UNDER", "S164_502_a_5_i"]] });
  ex("GeneticUnderwriting", { title: "a long-term care policy", says: [["plan", "IS", "HealthPlan"], ["u1", "IS", "Use"], ["u1", "BY", "plan"], ["u1", "OF", "GeneticInformation"], ["u1", "FOR", "Underwriting"], ["u1", "WITH", "LongTermCarePolicy"]], not: [["u1", "PROHIBITED_UNDER", "S164_502_a_5_i"]] });

  // (a)(5)(ii) sale
  for (const n of ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"]) P(`164.502(a)(5)(ii)(B)(2)(${n})`);
  rule({ name: "SaleOfPHI", cites: ["164.502(a)(5)(ii)", "164.502(a)(5)(ii)(B)", "164.502(a)(5)(ii)(B)(1)", "164.502(a)(5)(ii)(B)(2)",
      "164.502(a)(5)(ii)(B)(2)(i)", "164.502(a)(5)(ii)(B)(2)(ii)", "164.502(a)(5)(ii)(B)(2)(iii)", "164.502(a)(5)(ii)(B)(2)(iv)", "164.502(a)(5)(ii)(B)(2)(v)",
      "164.502(a)(5)(ii)(B)(2)(vi)", "164.502(a)(5)(ii)(B)(2)(vii)", "164.502(a)(5)(ii)(B)(2)(viii)"],
    plain: "A disclosure in exchange for remuneration from the recipient is a sale of PHI, unless it is for public health, treatment or payment, a merger, a business associate's work, the individual's own request, required by law, or the only payment is a reasonable cost-based fee.",
    of: [[D, "WITH", "Remuneration"], ["NOT", D, "WITH", "CostBasedFeeOnly"], ["NOT", D, "FOR", "PublicHealth"], ["NOT", D, "FOR", "Treatment"], ["NOT", D, "FOR", "Payment"],
      ["NOT", D, "FOR", "MergerOrTransfer"], ["NOT", D, "WITH", "ConsistentWithBAContract"], ["NOT", D, "FOR", "RespondToIndividual"], ["NOT", D, "WITH", "RequiredByLaw"]],
    gen: [[D, "FOR", "Sale"]] });
  ex("SaleOfPHI", { says: [["d1", "IS", "Disclosure"], ["d1", "WITH", "Remuneration"]], expect: [["d1", "FOR", "Sale"]] });
  ex("SaleOfPHI", { title: "research at a cost-based fee is not a sale", says: [["d1", "IS", "Disclosure"], ["d1", "WITH", "Remuneration"], ["d1", "FOR", "Research"], ["d1", "WITH", "CostBasedFeeOnly"]], not: [["d1", "FOR", "Sale"]] });
  rule({ name: "SaleNeedsAuthorization", cites: ["164.502(a)(5)(ii)(A)", "164.508(a)(4)(i)"],
    plain: "A sale of PHI needs the individual's authorization, and the authorization must say that the covered entity is paid.",
    of: [[D, "FOR", "Sale"]], gen: [[D, "NEEDS", "AuthorizationRequirement"], [D, "NEEDS", "RemunerationStatement"]] });
  ex("SaleNeedsAuthorization", { says: [["d1", "IS", "Disclosure"], ["d1", "WITH", "Remuneration"]], expect: [["d1", "NEEDS", "AuthorizationRequirement"]] });

  // (a)(5)(iii) reproductive health care
  defines("164.502(a)(5)(iii)(D)", "ReproductiveHealthCareInformation");
  rule({ name: "ReproductiveCarePresumedLawful", cites: ["164.502(a)(5)(iii)(C)", "164.502(a)(5)(iii)(C)(1)", "164.502(a)(5)(iii)(C)(2)", "164.502(a)(5)(iii)(B)(3)"],
    plain: "Reproductive health care provided by someone else is presumed lawful unless the entity has actual knowledge, or the requester supplies a substantial factual basis, that it was not.",
    of: [[A, "OF", "ReproductiveHealthCareInformation"], ["NOT", A, "WITH", "ActualKnowledgeUnlawful"], ["NOT", A, "WITH", "SubstantialFactualBasisUnlawful"]], gen: [[A, "WITH", "PresumptionApplies"]] });
  ex("ReproductiveCarePresumedLawful", { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "ReproductiveHealthCareInformation"]], expect: [["d1", "WITH", "PresumptionApplies"]] });
  for (const [purpose, n] of [["InvestigateReproductiveHealthCare", 1], ["ImposeLiabilityForReproductiveHealthCare", 2], ["IdentifyForReproductiveHealthCareInvestigation", 3]]) {
    for (const [basis, b] of [["LawfulReproductiveHealthCare", "(1)"], ["PresumptionApplies", "(3)"]]) {
      const name = `ReproductiveCareProhibited_${n}_${basis === "PresumptionApplies" ? "Presumed" : "Lawful"}`;
      rule({ name, cites: ["164.502(a)(5)(iii)(A)", `164.502(a)(5)(iii)(A)(${n})`, "164.502(a)(5)(iii)(B)", `164.502(a)(5)(iii)(B)${b}`, ...(b === "(1)" ? ["164.502(a)(5)(iii)(B)(2)"] : [])],
        plain: `A covered entity or business associate may not use or disclose PHI ${n === 1 ? "to investigate" : n === 2 ? "to impose liability on" : "to identify"} anyone for the mere act of seeking, obtaining, providing or facilitating reproductive health care that was lawful${b === "(3)" ? " (or is presumed lawful)" : ""}.`,
        of: [[A, "FOR", purpose], [A, "WITH", basis]], gen: [[A, "PROHIBITED_UNDER", P("164.502(a)(5)(iii)(A)")]] });
    }
  }
  ex("ReproductiveCareProhibited_1_Presumed", { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "ReproductiveHealthCareInformation"], ["d1", "FOR", "InvestigateReproductiveHealthCare"]], expect: [["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });
  ex("ReproductiveCareProhibited_1_Presumed", { title: "with a substantial factual basis that the care was unlawful", says: [["d1", "IS", "Disclosure"], ["d1", "OF", "ReproductiveHealthCareInformation"], ["d1", "FOR", "InvestigateReproductiveHealthCare"], ["d1", "WITH", "SubstantialFactualBasisUnlawful"]], not: [["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });
  ex("ReproductiveCareProhibited_2_Lawful", { says: [["d1", "IS", "Disclosure"], ["d1", "FOR", "ImposeLiabilityForReproductiveHealthCare"], ["d1", "WITH", "LawfulReproductiveHealthCare"]], expect: [["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });
  ex("ReproductiveCareProhibited_3_Lawful", { says: [["d1", "IS", "Disclosure"], ["d1", "FOR", "IdentifyForReproductiveHealthCareInvestigation"], ["d1", "WITH", "LawfulReproductiveHealthCare"]], expect: [["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });
  for (const n of [2, 3]) ex(`ReproductiveCareProhibited_${n}_Presumed`, { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "ReproductiveHealthCareInformation"], ["d1", "FOR", n === 2 ? "ImposeLiabilityForReproductiveHealthCare" : "IdentifyForReproductiveHealthCareInvestigation"]], expect: [["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });
  ex("ReproductiveCareProhibited_1_Lawful", { says: [["d1", "IS", "Disclosure"], ["d1", "FOR", "InvestigateReproductiveHealthCare"], ["d1", "WITH", "LawfulReproductiveHealthCare"]], expect: [["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });

  // (b) minimum necessary, and where it does not apply
  rule({ name: "MinimumNecessaryApplies", cites: ["164.502(b)"],
    plain: "Every use, disclosure or request of PHI is subject to minimum necessary: reasonable efforts to limit it to what the purpose needs, unless one of the exemptions in (b)(2) applies.",
    of: [[A, "OF", "PHI"]], gen: [[A, "SUBJECT_TO", "MinimumNecessary"]] });
  ex("MinimumNecessaryApplies", { says: [["u1", "IS", "Use"], ["u1", "OF", "PHI"]], expect: [["u1", "SUBJECT_TO", "MinimumNecessary"]] });
  const exempt = [
    ["MinNecExempt_Treatment", "164.502(b)(2)(i)", "disclosures to, or requests by, a health care provider for treatment", [[A, "TO", "p:HealthCareProvider"], [A, "FOR", "Treatment"]]],
    ["MinNecExempt_Individual", "164.502(b)(2)(ii)", "uses or disclosures to the individual", [[A, "TO", "i:Individual"], [A, "ABOUT", "i:Individual"]]],
    ["MinNecExempt_Authorization", "164.502(b)(2)(iii)", "uses or disclosures pursuant to an authorization", [[A, "PURSUANT_TO", "d:Authorization"]]],
    ["MinNecExempt_Secretary", "164.502(b)(2)(iv)", "disclosures to the Secretary for compliance", [[A, "TO", "s:Secretary"]]],
    ["MinNecExempt_RequiredByLaw", "164.502(b)(2)(v)", "uses or disclosures required by law", [[A, "WITH", "RequiredByLaw"]]],
    ["MinNecExempt_Compliance", "164.502(b)(2)(vi)", "uses or disclosures required for compliance with this subchapter", [[A, "FOR", "ComplianceInvestigation"]]],
  ];
  for (const [name, cfr, what, of] of exempt) rule({ name, cites: ["164.502(b)(2)", cfr], plain: `Minimum necessary does not apply to ${what}.`, of, gen: [[A, "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_Treatment", { says: [["drjones", "IS", "HealthCareProvider"], ["d1", "IS", "Disclosure"], ["d1", "TO", "drjones"], ["d1", "FOR", "Treatment"]], expect: [["d1", "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_Treatment", { title: "a provider, for payment: not exempt", says: [["drjones", "IS", "HealthCareProvider"], ["d1", "IS", "Disclosure"], ["d1", "TO", "drjones"], ["d1", "FOR", "Payment"]], not: [["d1", "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_Individual", { says: [["ann", "IS", "Individual"], ["d1", "IS", "Disclosure"], ["d1", "TO", "ann"], ["d1", "ABOUT", "ann"]], expect: [["d1", "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_Authorization", { says: [["auth1", "IS", "Authorization"], ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "auth1"]], expect: [["d1", "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_Secretary", { says: [["hhsocr", "IS", "Secretary"], ["d1", "IS", "Disclosure"], ["d1", "TO", "hhsocr"]], expect: [["d1", "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_RequiredByLaw", { says: [["d1", "IS", "Disclosure"], ["d1", "WITH", "RequiredByLaw"]], expect: [["d1", "EXEMPT_FROM", "MinimumNecessary"]] });
  ex("MinNecExempt_Compliance", { says: [["u1", "IS", "Use"], ["u1", "FOR", "ComplianceInvestigation"]], expect: [["u1", "EXEMPT_FROM", "MinimumNecessary"]] });

  // (c) agreed restriction: see rights.mjs (it reads the absence of 164.512 permissions, so it runs after them)

  // (d) de-identified information
  rule({ name: "CreateDeidentified", cites: ["164.502(d)(1)", "164.502(a)(1)(vi)", "164.502(a)(1)(vi)(A)"],
    plain: "A covered entity may use PHI to create de-identified information, or disclose it to a business associate for that purpose.",
    of: [[A, "FOR", "CreateDeidentifiedInformation"], [A, "BY", "e:CoveredEntity"]], gen: [[A, "PERMITTED_UNDER", P("164.502(d)(1)")]] });
  ex("CreateDeidentified", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"], ["u1", "FOR", "CreateDeidentifiedInformation"]], expect: [["u1", "PERMITTED_UNDER", "S164_502_d_1"]] });
  rule({ name: "DeidentifiedIsOutside", cites: ["164.502(d)(2)"],
    plain: "Information de-identified under 164.514(a) and (b) is not individually identifiable: the Privacy Rule does not apply to it.",
    of: [[A, "OF", "DeidentifiedInformation"]], gen: [[A, "EXEMPT_FROM", "PrivacyRule"]] });
  ex("DeidentifiedIsOutside", { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "DeidentifiedInformation"]], expect: [["d1", "EXEMPT_FROM", "PrivacyRule"]] });
  rule({ name: "ReidentificationCodeIsPHI", cites: ["164.502(d)(2)(i)"],
    plain: "Disclosing a code that lets de-identified information be re-identified is a disclosure of PHI.",
    of: [[D, "OF", "ReidentificationCode"]], gen: [[D, "OF", "PHI"]] });
  ex("ReidentificationCodeIsPHI", { says: [["d1", "IS", "Disclosure"], ["d1", "OF", "ReidentificationCode"]], expect: [["d1", "OF", "PHI"], ["d1", "SUBJECT_TO", "PrivacyRule"]] });
  rule({ name: "ReidentifiedIsPHI", cites: ["164.502(d)(2)(ii)"],
    plain: "Re-identified information is PHI again, and may be used or disclosed only as this subpart permits.",
    of: [[A, "OF", "ReidentifiedInformation"]], gen: [[A, "OF", "PHI"]] });
  ex("ReidentifiedIsPHI", { says: [["u1", "IS", "Use"], ["u1", "OF", "ReidentifiedInformation"]], expect: [["u1", "OF", "PHI"]] });

  // (e) business associates
  rule({ name: "ToBusinessAssociate", cites: ["164.502(e)(1)(i)"],
    plain: "A covered entity may disclose PHI to a business associate if it has satisfactory assurance the business associate will safeguard it.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "b:BusinessAssociate"], [D, "WITH", "SatisfactoryAssurances"]], gen: [[D, "PERMITTED_UNDER", P("164.502(e)(1)(i)")]] });
  rule({ name: "ToBusinessAssociateNeedsAssurances", cites: ["164.502(e)(1)(i)", "164.502(e)(1)(ii)"],
    plain: "A disclosure to a business associate (or by one to its subcontractor) needs satisfactory assurances first.",
    of: [[D, "TO", "b:BusinessAssociate"]], gen: [[D, "NEEDS", "SatisfactoryAssurancesRequirement"]] });
  rule({ name: "ToSubcontractor", cites: ["164.502(e)(1)(ii)"],
    plain: "A business associate may disclose PHI to a subcontractor if it has satisfactory assurances, under 164.504(e)(1)(i), that the subcontractor will safeguard it.",
    of: [[D, "BY", "b:BusinessAssociate"], [D, "TO", "s:Subcontractor"], [D, "WITH", "SatisfactoryAssurances"]], gen: [[D, "PERMITTED_UNDER", P("164.502(e)(1)(ii)")]] });
  rule({ name: "AssurancesDocumented", cites: ["164.502(e)(2)", "164.504(e)(1)(i)"],
    plain: "Satisfactory assurances are documented by a written business associate contract that meets 164.504(e).",
    of: [[D, "PURSUANT_TO", "c:BusinessAssociateContract"], ["c:BusinessAssociateContract", "HAS_STATUS", "Valid"]], gen: [[D, "WITH", "SatisfactoryAssurances"]] });
  ex("ToBusinessAssociate", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["billing", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "billing"], ["d1", "WITH", "SatisfactoryAssurances"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_e_1_i"]] });
  ex("ToBusinessAssociateNeedsAssurances", { says: [["billing", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "TO", "billing"]], expect: [["d1", "NEEDS", "SatisfactoryAssurancesRequirement"]], not: [["d1", "PERMITTED_UNDER", "S164_502_e_1_i"]] });
  ex("ToSubcontractor", { says: [["billing", "IS", "BusinessAssociate"], ["printer", "IS", "Subcontractor"], ["d1", "IS", "Disclosure"], ["d1", "BY", "billing"], ["d1", "TO", "printer"], ["d1", "WITH", "SatisfactoryAssurances"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_e_1_ii"]] });

  // (f) decedents
  rule({ name: "DecedentProtected", cites: ["164.502(f)"],
    plain: "A deceased individual's PHI is protected for 50 years after death.",
    of: [[A, "ABOUT", "i:DeceasedIndividual"], ["i:DeceasedIndividual", "CIRCUMSTANCE", "WithinFiftyYearsOfDeath"]], gen: [[A, "SUBJECT_TO", "PrivacyRule"]] });
  rule({ name: "DecedentAfterFiftyYears", cites: ["164.502(f)"],
    plain: "Fifty years after death, the Privacy Rule no longer protects a decedent's information.",
    of: [[A, "ABOUT", "i:DeceasedIndividual"], ["i:DeceasedIndividual", "CIRCUMSTANCE", "MoreThanFiftyYearsSinceDeath"]], gen: [[A, "EXEMPT_FROM", "PrivacyRule"]] });
  ex("DecedentProtected", { says: [["grandpa", "IS", "DeceasedIndividual"], ["grandpa", "CIRCUMSTANCE", "WithinFiftyYearsOfDeath"], ["d1", "IS", "Disclosure"], ["d1", "ABOUT", "grandpa"]], expect: [["d1", "SUBJECT_TO", "PrivacyRule"]] });
  ex("DecedentAfterFiftyYears", { says: [["ancestor", "IS", "DeceasedIndividual"], ["ancestor", "CIRCUMSTANCE", "MoreThanFiftyYearsSinceDeath"], ["d1", "IS", "Disclosure"], ["d1", "ABOUT", "ancestor"]], expect: [["d1", "EXEMPT_FROM", "PrivacyRule"]] });

  // (g) personal representatives
  const PR = "p:Person";
  rule({ name: "PersonalRepresentativeAdult", cites: ["164.502(g)(1)", "164.502(g)(2)"],
    plain: "Someone with authority under law to make health care decisions for an adult or emancipated minor is treated as the individual, unless the entity has elected otherwise under (g)(5).",
    of: [[PR, "REPRESENTS", "i:Individual"], [PR, "CIRCUMSTANCE", "AuthorityUnderLaw"], ["NOT", "i:Individual", "IS", "Minor"], ["NOT", "i:Individual", "IS", "DeceasedIndividual"], ["NOT", PR, "CIRCUMSTANCE", "NotInBestInterest"]],
    gen: [[PR, "STATUS", "TreatedAsIndividual"]] });
  rule({ name: "PersonalRepresentativeOfMinor", cites: ["164.502(g)(3)(i)"],
    plain: "A parent or guardian with authority under law is a minor's personal representative, except for care the minor consented to, could lawfully obtain alone, or that the parent agreed would be confidential.",
    of: [[PR, "REPRESENTS", "i:Minor"], [PR, "CIRCUMSTANCE", "AuthorityUnderLaw"], ["NOT", "i:Minor", "CIRCUMSTANCE", "MinorConsentedToCare"], ["NOT", "i:Minor", "CIRCUMSTANCE", "MinorMayConsentLawfully"], ["NOT", "i:Minor", "CIRCUMSTANCE", "AgreementOfConfidentiality"], ["NOT", PR, "CIRCUMSTANCE", "NotInBestInterest"]],
    gen: [[PR, "STATUS", "TreatedAsIndividual"]] });
  for (const [c, n] of [["MinorConsentedToCare", "A"], ["MinorMayConsentLawfully", "B"], ["AgreementOfConfidentiality", "C"]]) {
    rule({ name: `MinorActsForSelf_${n}`, cites: [`164.502(g)(3)(i)(${n})`],
      plain: n === "A" ? "Where the minor consented to the care and no other consent is required, the parent is not the personal representative for it: the minor acts as the individual."
        : n === "B" ? "Where the minor may lawfully obtain the care without a parent's consent and it was consented to, the parent is not the personal representative for it."
        : "Where the parent agreed to confidentiality between the provider and the minor, the parent is not the personal representative for that care.",
      of: [[PR, "REPRESENTS", "i:Minor"], ["i:Minor", "CIRCUMSTANCE", c]], gen: [[PR, "STATUS", "NotPersonalRepresentative"], ["i:Minor", "STATUS", "TreatedAsIndividual"]] });
  }
  rule({ name: "MinorStateLawPermits", cites: ["164.502(g)(3)(ii)", "164.502(g)(3)(ii)(A)"],
    plain: "Where State law permits it, a covered entity may disclose a minor's PHI to a parent even when the parent is not the personal representative.",
    of: [[D, "TO", "p:ParentOrGuardian"], [D, "ABOUT", "i:Minor"], [D, "WITH", "StateLawPermits"]], gen: [[D, "PERMITTED_UNDER", P("164.502(g)(3)(ii)(A)")]] });
  rule({ name: "MinorStateLawProhibits", cites: ["164.502(g)(3)(ii)(B)"],
    plain: "Where State law prohibits it, a covered entity may not disclose a minor's PHI to a parent.",
    of: [[D, "TO", "p:ParentOrGuardian"], [D, "ABOUT", "i:Minor"], [D, "WITH", "StateLawProhibits"]], gen: [[D, "PROHIBITED_UNDER", P("164.502(g)(3)(ii)(B)")]] });
  rule({ name: "MinorProfessionalJudgment", cites: ["164.502(g)(3)(ii)(C)"],
    plain: "Where State law is silent and the parent is not the personal representative, a licensed professional may decide in professional judgment to give or deny the parent access.",
    of: [[D, "TO", "p:ParentOrGuardian"], [D, "ABOUT", "i:Minor"], [D, "WITH", "ProfessionalJudgment"], ["NOT", D, "WITH", "StateLawProhibits"]], gen: [[D, "PERMITTED_UNDER", P("164.502(g)(3)(ii)(C)")]] });
  rule({ name: "PersonalRepresentativeOfDecedent", cites: ["164.502(g)(4)"],
    plain: "An executor or administrator with authority under law is the personal representative of a deceased individual.",
    of: [[PR, "REPRESENTS", "i:DeceasedIndividual"], [PR, "CIRCUMSTANCE", "AuthorityUnderLaw"]], gen: [[PR, "STATUS", "TreatedAsIndividual"]] });
  rule({ name: "ElectNotToTreat", cites: ["164.502(g)(5)", "164.502(g)(5)(i)", "164.502(g)(5)(i)(A)", "164.502(g)(5)(i)(A)(1)", "164.502(g)(5)(i)(A)(2)", "164.502(g)(5)(i)(B)", "164.502(g)(5)(ii)"],
    plain: "A covered entity may elect not to treat someone as a personal representative if it reasonably believes the individual has been or may be abused or endangered by them and judges it not in the individual's best interest; a belief based only on their providing reproductive health care at the individual's request is not reasonable.",
    of: [[PR, "REPRESENTS", "i:Individual"], [PR, "CIRCUMSTANCE", "AbuseOrEndangermentBelief"], [PR, "CIRCUMSTANCE", "NotInBestInterest"], ["NOT", PR, "CIRCUMSTANCE", "BeliefBasedOnReproductiveCare"]],
    gen: [[PR, "STATUS", "NotPersonalRepresentative"]] });
  rule({ name: "ToPersonalRepresentative", cites: ["164.502(g)(1)", "164.502(a)(1)(i)"],
    plain: "A disclosure to a personal representative about the individual they represent is a disclosure to the individual.",
    of: [[D, "TO", "p:Person"], [D, "ABOUT", "i:Individual"], ["p:Person", "REPRESENTS", "i:Individual"], ["p:Person", "STATUS", "TreatedAsIndividual"]], gen: [[D, "PERMITTED_UNDER", P("164.502(a)(1)(i)")]] });
  ex("PersonalRepresentativeAdult", { says: [["ann", "IS", "Individual"], ["sam", "IS", "Person"], ["sam", "REPRESENTS", "ann"], ["sam", "CIRCUMSTANCE", "AuthorityUnderLaw"]], expect: [["sam", "STATUS", "TreatedAsIndividual"]] });
  ex("ToPersonalRepresentative", { says: [["ann", "IS", "Individual"], ["sam", "IS", "Person"], ["sam", "REPRESENTS", "ann"], ["sam", "CIRCUMSTANCE", "AuthorityUnderLaw"], ["d1", "IS", "Disclosure"], ["d1", "TO", "sam"], ["d1", "ABOUT", "ann"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_a_1_i"]] });
  ex("PersonalRepresentativeOfMinor", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["mom", "REPRESENTS", "kid"], ["mom", "CIRCUMSTANCE", "AuthorityUnderLaw"]], expect: [["mom", "STATUS", "TreatedAsIndividual"]] });
  ex("MinorActsForSelf_A", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["mom", "REPRESENTS", "kid"], ["mom", "CIRCUMSTANCE", "AuthorityUnderLaw"], ["kid", "CIRCUMSTANCE", "MinorConsentedToCare"]], expect: [["mom", "STATUS", "NotPersonalRepresentative"], ["kid", "STATUS", "TreatedAsIndividual"]], not: [["mom", "STATUS", "TreatedAsIndividual"]] });
  ex("MinorActsForSelf_B", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["mom", "REPRESENTS", "kid"], ["kid", "CIRCUMSTANCE", "MinorMayConsentLawfully"]], expect: [["mom", "STATUS", "NotPersonalRepresentative"]] });
  ex("MinorActsForSelf_C", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["mom", "REPRESENTS", "kid"], ["kid", "CIRCUMSTANCE", "AgreementOfConfidentiality"]], expect: [["mom", "STATUS", "NotPersonalRepresentative"]] });
  ex("MinorStateLawPermits", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["d1", "IS", "Disclosure"], ["d1", "TO", "mom"], ["d1", "ABOUT", "kid"], ["d1", "WITH", "StateLawPermits"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_g_3_ii_A"]] });
  ex("MinorStateLawProhibits", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["d1", "IS", "Disclosure"], ["d1", "TO", "mom"], ["d1", "ABOUT", "kid"], ["d1", "WITH", "StateLawProhibits"]], expect: [["d1", "PROHIBITED_UNDER", "S164_502_g_3_ii_B"]], not: [["d1", "PERMITTED_UNDER", "S164_502_g_3_ii_C"]] });
  ex("MinorProfessionalJudgment", { says: [["kid", "IS", "Minor"], ["mom", "IS", "ParentOrGuardian"], ["d1", "IS", "Disclosure"], ["d1", "TO", "mom"], ["d1", "ABOUT", "kid"], ["d1", "WITH", "ProfessionalJudgment"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_g_3_ii_C"]] });
  ex("PersonalRepresentativeOfDecedent", { says: [["grandpa", "IS", "DeceasedIndividual"], ["exec", "IS", "ExecutorOrAdministrator"], ["exec", "REPRESENTS", "grandpa"], ["exec", "CIRCUMSTANCE", "AuthorityUnderLaw"]], expect: [["exec", "STATUS", "TreatedAsIndividual"]] });
  ex("ElectNotToTreat", { says: [["ann", "IS", "Individual"], ["sam", "IS", "Person"], ["sam", "REPRESENTS", "ann"], ["sam", "CIRCUMSTANCE", "AuthorityUnderLaw"], ["sam", "CIRCUMSTANCE", "AbuseOrEndangermentBelief"], ["sam", "CIRCUMSTANCE", "NotInBestInterest"]], expect: [["sam", "STATUS", "NotPersonalRepresentative"]], not: [["sam", "STATUS", "TreatedAsIndividual"]] });
  ex("ElectNotToTreat", { title: "a belief based only on reproductive care", says: [["ann", "IS", "Individual"], ["sam", "IS", "Person"], ["sam", "REPRESENTS", "ann"], ["sam", "CIRCUMSTANCE", "AbuseOrEndangermentBelief"], ["sam", "CIRCUMSTANCE", "NotInBestInterest"], ["sam", "CIRCUMSTANCE", "BeliefBasedOnReproductiveCare"]], not: [["sam", "STATUS", "NotPersonalRepresentative"]] });

  // (h) confidential communications: see 164.522(b). (i) consistent with the notice.
  rule({ name: "InconsistentWithNotice", cites: ["164.502(i)"],
    plain: "A covered entity may not use or disclose PHI in a way inconsistent with its notice of privacy practices.",
    of: [[A, "WITH", "InconsistentWithNotice"]], gen: [[A, "PROHIBITED_UNDER", P("164.502(i)")]] });
  ex("InconsistentWithNotice", { says: [["u1", "IS", "Use"], ["u1", "WITH", "InconsistentWithNotice"]], expect: [["u1", "PROHIBITED_UNDER", "S164_502_i"]] });
  rule({ name: "FundraisingNeedsNoticeStatement", cites: ["164.502(i)", "164.520(b)(1)(iii)"],
    plain: "A covered entity may not use PHI for fundraising unless its notice says it may contact the individual to raise funds.",
    of: [[A, "BY", "e:CoveredEntity"], [A, "FOR", "Fundraising"], ["NOT", "e:CoveredEntity", "CIRCUMSTANCE", "NoticeStatementIncluded"]], gen: [[A, "PROHIBITED_UNDER", P("164.502(i)")]] });
  ex("FundraisingNeedsNoticeStatement", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"], ["u1", "FOR", "Fundraising"]], expect: [["u1", "PROHIBITED_UNDER", "S164_502_i"]] });
  ex("FundraisingNeedsNoticeStatement", { title: "the notice says so", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["clinic", "CIRCUMSTANCE", "NoticeStatementIncluded"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"], ["u1", "FOR", "Fundraising"]], not: [["u1", "PROHIBITED_UNDER", "S164_502_i"]] });

  // (j) whistleblowers and workforce crime victims
  rule({ name: "Whistleblower", cites: ["164.502(j)(1)", "164.502(j)(1)(i)", "164.502(j)(1)(ii)", "164.502(j)(1)(ii)(A)", "164.502(j)(1)(ii)(B)"],
    plain: "A workforce member or business associate who believes in good faith that the entity acted unlawfully or endangered people may disclose PHI to an oversight agency, a public health authority, an accreditation body, or their own attorney, and the entity has not violated the rule.",
    of: [[D, "BY", "w:Party"], [D, "WITH", "GoodFaithBelief"], [D, "TO", "r:WhistleblowerRecipient"], [D, "FOR", "Whistleblowing"]], gen: [[D, "NOT_A_VIOLATION_UNDER", P("164.502(j)(1)")]] });
  ex("Whistleblower", { says: [["nurse", "IS", "WorkforceMember"], ["state", "IS", "HealthOversightAgency"], ["d1", "IS", "Disclosure"], ["d1", "BY", "nurse"], ["d1", "TO", "state"], ["d1", "WITH", "GoodFaithBelief"], ["d1", "FOR", "Whistleblowing"]], expect: [["d1", "NOT_A_VIOLATION_UNDER", "S164_502_j_1"]] });
  ex("Whistleblower", { title: "to a newspaper", says: [["nurse", "IS", "WorkforceMember"], ["paper", "IS", "ThirdParty"], ["d1", "IS", "Disclosure"], ["d1", "BY", "nurse"], ["d1", "TO", "paper"], ["d1", "WITH", "GoodFaithBelief"], ["d1", "FOR", "Whistleblowing"]], not: [["d1", "NOT_A_VIOLATION_UNDER", "S164_502_j_1"]] });
  rule({ name: "WorkforceCrimeVictim", cites: ["164.502(j)(2)", "164.502(j)(2)(i)", "164.502(j)(2)(ii)", "164.512(f)(2)(i)"],
    plain: "A workforce member who is the victim of a crime may give law enforcement the limited identifying information about the suspected perpetrator, and the entity has not violated the rule.",
    of: [[D, "BY", "w:WorkforceMember"], ["w:WorkforceMember", "CIRCUMSTANCE", "SuspectedVictimOfCrime"], [D, "TO", "l:LawEnforcementOfficial"], [D, "OF", "PHIAboutSuspect"]], gen: [[D, "NOT_A_VIOLATION_UNDER", P("164.502(j)(2)")]] });
  ex("WorkforceCrimeVictim", { says: [["nurse", "IS", "WorkforceMember"], ["nurse", "CIRCUMSTANCE", "SuspectedVictimOfCrime"], ["pd", "IS", "LawEnforcementOfficial"], ["d1", "IS", "Disclosure"], ["d1", "BY", "nurse"], ["d1", "TO", "pd"], ["d1", "OF", "PHIAboutSuspect"]], expect: [["d1", "NOT_A_VIOLATION_UNDER", "S164_502_j_2"]] });
}
