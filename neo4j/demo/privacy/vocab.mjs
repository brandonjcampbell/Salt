// The things and links the Privacy Rule speaks of. Kinds are concepts in the rule layer; "a Disclosure is an Act",
// "a HealthPlan is a CoveredEntity" are the regulation's own statements, seeded under its name.
export function vocab(m) {
  const { kind, link, thing, defines } = m;
  // acts
  kind("Act"); kind("Use", "Act"); kind("Disclosure", "Act"); kind("Request");
  // parties
  kind("Party"); kind("Person", "Party");
  kind("Individual", "Person"); kind("PersonalRepresentative", "Person"); kind("Minor", "Individual"); kind("EmancipatedMinor", "Individual");
  kind("DeceasedIndividual", "Individual"); kind("Inmate", "Individual");
  kind("CoveredEntity", "Party"); kind("HealthPlan", "CoveredEntity"); kind("HealthCareProvider", "Party"); kind("CoveredHealthCareProvider", "CoveredEntity", "HealthCareProvider");
  kind("HealthCareClearinghouse", "CoveredEntity"); kind("GroupHealthPlan", "HealthPlan"); kind("HealthInsuranceIssuer", "HealthPlan");
  kind("BusinessAssociate", "Party"); kind("Subcontractor", "BusinessAssociate"); kind("WorkforceMember", "Person");
  kind("PlanSponsor", "Party"); kind("Employer", "Party");
  kind("FamilyMember", "Person"); kind("CloseFriend", "Person"); kind("ParentOrGuardian", "Person"); kind("ExecutorOrAdministrator", "Person");
  kind("PublicHealthAuthority", "Party"); kind("FDAResponsiblePerson", "Party"); kind("PersonExposedToDisease", "Person");
  kind("GovernmentAuthority", "Party"); kind("SocialServicesAgency", "GovernmentAuthority"); kind("ProtectiveServicesAgency", "GovernmentAuthority");
  kind("HealthOversightAgency", "GovernmentAuthority"); kind("Court", "Party"); kind("AdministrativeTribunal", "Party"); kind("PartyToProceeding", "Party");
  kind("LawEnforcementOfficial", "Party"); kind("CoronerOrMedicalExaminer", "Party"); kind("FuneralDirector", "Party");
  kind("OrganProcurementOrganization", "Party"); kind("Researcher", "Party"); kind("PersonAbleToPreventThreat", "Person"); kind("TargetOfThreat", "Person");
  kind("MilitaryCommandAuthority", "Party"); kind("DepartmentOfVeteransAffairs", "Party"); kind("ForeignMilitaryAuthority", "Party");
  kind("AuthorizedFederalOfficial", "Party"); kind("DepartmentOfState", "Party"); kind("CorrectionalInstitution", "Party");
  kind("GovernmentProgramAgency", "Party"); kind("WorkersCompensationProgram", "Party"); kind("Secretary", "Party");
  kind("DisasterReliefEntity", "Party"); kind("AccreditationOrganization", "Party"); kind("Attorney", "Person"); kind("School", "Party");
  kind("OrganizedHealthCareArrangement", "Party"); kind("ThirdParty", "Party"); kind("DataRecipient", "Party"); kind("Clergy", "Person");
  kind("InstitutionalFoundation", "Party"); kind("PrivacyBoard", "Party"); kind("IRB", "Party");
  // kinds of information
  kind("InformationKind");
  for (const k of ["PHI", "PsychotherapyNotes", "GeneticInformation", "ReproductiveHealthCareInformation", "LimitedDataSet", "DeidentifiedInformation",
    "DirectoryInformation", "DemographicInformation", "SummaryHealthInformation", "EnrollmentInformation", "ImmunizationProof", "DesignatedRecordSet",
    "EntireMedicalRecord", "PHIAboutSuspect", "DecedentInformation", "ReidentificationCode", "IdentifyingInformation", "ProofOfDeath"]) thing(k, "InformationKind");
  // purposes
  kind("Purpose");
  for (const k of ["Treatment", "Payment", "HealthCareOperations", "OwnTreatment", "OwnPayment", "OwnHealthCareOperations", "TrainingProgram", "DefendLegalAction",
    "Marketing", "Sale", "Fundraising", "Research", "Underwriting", "PublicHealth", "DiseaseReporting", "ChildAbuseReport", "FDAReporting",
    "CommunicableDiseaseNotice", "WorkplaceMedicalSurveillance", "SchoolImmunization", "AbuseNeglectReport", "HealthOversight", "JudicialProceeding",
    "LawEnforcement", "LegalProcess", "IdentifyOrLocateSuspect", "CrimeVictimInformation", "DecedentDeathByCrime", "CrimeOnPremises", "ReportCrimeInEmergency",
    "DecedentIdentification", "FuneralServices", "OrganDonation", "AvertSeriousThreat", "IdentifyOrApprehendEscapee", "MilitaryMission",
    "VeteransEligibility", "ForeignMilitaryMission", "NationalSecurity", "ProtectiveServices", "MedicalSuitability", "CorrectionalCustody",
    "GovernmentBenefitsEligibility", "WorkersCompensation", "FacilityDirectory", "InvolvementInCare", "NotifyFamily", "DisasterRelief",
    "CreateDeidentifiedInformation", "CreateLimitedDataSet", "ComplianceInvestigation", "PlanAdministration", "PremiumBids", "ModifyOrTerminatePlan",
    "EnrollmentStatus", "EmploymentDecision", "OtherEmployeeBenefit", "Whistleblowing", "ManagementOfBusinessAssociate", "LegalResponsibilitiesOfBusinessAssociate",
    "DataAggregation", "FraudAndAbuseDetection", "QualityAssessment", "IncidentalUse", "InvestigateReproductiveHealthCare",
    "ImposeLiabilityForReproductiveHealthCare", "IdentifyForReproductiveHealthCareInvestigation", "PreparatoryToResearch", "ResearchOnDecedents",
    "RespondToIndividual", "Accounting"]) thing(k, "Purpose");
  // documents and circumstances
  kind("Document"); kind("Authorization", "Document"); kind("Attestation", "Document"); kind("CourtOrder", "Document"); kind("Subpoena", "Document");
  kind("Warrant", "Document"); kind("AdministrativeRequest", "Document"); kind("DataUseAgreement", "Document"); kind("BusinessAssociateContract", "Document");
  kind("PlanDocuments", "Document"); kind("WaiverOfAuthorization", "Document"); kind("Notice", "Document"); kind("Representation", "Document");
  kind("QualifiedProtectiveOrder", "Document"); kind("Certification", "Document"); kind("MemorandumOfUnderstanding", "Document");
  kind("Circumstance");
  for (const k of ["RequiredByLaw", "IndividualAgreed", "IndividualObjected", "IndividualNotObjecting", "OpportunityGiven", "IndividualIncapacitated", "Emergency",
    "ProfessionalJudgment", "GoodFaithBelief", "SeriousImminentThreat", "Remuneration", "CostBasedFeeOnly", "FinancialRemunerationFromThirdParty",
    "FaceToFace", "PromotionalGiftOfNominalValue", "SatisfactoryAssurances", "ReasonableEffortsToNotify", "IndividualConsentedToCare",
    "RelationshipWithIndividual", "PertainsToRelationship", "OriginatorOfNotes", "ConsistentWithBAContract", "PlanDocumentsAmended",
    "SponsorCertification", "NoticeStatementIncluded", "InvolvedInCare", "PaysForCare", "AgreedRestriction", "PaidInFull", "ForPaymentOrOperations",
    "EmergencyTreatmentNeeded", "LawfulReproductiveHealthCare", "ActualKnowledgeUnlawful", "SubstantialFactualBasisUnlawful", "PresumptionApplies",
    "MereActOfReproductiveHealthCare", "InvestigationRelatedToReproductiveHealthCare", "IndividualAgreesWithOfficial", "DelayWouldHarmInvestigation",
    "NotIntendedAgainstVictim", "SuspectedVictimOfCrime", "DeathMayResultFromCrime", "EvidenceOfCrimeOnPremises", "ProvidingEmergencyCare",
    "OffPremisesEmergency", "AdmittedViolentCrime", "EscapedFromCustody", "ReviewPreparatoryOnly", "NotRemovedFromEntity", "NecessaryForResearch",
    "SolelyDecedents", "DocumentationOfDeath", "WaiverApproved", "PartOfComplianceReview", "RequestedBySecretary", "WithinScopeOfAuthority",
    "ReasonableBelief", "ProviderConductsSurveillance", "EmployerNeedsFindings", "NoticeGivenToEmployee", "Enrolled", "Disenrolled",
    "MinimumNecessaryApplies", "RoutineAndRecurring", "ReliedOnRepresentation", "WholeRecordJustified", "IndividualSaysSo",
    "AgreementOfConfidentiality", "StateLawPermits", "StateLawProhibits", "AbuseOrEndangermentBelief", "NotInBestInterest",
    "MinorConsentedToCare", "MinorMayConsentLawfully", "WithinFiftyYearsOfDeath", "OptedOut", "CommunicationAboutOwnProducts",
    "RefillReminder", "CaseManagementOrCareCoordination", "AsPartOfOwnTreatment", "ForEducationOfIndividual", "Subsidized"]) thing(k, "Circumstance");
  // requirements an act may need, standards it may be subject to or exempt from
  kind("Requirement");
  for (const k of ["AuthorizationRequirement", "AttestationRequirement", "OpportunityToAgreeOrObject", "MinimumNecessary", "SatisfactoryAssurancesRequirement",
    "BusinessAssociateContractRequirement", "DataUseAgreementRequirement", "WaiverOrRepresentation", "VerificationRequirement", "NoticeStatement",
    "AccountingRequirement", "WrittenRequest", "OptOutOpportunity", "RemunerationStatement", "CeaseUse"]) thing(k, "Requirement");
  kind("Provision"); kind("Statute");
  // authorizations: elements and statements; attestations likewise
  kind("Element");
  for (const k of ["DescriptionOfInformation", "WhoMayDisclose", "WhoMayReceive", "DescriptionOfPurpose", "ExpirationDateOrEvent", "SignatureAndDate",
    "RightToRevokeStatement", "ConditioningStatement", "RedisclosureStatement", "RemunerationStated", "PlainLanguage",
    "NameOrClassOfIndividuals", "NotForProhibitedPurposeStatement", "CriminalPenaltyStatement", "RepresentativeAuthority"]) thing(k, "Element");
  kind("Defect");
  for (const k of ["Expired", "Incomplete", "Revoked", "ImproperlyCompound", "ImproperlyConditioned", "KnownFalse", "UnrequiredElement",
    "UnbelievablePurposeStatement"]) thing(k, "Defect");
  kind("Status");
  for (const k of ["Valid", "Defective", "Late", "Timely", "Granted", "Denied", "DeniedReviewable", "DeniedUnreviewable", "Owed",
    "TreatedAsIndividual", "NotPersonalRepresentative", "MayBeDenied", "MustBeAgreed", "MustBeAccommodated", "MustBeAccounted",
    "ExemptFromAccounting", "ObligatedToAct", "MaySuspendAccounting"]) thing(k, "Status");
  // requests (the individual's rights)
  for (const k of ["AccessRequest", "AmendmentRequest", "AccountingRequest", "RestrictionRequest", "ConfidentialCommunicationRequest", "RevocationOfAuthorization",
    "TerminationOfRestriction", "RequestForNotice", "Complaint"]) kind(k, "Request");
  kind("Response"); kind("Duty"); kind("Evidence");

  // links
  const L = (n, s, t) => link(n, s, t);
  L("BY", "Act", "Party"); L("TO", "Act", "Party"); L("ABOUT", "Act", "Individual"); L("OF", "Act", "InformationKind"); L("FOR", "Act", "Purpose");
  L("PURSUANT_TO", "Act", "Document"); L("WITH", "Act", "Circumstance");
  L("PERMITTED_UNDER", "Act", "Provision"); L("REQUIRED_UNDER", "Act", "Provision"); L("PROHIBITED_UNDER", "Act", "Provision");
  L("NEEDS", "Act", "Requirement"); L("SUBJECT_TO", "Act", "Requirement"); L("EXEMPT_FROM", "Act", "Requirement"); L("NOT_A_VIOLATION_UNDER", "Act", "Provision");
  L("HAS_ELEMENT", "Document", "Element"); L("HAS_DEFECT", "Document", "Defect"); L("FOR_PURPOSE", "Document", "Purpose");
  L("SIGNED_BY", "Document", "Party"); L("ISSUED_BY", "Document", "Party"); L("STATUS", "Party", "Status"); L("HAS_STATUS", "Document", "Status");
  L("ACT_STATUS", "Act", "Status");
  L("REPRESENTS", "Person", "Individual"); L("HOLDS_ROLE", "Person", "Party"); L("PARTICIPATES_IN", "Party", "OrganizedHealthCareArrangement");
  L("CIRCUMSTANCE", "Party", "Circumstance"); L("OWES", "Party", "Provision"); L("MEETS", "Party", "Provision"); L("SHOWS", "Party", "Evidence");
  L("REQUESTED_BY", "Request", "Party"); L("MADE_TO", "Request", "Party"); L("DAYS_ELAPSED", "Request", "Int"); L("REQUEST_STATUS", "Request", "Status");
  L("UNDER", "Request", "Provision"); L("ON_GROUND", "Request", "Circumstance"); L("REQ_WITH", "Request", "Circumstance"); L("CONCERNS", "Request", "Act");
  L("DAYS", "Provision", "Int"); L("CFR", "Provision", "Text");
  L("IS_A", "Party", "Party");
  return m;
}
