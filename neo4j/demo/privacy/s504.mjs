// § 164.504 Uses and disclosures: organizational requirements. § 164.506 Treatment, payment, health care operations.
export function s504(m) {
  const { rule, ex, thing, kind, link, P, defines } = m;
  const A = "a:Act", D = "a:Disclosure", BAC = "c:BusinessAssociateContract";
  const ELEMENTS = [
    ["EstablishesPermittedUses", "164.504(e)(2)(i)"], ["NoFurtherUseOrDisclosure", "164.504(e)(2)(ii)(A)"], ["UsesSafeguards", "164.504(e)(2)(ii)(B)"],
    ["ReportsUnauthorizedUse", "164.504(e)(2)(ii)(C)"], ["BindsSubcontractors", "164.504(e)(2)(ii)(D)"], ["MakesAccessAvailable", "164.504(e)(2)(ii)(E)"],
    ["MakesAmendmentAvailable", "164.504(e)(2)(ii)(F)"], ["MakesAccountingAvailable", "164.504(e)(2)(ii)(G)"], ["CompliesWhenCarryingOutObligation", "164.504(e)(2)(ii)(H)"],
    ["BooksOpenToSecretary", "164.504(e)(2)(ii)(I)"], ["ReturnsOrDestroysAtTermination", "164.504(e)(2)(ii)(J)"], ["AuthorizesTermination", "164.504(e)(2)(iii)"],
  ];
  for (const [e] of ELEMENTS) thing(e, "Element");
  for (const k of ["GovernmentalEntity", "KnewOfMaterialBreach", "TookReasonableStepsToCure", "TerminationInfeasible", "GoodFaithAttemptDocumented",
    "ReasonableAssurancesFromRecipient", "BothGovernmental", "OtherLawImposesObligations", "AskedByName", "ReceivesOnlyOneFunction"]) thing(k, "Circumstance");
  for (const k of ["NotInCompliance", "ConsentInsufficient"]) thing(k, "Status");
  for (const k of ["PlanDocumentsAmendment", "SponsorCertificationRequirement"]) thing(k, "Requirement");
  kind("Consent", "Document"); thing("EmploymentRelatedAction", "Purpose");
  defines("164.504[Plan administration functions]", "PlanAdministration");
  defines("164.504[Summary health information]", "SummaryHealthInformation");
  defines("164.504[Summary health information](1)", "SummaryHealthInformation");
  defines("164.504[Summary health information](2)", "SummaryHealthInformation");
  defines("164.504(a)", "PlanAdministration", "SummaryHealthInformation"); P("164.504(b)");

  // (e)(1)(i), (e)(2): a business associate contract with every required term is valid. Missing terms first (a rule that
  // reads an absence must run after the rules that could supply it).
  for (const [e, cfr] of ELEMENTS) rule({ name: `BAContractLacks_${e}`, cites: ["164.504(e)(2)", cfr],
    plain: `A business associate contract that does not provide for this term (${cfr}) is incomplete.`,
    of: [[BAC, "IS", "BusinessAssociateContract"], ["NOT", BAC, "HAS_ELEMENT", e]], gen: [[BAC, "HAS_DEFECT", "Incomplete"]] });
  rule({ name: "BAContractValid", cites: ["164.504(e)(1)(i)", "164.504(e)(2)", "164.504(e)(2)(ii)", "164.504(e)(5)"],
    plain: "A business associate contract (or a business associate's contract with its subcontractor) that provides for every term in (e)(2), and has no defect, meets the standard.",
    of: [...ELEMENTS.map(([e]) => [BAC, "HAS_ELEMENT", e]), ["NOT", BAC, "HAS_DEFECT", "x:Defect"]], gen: [[BAC, "HAS_STATUS", "Valid"]] });
  const full = (c) => ELEMENTS.map(([e]) => [c, "HAS_ELEMENT", e]);
  ex("BAContractValid", { says: [["baa", "IS", "BusinessAssociateContract"], ...full("baa")], expect: [["baa", "HAS_STATUS", "Valid"]] });
  ex("BAContractValid", { title: "missing the termination clause", says: [["baa", "IS", "BusinessAssociateContract"], ...full("baa").filter(x => x[2] !== "AuthorizesTermination")],
    expect: [["baa", "HAS_DEFECT", "Incomplete"]], not: [["baa", "HAS_STATUS", "Valid"]] });
  for (const [e] of ELEMENTS) ex(`BAContractLacks_${e}`, { says: [["baa", "IS", "BusinessAssociateContract"], ...full("baa").filter(x => x[2] !== e)], expect: [["baa", "HAS_DEFECT", "Incomplete"]] });
  ex("AssurancesDocumented", { says: [["baa", "IS", "BusinessAssociateContract"], ...full("baa"), ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "baa"]], expect: [["d1", "WITH", "SatisfactoryAssurances"]] });
  ex("ToBusinessAssociate", { title: "through a complete contract", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["billing", "IS", "BusinessAssociate"], ["baa", "IS", "BusinessAssociateContract"], ...full("baa"),
    ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "billing"], ["d1", "PURSUANT_TO", "baa"]], expect: [["d1", "PERMITTED_UNDER", "S164_502_e_1_i"]] });

  // (e)(1)(ii), (iii): knowing of a business associate's (or subcontractor's) material breach and not curing it
  for (const [who, cfr] of [["e:CoveredEntity", "164.504(e)(1)(ii)"], ["e:BusinessAssociate", "164.504(e)(1)(iii)"]])
    rule({ name: `UncuredBreach_${who.split(":")[1]}`, cites: [cfr],
      plain: `A ${who === "e:CoveredEntity" ? "covered entity that knew of a pattern of material breach by its business associate" : "business associate that knew of a pattern of material breach by its subcontractor"}, and neither took reasonable steps to cure it nor (cure failing) terminated the contract where feasible, is not in compliance.`,
      of: [[who, "CIRCUMSTANCE", "KnewOfMaterialBreach"], ["NOT", who, "CIRCUMSTANCE", "TookReasonableStepsToCure"]], gen: [[who, "STATUS", "NotInCompliance"]] });
  ex("UncuredBreach_CoveredEntity", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["clinic", "CIRCUMSTANCE", "KnewOfMaterialBreach"]], expect: [["clinic", "STATUS", "NotInCompliance"]] });
  ex("UncuredBreach_CoveredEntity", { title: "took steps to cure", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["clinic", "CIRCUMSTANCE", "KnewOfMaterialBreach"], ["clinic", "CIRCUMSTANCE", "TookReasonableStepsToCure"]], not: [["clinic", "STATUS", "NotInCompliance"]] });
  ex("UncuredBreach_BusinessAssociate", { says: [["billing", "IS", "BusinessAssociate"], ["billing", "CIRCUMSTANCE", "KnewOfMaterialBreach"]], expect: [["billing", "STATUS", "NotInCompliance"]] });

  // (e)(3) other arrangements
  rule({ name: "GovernmentMOU", cites: ["164.504(e)(3)(i)", "164.504(e)(3)(i)(A)"],
    plain: "When covered entity and business associate are both governmental, a memorandum of understanding with the contract's terms gives satisfactory assurance.",
    of: [[D, "PURSUANT_TO", "u:MemorandumOfUnderstanding"], [D, "WITH", "BothGovernmental"]], gen: [[D, "WITH", "SatisfactoryAssurances"]] });
  rule({ name: "GovernmentOtherLaw", cites: ["164.504(e)(3)(i)(B)"],
    plain: "When both are governmental, other law that imposes the contract's obligations on the business associate gives satisfactory assurance.",
    of: [[D, "WITH", "BothGovernmental"], [D, "WITH", "OtherLawImposesObligations"]], gen: [[D, "WITH", "SatisfactoryAssurances"]] });
  rule({ name: "BusinessAssociateRequiredByLawToServe", cites: ["164.504(e)(3)(ii)"],
    plain: "When a business associate is required by law to perform the function, the covered entity may disclose what the mandate needs without a contract, having tried in good faith to get assurances and documented why it could not.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "b:BusinessAssociate"], [D, "WITH", "RequiredByLaw"], [D, "WITH", "GoodFaithAttemptDocumented"]], gen: [[D, "PERMITTED_UNDER", P("164.504(e)(3)(ii)")]] });
  rule({ name: "TerminationMayBeOmitted", cites: ["164.504(e)(3)(iii)"],
    plain: "Between governmental entities, the termination authorization may be left out where it is inconsistent with the business associate's statutory obligations.",
    of: [["u:MemorandumOfUnderstanding", "IS", "MemorandumOfUnderstanding"]], gen: [["u:MemorandumOfUnderstanding", "HAS_ELEMENT", "AuthorizesTermination"]] });
  rule({ name: "LimitedDataSetToBusinessAssociate", cites: ["164.504(e)(3)(iv)"],
    plain: "Disclosing only a limited data set to a business associate for health care operations under a data use agreement gives satisfactory assurance.",
    of: [[D, "OF", "LimitedDataSet"], [D, "FOR", "HealthCareOperations"], [D, "PURSUANT_TO", "u:DataUseAgreement"]], gen: [[D, "WITH", "SatisfactoryAssurances"]] });
  ex("GovernmentMOU", { says: [["mou", "IS", "MemorandumOfUnderstanding"], ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "mou"], ["d1", "WITH", "BothGovernmental"]], expect: [["d1", "WITH", "SatisfactoryAssurances"]] });
  ex("GovernmentOtherLaw", { says: [["d1", "IS", "Disclosure"], ["d1", "WITH", "BothGovernmental"], ["d1", "WITH", "OtherLawImposesObligations"]], expect: [["d1", "WITH", "SatisfactoryAssurances"]] });
  ex("BusinessAssociateRequiredByLawToServe", { says: [["county", "IS", "HealthPlan"], ["auditor", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "BY", "county"], ["d1", "TO", "auditor"], ["d1", "WITH", "RequiredByLaw"], ["d1", "WITH", "GoodFaithAttemptDocumented"]], expect: [["d1", "PERMITTED_UNDER", "S164_504_e_3_ii"]] });
  ex("TerminationMayBeOmitted", { says: [["mou", "IS", "MemorandumOfUnderstanding"]], expect: [["mou", "HAS_ELEMENT", "AuthorizesTermination"]] });
  ex("LimitedDataSetToBusinessAssociate", { says: [["dua", "IS", "DataUseAgreement"], ["d1", "IS", "Disclosure"], ["d1", "OF", "LimitedDataSet"], ["d1", "FOR", "HealthCareOperations"], ["d1", "PURSUANT_TO", "dua"]], expect: [["d1", "WITH", "SatisfactoryAssurances"]] });

  // (e)(4) a business associate's own management and legal responsibilities
  for (const [p, n] of [["ManagementOfBusinessAssociate", "A"], ["LegalResponsibilitiesOfBusinessAssociate", "B"]]) {
    rule({ name: `BAOwnUse_${n}`, cites: ["164.504(e)(4)(i)", `164.504(e)(4)(i)(${n})`, ...(n === "A" ? ["164.504(e)(2)(i)(A)"] : [])],
      plain: `The contract may let the business associate use PHI ${n === "A" ? "for its proper management and administration" : "to carry out its legal responsibilities"}.`,
      of: [["a:Use", "BY", "b:BusinessAssociate"], ["a:Use", "FOR", p], ["a:Use", "WITH", "ConsistentWithBAContract"]], gen: [["a:Use", "PERMITTED_UNDER", P("164.504(e)(4)(i)")]] });
    for (const [w, k] of [["RequiredByLaw", "A"], ["ReasonableAssurancesFromRecipient", "B"]])
      rule({ name: `BAOwnDisclosure_${n}_${k}`, cites: ["164.504(e)(4)(ii)", k === "A" ? "164.504(e)(4)(ii)(A)" : "164.504(e)(4)(ii)(B)(1)", ...(k === "B" ? ["164.504(e)(4)(ii)(B)(2)"] : [])],
        plain: `A business associate may disclose PHI for its ${n === "A" ? "management and administration" : "legal responsibilities"} if ${k === "A" ? "the disclosure is required by law" : "it gets reasonable assurances that the recipient will keep it confidential and report breaches"}.`,
        of: [[D, "BY", "b:BusinessAssociate"], [D, "FOR", p], [D, "WITH", w]], gen: [[D, "PERMITTED_UNDER", P("164.504(e)(4)(ii)")]] });
  }
  rule({ name: "BADataAggregation", cites: ["164.504(e)(2)(i)", "164.504(e)(2)(i)(B)"],
    plain: "The contract may let the business associate provide data aggregation services for the covered entity's health care operations.",
    of: [["a:Use", "BY", "b:BusinessAssociate"], ["a:Use", "FOR", "DataAggregation"], ["a:Use", "WITH", "ConsistentWithBAContract"]], gen: [["a:Use", "PERMITTED_UNDER", P("164.504(e)(2)(i)(B)")]] });
  m.auto("BADataAggregation");
  ex("BAOwnUse_A", { says: [["billing", "IS", "BusinessAssociate"], ["u1", "IS", "Use"], ["u1", "BY", "billing"], ["u1", "FOR", "ManagementOfBusinessAssociate"], ["u1", "WITH", "ConsistentWithBAContract"]], expect: [["u1", "PERMITTED_UNDER", "S164_504_e_4_i"]] });
  ex("BAOwnUse_B", { says: [["billing", "IS", "BusinessAssociate"], ["u1", "IS", "Use"], ["u1", "BY", "billing"], ["u1", "FOR", "LegalResponsibilitiesOfBusinessAssociate"], ["u1", "WITH", "ConsistentWithBAContract"]], expect: [["u1", "PERMITTED_UNDER", "S164_504_e_4_i"]] });
  for (const n of ["A", "B"]) for (const [w, k] of [["RequiredByLaw", "A"], ["ReasonableAssurancesFromRecipient", "B"]])
    ex(`BAOwnDisclosure_${n}_${k}`, { says: [["billing", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "BY", "billing"], ["d1", "FOR", n === "A" ? "ManagementOfBusinessAssociate" : "LegalResponsibilitiesOfBusinessAssociate"], ["d1", "WITH", w]], expect: [["d1", "PERMITTED_UNDER", "S164_504_e_4_ii"]] });
  ex("BAOwnDisclosure_A_B", { title: "no assurances from the recipient", says: [["billing", "IS", "BusinessAssociate"], ["d1", "IS", "Disclosure"], ["d1", "BY", "billing"], ["d1", "FOR", "ManagementOfBusinessAssociate"]], not: [["d1", "PERMITTED_UNDER", "S164_504_e_4_ii"]] });

  // (f) group health plans and plan sponsors
  const toSponsor = [[D, "BY", "h:GroupHealthPlan"], [D, "TO", "s:PlanSponsor"]];
  for (const [p, n] of [["PremiumBids", "A"], ["ModifyOrTerminatePlan", "B"]])
    rule({ name: `SummaryToSponsor_${n}`, cites: ["164.504(f)(1)(ii)", `164.504(f)(1)(ii)(${n})`],
      plain: `A group health plan may give the plan sponsor summary health information, on request, ${n === "A" ? "to obtain premium bids" : "to modify, amend or terminate the plan"}.`,
      of: [...toSponsor, [D, "OF", "SummaryHealthInformation"], [D, "FOR", p]], gen: [[D, "PERMITTED_UNDER", P("164.504(f)(1)(ii)")]] });
  rule({ name: "EnrollmentToSponsor", cites: ["164.504(f)(1)(iii)"],
    plain: "A group health plan may tell the plan sponsor whether an individual participates in, is enrolled in, or has disenrolled from the plan.",
    of: [...toSponsor, [D, "OF", "EnrollmentInformation"]], gen: [[D, "PERMITTED_UNDER", P("164.504(f)(1)(iii)")]] });
  rule({ name: "PlanAdministrationNeedsDocuments", cites: ["164.504(f)(1)(i)", "164.504(f)(2)", "164.504(f)(2)(ii)"],
    plain: "Before a group health plan discloses PHI to the plan sponsor for plan administration, its plan documents must restrict the sponsor's uses, and the sponsor must certify the amendment.",
    of: [...toSponsor, [D, "FOR", "PlanAdministration"]], gen: [[D, "NEEDS", "PlanDocumentsAmendment"], [D, "NEEDS", "SponsorCertificationRequirement"]] });
  rule({ name: "PlanAdministrationToSponsor", cites: ["164.504(f)(3)", "164.504(f)(3)(i)", "164.504(f)(2)(i)", "164.504(f)(2)(iii)", "164.504(f)(2)(iii)(A)", "164.504(f)(2)(iii)(B)", "164.504(f)(2)(iii)(C)"],
    plain: "With the plan documents amended (including the adequate separation of the employees who may see it) and the sponsor's certification, a group health plan may disclose PHI to the sponsor for plan administration.",
    of: [...toSponsor, [D, "FOR", "PlanAdministration"], [D, "WITH", "PlanDocumentsAmended"], [D, "WITH", "SponsorCertification"]], gen: [[D, "PERMITTED_UNDER", P("164.504(f)(3)(i)")]] });
  const sponsorDuties = ["164.504(f)(2)(ii)(A)", "164.504(f)(2)(ii)(B)", "164.504(f)(2)(ii)(D)", "164.504(f)(2)(ii)(E)", "164.504(f)(2)(ii)(F)", "164.504(f)(2)(ii)(G)", "164.504(f)(2)(ii)(H)", "164.504(f)(2)(ii)(I)", "164.504(f)(2)(ii)(J)"];
  rule({ name: "SponsorOwesPlanDocumentTerms", cites: sponsorDuties,
    plain: "A plan sponsor that receives PHI for plan administration owes what the amended plan documents promise: no further use beyond them, agents bound, misuse reported, access, amendment and accounting available, books open to the Secretary, return or destruction, and separation kept.",
    of: [...toSponsor, [D, "FOR", "PlanAdministration"]], gen: sponsorDuties.map(c => ["s:PlanSponsor", "OWES", P(c)]) });
  for (const p of ["EmploymentRelatedAction", "OtherEmployeeBenefit"])
    rule({ name: `SponsorEmployment_${p}`, cites: ["164.504(f)(2)(ii)(C)", "164.504(f)(3)(iii)"],
      plain: `A group health plan may not disclose PHI to the plan sponsor ${p === "EmploymentRelatedAction" ? "for employment-related actions or decisions" : "in connection with any other benefit or employee benefit plan of the sponsor"}.`,
      of: [...toSponsor, [D, "FOR", p]], gen: [[D, "PROHIBITED_UNDER", P("164.504(f)(3)(iii)")]] });
  rule({ name: "IssuerToSponsor", cites: ["164.504(f)(3)(ii)"],
    plain: "A health insurance issuer or HMO may disclose PHI to the plan sponsor only as (f) permits the group health plan itself.",
    of: [[D, "BY", "i:HealthInsuranceIssuer"], [D, "TO", "s:PlanSponsor"]], gen: [[D, "SUBJECT_TO", "PlanDocumentsAmendment"]] });
  const g = [["plan", "IS", "GroupHealthPlan"], ["acme", "IS", "PlanSponsor"], ["d1", "IS", "Disclosure"], ["d1", "BY", "plan"], ["d1", "TO", "acme"]];
  ex("SummaryToSponsor_A", { says: [...g, ["d1", "OF", "SummaryHealthInformation"], ["d1", "FOR", "PremiumBids"]], expect: [["d1", "PERMITTED_UNDER", "S164_504_f_1_ii"]] });
  ex("SummaryToSponsor_B", { says: [...g, ["d1", "OF", "SummaryHealthInformation"], ["d1", "FOR", "ModifyOrTerminatePlan"]], expect: [["d1", "PERMITTED_UNDER", "S164_504_f_1_ii"]] });
  ex("SummaryToSponsor_A", { title: "full PHI, not summary", says: [...g, ["d1", "OF", "PHI"], ["d1", "FOR", "PremiumBids"]], not: [["d1", "PERMITTED_UNDER", "S164_504_f_1_ii"]] });
  ex("EnrollmentToSponsor", { says: [...g, ["d1", "OF", "EnrollmentInformation"]], expect: [["d1", "PERMITTED_UNDER", "S164_504_f_1_iii"]] });
  ex("PlanAdministrationNeedsDocuments", { says: [...g, ["d1", "FOR", "PlanAdministration"]], expect: [["d1", "NEEDS", "PlanDocumentsAmendment"], ["d1", "NEEDS", "SponsorCertificationRequirement"]], not: [["d1", "PERMITTED_UNDER", "S164_504_f_3_i"]] });
  ex("PlanAdministrationToSponsor", { says: [...g, ["d1", "FOR", "PlanAdministration"], ["d1", "WITH", "PlanDocumentsAmended"], ["d1", "WITH", "SponsorCertification"]], expect: [["d1", "PERMITTED_UNDER", "S164_504_f_3_i"]] });
  ex("SponsorOwesPlanDocumentTerms", { says: [...g, ["d1", "FOR", "PlanAdministration"]], expect: [["acme", "OWES", "S164_504_f_2_ii_J"], ["acme", "OWES", "S164_504_f_2_ii_A"]] });
  ex("SponsorEmployment_EmploymentRelatedAction", { says: [...g, ["d1", "FOR", "EmploymentRelatedAction"]], expect: [["d1", "PROHIBITED_UNDER", "S164_504_f_3_iii"]] });
  ex("SponsorEmployment_OtherEmployeeBenefit", { says: [...g, ["d1", "FOR", "OtherEmployeeBenefit"]], expect: [["d1", "PROHIBITED_UNDER", "S164_504_f_3_iii"]] });
  ex("IssuerToSponsor", { says: [["hmo", "IS", "HealthInsuranceIssuer"], ["acme", "IS", "PlanSponsor"], ["d1", "IS", "Disclosure"], ["d1", "BY", "hmo"], ["d1", "TO", "acme"]], expect: [["d1", "SUBJECT_TO", "PlanDocumentsAmendment"]] });

  // (g) multiple covered functions
  rule({ name: "MultipleFunctions", cites: ["164.504(g)(1)"],
    plain: "An entity that is both a health plan and a covered provider must meet the subpart's requirements for each function it performs.",
    of: [["e:HealthPlan", "IS", "CoveredHealthCareProvider"]], gen: [["e:HealthPlan", "OWES", P("164.504(g)(1)")]] });
  rule({ name: "MultipleFunctionsSeparate", cites: ["164.504(g)(2)"],
    plain: "Such an entity may use the PHI of someone who receives only one of its services only for that function's purposes.",
    of: [[A, "BY", "e:HealthPlan"], ["e:HealthPlan", "IS", "CoveredHealthCareProvider"], [A, "ABOUT", "i:Individual"], ["i:Individual", "CIRCUMSTANCE", "ReceivesOnlyOneFunction"]], gen: [[A, "SUBJECT_TO", P("164.504(g)(2)")]] });
  ex("MultipleFunctions", { says: [["kaiser", "IS", "HealthPlan"], ["kaiser", "IS", "CoveredHealthCareProvider"]], expect: [["kaiser", "OWES", "S164_504_g_1"]] });
  ex("MultipleFunctionsSeparate", { says: [["kaiser", "IS", "HealthPlan"], ["kaiser", "IS", "CoveredHealthCareProvider"], ["ann", "IS", "Individual"], ["ann", "CIRCUMSTANCE", "ReceivesOnlyOneFunction"], ["u1", "IS", "Use"], ["u1", "BY", "kaiser"], ["u1", "ABOUT", "ann"]], expect: [["u1", "SUBJECT_TO", "S164_504_g_2"]] });

  // ---------------------------------------------------------------- § 164.506 treatment, payment, health care operations
  for (const [p, own] of [["Treatment", "OwnTreatment"], ["Payment", "OwnPayment"], ["HealthCareOperations", "OwnHealthCareOperations"]])
    rule({ name: `Own_${p}`, cites: ["164.502(a)(1)(ii)", "164.506(a)", "164.506(c)(1)"],
      plain: `A covered entity may use or disclose PHI for its own ${p === "HealthCareOperations" ? "health care operations" : p.toLowerCase()}.`,
      of: [[A, "BY", "e:CoveredEntity"], [A, "FOR", own]], gen: [[A, "PERMITTED_UNDER", P("164.506(c)(1)")]] });
  rule({ name: "TreatmentOfProvider", cites: ["164.506(c)(2)"],
    plain: "A covered entity may disclose PHI for the treatment activities of any health care provider.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "p:HealthCareProvider"], [D, "FOR", "Treatment"]], gen: [[D, "PERMITTED_UNDER", P("164.506(c)(2)")]] });
  for (const r of ["CoveredEntity", "HealthCareProvider"])
    rule({ name: `PaymentOfRecipient_${r}`, cites: ["164.506(c)(3)"],
      plain: `A covered entity may disclose PHI to ${r === "CoveredEntity" ? "another covered entity" : "a health care provider"} for the recipient's payment activities.`,
      of: [[D, "BY", "e:CoveredEntity"], [D, "TO", `r:${r}`], [D, "FOR", "Payment"]], gen: [[D, "PERMITTED_UNDER", P("164.506(c)(3)")]] });
  for (const [p, n] of [["QualityAssessment", "i"], ["FraudAndAbuseDetection", "ii"]])
    rule({ name: `OperationsOfRecipient_${n}`, cites: ["164.506(c)(4)", `164.506(c)(4)(${n})`],
      plain: `A covered entity may disclose PHI to another covered entity for the recipient's ${n === "i" ? "quality assessment and improvement, or competence review" : "fraud and abuse detection or compliance"}, if both have or had a relationship with the individual and the PHI pertains to it.`,
      of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "r:CoveredEntity"], [D, "FOR", p], [D, "WITH", "RelationshipWithIndividual"], [D, "WITH", "PertainsToRelationship"]], gen: [[D, "PERMITTED_UNDER", P("164.506(c)(4)")]] });
  rule({ name: "OrganizedArrangement", cites: ["164.506(c)(5)"],
    plain: "A participant in an organized health care arrangement may disclose PHI to the other participants for the arrangement's health care operations.",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "r:Party"], ["e:CoveredEntity", "PARTICIPATES_IN", "o:OrganizedHealthCareArrangement"], ["r:Party", "PARTICIPATES_IN", "o:OrganizedHealthCareArrangement"], [D, "FOR", "HealthCareOperations"]],
    gen: [[D, "PERMITTED_UNDER", P("164.506(c)(5)")]] });
  P("164.506(b)(1)");
  rule({ name: "ConsentIsNotAuthorization", cites: ["164.506(b)(1)", "164.506(b)(2)"],
    plain: "A consent the entity chose to obtain does not permit a use or disclosure that needs an authorization (or any other condition): the consent is not enough.",
    of: [[A, "PURSUANT_TO", "c:Consent"], [A, "NEEDS", "AuthorizationRequirement"]], gen: [[A, "ACT_STATUS", "ConsentInsufficient"]] });
  const ce = [["clinic", "IS", "CoveredHealthCareProvider"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"]];
  ex("Own_Treatment", { says: [...ce, ["u1", "FOR", "OwnTreatment"]], expect: [["u1", "PERMITTED_UNDER", "S164_506_c_1"]] });
  ex("Own_Payment", { says: [...ce, ["u1", "FOR", "OwnPayment"]], expect: [["u1", "PERMITTED_UNDER", "S164_506_c_1"]] });
  ex("Own_HealthCareOperations", { says: [...ce, ["u1", "FOR", "OwnHealthCareOperations"]], expect: [["u1", "PERMITTED_UNDER", "S164_506_c_1"]] });
  ex("Own_Treatment", { title: "a business associate is not a covered entity", says: [["billing", "IS", "BusinessAssociate"], ["u1", "IS", "Use"], ["u1", "BY", "billing"], ["u1", "FOR", "OwnTreatment"]], not: [["u1", "PERMITTED_UNDER", "S164_506_c_1"]] });
  const dx = (to, kind) => [["clinic", "IS", "CoveredHealthCareProvider"], [to, "IS", kind], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", to]];
  ex("TreatmentOfProvider", { says: [...dx("drjones", "HealthCareProvider"), ["d1", "FOR", "Treatment"]], expect: [["d1", "PERMITTED_UNDER", "S164_506_c_2"]] });
  ex("PaymentOfRecipient_CoveredEntity", { says: [...dx("plan", "HealthPlan"), ["d1", "FOR", "Payment"]], expect: [["d1", "PERMITTED_UNDER", "S164_506_c_3"]] });
  ex("PaymentOfRecipient_HealthCareProvider", { says: [...dx("ambulance", "HealthCareProvider"), ["d1", "FOR", "Payment"]], expect: [["d1", "PERMITTED_UNDER", "S164_506_c_3"]] });
  ex("OperationsOfRecipient_i", { says: [...dx("plan", "HealthPlan"), ["d1", "FOR", "QualityAssessment"], ["d1", "WITH", "RelationshipWithIndividual"], ["d1", "WITH", "PertainsToRelationship"]], expect: [["d1", "PERMITTED_UNDER", "S164_506_c_4"]] });
  ex("OperationsOfRecipient_i", { title: "no relationship with the individual", says: [...dx("plan", "HealthPlan"), ["d1", "FOR", "QualityAssessment"]], not: [["d1", "PERMITTED_UNDER", "S164_506_c_4"]] });
  ex("OperationsOfRecipient_ii", { says: [...dx("plan", "HealthPlan"), ["d1", "FOR", "FraudAndAbuseDetection"], ["d1", "WITH", "RelationshipWithIndividual"], ["d1", "WITH", "PertainsToRelationship"]], expect: [["d1", "PERMITTED_UNDER", "S164_506_c_4"]] });
  ex("OrganizedArrangement", { says: [...dx("hospital", "CoveredHealthCareProvider"), ["ohca", "IS", "OrganizedHealthCareArrangement"], ["clinic", "PARTICIPATES_IN", "ohca"], ["hospital", "PARTICIPATES_IN", "ohca"], ["d1", "FOR", "HealthCareOperations"]], expect: [["d1", "PERMITTED_UNDER", "S164_506_c_5"]] });
  ex("ConsentIsNotAuthorization", { says: [["c1", "IS", "Consent"], ["d1", "IS", "Disclosure"], ["d1", "PURSUANT_TO", "c1"], ["d1", "FOR", "Marketing"]], expect: [["d1", "NEEDS", "AuthorizationRequirement"], ["d1", "ACT_STATUS", "ConsentInsufficient"]] });
}
