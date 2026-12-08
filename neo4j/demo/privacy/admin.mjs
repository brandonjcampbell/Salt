// § 164.500 applicability, § 164.501 definitions, § 164.530 administrative requirements, § 164.532 transition,
// § 164.534 compliance dates, § 164.535 severability.

// The definitions classify purposes (an act for quality assessment is for health care operations; a communication
// that encourages a purchase is marketing). Rules elsewhere read the absence of those purposes, so this comes first.
export function s501(m) {
  const { rule, ex, auto, thing, defines } = m;
  const A = "a:Act";
  const permit = (name, cites, plain, of, gen, opts) => { rule({ name, cites, plain, of, gen }); auto(name, opts); return name; };
  const term = (t, concept, subs) => { defines(`164.501[${t}]`, concept); for (const s of subs) defines(`164.501[${t}]${s}`, concept); };
  thing("IndirectTreatmentRelationship", "Circumstance"); thing("EncouragesPurchase", "Circumstance");
  term("Correctional institution", "CorrectionalInstitution", []);
  term("Data aggregation", "DataAggregation", []);
  term("Designated record set", "DesignatedRecordSet", ["(1)", "(1)(i)", "(1)(ii)", "(1)(iii)", "(2)"]);
  term("Direct treatment relationship", "DirectTreatmentRelationship", []);
  term("Health care operations", "HealthCareOperations", ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(6)(i)", "(6)(ii)", "(6)(iii)", "(6)(iv)", "(6)(v)"]);
  term("Health oversight agency", "HealthOversightAgency", []);
  term("Indirect treatment relationship", "IndirectTreatmentRelationship", ["(1)", "(2)"]);
  term("Inmate", "Inmate", []);
  term("Marketing", "Marketing", ["(1)", "(2)", "(2)(i)", "(2)(ii)", "(2)(ii)(A)", "(2)(ii)(B)", "(2)(ii)(C)", "(3)"]);
  term("Payment", "Payment", ["(1)", "(1)(i)", "(1)(ii)", "(2)", "(2)(i)", "(2)(ii)", "(2)(iii)", "(2)(iv)", "(2)(v)", "(2)(vi)", ...["A", "B", "C", "D", "E", "F"].map(x => `(2)(vi)(${x})`)]);
  term("Psychotherapy notes", "PsychotherapyNotes", []);
  term("Public health authority", "PublicHealthAuthority", []);
  term("Research", "Research", []);
  term("Treatment", "Treatment", []);
  defines("164.501", "Purpose");

  const HCO = [["QualityAssessment", "(1)"], ["CompetenceReview", "(2)"], ["Underwriting", "(3)"], ["MedicalReviewLegalAuditing", "(4)"], ["BusinessPlanning", "(5)"],
    ["ComplianceManagement", "(6)(i)"], ["CustomerService", "(6)(ii)"], ["GrievanceResolution", "(6)(iii)"], ["MergerOrTransfer", "(6)(iv)"], ["CreateDeidentifiedInformation", "(6)(v)"]];
  for (const [p, n] of HCO) { thing(p, "Purpose");
    permit(`Operations_${p}`, ["164.501[Health care operations]", `164.501[Health care operations]${n}`, ...(n.startsWith("(6)") ? ["164.501[Health care operations](6)"] : [])],
      `${p.replace(/([a-z])([A-Z])/g, "$1 $2")} is a health care operation of the covered entity${p === "Underwriting" ? " (genetic information aside, 164.502(a)(5)(i))" : ""}.`,
      [[A, "FOR", p]], [[A, "FOR", "HealthCareOperations"]]); }
  const PAY = [["PremiumCollection", "(1)(i)"], ["Reimbursement", "(1)(ii)"], ["EligibilityOrCoverage", "(2)(i)"], ["RiskAdjustment", "(2)(ii)"], ["Billing", "(2)(iii)"],
    ["MedicalNecessityReview", "(2)(iv)"], ["UtilizationReview", "(2)(v)"], ["ConsumerReporting", "(2)(vi)"]];
  for (const [p, n] of PAY) { thing(p, "Purpose");
    permit(`Payment_${p}`, ["164.501[Payment]", `164.501[Payment]${n}`, n.startsWith("(1)") ? "164.501[Payment](1)" : "164.501[Payment](2)", ...(p === "ConsumerReporting" ? ["A", "B", "C", "D", "E", "F"].map(x => `164.501[Payment](2)(vi)(${x})`) : [])],
      `${p.replace(/([a-z])([A-Z])/g, "$1 $2")} is payment: what a plan or provider does to obtain premiums, determine coverage, or obtain or provide reimbursement for care.`, [[A, "FOR", p]], [[A, "FOR", "Payment"]]); }
  for (const p of ["Consultation", "Referral", "CareCoordination"]) { thing(p, "Purpose");
    permit(`Treatment_${p}`, ["164.501[Treatment]"], `${p.replace(/([a-z])([A-Z])/g, "$1 $2")} is treatment: the provision, coordination or management of health care by one or more providers.`, [[A, "FOR", p]], [[A, "FOR", "Treatment"]]); }
  permit("Marketing", ["164.501[Marketing]", "164.501[Marketing](1)", "164.501[Marketing](2)", "164.501[Marketing](2)(i)", "164.501[Marketing](2)(ii)", "164.501[Marketing](2)(ii)(A)", "164.501[Marketing](2)(ii)(B)", "164.501[Marketing](2)(ii)(C)"],
    "A communication that encourages its recipients to buy or use a product or service is marketing, unless it is a refill reminder, for the individual's treatment, about the entity's own health-related products, or for case management or care coordination.",
    [[A, "WITH", "EncouragesPurchase"], ["NOT", A, "WITH", "RefillReminder"], ["NOT", A, "WITH", "AsPartOfOwnTreatment"], ["NOT", A, "WITH", "CommunicationAboutOwnProducts"], ["NOT", A, "WITH", "CaseManagementOrCareCoordination"]],
    [[A, "FOR", "Marketing"]]);
  for (const [w, k] of [["AsPartOfOwnTreatment", "A"], ["CommunicationAboutOwnProducts", "B"], ["CaseManagementOrCareCoordination", "C"]])
    permit(`MarketingPaid_${k}`, ["164.501[Marketing](2)(ii)", `164.501[Marketing](2)(ii)(${k})`, "164.501[Marketing](3)"],
      "A treatment or operations communication is marketing after all when a third party pays the entity to make it.",
      [[A, "WITH", "EncouragesPurchase"], [A, "WITH", w], [A, "WITH", "FinancialRemunerationFromThirdParty"]], [[A, "FOR", "Marketing"]]);
  permit("MarketingRefillPaid", ["164.501[Marketing](2)(i)", "164.501[Marketing](3)"], "A refill reminder is marketing if the third party's payment is more than the reasonable cost of making it.",
    [[A, "WITH", "EncouragesPurchase"], [A, "WITH", "RefillReminder"], [A, "WITH", "FinancialRemunerationFromThirdParty"], ["NOT", A, "WITH", "CostBasedFeeOnly"]], [[A, "FOR", "Marketing"]]);
  ex("Marketing", { title: "a drug maker pays for a letter to diabetic patients about its new drug", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"], ["u1", "OF", "PHI"], ["u1", "WITH", "EncouragesPurchase"], ["u1", "WITH", "CaseManagementOrCareCoordination"], ["u1", "WITH", "FinancialRemunerationFromThirdParty"]],
    expect: [["u1", "FOR", "Marketing"], ["u1", "NEEDS", "AuthorizationRequirement"], ["u1", "NEEDS", "RemunerationStatement"]] });
  ex("Payment_Billing", { title: "billing is payment, so it is not accounted for", says: [["d1", "IS", "Disclosure"], ["d1", "OF", "PHI"], ["d1", "FOR", "Billing"]],
    expect: [["d1", "FOR", "Payment"], ["d1", "ACT_STATUS", "ExemptFromAccounting"]], not: [["d1", "ACT_STATUS", "MustBeAccounted"]] });
}

export function admin(m) {
  const { rule, ex, auto, thing, kind, link, P } = m;
  const A = "a:Act", D = "a:Disclosure", E = "e:CoveredEntity";
  const permit = (name, cites, plain, of, gen, opts) => { rule({ name, cites, plain, of, gen }); auto(name, opts); return name; };
  link("DOC_WITH", "Document", "Circumstance");
  kind("PriorPermission", "Document"); kind("InformedConsent", "Document"); kind("IRBConsentWaiver", "Document");
  for (const k of ["ActsAsBusinessAssociate", "OverseasForeignNational", "FederalAgencyOverseas", "KnowsOfHarmfulViolation", "RetaliatedAgainstIndividual",
    "RequiresWaiverOfRights", "ChangeInLaw", "ReservedRightToChange", "ChangesOtherPolicy", "PHIBeforeComplianceDate", "ObtainedBeforeComplianceDate",
    "EnteredBeforeJan2013", "NotRenewedInWindow", "DeemedPeriodEnded", "SmallHealthPlan", "HeldInvalid", "UtterlyInvalid", "PlanDocumentsAmended"]) thing(k, "Circumstance");
  for (const k of ["Exempt530k", "Severable", "ConstruedForMaximumEffect"]) thing(k, "Status");
  thing("SpecificallyPermits", "Element");

  // § 164.500 applicability
  for (const k of ["HealthPlan", "GroupHealthPlan", "HealthInsuranceIssuer", "CoveredHealthCareProvider"])
    permit(`Applies_${k}`, ["164.500(a)"], "The standards of this subpart apply to covered entities with respect to protected health information.",
      [[`e:${k}`, "IS", k]], [[`e:${k}`, "SUBJECT_TO", "PrivacyRule"]]);
  permit("AppliesClearinghouse", ["164.500(b)", "164.500(b)(2)"], "A clearinghouse that creates or receives PHI other than as a business associate must comply with all of this subpart.",
    [["c:HealthCareClearinghouse", "IS", "HealthCareClearinghouse"], ["NOT", "c:HealthCareClearinghouse", "CIRCUMSTANCE", "ActsAsBusinessAssociate"]], [["c:HealthCareClearinghouse", "SUBJECT_TO", "PrivacyRule"]]);
  const CH = ["164.500(b)(1)(i)", "164.500(b)(1)(ii)", "164.500(b)(1)(iii)", "164.500(b)(1)(iv)", "164.500(b)(1)(v)", "164.500(b)(1)(vi)", "164.500(b)(1)(vii)"];
  permit("ClearinghouseAsBusinessAssociate", ["164.500(b)", "164.500(b)(1)", ...CH], "A clearinghouse acting as a business associate must comply with the applicability, definitions, uses and disclosures, organizational requirements, 164.512, transition and compliance-date sections.",
    [["c:HealthCareClearinghouse", "CIRCUMSTANCE", "ActsAsBusinessAssociate"]], CH.map(x => ["c:HealthCareClearinghouse", "OWES", P(x)]));
  permit("ClearinghouseOutsideContract", ["164.500(b)(1)(iii)"], "Such a clearinghouse may not use or disclose PHI other than as its business associate contract permits.",
    [[A, "BY", "c:HealthCareClearinghouse"], ["c:HealthCareClearinghouse", "CIRCUMSTANCE", "ActsAsBusinessAssociate"], ["NOT", A, "WITH", "ConsistentWithBAContract"]], [[A, "PROHIBITED_UNDER", P("164.500(b)(1)(iii)")]]);
  permit("AppliesBusinessAssociate", ["164.500(c)"], "Where the subpart says so, its standards apply to a business associate with respect to a covered entity's PHI.",
    [["b:BusinessAssociate", "IS", "BusinessAssociate"]], [["b:BusinessAssociate", "SUBJECT_TO", P("164.500(c)")]]);
  permit("OverseasForeignNationals", ["164.500(d)"], "The subpart does not apply to DoD or other federal agencies (or those acting for them) providing care to overseas foreign national beneficiaries.",
    [[A, "BY", "e:Party"], ["e:Party", "CIRCUMSTANCE", "FederalAgencyOverseas"], [A, "ABOUT", "i:Individual"], ["i:Individual", "CIRCUMSTANCE", "OverseasForeignNational"]], [[A, "EXEMPT_FROM", "PrivacyRule"]]);

  // § 164.530 administrative requirements: (k) first, since the duties read its absence
  permit("GroupPlanExempt530", ["164.530(k)(1)", "164.530(k)(1)(i)", "164.530(k)(1)(ii)", "164.530(k)(1)(ii)(A)", "164.530(k)(1)(ii)(B)"],
    "A fully insured group health plan that creates or receives no PHI beyond summary and enrollment information is not subject to 164.530(a)-(f) and (i).",
    [["g:GroupHealthPlan", "CIRCUMSTANCE", "InsuredOnly"], ["NOT", "g:GroupHealthPlan", "CIRCUMSTANCE", "CreatesOrReceivesPHI"]], [["g:GroupHealthPlan", "STATUS", "Exempt530k"]]);
  permit("GroupPlanExemptDocumentation", ["164.530(k)(2)"], "Such a plan is still subject to documentation, for plan documents amended under 164.504(f).",
    [["g:GroupHealthPlan", "STATUS", "Exempt530k"], ["g:GroupHealthPlan", "CIRCUMSTANCE", "PlanDocumentsAmended"]], [["g:GroupHealthPlan", "OWES", P("164.530(j)(1)")]]);
  const DUTIES = [
    ["Personnel", ["164.530(a)(1)(i)", "164.530(a)(1)(ii)", "164.530(a)(2)"], "designate a privacy official and a contact person or office for complaints, and document them"],
    ["Training", ["164.530(b)(1)", "164.530(b)(2)(i)", "164.530(b)(2)(i)(A)", "164.530(b)(2)(i)(B)", "164.530(b)(2)(i)(C)", "164.530(b)(2)(ii)"], "train its whole workforce on its policies (new members within a reasonable time, again after material changes) and document it"],
    ["Safeguards", ["164.530(c)(1)", "164.530(c)(2)(i)", "164.530(c)(2)(ii)"], "have appropriate administrative, technical and physical safeguards, against intentional or unintentional violations and to limit incidental uses"],
    ["Complaints", ["164.530(d)(1)", "164.530(d)(2)"], "provide a process for complaints about its policies or compliance, and document the complaints and their disposition"],
    ["Sanctions", ["164.530(e)(1)", "164.530(e)(2)"], "have and apply sanctions against workforce members who fail to comply, and document them"],
    ["Policies", ["164.530(i)(1)", "164.530(i)(2)(i)", "164.530(i)(2)(ii)", "164.530(i)(2)(iii)"], "implement policies and procedures designed to comply, and change them as the law requires"],
  ];
  for (const [n, cites, what] of DUTIES)
    permit(`Duty_${n}`, cites, `A covered entity must ${what}.`, [[E, "SUBJECT_TO", "PrivacyRule"], ["NOT", E, "STATUS", "Exempt530k"]], [[E, "OWES", P(cites[0])]]);
  permit("Duty_Documentation", ["164.530(j)(1)", "164.530(j)(1)(i)", "164.530(j)(1)(ii)", "164.530(j)(1)(iii)", "164.530(j)(1)(iv)", "164.530(j)(2)"],
    "A covered entity must keep its policies, required writings and required documentation, written or electronic, for six years from creation or last effective date.",
    [[E, "SUBJECT_TO", "PrivacyRule"]], [[E, "OWES", P("164.530(j)(1)")]]);
  permit("Duty_Mitigation", ["164.530(f)"], "A covered entity must mitigate, as far as practicable, any known harmful effect of a violation by it or its business associate.",
    [[E, "CIRCUMSTANCE", "KnowsOfHarmfulViolation"], ["NOT", E, "STATUS", "Exempt530k"]], [[E, "OWES", P("164.530(f)")]]);
  permit("Retaliation", ["164.530(g)", "164.530(g)(1)", "164.530(g)(2)"], "A covered entity may not intimidate, threaten, coerce, discriminate or retaliate against anyone for exercising a right, filing a complaint, or opposing an unlawful act.",
    [[E, "CIRCUMSTANCE", "RetaliatedAgainstIndividual"]], [[E, "STATUS", "NotInCompliance"]]);
  permit("WaiverOfRights", ["164.530(h)"], "A covered entity may not require individuals to waive their rights as a condition of treatment, payment, enrollment or eligibility.",
    [[E, "CIRCUMSTANCE", "RequiresWaiverOfRights"]], [[E, "STATUS", "NotInCompliance"]]);
  permit("ChangeInLaw", ["164.530(i)(3)"], "When the law changes, the entity must promptly change and document its policies, and revise its notice if the change affects it.",
    [[E, "SUBJECT_TO", "PrivacyRule"], [E, "CIRCUMSTANCE", "ChangeInLaw"]], [[E, "OWES", P("164.530(i)(3)")]]);
  permit("ChangeReserved", ["164.530(i)(4)(i)", "164.530(i)(4)(i)(A)", "164.530(i)(4)(i)(B)", "164.530(i)(4)(i)(C)"], "Having reserved the right in its notice, an entity changing a stated practice must make sure the change complies, document it, and revise the notice; the change may apply to PHI it already holds.",
    [[E, "CIRCUMSTANCE", "MaterialChangeInPractices"], [E, "CIRCUMSTANCE", "ReservedRightToChange"]], [[E, "OWES", P("164.530(i)(4)(i)")]]);
  permit("ChangeNotReserved", ["164.530(i)(4)(ii)", "164.530(i)(4)(ii)(A)", "164.530(i)(4)(ii)(B)"], "Without that reservation, the change applies only to PHI created or received after the revised notice takes effect.",
    [[E, "CIRCUMSTANCE", "MaterialChangeInPractices"], ["NOT", E, "CIRCUMSTANCE", "ReservedRightToChange"]], [[E, "OWES", P("164.530(i)(4)(ii)")]]);
  permit("ChangeOther", ["164.530(i)(5)", "164.530(i)(5)(i)", "164.530(i)(5)(ii)"], "Other policies may change at any time, if the revision complies and is documented before it takes effect.",
    [[E, "CIRCUMSTANCE", "ChangesOtherPolicy"]], [[E, "OWES", P("164.530(i)(5)")]]);
  ex("Duty_Training", { title: "an insured group plan that sees only summaries owes no training program", says: [["plan", "IS", "GroupHealthPlan"], ["plan", "CIRCUMSTANCE", "InsuredOnly"]],
    expect: [["plan", "SUBJECT_TO", "PrivacyRule"], ["plan", "STATUS", "Exempt530k"]], not: [["plan", "OWES", "S164_530_b_1"]] });

  // § 164.532 transition
  permit("PriorAuthorization", ["164.532(a)", "164.532(b)"], "PHI created or received before the compliance date may be used or disclosed under an authorization or express legal permission obtained before it, if that permission specifically permits the use and there is no agreed restriction.",
    [[A, "BY", E], [A, "PURSUANT_TO", "x:PriorPermission"], [A, "WITH", "PHIBeforeComplianceDate"], ["x:PriorPermission", "HAS_ELEMENT", "SpecificallyPermits"], ["NOT", A, "WITH", "AgreedRestriction"]],
    [[A, "PERMITTED_UNDER", P("164.532(b)")]]);
  for (const [doc, n] of [["PriorPermission", 1], ["InformedConsent", 2], ["IRBConsentWaiver", 3], ["WaiverOfAuthorization", 4]])
    permit(`PriorResearchPermission_${doc}`, ["164.532(a)", "164.532(c)", `164.532(c)(${n})`], `For research, PHI may be used or disclosed under ${{ 1: "an authorization or express legal permission", 2: "the individual's informed consent to the research", 3: "an IRB's waiver of informed consent", 4: "a waiver of authorization under 164.512(i)(1)(i)" }[n]} obtained before the compliance date, if there is no agreed restriction.`,
      [[A, "BY", E], [A, "FOR", "Research"], [A, "PURSUANT_TO", `x:${doc}`], ["x:" + doc, "DOC_WITH", "ObtainedBeforeComplianceDate"], ["NOT", A, "WITH", "AgreedRestriction"]], [[A, "PERMITTED_UNDER", P("164.532(c)")]]);
  permit("DeemedCompliance", ["164.532(d)", "164.532(e)(1)", "164.532(e)(1)(i)", "164.532(e)(1)(ii)"],
    "A business associate contract in place before January 25, 2013, not renewed or modified in the transition window, was deemed compliant for a limited period.",
    [[D, "TO", "b:BusinessAssociate"], [D, "PURSUANT_TO", "c:BusinessAssociateContract"], ["c:BusinessAssociateContract", "DOC_WITH", "EnteredBeforeJan2013"], ["c:BusinessAssociateContract", "DOC_WITH", "NotRenewedInWindow"], ["NOT", "c:BusinessAssociateContract", "DOC_WITH", "DeemedPeriodEnded"]],
    [[D, "WITH", "SatisfactoryAssurances"]]);
  permit("DeemedComplianceEnded", ["164.532(e)(2)", "164.532(e)(2)(i)", "164.532(e)(2)(ii)"], "Deemed compliance ends when the contract is renewed or modified after September 23, 2013, or on September 22, 2014, whichever is earlier.",
    [["c:BusinessAssociateContract", "DOC_WITH", "DeemedPeriodEnded"]], [["c:BusinessAssociateContract", "HAS_DEFECT", "Expired"]]);
  permit("DeemedComplianceResponsibilities", ["164.532(e)(3)"], "Deemed compliance does not relieve the covered entity of access, amendment, accounting and mitigation for PHI its business associate holds.",
    [["c:BusinessAssociateContract", "ISSUED_BY", E], ["c:BusinessAssociateContract", "DOC_WITH", "EnteredBeforeJan2013"]], [[E, "OWES", P("164.532(e)(3)")]]);
  permit("PriorDataUseAgreement", ["164.532(f)", "164.532(f)(1)", "164.532(f)(2)"], "Under a data use agreement in place before January 25, 2013, a limited data set could still be disclosed for remuneration until the agreement was renewed or modified, or September 22, 2014.",
    [[D, "OF", "LimitedDataSet"], [D, "WITH", "Remuneration"], [D, "PURSUANT_TO", "u:DataUseAgreement"], ["u:DataUseAgreement", "DOC_WITH", "EnteredBeforeJan2013"], ["NOT", "u:DataUseAgreement", "DOC_WITH", "DeemedPeriodEnded"]],
    [[D, "PERMITTED_UNDER", P("164.532(f)")]]);

  // § 164.534 compliance dates; § 164.535 severability
  permit("ComplianceDateProvider", ["164.534(a)"], "A covered health care provider had to comply by April 14, 2003.", [["p:CoveredHealthCareProvider", "IS", "CoveredHealthCareProvider"]], [["p:CoveredHealthCareProvider", "OWES", P("164.534(a)")]]);
  permit("ComplianceDatePlan", ["164.534(b)", "164.534(b)(1)"], "A health plan other than a small one had to comply by April 14, 2003.", [["h:HealthPlan", "IS", "HealthPlan"], ["NOT", "h:HealthPlan", "CIRCUMSTANCE", "SmallHealthPlan"]], [["h:HealthPlan", "OWES", P("164.534(b)(1)")]]);
  permit("ComplianceDateSmallPlan", ["164.534(b)", "164.534(b)(2)"], "A small health plan had until April 14, 2004.", [["h:HealthPlan", "CIRCUMSTANCE", "SmallHealthPlan"]], [["h:HealthPlan", "OWES", P("164.534(b)(2)")]]);
  permit("ComplianceDateClearinghouse", ["164.534(c)"], "A clearinghouse had to comply by April 14, 2003.", [["c:HealthCareClearinghouse", "IS", "HealthCareClearinghouse"]], [["c:HealthCareClearinghouse", "OWES", P("164.534(c)")]]);
  permit("SeverableUtterly", ["164.535"], "A provision of the 2024 reproductive health care rule held utterly invalid is severed; the rest stands.",
    [["s:Provision", "STATUS", "HeldInvalid"], ["s:Provision", "STATUS", "UtterlyInvalid"]], [["s:Provision", "STATUS", "Severable"]]);
  permit("SeverableConstrued", ["164.535"], "A provision held invalid only in part, or as applied, is construed to give it the greatest effect the law permits.",
    [["s:Provision", "STATUS", "HeldInvalid"], ["NOT", "s:Provision", "STATUS", "UtterlyInvalid"]], [["s:Provision", "STATUS", "ConstruedForMaximumEffect"]]);
}
