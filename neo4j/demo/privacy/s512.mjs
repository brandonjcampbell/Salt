// § 164.512 Uses and disclosures for which an authorization or opportunity to agree or object is not required.
export function s512(m) {
  const { rule, ex, auto, thing, kind, P } = m;
  const A = "a:Act", D = "a:Disclosure", U = "a:Use", E = "e:CoveredEntity", LE = "l:LawEnforcementOfficial";
  // every rule here gets the case its pattern describes, and one case per exception it makes
  // A permission under this section is also marked as one, so that 164.522(a)(1)(v) can tell an agreed restriction
  // does not reach it.
  const permit = (name, cites, plain, of, gen) => {
    const marks = gen.filter(([, p]) => p === "PERMITTED_UNDER").map(([s]) => [s, "WITH", "PermittedBy512"]);
    rule({ name, cites, plain, of, gen: [...gen, ...marks] }); auto(name, { gen }); return name; };
  const ok = (cfr) => P(cfr);
  // a rule that reads one missing element: its case has every other element, so that only this one is missing
  const lacks = (name, others, cites, plain, of, gen) => { rule({ name, cites, plain, of, gen }); auto(name, { extra: others }); return name; };

  kind("PublicHealthAuthority", "GovernmentAuthority"); kind("GrandJurySubpoena", "Document"); kind("NICS", "Party");
  kind("WaiverOfAuthorization", "Document");
  for (const k of ["DNAOrBodyFluidInformation", "ClinicalInformation"]) thing(k, "InformationKind");
  for (const k of ["WorkRelatedInjuryEvaluation", "CoordinateProgramFunctions", "NICSReporting"]) thing(k, "Purpose");
  for (const k of ["AuthorizedByLaw", "ExpresslyAuthorizedByStatute", "SchoolRequiresProof", "AgreementDocumented", "ParentAgreed",
    "InformingWouldRiskHarm", "RepresentativeResponsibleForAbuse", "SoleBasisIsReproductiveCare", "IndividualIsSubjectOfInvestigation",
    "ArisesFromReceiptOfHealthCare", "JointWithBenefitsInvestigation", "GoodFaithNoticeAttempt", "NoticeSufficientToObject", "ObjectionPeriodElapsed",
    "NoObjectionsOrResolved", "NoticeAssurance", "QPOAgreed", "QPORequested", "QPOAssurance", "ReasonableEffortsByEntity", "RelevantAndMaterial",
    "SpecificAndLimited", "DeidentifiedNotUsable", "AbuseNeglectSuspected", "LearnedInPropensityTreatment", "LearnedThroughTreatmentRequest",
    "CredibleRepresentation", "ArmedForcesMember", "NoticePublishedInFederalRegister", "ComponentOfDoDOrDHS", "ComponentOfVA", "ComponentOfDepartmentOfState",
    "Released", "GovernmentProgram", "PermittedBy512", "DesignatedNICSReporter", "PreventSeriousHarm", "AnticipatedDeath"]) thing(k, "Circumstance");
  for (const k of ["InformIndividual"]) thing(k, "Requirement");
  for (const k of ["LimitsUseToLitigation", "RequiresReturnOrDestruction", "IdentificationAndDate", "WaiverCriteria", "MinimalRisk", "IdentifierProtectionPlan",
    "IdentifierDestructionPlan", "NoReuseAssurance", "ImpracticableWithoutWaiver", "ImpracticableWithoutPHI", "PHINeededDescription", "ReviewProcedure",
    "ChairSignature"]) thing(k, "Element");

  // (a) required by law
  permit("RequiredByLaw", ["164.502(a)(1)(vi)", "164.502(a)(1)(vi)(B)", "164.512", "164.512(a)(1)"], "A covered entity may use or disclose PHI to the extent the use or disclosure is required by law and limited to the law's requirements.",
    [[A, "BY", E], [A, "WITH", "RequiredByLaw"]], [[A, "PERMITTED_UNDER", ok("164.512(a)(1)")]]);
  for (const [p, sub] of [["AbuseNeglectReport", "c"], ["JudicialProceeding", "e"], ["LawEnforcement", "f"]])
    permit(`RequiredByLawAlsoMeets_${sub}`, ["164.512(a)(2)"], `A use or disclosure required by law that is ${{ c: "a report of abuse, neglect or domestic violence", e: "for a judicial or administrative proceeding", f: "for law enforcement" }[sub]} must also meet paragraph (${sub}).`,
      [[A, "WITH", "RequiredByLaw"], [A, "FOR", p]], [[A, "SUBJECT_TO", ok(`164.512(${sub})`)]]);

  // (b) public health
  permit("PublicHealthAuthority", ["164.512(b)(1)", "164.512(b)(1)(i)"], "A covered entity may disclose PHI to a public health authority authorized by law to collect it to prevent or control disease, injury or disability (reporting disease, births and deaths, surveillance, investigations, interventions).",
    [[D, "BY", E], [D, "TO", "r:PublicHealthAuthority"], [D, "FOR", "PublicHealth"]], [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(i)")]]);
  permit("ChildAbuseReport", ["164.512(b)(1)(ii)"], "A covered entity may report child abuse or neglect to a public health authority or other government authority authorized by law to receive such reports.",
    [[D, "BY", E], [D, "TO", "r:GovernmentAuthority"], [D, "FOR", "ChildAbuseReport"]], [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(ii)")]]);
  permit("FDAReporting", ["164.512(b)(1)(iii)", "164.512(b)(1)(iii)(A)", "164.512(b)(1)(iii)(B)", "164.512(b)(1)(iii)(C)", "164.512(b)(1)(iii)(D)"],
    "A covered entity may disclose PHI to a person subject to FDA jurisdiction for the quality, safety or effectiveness of an FDA-regulated product: adverse events, tracking, recalls, post-marketing surveillance.",
    [[D, "BY", E], [D, "TO", "r:FDAResponsiblePerson"], [D, "FOR", "FDAReporting"]], [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(iii)")]]);
  permit("ExposedPerson", ["164.512(b)(1)(iv)"], "A covered entity may notify a person who may have been exposed to a communicable disease, if it (or the public health authority) is authorized by law to notify them.",
    [[D, "BY", E], [D, "TO", "r:PersonExposedToDisease"], [D, "FOR", "CommunicableDiseaseNotice"], [D, "WITH", "AuthorizedByLaw"]], [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(iv)")]]);
  for (const [p, n] of [["WorkplaceMedicalSurveillance", 1], ["WorkRelatedInjuryEvaluation", 2]])
    permit(`Employer_${n}`, ["164.512(b)(1)(v)", "164.512(b)(1)(v)(A)", `164.512(b)(1)(v)(A)(${n})`, "164.512(b)(1)(v)(B)", "164.512(b)(1)(v)(C)", "164.512(b)(1)(v)(D)", "164.512(b)(1)(v)(D)(1)", "164.512(b)(1)(v)(D)(2)"],
      `A provider who cares for an employee at the employer's request ${n === 1 ? "for workplace medical surveillance" : "to evaluate a work-related illness or injury"} may give the employer its findings, if the employer needs them to meet OSHA/MSHA obligations and the employee was told in writing.`,
      [[D, "BY", "p:CoveredHealthCareProvider"], [D, "TO", "r:Employer"], [D, "FOR", p], [D, "WITH", "EmployerNeedsFindings"], [D, "WITH", "NoticeGivenToEmployee"]], [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(v)")]]);
  permit("SchoolImmunizationAdult", ["164.512(b)(1)(vi)", "164.512(b)(1)(vi)(A)", "164.512(b)(1)(vi)(B)", "164.512(b)(1)(vi)(C)", "164.512(b)(1)(vi)(C)(2)"],
    "A covered entity may give a school proof of an adult (or emancipated) student's immunization, if the school must have it by law and the student agreed and the agreement is documented.",
    [[D, "BY", E], [D, "TO", "s:School"], [D, "OF", "ImmunizationProof"], [D, "ABOUT", "i:Individual"], [D, "WITH", "SchoolRequiresProof"], [D, "WITH", "IndividualAgreed"], [D, "WITH", "AgreementDocumented"], ["NOT", "i:Individual", "IS", "Minor"]],
    [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(vi)")]]);
  permit("SchoolImmunizationMinor", ["164.512(b)(1)(vi)", "164.512(b)(1)(vi)(A)", "164.512(b)(1)(vi)(B)", "164.512(b)(1)(vi)(C)(1)"],
    "For an unemancipated minor, the agreement comes from a parent, guardian or other person acting in loco parentis.",
    [[D, "BY", E], [D, "TO", "s:School"], [D, "OF", "ImmunizationProof"], [D, "ABOUT", "i:Minor"], [D, "WITH", "SchoolRequiresProof"], [D, "WITH", "ParentAgreed"], [D, "WITH", "AgreementDocumented"]],
    [[D, "PERMITTED_UNDER", ok("164.512(b)(1)(vi)")]]);
  permit("PublicHealthOwnUse", ["164.512(b)(2)"], "A covered entity that is itself a public health authority may use PHI wherever it could disclose it for public health.",
    [[U, "BY", E], [E, "IS", "PublicHealthAuthority"], [U, "FOR", "PublicHealth"]], [[U, "PERMITTED_UNDER", ok("164.512(b)(2)")]]);

  // (c) victims of abuse, neglect or domestic violence
  const victim = [[D, "BY", E], [D, "TO", "g:GovernmentAuthority"], [D, "FOR", "AbuseNeglectReport"]];
  permit("AbuseReportRequired", ["164.512(c)(1)", "164.512(c)(1)(i)"], "A covered entity may report an adult it reasonably believes is a victim of abuse, neglect or domestic violence to an authorized government authority, as far as the law requires it.",
    [...victim, [D, "WITH", "RequiredByLaw"], ["NOT", D, "WITH", "SoleBasisIsReproductiveCare"]], [[D, "PERMITTED_UNDER", ok("164.512(c)(1)")]]);
  permit("AbuseReportAgreed", ["164.512(c)(1)", "164.512(c)(1)(ii)"], "It may report if the individual agrees.",
    [...victim, [D, "WITH", "IndividualAgreed"], ["NOT", D, "WITH", "SoleBasisIsReproductiveCare"]], [[D, "PERMITTED_UNDER", ok("164.512(c)(1)")]]);
  permit("AbuseReportPreventHarm", ["164.512(c)(1)", "164.512(c)(1)(iii)", "164.512(c)(1)(iii)(A)"], "It may report where a statute expressly authorizes it and, in professional judgment, the report is needed to prevent serious harm to the individual or others.",
    [...victim, [D, "WITH", "ExpresslyAuthorizedByStatute"], [D, "WITH", "PreventSeriousHarm"], [D, "WITH", "ProfessionalJudgment"], ["NOT", D, "WITH", "SoleBasisIsReproductiveCare"]], [[D, "PERMITTED_UNDER", ok("164.512(c)(1)")]]);
  permit("AbuseReportIncapacitated", ["164.512(c)(1)", "164.512(c)(1)(iii)", "164.512(c)(1)(iii)(B)"], "It may report where a statute expressly authorizes it, the individual cannot agree because of incapacity, and the official says the information is not for use against the victim and waiting would hurt an immediate enforcement activity.",
    [...victim, [D, "WITH", "ExpresslyAuthorizedByStatute"], [D, "WITH", "IndividualIncapacitated"], [D, "WITH", "NotIntendedAgainstVictim"], [D, "WITH", "DelayWouldHarmInvestigation"], ["NOT", D, "WITH", "SoleBasisIsReproductiveCare"]], [[D, "PERMITTED_UNDER", ok("164.512(c)(1)")]]);
  permit("AbuseReportInform", ["164.512(c)(2)", "164.512(c)(2)(i)", "164.512(c)(2)(ii)"], "Having reported, the entity must promptly tell the individual, unless that would risk serious harm, or it would be telling a personal representative it believes responsible for the abuse.",
    [[D, "FOR", "AbuseNeglectReport"], ["NOT", D, "WITH", "InformingWouldRiskHarm"], ["NOT", D, "WITH", "RepresentativeResponsibleForAbuse"]], [[D, "NEEDS", "InformIndividual"]]);
  permit("AbuseReportReproductive", ["164.512(c)(3)"], "Nothing here permits a report whose only basis is the provision or facilitation of reproductive health care.",
    [[D, "FOR", "AbuseNeglectReport"], [D, "WITH", "SoleBasisIsReproductiveCare"]], [[D, "PROHIBITED_UNDER", ok("164.512(c)(3)")]]);

  // (d) health oversight
  const ov = [[D, "BY", E], [D, "TO", "o:HealthOversightAgency"], [D, "FOR", "HealthOversight"]];
  permit("HealthOversight", ["164.512(d)(1)", "164.512(d)(1)(i)", "164.512(d)(1)(ii)", "164.512(d)(1)(iii)", "164.512(d)(1)(iv)"],
    "A covered entity may disclose PHI to a health oversight agency for authorized oversight (audits, investigations, inspections, licensure) of the health care system, benefit programs, regulatory programs and civil rights compliance.",
    [...ov, ["NOT", D, "WITH", "IndividualIsSubjectOfInvestigation"]], [[D, "PERMITTED_UNDER", ok("164.512(d)(1)")]]);
  permit("HealthOversightOfIndividual", ["164.512(d)(2)", "164.512(d)(2)(i)", "164.512(d)(2)(ii)", "164.512(d)(2)(iii)"],
    "An investigation of which the individual is the subject is oversight only if it arises from the receipt of health care, a claim for health-related public benefits, or benefits where health is integral.",
    [...ov, [D, "WITH", "IndividualIsSubjectOfInvestigation"], [D, "WITH", "ArisesFromReceiptOfHealthCare"]], [[D, "PERMITTED_UNDER", ok("164.512(d)(1)")]]);
  permit("HealthOversightJoint", ["164.512(d)(3)"], "An investigation of the individual conducted jointly with a non-health benefits investigation is still health oversight.",
    [...ov, [D, "WITH", "IndividualIsSubjectOfInvestigation"], [D, "WITH", "JointWithBenefitsInvestigation"]], [[D, "PERMITTED_UNDER", ok("164.512(d)(1)")]]);
  permit("HealthOversightOwnUse", ["164.512(d)(4)"], "A covered entity that is a health oversight agency may use PHI for oversight as it could disclose it.",
    [[U, "BY", E], [E, "IS", "HealthOversightAgency"], [U, "FOR", "HealthOversight"]], [[U, "PERMITTED_UNDER", ok("164.512(d)(4)")]]);

  // (e) judicial and administrative proceedings
  const jp = [[D, "BY", E], [D, "FOR", "JudicialProceeding"]];
  permit("CourtOrder", ["164.512(e)(1)", "164.512(e)(1)(i)", "164.512(e)(2)"], "A covered entity may disclose, in a judicial or administrative proceeding, what a court or tribunal's order expressly authorizes.",
    [...jp, [D, "PURSUANT_TO", "o:CourtOrder"]], [[D, "PERMITTED_UNDER", ok("164.512(e)(1)(i)")]]);
  permit("SubpoenaNeedsAssurance", ["164.512(e)(1)(ii)"], "A subpoena or discovery request without a court order needs satisfactory assurance: notice to the individual, or a qualified protective order.",
    [...jp, [D, "PURSUANT_TO", "s:Subpoena"]], [[D, "NEEDS", "SatisfactoryAssurancesRequirement"]]);
  permit("NoticeAssurance", ["164.512(e)(1)(iii)", "164.512(e)(1)(iii)(A)", "164.512(e)(1)(iii)(B)", "164.512(e)(1)(iii)(C)", "164.512(e)(1)(iii)(C)(1)", "164.512(e)(1)(iii)(C)(2)"],
    "The requester gives assurance by notice: a good-faith attempt at written notice to the individual, enough to let them object, the time to object passed, and no objection or all resolved.",
    [[D, "WITH", "GoodFaithNoticeAttempt"], [D, "WITH", "NoticeSufficientToObject"], [D, "WITH", "ObjectionPeriodElapsed"], [D, "WITH", "NoObjectionsOrResolved"]], [[D, "WITH", "NoticeAssurance"]]);
  permit("QualifiedProtectiveOrder", ["164.512(e)(1)(v)", "164.512(e)(1)(v)(A)", "164.512(e)(1)(v)(B)"],
    "A qualified protective order limits use to the litigation and requires the PHI to be returned or destroyed at its end.",
    [["q:QualifiedProtectiveOrder", "HAS_ELEMENT", "LimitsUseToLitigation"], ["q:QualifiedProtectiveOrder", "HAS_ELEMENT", "RequiresReturnOrDestruction"]], [["q:QualifiedProtectiveOrder", "HAS_STATUS", "Valid"]]);
  permit("QPOAgreed", ["164.512(e)(1)(iv)", "164.512(e)(1)(iv)(A)"], "The requester gives assurance by an agreed qualified protective order presented to the court.",
    [[D, "PURSUANT_TO", "q:QualifiedProtectiveOrder"], ["q:QualifiedProtectiveOrder", "HAS_STATUS", "Valid"]], [[D, "WITH", "QPOAssurance"]]);
  permit("QPORequested", ["164.512(e)(1)(iv)", "164.512(e)(1)(iv)(B)"], "Or by having asked the court for one.",
    [[D, "WITH", "QPORequested"]], [[D, "WITH", "QPOAssurance"]]);
  for (const [w, k] of [["NoticeAssurance", "A"], ["QPOAssurance", "B"]])
    permit(`Subpoena_${k}`, ["164.512(e)(1)(ii)", `164.512(e)(1)(ii)(${k})`], `A covered entity may answer a subpoena or discovery request with ${k === "A" ? "assurance of notice to the individual" : "assurance of a qualified protective order"}.`,
      [...jp, [D, "PURSUANT_TO", "s:Subpoena"], [D, "WITH", w]], [[D, "PERMITTED_UNDER", ok("164.512(e)(1)(ii)")]]);
  permit("SubpoenaOwnEfforts", ["164.512(e)(1)(vi)"], "Without the requester's assurance, the entity may answer if it makes reasonable efforts itself to give notice or seek a protective order.",
    [...jp, [D, "PURSUANT_TO", "s:Subpoena"], [D, "WITH", "ReasonableEffortsByEntity"]], [[D, "PERMITTED_UNDER", ok("164.512(e)(1)(vi)")]]);

  // (f) law enforcement
  const le = [[D, "BY", E], [D, "TO", LE]];
  permit("LawEnforcementRequiredByLaw", ["164.512(f)", "164.512(f)(1)", "164.512(f)(1)(i)"], "A covered entity may disclose PHI to a law enforcement official as required by law, such as laws requiring wounds to be reported.",
    [...le, [D, "FOR", "LawEnforcement"], [D, "WITH", "RequiredByLaw"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(1)")]]);
  for (const [doc, n] of [["CourtOrder", "A"], ["Warrant", "A"], ["Subpoena", "A"], ["GrandJurySubpoena", "B"]])
    permit(`LawEnforcementProcess_${doc}`, ["164.512(f)(1)(ii)", `164.512(f)(1)(ii)(${n})`], `A covered entity may disclose PHI to law enforcement as a ${{ CourtOrder: "court order", Warrant: "court-ordered warrant", Subpoena: "judicial subpoena or summons", GrandJurySubpoena: "grand jury subpoena" }[doc]} requires and limits.`,
      [...le, [D, "PURSUANT_TO", `x:${doc}`]], [[D, "PERMITTED_UNDER", ok("164.512(f)(1)(ii)")]]);
  permit("LawEnforcementAdministrative", ["164.512(f)(1)(ii)(C)", "164.512(f)(1)(ii)(C)(1)", "164.512(f)(1)(ii)(C)(2)", "164.512(f)(1)(ii)(C)(3)"],
    "An administrative request required by law may be answered if the information is relevant and material, the request specific and limited, and de-identified information would not do.",
    [...le, [D, "PURSUANT_TO", "x:AdministrativeRequest"], [D, "WITH", "RelevantAndMaterial"], [D, "WITH", "SpecificAndLimited"], [D, "WITH", "DeidentifiedNotUsable"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(1)(ii)")]]);
  permit("IdentifySuspect", ["164.512(f)(2)", "164.512(f)(2)(i)", ...["A", "B", "C", "D", "E", "F", "G", "H"].map(x => `164.512(f)(2)(i)(${x})`)],
    "To identify or locate a suspect, fugitive, witness or missing person, a covered entity may give law enforcement only name and address, birth date and place, SSN, blood type, type of injury, treatment and death times, and a physical description.",
    [...le, [D, "FOR", "IdentifyOrLocateSuspect"], [D, "OF", "IdentifyingInformation"], ["NOT", D, "OF", "DNAOrBodyFluidInformation"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(2)")]]);
  permit("IdentifySuspectDNA", ["164.512(f)(2)(ii)"], "For identification or location, DNA, dental records and body-fluid or tissue analysis may not be disclosed.",
    [[D, "FOR", "IdentifyOrLocateSuspect"], [D, "OF", "DNAOrBodyFluidInformation"]], [[D, "PROHIBITED_UNDER", ok("164.512(f)(2)(ii)")]]);
  permit("CrimeVictimAgrees", ["164.512(f)(3)", "164.512(f)(3)(i)"], "A covered entity may answer law enforcement's request about a suspected crime victim if the victim agrees.",
    [...le, [D, "FOR", "CrimeVictimInformation"], [D, "WITH", "IndividualAgreed"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(3)")]]);
  permit("CrimeVictimIncapacitated", ["164.512(f)(3)", "164.512(f)(3)(ii)", "164.512(f)(3)(ii)(A)", "164.512(f)(3)(ii)(B)", "164.512(f)(3)(ii)(C)"],
    "If the victim cannot agree, the entity may disclose where the official says it is needed to decide whether someone else broke the law and is not for use against the victim, waiting would hurt immediate enforcement, and it is in the victim's best interest.",
    [...le, [D, "FOR", "CrimeVictimInformation"], [D, "WITH", "IndividualIncapacitated"], [D, "WITH", "NotIntendedAgainstVictim"], [D, "WITH", "DelayWouldHarmInvestigation"], [D, "WITH", "BestInterest"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(3)")]]);
  permit("DecedentCrime", ["164.512(f)(4)"], "A covered entity may alert law enforcement to a death it suspects resulted from criminal conduct.",
    [...le, [D, "ABOUT", "i:DeceasedIndividual"], [D, "WITH", "DeathMayResultFromCrime"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(4)")]]);
  permit("CrimeOnPremises", ["164.512(f)(5)"], "A covered entity may give law enforcement PHI it believes in good faith is evidence of a crime on its premises.",
    [...le, [D, "WITH", "EvidenceOfCrimeOnPremises"], [D, "WITH", "GoodFaithBelief"]], [[D, "PERMITTED_UNDER", ok("164.512(f)(5)")]]);
  permit("EmergencyCrimeReport", ["164.512(f)(6)(i)", "164.512(f)(6)(i)(A)", "164.512(f)(6)(i)(B)", "164.512(f)(6)(i)(C)"],
    "A provider giving emergency care off its premises may tell law enforcement what is needed about the crime, its location and victims, and the perpetrator, unless it believes the emergency is abuse, neglect or domestic violence.",
    [[D, "BY", "p:CoveredHealthCareProvider"], [D, "TO", LE], [D, "FOR", "ReportCrimeInEmergency"], [D, "WITH", "ProvidingEmergencyCare"], [D, "WITH", "OffPremisesEmergency"], ["NOT", D, "WITH", "AbuseNeglectSuspected"]],
    [[D, "PERMITTED_UNDER", ok("164.512(f)(6)(i)")]]);
  permit("EmergencyCrimeReportAbuse", ["164.512(f)(6)(ii)"], "If the provider believes the emergency is the result of abuse, neglect or domestic violence, paragraph (c) governs instead.",
    [[D, "FOR", "ReportCrimeInEmergency"], [D, "WITH", "AbuseNeglectSuspected"]], [[D, "SUBJECT_TO", ok("164.512(c)")]]);

  // (g), (h) decedents and donation
  permit("Coroner", ["164.512(g)(1)"], "A covered entity may disclose PHI to a coroner or medical examiner to identify a decedent, determine a cause of death, or for other duties authorized by law.",
    [[D, "BY", E], [D, "TO", "c:CoronerOrMedicalExaminer"], [D, "FOR", "DecedentIdentification"]], [[D, "PERMITTED_UNDER", ok("164.512(g)(1)")]]);
  permit("CoronerOwnUse", ["164.512(g)(1)"], "A covered entity that performs a coroner's duties may use PHI for them.",
    [[U, "BY", E], [E, "IS", "CoronerOrMedicalExaminer"], [U, "FOR", "DecedentIdentification"]], [[U, "PERMITTED_UNDER", ok("164.512(g)(1)")]]);
  permit("FuneralDirector", ["164.512(g)(2)"], "A covered entity may disclose to funeral directors what they need for their duties, before death too when it is reasonably anticipated.",
    [[D, "BY", E], [D, "TO", "f:FuneralDirector"], [D, "FOR", "FuneralServices"]], [[D, "PERMITTED_UNDER", ok("164.512(g)(2)")]]);
  permit("OrganDonation", ["164.512(h)"], "A covered entity may use or disclose PHI to organ procurement organizations and others engaged in cadaveric organ, eye or tissue donation.",
    [[A, "BY", E], [A, "TO", "o:OrganProcurementOrganization"], [A, "FOR", "OrganDonation"]], [[A, "PERMITTED_UNDER", ok("164.512(h)")]]);

  // (i) research: the waiver's documentation first (defects before validity), then the three paths
  const W = "w:WaiverOfAuthorization";
  const WAIVER = [["IdentificationAndDate", "164.512(i)(2)(i)"], ["MinimalRisk", "164.512(i)(2)(ii)(A)"], ["IdentifierProtectionPlan", "164.512(i)(2)(ii)(A)(1)"],
    ["IdentifierDestructionPlan", "164.512(i)(2)(ii)(A)(2)"], ["NoReuseAssurance", "164.512(i)(2)(ii)(A)(3)"], ["ImpracticableWithoutWaiver", "164.512(i)(2)(ii)(B)"],
    ["ImpracticableWithoutPHI", "164.512(i)(2)(ii)(C)"], ["PHINeededDescription", "164.512(i)(2)(iii)"], ["ReviewProcedure", "164.512(i)(2)(iv)"], ["ChairSignature", "164.512(i)(2)(v)"]];
  for (const [e, cfr] of WAIVER) lacks(`WaiverLacks_${e}`, WAIVER.filter(([x]) => x !== e).map(([x]) => ["w_waiverofauthorization", "HAS_ELEMENT", x]), ["164.512(i)(2)", cfr, ...(e === "MinimalRisk" ? ["164.512(i)(2)(ii)"] : e === "ReviewProcedure" ? ["164.512(i)(2)(iv)(A)", "164.512(i)(2)(iv)(B)", "164.512(i)(2)(iv)(C)"] : [])],
    `Documentation of a waiver of authorization that lacks this statement (${cfr}) does not support a use or disclosure.`,
    [[W, "IS", "WaiverOfAuthorization"], ["NOT", W, "HAS_ELEMENT", e]], [[W, "HAS_DEFECT", "Incomplete"]]);
  permit("WaiverValid", ["164.512(i)(2)", "164.512(i)(2)(ii)"], "Documentation of an IRB or privacy board's waiver with every required statement, signed by the chair, supports research without authorization.",
    [...WAIVER.map(([e]) => [W, "HAS_ELEMENT", e]), ["NOT", W, "HAS_DEFECT", "x:Defect"]], [[W, "HAS_STATUS", "Valid"]]);
  for (const [board, k] of [["IRB", "A"], ["PrivacyBoard", "B"]])
    permit(`ResearchWaiver_${board}`, ["164.512(i)(1)", "164.512(i)(1)(i)", `164.512(i)(1)(i)(${k})`, ...(k === "B" ? ["164.512(i)(1)(i)(B)(1)", "164.512(i)(1)(i)(B)(2)", "164.512(i)(1)(i)(B)(3)"] : [])],
      `A covered entity may use or disclose PHI for research on documentation that ${k === "A" ? "an IRB" : "a privacy board (varied membership, one unaffiliated member, no conflicted reviewer)"} approved a waiver or alteration of authorization.`,
      [[A, "BY", E], [A, "FOR", "Research"], [A, "PURSUANT_TO", W], [W, "HAS_STATUS", "Valid"], [W, "ISSUED_BY", `b:${board}`]], [[A, "PERMITTED_UNDER", ok("164.512(i)(1)(i)")]]);
  permit("PreparatoryToResearch", ["164.512(i)(1)(ii)", "164.512(i)(1)(ii)(A)", "164.512(i)(1)(ii)(B)", "164.512(i)(1)(ii)(C)"],
    "A covered entity may let a researcher review PHI to prepare a protocol, on the researcher's representations that the review is only preparatory, no PHI leaves the entity, and the PHI is necessary.",
    [[A, "BY", E], [A, "FOR", "PreparatoryToResearch"], [A, "WITH", "ReviewPreparatoryOnly"], [A, "WITH", "NotRemovedFromEntity"], [A, "WITH", "NecessaryForResearch"]], [[A, "PERMITTED_UNDER", ok("164.512(i)(1)(ii)")]]);
  permit("DecedentResearch", ["164.512(i)(1)(iii)", "164.512(i)(1)(iii)(A)", "164.512(i)(1)(iii)(B)", "164.512(i)(1)(iii)(C)"],
    "A covered entity may use or disclose decedents' PHI for research on the researcher's representation that it is solely about decedents and necessary, with documentation of death on request.",
    [[A, "BY", E], [A, "FOR", "ResearchOnDecedents"], [A, "WITH", "SolelyDecedents"], [A, "WITH", "DocumentationOfDeath"], [A, "WITH", "NecessaryForResearch"]], [[A, "PERMITTED_UNDER", ok("164.512(i)(1)(iii)")]]);

  // (j) serious threats
  for (const [to, n] of [["PersonAbleToPreventThreat", "a"], ["TargetOfThreat", "b"]])
    permit(`AvertThreat_${n}`, ["164.512(j)(1)", "164.512(j)(1)(i)(A)", "164.512(j)(1)(i)(B)"], `A covered entity may, in good faith, disclose PHI to prevent or lessen a serious and imminent threat to health or safety, to ${n === "a" ? "someone reasonably able to prevent it" : "the threat's target"}.`,
      [[D, "BY", E], [D, "TO", `r:${to}`], [D, "FOR", "AvertSeriousThreat"], [D, "WITH", "SeriousImminentThreat"], [D, "WITH", "GoodFaithBelief"]], [[D, "PERMITTED_UNDER", ok("164.512(j)(1)(i)")]]);
  permit("AdmittedViolentCrime", ["164.512(j)(1)(ii)", "164.512(j)(1)(ii)(A)", "164.512(j)(3)"],
    "A covered entity may tell law enforcement of an individual's statement admitting a violent crime that may have caused serious harm, limited to the statement and the (f)(2) identifying information, unless it learned of it in treatment for that propensity or through a request for such treatment.",
    [[D, "BY", E], [D, "TO", LE], [D, "WITH", "AdmittedViolentCrime"], [D, "WITH", "GoodFaithBelief"], ["NOT", D, "WITH", "LearnedInPropensityTreatment"], ["NOT", D, "WITH", "LearnedThroughTreatmentRequest"]],
    [[D, "PERMITTED_UNDER", ok("164.512(j)(1)(ii)")], [D, "SUBJECT_TO", ok("164.512(j)(3)")]]);
  for (const [w, n] of [["LearnedInPropensityTreatment", "i"], ["LearnedThroughTreatmentRequest", "ii"]])
    permit(`AdmittedViolentCrimeTreatment_${n}`, ["164.512(j)(2)", `164.512(j)(2)(${n})`], `An admission learned ${n === "i" ? "in the course of treatment to affect the propensity to commit the crime" : "through the individual's request for such treatment"} may not be disclosed under (j)(1)(ii)(A).`,
      [[D, "WITH", "AdmittedViolentCrime"], [D, "WITH", w]], [[D, "PROHIBITED_UNDER", ok("164.512(j)(2)")]]);
  permit("Escapee", ["164.512(j)(1)(ii)", "164.512(j)(1)(ii)(B)"], "A covered entity may disclose PHI so law enforcement can identify or apprehend someone who appears to have escaped from lawful custody.",
    [[D, "BY", E], [D, "TO", LE], [D, "FOR", "IdentifyOrApprehendEscapee"], [D, "WITH", "EscapedFromCustody"]], [[D, "PERMITTED_UNDER", ok("164.512(j)(1)(ii)")]]);
  permit("ThreatGoodFaith", ["164.512(j)(4)"], "An entity is presumed to act in good faith when its belief rests on actual knowledge or on a credible representation by someone with apparent knowledge or authority.",
    [[D, "WITH", "CredibleRepresentation"]], [[D, "WITH", "GoodFaithBelief"]]);

  // (k) specialized government functions
  permit("ArmedForces", ["164.512(k)(1)(i)", "164.512(k)(1)(i)(A)", "164.512(k)(1)(i)(B)"], "A covered entity may use or disclose the PHI of Armed Forces personnel for activities military command deems necessary for the mission, once the command authorities and purposes are published in the Federal Register.",
    [[A, "BY", E], [A, "ABOUT", "i:Individual"], ["i:Individual", "CIRCUMSTANCE", "ArmedForcesMember"], [A, "TO", "m:MilitaryCommandAuthority"], [A, "FOR", "MilitaryMission"], [A, "WITH", "NoticePublishedInFederalRegister"]], [[A, "PERMITTED_UNDER", ok("164.512(k)(1)(i)")]]);
  permit("SeparationToVA", ["164.512(k)(1)(ii)"], "A covered entity that is a component of DoD or DHS may give the VA a separating service member's PHI to determine eligibility for benefits.",
    [[D, "BY", E], [E, "CIRCUMSTANCE", "ComponentOfDoDOrDHS"], [D, "TO", "v:DepartmentOfVeteransAffairs"], [D, "FOR", "VeteransEligibility"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(1)(ii)")]]);
  permit("Veterans", ["164.512(k)(1)(iii)"], "A component of the VA may use and disclose PHI among its components to determine eligibility for veterans' benefits.",
    [[A, "BY", E], [E, "CIRCUMSTANCE", "ComponentOfVA"], [A, "FOR", "VeteransEligibility"]], [[A, "PERMITTED_UNDER", ok("164.512(k)(1)(iii)")]]);
  permit("ForeignMilitary", ["164.512(k)(1)(iv)"], "A covered entity may use and disclose foreign military personnel's PHI to their foreign military authority under the same conditions.",
    [[A, "BY", E], [A, "TO", "f:ForeignMilitaryAuthority"], [A, "FOR", "ForeignMilitaryMission"]], [[A, "PERMITTED_UNDER", ok("164.512(k)(1)(iv)")]]);
  permit("NationalSecurity", ["164.512(k)(2)"], "A covered entity may disclose PHI to authorized federal officials for lawful intelligence and national security activities.",
    [[D, "BY", E], [D, "TO", "o:AuthorizedFederalOfficial"], [D, "FOR", "NationalSecurity"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(2)")]]);
  permit("ProtectiveServices", ["164.512(k)(3)"], "A covered entity may disclose PHI to authorized federal officials to protect the President and others.",
    [[D, "BY", E], [D, "TO", "o:AuthorizedFederalOfficial"], [D, "FOR", "ProtectiveServices"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(3)")]]);
  permit("StateDepartment", ["164.512(k)(4)", "164.512(k)(4)(i)", "164.512(k)(4)(ii)", "164.512(k)(4)(iii)"], "A component of the Department of State may use PHI for medical suitability determinations: security clearances, availability for service abroad, family members accompanying Foreign Service members.",
    [[U, "BY", E], [E, "CIRCUMSTANCE", "ComponentOfDepartmentOfState"], [U, "FOR", "MedicalSuitability"]], [[U, "PERMITTED_UNDER", ok("164.512(k)(4)")]]);
  permit("Correctional", ["164.512(k)(5)(i)", ...["A", "B", "C", "D", "E", "F"].map(x => `164.512(k)(5)(i)(${x})`), "164.512(k)(5)(iii)"],
    "A covered entity may disclose an inmate's PHI to the correctional institution or custodial officials as needed for care, health and safety, transport, and order; not after release on parole, probation or supervised release.",
    [[D, "BY", E], [D, "TO", "c:CorrectionalInstitution"], [D, "ABOUT", "i:Inmate"], [D, "FOR", "CorrectionalCustody"], ["NOT", "i:Inmate", "CIRCUMSTANCE", "Released"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(5)(i)")]]);
  permit("CorrectionalOwnUse", ["164.512(k)(5)(ii)", "164.512(k)(5)(iii)"], "A covered entity that is a correctional institution may use inmates' PHI for any purpose it could disclose it for.",
    [[U, "BY", E], [E, "IS", "CorrectionalInstitution"], [U, "ABOUT", "i:Inmate"], ["NOT", "i:Inmate", "CIRCUMSTANCE", "Released"]], [[U, "PERMITTED_UNDER", ok("164.512(k)(5)(ii)")]]);
  permit("GovernmentProgramEligibility", ["164.512(k)(6)(i)"], "A government health plan may disclose eligibility and enrollment PHI to another agency administering a public benefits program, where sharing is required or expressly authorized by statute.",
    [[D, "BY", "h:HealthPlan"], ["h:HealthPlan", "CIRCUMSTANCE", "GovernmentProgram"], [D, "TO", "g:GovernmentProgramAgency"], [D, "FOR", "GovernmentBenefitsEligibility"], [D, "WITH", "ExpresslyAuthorizedByStatute"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(6)(i)")]]);
  permit("GovernmentProgramCoordination", ["164.512(k)(6)(ii)"], "A government agency administering a public benefits program may share PHI with another such agency to coordinate covered functions or improve administration.",
    [[D, "BY", E], [E, "CIRCUMSTANCE", "GovernmentProgram"], [D, "TO", "g:GovernmentProgramAgency"], [D, "FOR", "CoordinateProgramFunctions"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(6)(ii)")]]);
  permit("NICS", ["164.512(k)(7)", "164.512(k)(7)(i)", "164.512(k)(7)(i)(A)", "164.512(k)(7)(i)(B)", "164.512(k)(7)(ii)", "164.512(k)(7)(ii)(A)", "164.512(k)(7)(ii)(B)", "164.512(k)(7)(iii)(A)"],
    "A State-designated reporter may disclose to NICS the limited demographic information needed to report individuals prohibited from possessing firearms.",
    [[D, "BY", E], [E, "CIRCUMSTANCE", "DesignatedNICSReporter"], [D, "TO", "n:NICS"], [D, "FOR", "NICSReporting"], [D, "OF", "DemographicInformation"], ["NOT", D, "OF", "ClinicalInformation"]], [[D, "PERMITTED_UNDER", ok("164.512(k)(7)")]]);
  permit("NICSClinical", ["164.512(k)(7)(iii)(B)"], "Diagnostic or clinical information may not be disclosed for NICS reporting.",
    [[D, "FOR", "NICSReporting"], [D, "OF", "ClinicalInformation"]], [[D, "PROHIBITED_UNDER", ok("164.512(k)(7)(iii)(B)")]]);

  // (l) workers' compensation
  permit("WorkersCompensation", ["164.512(l)"], "A covered entity may disclose PHI as authorized by, and as needed to comply with, workers' compensation laws.",
    [[D, "BY", E], [D, "TO", "w:WorkersCompensationProgram"], [D, "FOR", "WorkersCompensation"], [D, "WITH", "AuthorizedByLaw"]], [[D, "PERMITTED_UNDER", ok("164.512(l)")]]);

  // a few cases worth more than the pattern's own
  ex("IdentifySuspect", { title: "dental records to identify a suspect", says: [["er", "IS", "CoveredHealthCareProvider"], ["pd", "IS", "LawEnforcementOfficial"], ["d1", "IS", "Disclosure"], ["d1", "BY", "er"], ["d1", "TO", "pd"], ["d1", "FOR", "IdentifyOrLocateSuspect"], ["d1", "OF", "IdentifyingInformation"], ["d1", "OF", "DNAOrBodyFluidInformation"]],
    expect: [["d1", "PROHIBITED_UNDER", "S164_512_f_2_ii"]], not: [["d1", "PERMITTED_UNDER", "S164_512_f_2"]] });
  ex("Subpoena_A", { title: "notice that ran its course", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["sub", "IS", "Subpoena"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "FOR", "JudicialProceeding"], ["d1", "PURSUANT_TO", "sub"],
    ["d1", "WITH", "GoodFaithNoticeAttempt"], ["d1", "WITH", "NoticeSufficientToObject"], ["d1", "WITH", "ObjectionPeriodElapsed"], ["d1", "WITH", "NoObjectionsOrResolved"]], expect: [["d1", "WITH", "NoticeAssurance"], ["d1", "PERMITTED_UNDER", "S164_512_e_1_ii"]] });
  ex("Subpoena_A", { title: "objection period still open", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["sub", "IS", "Subpoena"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "FOR", "JudicialProceeding"], ["d1", "PURSUANT_TO", "sub"],
    ["d1", "WITH", "GoodFaithNoticeAttempt"], ["d1", "WITH", "NoticeSufficientToObject"]], expect: [["d1", "NEEDS", "SatisfactoryAssurancesRequirement"]], not: [["d1", "PERMITTED_UNDER", "S164_512_e_1_ii"]] });
  ex("Subpoena_B", { title: "through an agreed protective order", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["sub", "IS", "Subpoena"], ["qpo", "IS", "QualifiedProtectiveOrder"], ["qpo", "HAS_ELEMENT", "LimitsUseToLitigation"], ["qpo", "HAS_ELEMENT", "RequiresReturnOrDestruction"],
    ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "FOR", "JudicialProceeding"], ["d1", "PURSUANT_TO", "sub"], ["d1", "PURSUANT_TO", "qpo"]], expect: [["d1", "PERMITTED_UNDER", "S164_512_e_1_ii"]] });
  ex("ResearchWaiver_IRB", { title: "a waiver missing the chair's signature", says: [["univ", "IS", "CoveredHealthCareProvider"], ["irb", "IS", "IRB"], ["w1", "IS", "WaiverOfAuthorization"], ["w1", "ISSUED_BY", "irb"],
    ...WAIVER.filter(([e]) => e !== "ChairSignature").map(([e]) => ["w1", "HAS_ELEMENT", e]), ["u1", "IS", "Use"], ["u1", "BY", "univ"], ["u1", "FOR", "Research"], ["u1", "PURSUANT_TO", "w1"]],
    expect: [["w1", "HAS_DEFECT", "Incomplete"]], not: [["w1", "HAS_STATUS", "Valid"], ["u1", "PERMITTED_UNDER", "S164_512_i_1_i"]] });
  ex("AvertThreat_a", { title: "good faith presumed from a credible report", says: [["clinic", "IS", "CoveredHealthCareProvider"], ["guard", "IS", "PersonAbleToPreventThreat"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "guard"], ["d1", "FOR", "AvertSeriousThreat"], ["d1", "WITH", "SeriousImminentThreat"], ["d1", "WITH", "CredibleRepresentation"]],
    expect: [["d1", "PERMITTED_UNDER", "S164_512_j_1_i"]] });
  ex("ReproductiveCareProhibited_1_Presumed", { title: "a law-enforcement request for reproductive care records, attestation in hand: still prohibited if the purpose is the care itself",
    says: [["clinic", "IS", "CoveredHealthCareProvider"], ["pd", "IS", "LawEnforcementOfficial"], ["d1", "IS", "Disclosure"], ["d1", "BY", "clinic"], ["d1", "TO", "pd"], ["d1", "OF", "ReproductiveHealthCareInformation"], ["d1", "FOR", "LawEnforcement"], ["d1", "FOR", "InvestigateReproductiveHealthCare"]],
    expect: [["d1", "NEEDS", "AttestationRequirement"], ["d1", "PROHIBITED_UNDER", "S164_502_a_5_iii_A"]] });
}
