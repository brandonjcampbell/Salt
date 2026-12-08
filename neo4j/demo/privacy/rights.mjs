// §§ 164.520-164.528: the individual's rights. Notice, restriction and confidential communications, access, amendment,
// accounting. Requests are things with statements of their own: MADE_TO the entity, REQUESTED_BY the individual,
// DAYS_ELAPSED since they were made, REQ_WITH circumstances, ON_GROUND a ground for denial, REQUEST_STATUS what the
// entity did (Granted, Denied) or what follows (Late, Timely, MayBeDenied ...). Deadlines are the provisions' own DAYS
// facts, compared with LT: no arithmetic in a pattern.

// The notice's statements feed rules of 164.502(i) and 164.514(f) that read their absence, so this part comes first.
export function rightsEarly(m) {
  const { rule, ex, thing } = m;
  thing("FundraisingStatement", "Element");
  rule({ name: "NoticeSaysFundraising", cites: ["164.520(b)(1)(iii)", "164.520(b)(1)(iii)(A)"],
    plain: "A covered entity whose notice has the separate statement that it may contact the individual to raise funds (and that they may opt out) has the statement fundraising depends on.",
    of: [["n:Notice", "ISSUED_BY", "e:CoveredEntity"], ["n:Notice", "HAS_ELEMENT", "FundraisingStatement"]], gen: [["e:CoveredEntity", "CIRCUMSTANCE", "NoticeStatementIncluded"]] });
  ex("NoticeSaysFundraising", { says: [["clinic", "IS", "CoveredHealthCareProvider"], ["npp", "IS", "Notice"], ["npp", "ISSUED_BY", "clinic"], ["npp", "HAS_ELEMENT", "FundraisingStatement"],
    ["ann", "IS", "Individual"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"], ["u1", "FOR", "Fundraising"], ["u1", "ABOUT", "ann"], ["u1", "OF", "DemographicInformation"]],
    expect: [["clinic", "CIRCUMSTANCE", "NoticeStatementIncluded"], ["u1", "PERMITTED_UNDER", "S164_514_f_1"]], not: [["u1", "PROHIBITED_UNDER", "S164_502_i"], ["u1", "PROHIBITED_UNDER", "S164_514_f_2_i"]] });
}

export function rights(m) {
  const { rule, ex, auto, thing, kind, fact, P } = m;
  const A = "a:Act", D = "a:Disclosure", E = "e:CoveredEntity";
  const permit = (name, cites, plain, of, gen, opts) => { rule({ name, cites, plain, of, gen }); auto(name, opts); return name; };
  // a document's required elements: one rule per missing element (its case has every other), then validity
  const documentElements = (prefix, kindName, v, elements, validCites, plainKind) => {
    const X = `${v}:${kindName}`, inst = `${v}_${kindName.toLowerCase()}`;
    for (const [e, cfr, extra = []] of elements) {
      rule({ name: `${prefix}Lacks_${e}`, cites: [cfr, ...extra], plain: `${plainKind} without this (${cfr}) is incomplete.`,
        of: [[X, "IS", kindName], ["NOT", X, "HAS_ELEMENT", e]], gen: [[X, "HAS_DEFECT", "Incomplete"]] });
      auto(`${prefix}Lacks_${e}`, { extra: elements.filter(([x]) => x !== e).map(([x]) => [inst, "HAS_ELEMENT", x]) });
    }
    permit(`${prefix}Complete`, validCites, `${plainKind} with every required element, and no defect, meets the requirements.`,
      [...elements.map(([e]) => [X, "HAS_ELEMENT", e]), ["NOT", X, "HAS_DEFECT", "x:Defect"]], [[X, "HAS_STATUS", "Valid"]]);
  };
  const days = (cfr, n) => { const p = P(cfr); fact(p, "DAYS", n); return p; };
  const REQ = (k, v = "r") => `${v}:${k}`;
  // timeliness: late past the first limit without an extension, late past the second with one; timely if answered and not late
  const deadlines = (prefix, k, first, firstDays, second, secondDays, cites, what) => {
    const R = REQ(k), p1 = days(first, firstDays), p2 = days(second, secondDays);
    rule({ name: `${prefix}Late`, cites: [first, ...cites], plain: `A covered entity must act on ${what} within ${firstDays} days; past that with no extension, the request is late.`,
      of: [[R, "DAYS_ELAPSED", "n:Int"], [p1, "DAYS", "t:Int"], ["LT", "t", "n"], ["NOT", R, "REQ_WITH", "ExtensionNoticeGiven"]], gen: [[R, "REQUEST_STATUS", "Late"]] });
    rule({ name: `${prefix}LateExtended`, cites: [second, `${second}(A)`], plain: `With one written extension (reasons and a date, given within the first ${firstDays} days), the limit is ${secondDays} days.`,
      of: [[R, "DAYS_ELAPSED", "n:Int"], [p2, "DAYS", "t:Int"], ["LT", "t", "n"], [R, "REQ_WITH", "ExtensionNoticeGiven"]], gen: [[R, "REQUEST_STATUS", "Late"]] });
    rule({ name: `${prefix}OneExtension`, cites: [`${second}(B)`], plain: "Only one extension is allowed.",
      of: [[R, "REQ_WITH", "SecondExtension"]], gen: [[R, "REQUEST_STATUS", "Late"]] });
    rule({ name: `${prefix}Timely`, cites: [first], plain: `${what[0].toUpperCase() + what.slice(1)} answered within the limit was answered on time.`,
      of: [[R, "REQ_WITH", "Responded"], ["NOT", R, "REQUEST_STATUS", "Late"]], gen: [[R, "REQUEST_STATUS", "Timely"]] });
    const r = (extra) => [["clinic", "IS", "CoveredHealthCareProvider"], ["ann", "IS", "Individual"], ["r1", "IS", k], ["r1", "MADE_TO", "clinic"], ["r1", "REQUESTED_BY", "ann"], ...extra];
    ex(`${prefix}Late`, { says: r([["r1", "DAYS_ELAPSED", firstDays + 5]]), expect: [["r1", "REQUEST_STATUS", "Late"]] });
    ex(`${prefix}Late`, { title: "still within the limit", says: r([["r1", "DAYS_ELAPSED", firstDays - 5]]), not: [["r1", "REQUEST_STATUS", "Late"]] });
    ex(`${prefix}LateExtended`, { says: r([["r1", "DAYS_ELAPSED", secondDays + 1], ["r1", "REQ_WITH", "ExtensionNoticeGiven"]]), expect: [["r1", "REQUEST_STATUS", "Late"]] });
    ex(`${prefix}LateExtended`, { title: "extended, and answered inside it", says: r([["r1", "DAYS_ELAPSED", firstDays + 5], ["r1", "REQ_WITH", "ExtensionNoticeGiven"], ["r1", "REQ_WITH", "Responded"]]), expect: [["r1", "REQUEST_STATUS", "Timely"]], not: [["r1", "REQUEST_STATUS", "Late"]] });
    ex(`${prefix}OneExtension`, { says: r([["r1", "DAYS_ELAPSED", firstDays + 5], ["r1", "REQ_WITH", "ExtensionNoticeGiven"], ["r1", "REQ_WITH", "SecondExtension"]]), expect: [["r1", "REQUEST_STATUS", "Late"]] });
    ex(`${prefix}Timely`, { says: r([["r1", "DAYS_ELAPSED", firstDays - 1], ["r1", "REQ_WITH", "Responded"]]), expect: [["r1", "REQUEST_STATUS", "Timely"]] });
    ex(`${prefix}Timely`, { title: "answered, but late", says: r([["r1", "DAYS_ELAPSED", firstDays + 1], ["r1", "REQ_WITH", "Responded"]]), expect: [["r1", "REQUEST_STATUS", "Late"]], not: [["r1", "REQUEST_STATUS", "Timely"]] });
  };
  for (const k of ["ExtensionNoticeGiven", "SecondExtension", "Responded", "InsuredOnly", "CreatesOrReceivesPHI", "MaintainsPart2Records", "MaterialChangeInPractices",
    "PostsNoticeOnWebsite", "DirectTreatmentRelationship", "PhysicalServiceSite", "MaintainsWebsite", "AgreedToElectronicNotice", "AgreeToAbideByJointNotice",
    "ToHealthPlan", "OralAgreementDocumented", "EntityInformedIndividual", "RestrictionUnderA1vi", "OnlyProspective", "Reasonable", "RequiresWrittenRequests",
    "RequiresEndangermentStatement", "EndangermentStated", "AlternativeAddressSpecified", "PaymentHandlingStated", "ExplanationDemanded", "ReviewRequested",
    "FeeCharged", "FeeCostBased", "ElectronicCopyRequested", "DirectsTransmission", "SignedWrittenDirection", "SummaryProvided", "AgreedToSummary",
    "NotMaintained", "KnowsWhereMaintained", "OtherInformationAccessible", "DisagreementSubmitted", "IndividualRequestsInclusion", "StandardTransaction",
    "InformedByAnotherEntity", "InformedOfWrittenRequirement", "ReasonableBasisOriginatorUnavailable", "PersonsIdentifiedByIndividual", "PersonsKnownToHave",
    "AgencyStatementImpedes", "OralStatementOnly", "WrittenStatementWithin30Days", "PeriodOverSixYears", "PriorRequestWithin12Months", "InformedOfFeeInAdvance",
    "RepeatedDisclosuresToSameRecipient", "ResearchDisclosuresOver50", "LikelyDisclosedToResearch", "BeforeComplianceDate", "PlanIssuerProvidesNotice"]) thing(k, "Circumstance");
  for (const k of ["MayBeDeniedWithoutReview", "MayBeDeniedWithReview", "NoRightToNotice", "NotRequiredToAgree", "ImproperFee", "ImproperResponse",
    "SummarizesRepeatedDisclosures", "ResearchListingComplete", "SuspendedFor30Days", "NoticeNotRequired", "MayRequireWriting"]) thing(k, "Status");
  for (const k of ["RequestNoFurtherUse", "ReviewByProfessional", "DocumentOralStatement"]) thing(k, "Requirement");
  kind("ReviewableGround", "Circumstance"); kind("UnreviewableGround", "Circumstance"); kind("AmendmentGround", "Circumstance");
  kind("AccountingDocument", "Document");

  // ---------------------------------------------------------------- § 164.520 notice of privacy practices
  for (const k of ["HealthPlan", "CoveredHealthCareProvider", "HealthCareClearinghouse"])
    permit(`NoticeOwed_${k}`, ["164.520(a)(1)", "164.520(c)", "164.520(e)"], "An individual has a right to adequate notice of the uses and disclosures a covered entity may make, and of their rights and its duties; the entity must make it available to anyone who asks.",
      [[`e:${k}`, "IS", k]], [[`e:${k}`, "OWES", P("164.520(a)(1)")], [`e:${k}`, "OWES", P("164.520(c)")], [`e:${k}`, "OWES", P("164.520(e)")]]);
  permit("NoticePart2", ["164.520(a)(2)"], "An entity that creates or keeps substance use disorder records under 42 CFR part 2 must give notice of them as part of this notice.",
    [[E, "CIRCUMSTANCE", "MaintainsPart2Records"]], [[E, "OWES", P("164.520(a)(2)")]]);
  permit("GroupPlanInsuredWithPHI", ["164.520(a)(3)(i)", "164.520(a)(3)(i)(A)", "164.520(a)(3)(i)(B)", "164.520(a)(3)(ii)", "164.520(a)(3)(ii)(A)", "164.520(a)(3)(ii)(B)"],
    "A fully insured group health plan that creates or receives PHI beyond summary and enrollment information must keep a notice and give it on request (the issuer gives it to enrollees).",
    [["g:GroupHealthPlan", "CIRCUMSTANCE", "InsuredOnly"], ["g:GroupHealthPlan", "CIRCUMSTANCE", "CreatesOrReceivesPHI"]], [["g:GroupHealthPlan", "OWES", P("164.520(a)(3)(ii)")]]);
  permit("GroupPlanInsuredWithoutPHI", ["164.520(a)(3)(iii)"], "A fully insured group health plan that receives only summary and enrollment information need not keep or give a notice.",
    [["g:GroupHealthPlan", "CIRCUMSTANCE", "InsuredOnly"], ["NOT", "g:GroupHealthPlan", "CIRCUMSTANCE", "CreatesOrReceivesPHI"]], [["g:GroupHealthPlan", "STATUS", "NoticeNotRequired"]]);
  permit("InmateNoNotice", ["164.520(a)(4)"], "An inmate has no right to notice, and the notice requirements do not apply to a correctional institution that is a covered entity.",
    [["i:Inmate", "IS", "Inmate"]], [["i:Inmate", "STATUS", "NoRightToNotice"]]);
  const NOTICE = [["HeaderStatement", "164.520(b)(1)(i)"], ["TPOExamples", "164.520(b)(1)(ii)(A)"], ["OtherPurposes", "164.520(b)(1)(ii)(B)"], ["StricterLawReflected", "164.520(b)(1)(ii)(C)"],
    ["SufficientDetail", "164.520(b)(1)(ii)(D)"], ["AuthorizationRequiredStatement", "164.520(b)(1)(ii)(E)"], ["ReproductiveProhibitionExample", "164.520(b)(1)(ii)(F)"],
    ["AttestationExample", "164.520(b)(1)(ii)(G)"], ["RedisclosureNotice", "164.520(b)(1)(ii)(H)"],
    ["RightToRequestRestriction", "164.520(b)(1)(iv)(A)"], ["RightToConfidentialCommunications", "164.520(b)(1)(iv)(B)"], ["RightToInspectAndCopy", "164.520(b)(1)(iv)(C)"],
    ["RightToAmend", "164.520(b)(1)(iv)(D)"], ["RightToAccounting", "164.520(b)(1)(iv)(E)"], ["RightToPaperCopy", "164.520(b)(1)(iv)(F)"],
    ["DutyToMaintainPrivacy", "164.520(b)(1)(v)(A)"], ["DutyToAbideByNotice", "164.520(b)(1)(v)(B)"], ["ReservesRightToChange", "164.520(b)(1)(v)(C)"],
    ["ComplaintStatement", "164.520(b)(1)(vi)"], ["ContactPerson", "164.520(b)(1)(vii)"], ["EffectiveDate", "164.520(b)(1)(viii)"]];
  for (const [e] of NOTICE) thing(e, "Element");
  for (const [w, stmt, n] of [["PlanIssuerProvidesNotice", "SponsorDisclosureStatement", "B"], ["UsesPHIForUnderwriting", "GeneticUnderwritingStatement", "C"], ["MaintainsPart2Records", "Part2RecordsStatement", "D"], ["Part2Fundraising", "Part2FundraisingStatement", "E"], ["IntendsFundraising", "FundraisingStatement", "A"]]) {
    thing(w, "Circumstance"); thing(stmt, "Element");
    permit(`NoticeSeparateStatement_${n}`, ["164.520(b)(1)(iii)", `164.520(b)(1)(iii)(${n})`], `An entity that ${{ A: "intends to raise funds from individuals", B: "is a group health plan (or its issuer) that discloses to the plan sponsor", C: "is a health plan using PHI for underwriting", D: "receives records subject to 42 CFR part 2", E: "intends to use part 2 records for fundraising" }[n]} must say so in a separate statement in its notice.`,
      [["n:Notice", "ISSUED_BY", E], [E, "CIRCUMSTANCE", w], ["NOT", "n:Notice", "HAS_ELEMENT", stmt]], [["n:Notice", "HAS_DEFECT", "Incomplete"]],
      { extra: [["n_notice", "IS", "Notice"], ...NOTICE.map(([e]) => ["n_notice", "HAS_ELEMENT", e])] });
  }
  documentElements("Notice", "Notice", "n", NOTICE.map(([e, c]) => [e, c, [c.replace(/\([A-H]\)$/, ""), "164.520(b)(1)"].filter((x, i, a) => x !== c && a.indexOf(x) === i)]),
    ["164.520(b)(1)", "164.520(b)(1)(ii)", "164.520(b)(1)(iv)", "164.520(b)(1)(v)", "164.520(b)(2)(i)", "164.520(b)(2)(ii)"], "A notice of privacy practices");
  permit("NoticeRevision", ["164.520(b)(3)"], "When its practices change materially, the entity must promptly revise and distribute its notice; the change may not be implemented before the revised notice takes effect, unless required by law.",
    [["n:Notice", "ISSUED_BY", E], [E, "CIRCUMSTANCE", "MaterialChangeInPractices"]], [[E, "OWES", P("164.520(b)(3)")]]);
  permit("HealthPlanNotice", ["164.520(c)(1)(i)", "164.520(c)(1)(i)(A)", "164.520(c)(1)(i)(B)", "164.520(c)(1)(ii)", "164.520(c)(1)(iii)", "164.520(c)(1)(iv)"],
    "A health plan must give its notice to those it covers and to new enrollees at enrollment, and remind them at least every three years how to get it (to the named insured is enough; one plan with several notices gives each person the one that applies).",
    [["e:HealthPlan", "IS", "HealthPlan"]], [["e:HealthPlan", "OWES", P("164.520(c)(1)(i)")], ["e:HealthPlan", "OWES", P("164.520(c)(1)(ii)")]]);
  permit("HealthPlanMaterialChangeWeb", ["164.520(c)(1)(v)", "164.520(c)(1)(v)(A)"], "A health plan that posts its notice online must post a material change by its effective date and include it in the next annual mailing.",
    [["e:HealthPlan", "CIRCUMSTANCE", "MaterialChangeInPractices"], ["e:HealthPlan", "CIRCUMSTANCE", "PostsNoticeOnWebsite"]], [["e:HealthPlan", "OWES", P("164.520(c)(1)(v)(A)")]]);
  permit("HealthPlanMaterialChangeMail", ["164.520(c)(1)(v)", "164.520(c)(1)(v)(B)"], "A health plan that does not post it online must send the revised notice or the change within 60 days.",
    [["e:HealthPlan", "CIRCUMSTANCE", "MaterialChangeInPractices"], ["NOT", "e:HealthPlan", "CIRCUMSTANCE", "PostsNoticeOnWebsite"]], [["e:HealthPlan", "OWES", P("164.520(c)(1)(v)(B)")]]);
  permit("ProviderNotice", ["164.520(c)(2)", "164.520(c)(2)(i)", "164.520(c)(2)(i)(A)", "164.520(c)(2)(i)(B)", "164.520(c)(2)(ii)", "164.520(c)(2)(iv)"],
    "A provider with a direct treatment relationship must give the notice by the first service (as soon as practicable after an emergency), try in good faith to get a written acknowledgment, and make revisions available.",
    [["p:CoveredHealthCareProvider", "CIRCUMSTANCE", "DirectTreatmentRelationship"]], [["p:CoveredHealthCareProvider", "OWES", P("164.520(c)(2)(i)")], ["p:CoveredHealthCareProvider", "OWES", P("164.520(c)(2)(ii)")], ["p:CoveredHealthCareProvider", "OWES", P("164.520(c)(2)(iv)")]]);
  permit("ProviderNoticeOnSite", ["164.520(c)(2)(iii)", "164.520(c)(2)(iii)(A)", "164.520(c)(2)(iii)(B)"], "With a physical site, the provider must have the notice there to take and post it prominently.",
    [["p:CoveredHealthCareProvider", "CIRCUMSTANCE", "DirectTreatmentRelationship"], ["p:CoveredHealthCareProvider", "CIRCUMSTANCE", "PhysicalServiceSite"]], [["p:CoveredHealthCareProvider", "OWES", P("164.520(c)(2)(iii)")]]);
  permit("NoticeOnWebsite", ["164.520(c)(3)(i)"], "An entity with a website about its services must post its notice there.",
    [[E, "CIRCUMSTANCE", "MaintainsWebsite"]], [[E, "OWES", P("164.520(c)(3)(i)")]]);
  permit("NoticeByEmail", ["164.520(c)(3)(ii)", "164.520(c)(3)(iii)", "164.520(c)(3)(iv)"], "The notice may go by e-mail if the individual agrees, and they keep the right to a paper copy.",
    [["d:Notice", "ISSUED_BY", E], ["d:Notice", "TO_INDIVIDUAL", "i:Individual"], ["i:Individual", "CIRCUMSTANCE", "AgreedToElectronicNotice"]], [[E, "OWES", P("164.520(c)(3)(iv)")]]);
  m.link("TO_INDIVIDUAL", "Document", "Individual");
  const JOINT = [["DescribesEntities", "164.520(d)(2)(i)"], ["DescribesSites", "164.520(d)(2)(ii)"], ["StatesSharing", "164.520(d)(2)(iii)"]];
  for (const [e] of JOINT) thing(e, "Element");
  permit("JointNotice", ["164.520(d)", "164.520(d)(1)", "164.520(d)(2)", "164.520(d)(2)(i)", "164.520(d)(2)(ii)", "164.520(d)(2)(iii)", "164.520(d)(3)", "164.520(d)(4)"],
    "Entities in an organized health care arrangement may give one joint notice if they agree to abide by it and it describes the entities, the sites and the sharing; giving it to the individual satisfies each.",
    [["n:Notice", "ISSUED_BY", "o:OrganizedHealthCareArrangement"], ["o:OrganizedHealthCareArrangement", "CIRCUMSTANCE", "AgreeToAbideByJointNotice"], ...JOINT.map(([e]) => ["n:Notice", "HAS_ELEMENT", e])],
    [["n:Notice", "HAS_STATUS", "Valid"]]);
  ex("NoticeComplete", { title: "a fundraiser's notice without the fundraising statement", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["clinic", "CIRCUMSTANCE", "IntendsFundraising"], ["npp", "IS", "Notice"], ["npp", "ISSUED_BY", "clinic"], ...NOTICE.map(([e]) => ["npp", "HAS_ELEMENT", e])],
    expect: [["npp", "HAS_DEFECT", "Incomplete"]], not: [["npp", "HAS_STATUS", "Valid"]] });

  // ---------------------------------------------------------------- § 164.522 restrictions and confidential communications
  const RR = "r:RestrictionRequest";
  permit("RestrictionMayBeRequested", ["164.522(a)(1)(i)", "164.522(a)(1)(i)(A)", "164.522(a)(1)(i)(B)", "164.522(a)(3)"],
    "A covered entity must let an individual request restrictions on uses and disclosures for treatment, payment and operations and to family and friends, and must document any restriction it agrees to.",
    [[RR, "MADE_TO", E], [RR, "REQUESTED_BY", "i:Individual"]], [[E, "OWES", P("164.522(a)(1)(i)")], [E, "OWES", P("164.522(a)(3)")]]);
  permit("RestrictionMustBeAgreed", ["164.522(a)(1)(vi)", "164.522(a)(1)(vi)(A)", "164.522(a)(1)(vi)(B)"],
    "A covered entity must agree to withhold from a health plan PHI about an item or service paid for in full out of pocket, when the disclosure is for payment or operations and not required by law.",
    [[RR, "MADE_TO", E], [RR, "REQ_WITH", "ToHealthPlan"], [RR, "REQ_WITH", "ForPaymentOrOperations"], [RR, "REQ_WITH", "PaidInFull"], ["NOT", RR, "REQ_WITH", "RequiredByLaw"]],
    [[RR, "REQUEST_STATUS", "MustBeAgreed"]]);
  permit("RestrictionNotRequired", ["164.522(a)(1)(ii)"], "Otherwise a covered entity is not required to agree to a restriction.",
    [[RR, "MADE_TO", E], ["NOT", RR, "REQUEST_STATUS", "MustBeAgreed"]], [[RR, "REQUEST_STATUS", "NotRequiredToAgree"]]);
  ex("RestrictionNotRequired", { title: "paid in full, kept from the plan", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["r1", "IS", "RestrictionRequest"], ["r1", "MADE_TO", "clinic"], ["r1", "REQ_WITH", "ToHealthPlan"], ["r1", "REQ_WITH", "ForPaymentOrOperations"], ["r1", "REQ_WITH", "PaidInFull"]],
    expect: [["r1", "REQUEST_STATUS", "MustBeAgreed"]], not: [["r1", "REQUEST_STATUS", "NotRequiredToAgree"]] });
  permit("AgreedRestriction", ["164.502(c)", "164.522(a)(1)(iii)", "164.522(a)(1)(v)"],
    "A covered entity that agreed to a restriction may not use or disclose the restricted PHI against it, except for emergency treatment; the restriction does not reach disclosures to the Secretary, the facility directory, or uses and disclosures under 164.512.",
    [[A, "WITH", "AgreedRestriction"], ["NOT", A, "WITH", "EmergencyTreatmentNeeded"], ["NOT", A, "WITH", "PermittedBy512"], ["NOT", A, "FOR", "ComplianceInvestigation"], ["NOT", A, "FOR", "FacilityDirectory"]],
    [[A, "PROHIBITED_UNDER", P("164.502(c)")]]);
  ex("AgreedRestriction", { title: "a restricted record, reported to public health", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["cdc", "IS", "PublicHealthAuthority"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "cdc"], ["d1", "FOR", "PublicHealth"], ["d1", "WITH", "AgreedRestriction"]],
    expect: [["d1", "PERMITTED_UNDER", "S164_512_b_1_i"]], not: [["d1", "PROHIBITED_UNDER", "S164_502_c"]] });
  permit("RestrictedEmergency", ["164.522(a)(1)(iv)"], "Restricted PHI given to a provider for emergency treatment comes with a request that the provider not use or disclose it further.",
    [[D, "WITH", "AgreedRestriction"], [D, "WITH", "EmergencyTreatmentNeeded"], [D, "TO", "p:HealthCareProvider"]], [[D, "NEEDS", "RequestNoFurtherUse"]]);
  const TR = "t:TerminationOfRestriction";
  for (const [w, n] of [["InWriting", "i"], ["OralAgreementDocumented", "ii"]])
    permit(`TerminateRestriction_${n}`, ["164.522(a)(2)", `164.522(a)(2)(${n})`], `A restriction ends if the individual ${n === "i" ? "agrees to or asks for its end in writing" : "agrees orally and the agreement is documented"}.`,
      [[TR, "REQ_WITH", w]], [[TR, "REQUEST_STATUS", "Granted"]]);
  permit("TerminateRestrictionByEntity", ["164.522(a)(2)(iii)", "164.522(a)(2)(iii)(B)"], "The entity may end it by telling the individual, but only for PHI created or received afterwards.",
    [[TR, "REQ_WITH", "EntityInformedIndividual"], ["NOT", TR, "REQ_WITH", "RestrictionUnderA1vi"]], [[TR, "REQUEST_STATUS", "Granted"], [TR, "REQ_WITH", "OnlyProspective"]]);
  permit("TerminateRequiredRestriction", ["164.522(a)(2)(iii)(A)"], "It may not end that way a restriction it was required to agree to (paid in full, kept from the plan).",
    [[TR, "REQ_WITH", "EntityInformedIndividual"], [TR, "REQ_WITH", "RestrictionUnderA1vi"]], [[TR, "REQUEST_STATUS", "Denied"]]);
  const CC = "c:ConfidentialCommunicationRequest";
  permit("ConfidentialCommunicationsProvider", ["164.502(h)", "164.522(b)(1)(i)", "164.522(b)(2)(iii)"], "A covered provider must accommodate reasonable requests to receive communications by other means or at other places, and may not ask why.",
    [[CC, "MADE_TO", "p:CoveredHealthCareProvider"], [CC, "REQ_WITH", "Reasonable"]], [[CC, "REQUEST_STATUS", "MustBeAccommodated"]]);
  permit("ConfidentialCommunicationsPlan", ["164.522(b)(1)(ii)"], "A health plan must accommodate reasonable requests too.",
    [[CC, "MADE_TO", "h:HealthPlan"], [CC, "REQ_WITH", "Reasonable"], ["NOT", "h:HealthPlan", "CIRCUMSTANCE", "RequiresEndangermentStatement"]], [[CC, "REQUEST_STATUS", "MustBeAccommodated"]]);
  permit("ConfidentialCommunicationsPlanStatement", ["164.522(b)(1)(ii)", "164.522(b)(2)(iv)"], "A plan that requires one may ask for a statement that disclosure could endanger the individual; with it, the request must be accommodated.",
    [[CC, "MADE_TO", "h:HealthPlan"], [CC, "REQ_WITH", "Reasonable"], ["h:HealthPlan", "CIRCUMSTANCE", "RequiresEndangermentStatement"], [CC, "REQ_WITH", "EndangermentStated"]], [[CC, "REQUEST_STATUS", "MustBeAccommodated"]]);
  permit("ConfidentialCommunicationsWriting", ["164.522(b)(2)(i)"], "An entity may require the request in writing.",
    [[CC, "MADE_TO", E], [E, "CIRCUMSTANCE", "RequiresWrittenRequests"], ["NOT", CC, "REQ_WITH", "InWriting"]], [[CC, "REQUEST_STATUS", "MayBeDenied"]],
    { extra: [["c_confidentialcommunicationrequest", "REQ_WITH", "AlternativeAddressSpecified"]] });
  permit("ConfidentialCommunicationsConditions", ["164.522(b)(2)(ii)", "164.522(b)(2)(ii)(A)", "164.522(b)(2)(ii)(B)"], "It may condition the accommodation on an alternative address or method of contact (and, where appropriate, how payment will be handled).",
    [[CC, "MADE_TO", E], ["NOT", CC, "REQ_WITH", "AlternativeAddressSpecified"]], [[CC, "REQUEST_STATUS", "MayBeDenied"]]);
  permit("ConfidentialCommunicationsNoExplanation", ["164.522(b)(2)(iii)"], "A provider that demands the reason for the request as a condition is not in compliance.",
    [[CC, "MADE_TO", "p:CoveredHealthCareProvider"], [CC, "REQ_WITH", "ExplanationDemanded"]], [["p:CoveredHealthCareProvider", "STATUS", "NotInCompliance"]]);

  // ---------------------------------------------------------------- § 164.524 access
  const AR = "r:AccessRequest";
  const UNREV = [["OfPsychotherapyNotes", "164.524(a)(2)(i)", ["164.524(a)(1)(i)"]], ["CompiledForLitigation", "164.524(a)(2)(i)", ["164.524(a)(1)(ii)"]], ["InmateSafetyRisk", "164.524(a)(2)(ii)"],
    ["ResearchInProgressAgreed", "164.524(a)(2)(iii)"], ["PrivacyActExempt", "164.524(a)(2)(iv)"], ["PromiseOfConfidentiality", "164.524(a)(2)(v)"]];
  const REV = [["EndangersLifeOrSafety", "164.524(a)(3)(i)"], ["ReferencesOtherPersonHarm", "164.524(a)(3)(ii)"], ["RepresentativeAccessHarm", "164.524(a)(3)(iii)"]];
  for (const [g] of UNREV) thing(g, "UnreviewableGround"); for (const [g] of REV) thing(g, "ReviewableGround");
  permit("AccessRight", ["164.524(a)(1)", "164.524(b)(1)", "164.524(e)", "164.524(e)(1)", "164.524(e)(2)"],
    "An individual has a right to inspect and get a copy of their PHI in a designated record set for as long as it is kept; the entity must let them ask (it may require writing, if it says so in advance) and must document its record sets and who handles requests.",
    [[AR, "MADE_TO", E], [AR, "REQUESTED_BY", "i:Individual"]], [[AR, "REQUEST_STATUS", "Owed"], [E, "OWES", P("164.524(e)")]]);
  for (const [g, cfr, extra = []] of UNREV) permit(`AccessDenyUnreviewable_${g}`, ["164.524(a)(2)", cfr, ...extra], `Access may be denied without review where ${g.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} (${cfr}).`,
    [[AR, "ON_GROUND", g]], [[AR, "REQUEST_STATUS", "MayBeDeniedWithoutReview"]]);
  for (const [g, cfr] of REV) permit(`AccessDenyReviewable_${g}`, ["164.524(a)(3)", cfr], `Access may be denied, with a right to review, where a licensed professional judges that ${{ EndangersLifeOrSafety: "it is reasonably likely to endanger the life or physical safety of the individual or another", ReferencesOtherPersonHarm: "it refers to another person and is reasonably likely to cause that person substantial harm", RepresentativeAccessHarm: "a personal representative's access is reasonably likely to cause the individual or another substantial harm" }[g]}.`,
    [[AR, "ON_GROUND", g], [AR, "REQ_WITH", "ProfessionalJudgment"]], [[AR, "REQUEST_STATUS", "MayBeDeniedWithReview"]]);
  permit("AccessReview", ["164.524(a)(4)", "164.524(d)(4)"], "On a reviewable denial the individual may have it reviewed by a licensed professional who did not take part; the entity must refer the request promptly and abide by the result.",
    [[AR, "MADE_TO", E], [AR, "REQUEST_STATUS", "Denied"], [AR, "ON_GROUND", "g:ReviewableGround"], [AR, "REQ_WITH", "ReviewRequested"]], [[AR, "NEEDS", "ReviewByProfessional"], [E, "OWES", P("164.524(d)(4)")]]);
  deadlines("Access", "AccessRequest", "164.524(b)(2)(i)", 30, "164.524(b)(2)(ii)", 60, ["164.524(b)(2)(i)(A)", "164.524(b)(2)(i)(B)"], "a request for access");
  permit("AccessGranted", ["164.524(c)", "164.524(c)(1)", "164.524(c)(2)(i)", "164.524(c)(3)(i)"], "Granting access, the entity must provide it, in the form and format asked for if readily producible, at a convenient time and place (copies by mail if asked).",
    [[AR, "MADE_TO", E], [AR, "REQUEST_STATUS", "Granted"]], [[E, "OWES", P("164.524(c)(1)")], [E, "OWES", P("164.524(c)(2)(i)")], [E, "OWES", P("164.524(c)(3)(i)")]]);
  permit("AccessElectronic", ["164.524(c)(2)(ii)"], "For PHI kept electronically, an electronic copy must be given in the form asked for if readily producible, or a readable form agreed with the individual.",
    [[AR, "MADE_TO", E], [AR, "REQ_WITH", "ElectronicCopyRequested"]], [[E, "OWES", P("164.524(c)(2)(ii)")]]);
  permit("AccessSummaryUnagreed", ["164.524(c)(2)(iii)", "164.524(c)(2)(iii)(A)", "164.524(c)(2)(iii)(B)"], "A summary or explanation instead of the PHI is allowed only if the individual agreed in advance to it and its fee.",
    [[AR, "REQ_WITH", "SummaryProvided"], ["NOT", AR, "REQ_WITH", "AgreedToSummary"]], [[AR, "REQUEST_STATUS", "ImproperResponse"]]);
  permit("AccessTransmit", ["164.524(c)(3)(ii)"], "If the individual's signed written request directs a copy to someone else, the entity must send it there.",
    [[AR, "MADE_TO", E], [AR, "REQ_WITH", "DirectsTransmission"], [AR, "REQ_WITH", "SignedWrittenDirection"]], [[E, "OWES", P("164.524(c)(3)(ii)")]]);
  permit("AccessFee", ["164.524(c)(4)", "164.524(c)(4)(i)", "164.524(c)(4)(ii)", "164.524(c)(4)(iii)", "164.524(c)(4)(iv)"], "A fee for a copy may only be reasonable and cost-based: labor for copying, supplies, postage, an agreed summary.",
    [[AR, "REQ_WITH", "FeeCharged"], ["NOT", AR, "REQ_WITH", "FeeCostBased"]], [[AR, "REQUEST_STATUS", "ImproperFee"]]);
  permit("AccessDenied", ["164.524(d)", "164.524(d)(1)", "164.524(d)(2)", "164.524(d)(2)(i)", "164.524(d)(2)(ii)", "164.524(d)(2)(iii)"],
    "Denying access, the entity must still give access to what it can, and give a timely plain-language written denial with the basis, any review rights, and how to complain to it and the Secretary.",
    [[AR, "MADE_TO", E], [AR, "REQUEST_STATUS", "Denied"]], [[E, "OWES", P("164.524(d)(1)")], [E, "OWES", P("164.524(d)(2)")]]);
  permit("AccessNotMaintained", ["164.524(d)(3)"], "If it does not keep the PHI but knows where it is kept, the entity must say where.",
    [[AR, "MADE_TO", E], [AR, "REQ_WITH", "NotMaintained"], [AR, "REQ_WITH", "KnowsWhereMaintained"]], [[E, "OWES", P("164.524(d)(3)")]]);
  ex("AccessDenyReviewable_EndangersLifeOrSafety", { title: "no professional made the call", says: [["r1", "IS", "AccessRequest"], ["r1", "ON_GROUND", "EndangersLifeOrSafety"]], not: [["r1", "REQUEST_STATUS", "MayBeDeniedWithReview"]] });

  // ---------------------------------------------------------------- § 164.526 amendment
  const MR = "r:AmendmentRequest";
  const AGROUNDS = [["NotCreatedByEntity", "164.526(a)(2)(i)"], ["NotInDesignatedRecordSet", "164.526(a)(2)(ii)"], ["NotAvailableForInspection", "164.526(a)(2)(iii)"], ["AccurateAndComplete", "164.526(a)(2)(iv)"]];
  for (const [g] of AGROUNDS) thing(g, "AmendmentGround");
  permit("AmendmentRight", ["164.526(a)(1)", "164.526(b)(1)", "164.526(f)"], "An individual has a right to have PHI in a designated record set amended; the entity must let them ask (it may require writing and a reason, if it says so in advance) and document who handles requests.",
    [[MR, "MADE_TO", E], [MR, "REQUESTED_BY", "i:Individual"]], [[MR, "REQUEST_STATUS", "Owed"], [E, "OWES", P("164.526(f)")]]);
  for (const [g, cfr] of AGROUNDS) permit(`AmendmentDeny_${g}`, ["164.526(a)(2)", cfr], `An amendment may be denied where the PHI ${{ NotCreatedByEntity: "was not created by the entity (unless the originator is no longer available)", NotInDesignatedRecordSet: "is not part of the designated record set", NotAvailableForInspection: "would not be available for inspection under 164.524", AccurateAndComplete: "is accurate and complete" }[g]}.`,
    [[MR, "ON_GROUND", g], ...(g === "NotCreatedByEntity" ? [["NOT", MR, "REQ_WITH", "ReasonableBasisOriginatorUnavailable"]] : [])], [[MR, "REQUEST_STATUS", "MayBeDenied"]]);
  permit("AmendmentWriting", ["164.526(b)(1)"], "An entity that told individuals in advance may require amendment requests in writing with a reason.",
    [[MR, "MADE_TO", E], [E, "CIRCUMSTANCE", "InformedOfWrittenRequirement"], ["NOT", MR, "REQ_WITH", "InWriting"]], [[MR, "REQUEST_STATUS", "MayRequireWriting"]]);
  deadlines("Amendment", "AmendmentRequest", "164.526(b)(2)(i)", 60, "164.526(b)(2)(ii)", 90, ["164.526(b)(2)(i)(A)", "164.526(b)(2)(i)(B)"], "a request for amendment");
  permit("AmendmentAccepted", ["164.526(c)", "164.526(c)(1)", "164.526(c)(2)", "164.526(c)(3)", "164.526(c)(3)(i)", "164.526(c)(3)(ii)"],
    "Accepting, the entity must amend the records (at least by linking the amendment), tell the individual, and with their agreement inform those they name and those (business associates included) it knows hold the PHI and may rely on it.",
    [[MR, "MADE_TO", E], [MR, "REQUEST_STATUS", "Granted"]], [[E, "OWES", P("164.526(c)(1)")], [E, "OWES", P("164.526(c)(2)")], [E, "OWES", P("164.526(c)(3)")]]);
  permit("AmendmentDenied", ["164.526(d)", "164.526(d)(1)", "164.526(d)(1)(i)", "164.526(d)(1)(ii)", "164.526(d)(1)(iii)", "164.526(d)(1)(iv)", "164.526(d)(2)", "164.526(d)(4)"],
    "Denying, the entity must give a timely plain-language written denial (basis, the right to disagree in writing, the alternative of including the request in future disclosures, how to complain), accept a statement of disagreement, and link the records.",
    [[MR, "MADE_TO", E], [MR, "REQUEST_STATUS", "Denied"]], [[E, "OWES", P("164.526(d)(1)")], [E, "OWES", P("164.526(d)(2)")], [E, "OWES", P("164.526(d)(4)")]]);
  permit("AmendmentRebuttal", ["164.526(d)(3)", "164.526(d)(5)(i)"], "The entity may write a rebuttal to a statement of disagreement, and must give the individual a copy.",
    [[MR, "MADE_TO", E], [MR, "REQUEST_STATUS", "Denied"], [MR, "REQ_WITH", "DisagreementSubmitted"]], [[E, "OWES", P("164.526(d)(3)")], [E, "OWES", P("164.526(d)(5)(i)")]]);
  permit("AmendmentFutureNoDisagreement", ["164.526(d)(5)(ii)"], "Without a statement of disagreement, if the individual asks, the entity must include the request and the denial with future disclosures of that PHI.",
    [[MR, "MADE_TO", E], [MR, "REQUEST_STATUS", "Denied"], [MR, "REQ_WITH", "IndividualRequestsInclusion"], ["NOT", MR, "REQ_WITH", "DisagreementSubmitted"]], [[E, "OWES", P("164.526(d)(5)(ii)")]]);
  permit("AmendmentStandardTransaction", ["164.526(d)(5)(iii)"], "If a standard transaction cannot carry that material, it goes separately to the recipient.",
    [[MR, "MADE_TO", E], [MR, "REQUEST_STATUS", "Denied"], [MR, "REQ_WITH", "StandardTransaction"]], [[E, "OWES", P("164.526(d)(5)(iii)")]]);
  permit("AmendmentNoticeFromOther", ["164.526(e)"], "An entity told by another covered entity of an amendment must amend its own records.",
    [[E, "CIRCUMSTANCE", "InformedByAnotherEntity"]], [[E, "OWES", P("164.526(e)")]]);

  // ---------------------------------------------------------------- § 164.528 accounting of disclosures
  const EXEMPT = [["Exempt_Treatment", "164.528(a)(1)(i)", [[D, "FOR", "Treatment"]]], ["Exempt_Payment", "164.528(a)(1)(i)", [[D, "FOR", "Payment"]]], ["Exempt_Operations", "164.528(a)(1)(i)", [[D, "FOR", "HealthCareOperations"]]],
    ["Exempt_OwnTreatment", "164.528(a)(1)(i)", [[D, "FOR", "OwnTreatment"]]], ["Exempt_OwnPayment", "164.528(a)(1)(i)", [[D, "FOR", "OwnPayment"]]], ["Exempt_OwnOperations", "164.528(a)(1)(i)", [[D, "FOR", "OwnHealthCareOperations"]]],
    ["Exempt_ToIndividual", "164.528(a)(1)(ii)", [[D, "TO", "i:Individual"], [D, "ABOUT", "i:Individual"]]], ["Exempt_Incidental", "164.528(a)(1)(iii)", [[D, "FOR", "IncidentalUse"]]],
    ["Exempt_Authorization", "164.528(a)(1)(iv)", [[D, "PURSUANT_TO", "x:Authorization"]]], ["Exempt_Directory", "164.528(a)(1)(v)", [[D, "FOR", "FacilityDirectory"]]],
    ["Exempt_Involvement", "164.528(a)(1)(v)", [[D, "FOR", "InvolvementInCare"]]], ["Exempt_Notification", "164.528(a)(1)(v)", [[D, "FOR", "NotifyFamily"]]],
    ["Exempt_NationalSecurity", "164.528(a)(1)(vi)", [[D, "FOR", "NationalSecurity"]]], ["Exempt_Correctional", "164.528(a)(1)(vii)", [[D, "FOR", "CorrectionalCustody"]]],
    ["Exempt_LimitedDataSet", "164.528(a)(1)(viii)", [[D, "OF", "LimitedDataSet"]]], ["Exempt_BeforeCompliance", "164.528(a)(1)(ix)", [[D, "WITH", "BeforeComplianceDate"]]]];
  for (const [name, cfr, of] of EXEMPT) permit(`Accounting${name}`, ["164.528(a)(1)", cfr], `A disclosure ${cfr.endsWith("(i)") ? "to carry out treatment, payment or health care operations" : { "164.528(a)(1)(ii)": "to the individual", "164.528(a)(1)(iii)": "incident to a permitted one", "164.528(a)(1)(iv)": "pursuant to an authorization", "164.528(a)(1)(v)": "for the directory, to people involved in care, or for notification", "164.528(a)(1)(vi)": "for national security", "164.528(a)(1)(vii)": "to correctional institutions or custodial law enforcement", "164.528(a)(1)(viii)": "of a limited data set", "164.528(a)(1)(ix)": "before the compliance date" }[cfr]} need not be accounted for.`,
    of, [[D, "ACT_STATUS", "ExemptFromAccounting"]]);
  permit("MustBeAccounted", ["164.528(a)(1)", "164.528(b)(1)"], "Every other disclosure of PHI in the six years before the request must appear in the accounting, business associates' included.",
    [[D, "OF", "PHI"], ["NOT", D, "ACT_STATUS", "ExemptFromAccounting"]], [[D, "ACT_STATUS", "MustBeAccounted"]]);
  ex("MustBeAccounted", { title: "a public-health report is accounted for; a payment disclosure is not", says: [["d1", "IS", "Disclosure"], ["d1", "OF", "PHI"], ["d1", "FOR", "PublicHealth"], ["d2", "IS", "Disclosure"], ["d2", "OF", "PHI"], ["d2", "FOR", "Payment"]],
    expect: [["d1", "ACT_STATUS", "MustBeAccounted"], ["d2", "ACT_STATUS", "ExemptFromAccounting"]], not: [["d2", "ACT_STATUS", "MustBeAccounted"]] });
  for (const to of ["HealthOversightAgency", "LawEnforcementOfficial"])
    permit(`AccountingSuspended_${to}`, ["164.528(a)(2)(i)"], `On a written statement from ${to === "HealthOversightAgency" ? "a health oversight agency" : "a law enforcement official"} that an accounting would impede its activities, the entity must suspend the individual's right to an accounting of those disclosures for the time stated.`,
      [[D, "TO", `o:${to}`], [D, "ACT_STATUS", "MustBeAccounted"], [D, "WITH", "AgencyStatementImpedes"], ["NOT", D, "WITH", "OralStatementOnly"]], [[D, "ACT_STATUS", "MaySuspendAccounting"]]);
  permit("AccountingSuspendedOrally", ["164.528(a)(2)(ii)", "164.528(a)(2)(ii)(A)", "164.528(a)(2)(ii)(B)", "164.528(a)(2)(ii)(C)"],
    "If the statement is oral, the entity must document it and who made it, and suspend for no more than 30 days unless a written statement follows.",
    [[D, "ACT_STATUS", "MustBeAccounted"], [D, "WITH", "AgencyStatementImpedes"], [D, "WITH", "OralStatementOnly"]], [[D, "ACT_STATUS", "SuspendedFor30Days"], [D, "NEEDS", "DocumentOralStatement"]]);
  const QR = "r:AccountingRequest";
  permit("AccountingRight", ["164.528(a)(1)", "164.528(a)(3)", "164.528(d)", "164.528(d)(1)", "164.528(d)(2)", "164.528(d)(3)"],
    "An individual may have an accounting of disclosures for up to six years before the request; the entity must document what accountings must contain, each one it gives, and who handles requests.",
    [[QR, "MADE_TO", E], [QR, "REQUESTED_BY", "i:Individual"], ["NOT", QR, "REQ_WITH", "PeriodOverSixYears"]], [[QR, "REQUEST_STATUS", "Owed"], [E, "OWES", P("164.528(d)")]]);
  deadlines("Accounting", "AccountingRequest", "164.528(c)(1)", 60, "164.528(c)(1)(ii)", 90, ["164.528(c)(1)(i)"], "a request for an accounting");
  permit("AccountingFee", ["164.528(c)(2)"], "The first accounting in any 12 months is free; a reasonable cost-based fee for more may be charged if the individual was told in advance and could withdraw.",
    [[QR, "REQ_WITH", "FeeCharged"], ["NOT", QR, "REQ_WITH", "PriorRequestWithin12Months"]], [[QR, "REQUEST_STATUS", "ImproperFee"]],
    { extra: [["r_accountingrequest", "REQ_WITH", "InformedOfFeeInAdvance"]] });
  permit("AccountingFeeUnannounced", ["164.528(c)(2)"], "Even for a second accounting, a fee the individual was not told of in advance is improper.",
    [[QR, "REQ_WITH", "FeeCharged"], [QR, "REQ_WITH", "PriorRequestWithin12Months"], ["NOT", QR, "REQ_WITH", "InformedOfFeeInAdvance"]], [[QR, "REQUEST_STATUS", "ImproperFee"]]);
  const ACC = [["DateOfDisclosure", "164.528(b)(2)(i)"], ["RecipientNameAndAddress", "164.528(b)(2)(ii)"], ["DescriptionOfPHI", "164.528(b)(2)(iii)"], ["PurposeStatement", "164.528(b)(2)(iv)"]];
  for (const [e] of ACC) thing(e, "Element");
  documentElements("AccountingEntry", "AccountingDocument", "q", ACC.map(([e, c]) => [e, c, ["164.528(b)(2)"]]), ["164.528(b)", "164.528(b)(2)"], "An accounting entry");
  const MULTI = [["FirstDisclosureDetails", "164.528(b)(3)(i)"], ["FrequencyOrNumber", "164.528(b)(3)(ii)"], ["DateOfLastDisclosure", "164.528(b)(3)(iii)"]];
  const RES = [["ProtocolName", "A"], ["ProtocolDescription", "B"], ["TypeOfPHI", "C"], ["DatesOfDisclosure", "D"], ["SponsorAndResearcherContact", "E"], ["MayOrMayNotStatement", "F"]];
  for (const [e] of [...MULTI, ...RES]) thing(e, "Element");
  permit("AccountingRepeated", ["164.528(b)(3)", "164.528(b)(3)(i)", "164.528(b)(3)(ii)", "164.528(b)(3)(iii)"], "Repeated disclosures to one recipient for one purpose may be accounted for once: the first in full, how often, and the date of the last.",
    [["q:AccountingDocument", "REQ_WITH", "RepeatedDisclosuresToSameRecipient"], ...MULTI.map(([e]) => ["q:AccountingDocument", "HAS_ELEMENT", e])], [["q:AccountingDocument", "HAS_STATUS", "SummarizesRepeatedDisclosures"]]);
  permit("AccountingResearch", ["164.528(b)(4)(i)", ...RES.map(([, n]) => `164.528(b)(4)(i)(${n})`)], "For research disclosures of 50 or more records, the accounting may list the protocols instead: name, description, PHI type, dates, sponsor and researcher contacts, and that the individual's PHI may or may not have been disclosed.",
    [["q:AccountingDocument", "REQ_WITH", "ResearchDisclosuresOver50"], ...RES.map(([e]) => ["q:AccountingDocument", "HAS_ELEMENT", e])], [["q:AccountingDocument", "HAS_STATUS", "ResearchListingComplete"]]);
  permit("AccountingResearchHelp", ["164.528(b)(4)(ii)"], "If it is reasonably likely the individual's PHI went to a listed protocol, the entity must, on request, help them contact the sponsor and researcher.",
    [["q:AccountingDocument", "HAS_STATUS", "ResearchListingComplete"], ["q:AccountingDocument", "ISSUED_BY", E], ["q:AccountingDocument", "REQ_WITH", "LikelyDisclosedToResearch"]], [[E, "OWES", P("164.528(b)(4)(ii)")]]);
}
