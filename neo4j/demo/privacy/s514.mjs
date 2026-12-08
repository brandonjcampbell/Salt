// § 164.514(d)-(h): minimum necessary, limited data sets, fundraising, underwriting, verification.
// (164.514(a)-(c), de-identification, is the de-identification demo's own salt: demo/deid/deid.physics.mjs.)

// (h) comes first in the bundle: one of its rules supplies elements that the waiver rules of 164.512(i) read the absence of.
export function s514h(m) {
  const { rule, ex, auto, thing, P } = m;
  const D = "a:Disclosure";
  const permit = (name, cites, plain, of, gen, opts) => { rule({ name, cites, plain, of, gen }); auto(name, opts); return name; };
  for (const k of ["IdentityKnown", "IdentityVerified", "AuthorityVerified", "VerificationMet", "BadgePresented", "GovernmentLetterhead",
    "ActingUnderGovernmentAuthority", "StatementOfLegalAuthority", "OralStatementOfLegalAuthority", "WrittenStatementImpracticable"]) thing(k, "Circumstance");
  thing("FaceShowsRequirements", "Element");
  rule({ name: "VerificationRequired", cites: ["164.514(h)(1)", "164.514(h)(1)(i)", "164.514(h)(1)(ii)"],
    plain: "Before any disclosure the subpart permits, a covered entity must verify the identity and authority of a requester it does not know, and get any documentation, statement or representation the disclosure is conditioned on (disclosures under 164.510 aside).",
    of: [[D, "BY", "e:CoveredEntity"], [D, "TO", "r:Party"], ["NOT", D, "WITH", "IdentityKnown"], ["NOT", D, "FOR", "InvolvementInCare"], ["NOT", D, "FOR", "NotifyFamily"], ["NOT", D, "FOR", "FacilityDirectory"], ["NOT", D, "FOR", "DisasterRelief"]],
    gen: [[D, "NEEDS", "VerificationRequirement"]] });
  auto("VerificationRequired");
  for (const [w, k] of [["BadgePresented", "A"], ["GovernmentLetterhead", "B"], ["ActingUnderGovernmentAuthority", "C"]])
    permit(`OfficialIdentity_${k}`, ["164.514(h)(2)(ii)", `164.514(h)(2)(ii)(${k})`],
      `A public official's identity may reasonably be verified by ${{ A: "an agency badge or other official credentials, in person", B: "a written request on government letterhead", C: "a statement on letterhead that the person acts under the government's authority" }[k]}.`,
      [[D, "TO", "o:Party"], [D, "WITH", w]], [[D, "WITH", "IdentityVerified"]]);
  for (const [w, k] of [["StatementOfLegalAuthority", "w"], ["OralStatementOfLegalAuthority", "o"]])
    permit(`OfficialAuthority_${k}`, ["164.514(h)(2)(iii)", "164.514(h)(2)(iii)(A)"],
      k === "w" ? "A public official's authority may be verified by a written statement of the legal authority for the request." : "Where a written statement would be impracticable, an oral statement of the legal authority will do.",
      k === "w" ? [[D, "WITH", w]] : [[D, "WITH", w], [D, "WITH", "WrittenStatementImpracticable"]], [[D, "WITH", "AuthorityVerified"]]);
  for (const doc of ["Warrant", "Subpoena", "CourtOrder", "GrandJurySubpoena"])
    permit(`LegalProcessIsAuthority_${doc}`, ["164.514(h)(2)(iii)(B)"], "A request made under a warrant, subpoena, order or other legal process of a grand jury or tribunal is presumed to carry legal authority.",
      [[D, "PURSUANT_TO", `x:${doc}`]], [[D, "WITH", "AuthorityVerified"]]);
  permit("Verified", ["164.514(h)(1)(i)", "164.514(h)(2)(ii)", "164.514(h)(2)(iii)"], "Identity and authority both verified meet the verification requirement.",
    [[D, "WITH", "IdentityVerified"], [D, "WITH", "AuthorityVerified"]], [[D, "WITH", "VerificationMet"]]);
  permit("VerificationKnown", ["164.514(h)(1)(i)"], "A requester whose identity and authority the entity already knows needs no further verification.",
    [[D, "WITH", "IdentityKnown"]], [[D, "WITH", "VerificationMet"]]);
  for (const [p, w, cfr] of [["InvolvementInCare", "ProfessionalJudgment", "164.510"], ["AvertSeriousThreat", "GoodFaithBelief", "164.512(j)"]])
    permit(`VerificationByJudgment_${p}`, ["164.514(h)(2)(iv)"], `Verification is met by ${w === "ProfessionalJudgment" ? "relying on professional judgment in a disclosure under 164.510" : "acting on a good-faith belief in a disclosure under 164.512(j)"}.`,
      [[D, "FOR", p], [D, "WITH", w]], [[D, "WITH", "VerificationMet"]]);
  permit("AdministrativeRequestOnItsFace", ["164.514(h)(2)(i)", "164.514(h)(2)(i)(A)"],
    "The conditions on an administrative request (relevant and material, specific and limited, de-identified data not usable) may be shown by the request itself or a written statement that shows them on its face.",
    [[D, "PURSUANT_TO", "x:AdministrativeRequest"], ["x:AdministrativeRequest", "HAS_ELEMENT", "FaceShowsRequirements"]],
    [[D, "WITH", "RelevantAndMaterial"], [D, "WITH", "SpecificAndLimited"], [D, "WITH", "DeidentifiedNotUsable"]]);
  rule({ name: "WaiverInSeveralStatements", cites: ["164.514(h)(2)(i)(B)"],
    plain: "The documentation of a research waiver may be several written statements, each dated and signed: what any of them says, the documentation says.",
    of: [["w:WaiverOfAuthorization", "COMBINED_WITH", "x:WaiverOfAuthorization"], ["x:WaiverOfAuthorization", "HAS_ELEMENT", "y:Element"], ["x:WaiverOfAuthorization", "HAS_ELEMENT", "IdentificationAndDate"], ["x:WaiverOfAuthorization", "HAS_ELEMENT", "ChairSignature"]],
    gen: [["w:WaiverOfAuthorization", "HAS_ELEMENT", "y:Element"]] });
  ex("WaiverInSeveralStatements", { says: [["w1", "IS", "WaiverOfAuthorization"], ["w2", "IS", "WaiverOfAuthorization"], ["w1", "COMBINED_WITH", "w2"],
    ...["IdentificationAndDate", "ChairSignature", "MinimalRisk", "IdentifierProtectionPlan", "IdentifierDestructionPlan", "NoReuseAssurance"].map(e => ["w1", "HAS_ELEMENT", e]),
    ...["IdentificationAndDate", "ChairSignature", "ImpracticableWithoutWaiver", "ImpracticableWithoutPHI", "PHINeededDescription", "ReviewProcedure"].map(e => ["w2", "HAS_ELEMENT", e])],
    expect: [["w1", "HAS_ELEMENT", "ReviewProcedure"], ["w1", "HAS_STATUS", "Valid"]], not: [["w1", "HAS_DEFECT", "Incomplete"]] });
  ex("AdministrativeRequestOnItsFace", { title: "and then it may be answered", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["dea", "IS", "LawEnforcementOfficial"], ["req", "IS", "AdministrativeRequest"], ["req", "HAS_ELEMENT", "FaceShowsRequirements"],
    ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "dea"], ["d1", "PURSUANT_TO", "req"]], expect: [["d1", "PERMITTED_UNDER", "S164_512_f_1_ii"]] });
  ex("Verified", { title: "a detective with a badge and a warrant", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["det", "IS", "LawEnforcementOfficial"], ["wt", "IS", "Warrant"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "det"], ["d1", "PURSUANT_TO", "wt"], ["d1", "WITH", "BadgePresented"]],
    expect: [["d1", "NEEDS", "VerificationRequirement"], ["d1", "WITH", "VerificationMet"], ["d1", "PERMITTED_UNDER", "S164_512_f_1_ii"]] });
}

export function s514(m) {
  const { rule, ex, auto, thing, kind, link, P, defines } = m;
  const A = "a:Act", D = "a:Disclosure", E = "e:CoveredEntity";
  const permit = (name, cites, plain, of, gen, opts) => { rule({ name, cites, plain, of, gen }); auto(name, opts); return name; };
  kind("RequestForPHI", "Act"); kind("DataSet"); kind("Identifier");
  link("CONTAINS", "DataSet", "Identifier");
  for (const k of ["MinimumNecessaryProtocol", "ReasonableReliance", "RepresentsMinimumNecessary", "ProfessionalServices", "ResearchDocumentationProvided",
    "KnewOfRecipientBreach", "DiscontinuedAndReported", "ViolatedDataUseAgreement", "ConditionsCareOnFundraising", "OptedBackIn",
    "ReceivedForUnderwriting", "ContractNotPlaced"]) thing(k, "Circumstance");
  for (const k of ["QualifiesAsLimitedDataSet"]) thing(k, "Status");
  thing("ContainsDirectIdentifier", "Defect");

  // (d) minimum necessary
  permit("MinimumNecessaryProgram", ["164.514(d)(1)", "164.514(d)(2)(i)", "164.514(d)(2)(i)(A)", "164.514(d)(2)(i)(B)", "164.514(d)(2)(ii)"],
    "A covered entity with a workforce must identify who in it needs access to PHI, what categories and on what conditions, and make reasonable efforts to limit their access to that.",
    [["w:WorkforceMember", "HOLDS_ROLE", E]], [[E, "OWES", P("164.514(d)(2)(i)")], [E, "OWES", P("164.514(d)(2)(ii)")]]);
  permit("RoutineDisclosure", ["164.514(d)(1)", "164.514(d)(3)(i)"], "For disclosures it makes routinely, a covered entity must have policies or standard protocols that limit the PHI to what is reasonably necessary.",
    [[D, "BY", E], [D, "SUBJECT_TO", "MinimumNecessary"], [D, "WITH", "RoutineAndRecurring"], ["NOT", D, "EXEMPT_FROM", "MinimumNecessary"]], [[D, "SUBJECT_TO", P("164.514(d)(3)(i)")]]);
  permit("OtherDisclosure", ["164.514(d)(3)(ii)", "164.514(d)(3)(ii)(A)", "164.514(d)(3)(ii)(B)"], "For any other disclosure, the entity must have criteria limiting it to what is reasonably necessary, and review each request against them.",
    [[D, "BY", E], [D, "SUBJECT_TO", "MinimumNecessary"], ["NOT", D, "WITH", "RoutineAndRecurring"], ["NOT", D, "EXEMPT_FROM", "MinimumNecessary"]], [[D, "SUBJECT_TO", P("164.514(d)(3)(ii)")]]);
  permit("RelianceOnOfficial", ["164.514(d)(3)(iii)", "164.514(d)(3)(iii)(A)"], "The entity may reasonably rely on a public official's representation that what they ask for is the minimum necessary.",
    [[D, "TO", "o:GovernmentAuthority"], [D, "WITH", "RepresentsMinimumNecessary"]], [[D, "WITH", "ReasonableReliance"]]);
  permit("RelianceOnOfficialLE", ["164.514(d)(3)(iii)", "164.514(d)(3)(iii)(A)"], "Likewise a law enforcement official's.",
    [[D, "TO", "o:LawEnforcementOfficial"], [D, "WITH", "RepresentsMinimumNecessary"]], [[D, "WITH", "ReasonableReliance"]]);
  permit("RelianceOnCoveredEntity", ["164.514(d)(3)(iii)", "164.514(d)(3)(iii)(B)"], "It may rely on what another covered entity asks for.",
    [[D, "BY", E], [D, "TO", "r:CoveredEntity"]], [[D, "WITH", "ReasonableReliance"]]);
  for (const who of ["WorkforceMember", "BusinessAssociate"])
    permit(`RelianceOnProfessional_${who}`, ["164.514(d)(3)(iii)", "164.514(d)(3)(iii)(C)"], `It may rely on what a professional ${who === "WorkforceMember" ? "in its workforce" : "who is its business associate"} asks for, to provide professional services to it.`,
      [[D, "TO", `r:${who}`], [D, "FOR", "ProfessionalServices"]], [[D, "WITH", "ReasonableReliance"]]);
  thing("ProfessionalServices", "Purpose");
  permit("RelianceOnResearchDocumentation", ["164.514(d)(3)(iii)", "164.514(d)(3)(iii)(D)"], "It may rely on a researcher's documentation or representations that meet 164.512(i).",
    [[D, "FOR", "Research"], [D, "PURSUANT_TO", "w:WaiverOfAuthorization"], ["w:WaiverOfAuthorization", "HAS_STATUS", "Valid"]], [[D, "WITH", "ReasonableReliance"]]);
  const RQ = "a:RequestForPHI";
  permit("RequestMinimumNecessary", ["164.514(d)(4)(i)"], "A covered entity must limit its own requests for PHI to what is reasonably necessary.",
    [[RQ, "BY", E]], [[RQ, "SUBJECT_TO", "MinimumNecessary"]]);
  permit("RoutineRequest", ["164.514(d)(4)(ii)"], "Routine requests need policies or standard protocols that limit them.",
    [[RQ, "BY", E], [RQ, "WITH", "RoutineAndRecurring"]], [[RQ, "SUBJECT_TO", P("164.514(d)(4)(ii)")]]);
  permit("OtherRequest", ["164.514(d)(4)(iii)", "164.514(d)(4)(iii)(A)", "164.514(d)(4)(iii)(B)"], "Other requests need criteria and individual review.",
    [[RQ, "BY", E], ["NOT", RQ, "WITH", "RoutineAndRecurring"]], [[RQ, "SUBJECT_TO", P("164.514(d)(4)(iii)")]]);
  permit("EntireRecord", ["164.514(d)(5)"], "Where minimum necessary applies, an entity may not use, disclose or request an entire medical record unless the purpose specifically justifies the whole record.",
    [[A, "OF", "EntireMedicalRecord"], [A, "SUBJECT_TO", "MinimumNecessary"], ["NOT", A, "EXEMPT_FROM", "MinimumNecessary"], ["NOT", A, "WITH", "WholeRecordJustified"]], [[A, "PROHIBITED_UNDER", P("164.514(d)(5)")]]);
  ex("EntireRecord", { title: "the whole chart to the treating doctor", says: [["drjones", "IS", "HealthCareProvider"], ["d1", "IS", "Disclosure"], ["d1", "OF", "PHI"], ["d1", "OF", "EntireMedicalRecord"], ["d1", "TO", "drjones"], ["d1", "FOR", "Treatment"]],
    expect: [["d1", "EXEMPT_FROM", "MinimumNecessary"]], not: [["d1", "PROHIBITED_UNDER", "S164_514_d_5"]] });
  ex("EntireRecord", { title: "the whole chart to an insurer for payment", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["plan", "IS", "HealthPlan"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "plan"], ["d1", "OF", "PHI"], ["d1", "OF", "EntireMedicalRecord"], ["d1", "FOR", "Payment"]],
    expect: [["d1", "PERMITTED_UNDER", "S164_506_c_3"], ["d1", "PROHIBITED_UNDER", "S164_514_d_5"], ["d1", "SUBJECT_TO", "S164_514_d_3_ii"]] });

  // (e) limited data sets
  const IDS = [["Names", "i"], ["PostalAddress", "ii"], ["TelephoneNumbers", "iii"], ["FaxNumbers", "iv"], ["EmailAddresses", "v"], ["SocialSecurityNumbers", "vi"],
    ["MedicalRecordNumbers", "vii"], ["HealthPlanBeneficiaryNumbers", "viii"], ["AccountNumbers", "ix"], ["CertificateLicenseNumbers", "x"], ["VehicleIdentifiers", "xi"],
    ["DeviceIdentifiers", "xii"], ["URLs", "xiii"], ["IPAddresses", "xiv"], ["BiometricIdentifiers", "xv"], ["FullFacePhotographs", "xvi"]];
  for (const [k] of IDS) thing(k, "Identifier");
  thing("CityStateZip", "Identifier"); thing("Dates", "Identifier");
  defines("164.514(e)(2)", "LimitedDataSet");
  for (const [k, n] of IDS) permit(`LDSExcludes_${k}`, ["164.514(e)(2)", `164.514(e)(2)(${n})`], `A data set that contains ${k.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()} (of the individual, relatives, employers or household members) is not a limited data set.`,
    [["s:DataSet", "CONTAINS", k]], [["s:DataSet", "HAS_DEFECT", "ContainsDirectIdentifier"]]);
  permit("LimitedDataSet", ["164.514(e)(2)"], "PHI that excludes all sixteen direct identifiers (town, State, ZIP and dates may stay) is a limited data set.",
    [["s:DataSet", "IS", "DataSet"], ["NOT", "s:DataSet", "HAS_DEFECT", "ContainsDirectIdentifier"]], [["s:DataSet", "HAS_STATUS", "QualifiesAsLimitedDataSet"]]);
  permit("ActOnLimitedDataSet", ["164.514(e)(1)", "164.514(e)(2)"], "A use or disclosure of a data set that qualifies is a use or disclosure of a limited data set.",
    [[A, "CONCERNS_DATA", "s:DataSet"], ["s:DataSet", "HAS_STATUS", "QualifiesAsLimitedDataSet"]], [[A, "OF", "LimitedDataSet"]]);
  link("CONCERNS_DATA", "Act", "DataSet");
  permit("LimitedDataSetNeedsAgreement", ["164.514(e)(4)(i)"], "A covered entity may use or disclose a limited data set only with a data use agreement from the recipient.",
    [[A, "OF", "LimitedDataSet"]], [[A, "NEEDS", "DataUseAgreementRequirement"]]);
  const DUA = [["EstablishesPermittedUses", "164.514(e)(4)(ii)(A)"], ["WhoMayReceive", "164.514(e)(4)(ii)(B)"], ["NoFurtherUseOrDisclosure", "164.514(e)(4)(ii)(C)(1)"],
    ["UsesSafeguards", "164.514(e)(4)(ii)(C)(2)"], ["ReportsUnauthorizedUse", "164.514(e)(4)(ii)(C)(3)"], ["BindsAgents", "164.514(e)(4)(ii)(C)(4)"], ["NoReidentificationOrContact", "164.514(e)(4)(ii)(C)(5)"]];
  for (const [e] of DUA) thing(e, "Element");
  const UA = "u:DataUseAgreement";
  for (const [e, cfr] of DUA) { rule({ name: `DUALacks_${e}`, cites: ["164.514(e)(4)(ii)", cfr, ...(cfr.includes("(C)") ? ["164.514(e)(4)(ii)(C)"] : [])],
    plain: `A data use agreement without this term (${cfr}) does not meet the standard.`, of: [[UA, "IS", "DataUseAgreement"], ["NOT", UA, "HAS_ELEMENT", e]], gen: [[UA, "HAS_DEFECT", "Incomplete"]] });
    auto(`DUALacks_${e}`, { extra: DUA.filter(([x]) => x !== e).map(([x]) => ["u_datauseagreement", "HAS_ELEMENT", x]) }); }
  permit("DUAValid", ["164.514(e)(4)(ii)"], "A data use agreement with every required term is valid.",
    [...DUA.map(([e]) => [UA, "HAS_ELEMENT", e]), ["NOT", UA, "HAS_DEFECT", "x:Defect"]], [[UA, "HAS_STATUS", "Valid"]]);
  for (const [p, n] of [["Research", 1], ["PublicHealth", 2], ["HealthCareOperations", 3]])
    permit(`LimitedDataSetFor_${p}`, ["164.502(a)(1)(vi)(C)", "164.514(e)(1)", "164.514(e)(3)(i)", "164.514(e)(4)(i)"], `A covered entity may use or disclose a limited data set for ${p === "HealthCareOperations" ? "health care operations" : p === "PublicHealth" ? "public health" : "research"}, under a valid data use agreement.`,
      [[A, "BY", E], [A, "OF", "LimitedDataSet"], [A, "FOR", p], [A, "PURSUANT_TO", UA], [UA, "HAS_STATUS", "Valid"]], [[A, "PERMITTED_UNDER", P("164.514(e)(3)(i)")]]);
  permit("CreateLimitedDataSet", ["164.514(e)(3)(ii)"], "A covered entity may use PHI to create a limited data set, or disclose PHI to a business associate to create one.",
    [[A, "BY", E], [A, "FOR", "CreateLimitedDataSet"]], [[A, "PERMITTED_UNDER", P("164.514(e)(3)(ii)")]]);
  permit("RecipientBreach", ["164.514(e)(4)(iii)(A)", "164.514(e)(4)(iii)(A)(1)", "164.514(e)(4)(iii)(A)(2)"], "A covered entity that knew of a pattern of material breach by a limited data set recipient, and neither cured it nor (failing that) stopped disclosing and reported to the Secretary, is not in compliance.",
    [[E, "CIRCUMSTANCE", "KnewOfRecipientBreach"], ["NOT", E, "CIRCUMSTANCE", "TookReasonableStepsToCure"], ["NOT", E, "CIRCUMSTANCE", "DiscontinuedAndReported"]], [[E, "STATUS", "NotInCompliance"]]);
  permit("RecipientViolates", ["164.514(e)(4)(iii)(B)"], "A covered entity that is a limited data set recipient and violates the agreement is not in compliance.",
    [[E, "CIRCUMSTANCE", "ViolatedDataUseAgreement"]], [[E, "STATUS", "NotInCompliance"]]);
  ex("ActOnLimitedDataSet", { title: "a research extract with ZIP codes and dates, under an agreement", says: [["univ", "IS", "CoveredHealthCareProvider"], ["ext", "IS", "DataSet"], ["ext", "CONTAINS", "CityStateZip"], ["ext", "CONTAINS", "Dates"],
    ["dua1", "IS", "DataUseAgreement"], ...DUA.map(([e]) => ["dua1", "HAS_ELEMENT", e]), ["d1", "IS", "Disclosure"], ["d1", "BY", "univ"], ["d1", "CONCERNS_DATA", "ext"], ["d1", "FOR", "Research"], ["d1", "PURSUANT_TO", "dua1"]],
    expect: [["d1", "OF", "LimitedDataSet"], ["d1", "PERMITTED_UNDER", "S164_514_e_3_i"]] });
  ex("ActOnLimitedDataSet", { title: "the extract kept the medical record numbers", says: [["univ", "IS", "CoveredHealthCareProvider"], ["ext", "IS", "DataSet"], ["ext", "CONTAINS", "Dates"], ["ext", "CONTAINS", "MedicalRecordNumbers"],
    ["dua1", "IS", "DataUseAgreement"], ...DUA.map(([e]) => ["dua1", "HAS_ELEMENT", e]), ["d1", "IS", "Disclosure"], ["d1", "BY", "univ"], ["d1", "CONCERNS_DATA", "ext"], ["d1", "FOR", "Research"], ["d1", "PURSUANT_TO", "dua1"]],
    expect: [["ext", "HAS_DEFECT", "ContainsDirectIdentifier"]], not: [["d1", "OF", "LimitedDataSet"], ["d1", "PERMITTED_UNDER", "S164_514_e_3_i"]] });

  // (f) fundraising
  const FI = [["DemographicInformation", "i"], ["DatesOfService", "ii"], ["DepartmentOfService", "iii"], ["TreatingPhysician", "iv"], ["OutcomeInformation", "v"], ["HealthInsuranceStatus", "vi"]];
  for (const [k] of FI) thing(k, "InformationKind");
  thing("FundraisingInformation", "InformationKind");
  for (const [k, n] of FI) permit(`FundraisingInformation_${k}`, ["164.514(f)(1)", `164.514(f)(1)(${n})`], `${k.replace(/([a-z])([A-Z])/g, "$1 $2")} is information a covered entity may use for fundraising.`,
    [[A, "FOR", "Fundraising"], [A, "OF", k]], [[A, "OF", "FundraisingInformation"]]);
  for (const [to, k] of [[null, "own"], ["BusinessAssociate", "ba"], ["InstitutionalFoundation", "foundation"]])
    permit(`Fundraising_${k}`, ["164.514(f)(1)", "164.514(f)(2)(i)"], `A covered entity may ${to ? `disclose to ${to === "BusinessAssociate" ? "a business associate" : "an institutionally related foundation"}` : "use"} the permitted information to raise funds for its own benefit, if its notice says it may, and the individual has not opted out.`,
      [[A, "BY", E], [A, "FOR", "Fundraising"], [A, "OF", "FundraisingInformation"], ...(to ? [[A, "TO", `r:${to}`]] : []), [E, "CIRCUMSTANCE", "NoticeStatementIncluded"], [A, "ABOUT", "i:Individual"], ["NOT", "i:Individual", "CIRCUMSTANCE", "OptedOut"]],
      [[A, "PERMITTED_UNDER", P("164.514(f)(1)")]]);
  permit("FundraisingNotice", ["164.514(f)(2)(i)"], "Without the statement in its notice, a covered entity may not use or disclose PHI for fundraising.",
    [[A, "BY", E], [A, "FOR", "Fundraising"], ["NOT", E, "CIRCUMSTANCE", "NoticeStatementIncluded"]], [[A, "PROHIBITED_UNDER", P("164.514(f)(2)(i)")]]);
  permit("FundraisingOptOut", ["164.514(f)(2)(ii)"], "Each fundraising communication must give a clear and conspicuous opportunity to opt out of more, at no more than nominal cost.",
    [[A, "FOR", "Fundraising"]], [[A, "NEEDS", "OptOutOpportunity"]]);
  permit("FundraisingConditioning", ["164.514(f)(2)(iii)"], "A covered entity may not condition treatment or payment on the individual's fundraising choice.",
    [[E, "CIRCUMSTANCE", "ConditionsCareOnFundraising"]], [[E, "STATUS", "NotInCompliance"]]);
  permit("FundraisingOptedOut", ["164.514(f)(2)(iv)", "164.514(f)(2)(v)"], "No fundraising communication to someone who opted out, unless they have since opted back in.",
    [[A, "FOR", "Fundraising"], [A, "ABOUT", "i:Individual"], ["i:Individual", "CIRCUMSTANCE", "OptedOut"], ["NOT", "i:Individual", "CIRCUMSTANCE", "OptedBackIn"]], [[A, "PROHIBITED_UNDER", P("164.514(f)(2)(iv)")]]);
  ex("Fundraising_own", { title: "a diagnosis is not fundraising information", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["clinic", "CIRCUMSTANCE", "NoticeStatementIncluded"], ["ann", "IS", "Individual"], ["u1", "IS", "Use"], ["u1", "BY", "clinic"], ["u1", "FOR", "Fundraising"], ["u1", "ABOUT", "ann"], ["u1", "OF", "ClinicalInformation"]],
    expect: [["u1", "NEEDS", "OptOutOpportunity"]], not: [["u1", "PERMITTED_UNDER", "S164_514_f_1"]] });

  // (g) underwriting
  permit("UnderwritingNotPlaced", ["164.514(g)", "164.502(a)(5)(i)"], "A health plan that received PHI for underwriting may not use or disclose it for any other purpose if the contract is not placed, except as required by law (and never genetic information for underwriting).",
    [[A, "BY", "h:HealthPlan"], [A, "WITH", "ReceivedForUnderwriting"], [A, "WITH", "ContractNotPlaced"], ["NOT", A, "FOR", "Underwriting"], ["NOT", A, "WITH", "RequiredByLaw"]], [[A, "PROHIBITED_UNDER", P("164.514(g)")]]);
}
