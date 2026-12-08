// THE SPECIFICATION. Skyline Air sells in sixteen markets, and each market sets its own terms: how long after travel a
// medical fare may still be claimed, how many travellers make a group, how late a flight must be before compensation is
// due. Everything else in this folder is made from this file: the written policy (about a hundred pages), the graph
// GraphRAG walks, the salt's implications, and the answer to every test question. So they cannot disagree with each
// other; whether a model reading them agrees is the experiment.
//
// The numbers below are written out by hand, market by market. They are meant to be near one another and different:
// the same question has a different answer on the Atlantic network than on the Pacific one.
export const FARES = ["Basic", "Standard", "Flex", "Business"];
const m = (name, where, p) => ({ name, where, ...p });
// retro: days after travel within which the fare may still be claimed (0: must be before travel).
// when: "booking" (only when booking) or "before" (any time before travel).
export const MARKETS = [
  m("Domestic", "flights within Canada, other than flights in the Northern and Regional markets", { bereavement: { retro: 0, fares: "SFB" }, medical: { retro: 14, fares: "SFB" }, military: { when: "booking", family: true, fares: "ASFB" }, student: { maxAge: 25, when: "booking", fares: "SF" }, senior: { minAge: 65, when: "before", fares: "ASF" }, group: { min: 10, fares: "S" },
    refund: { standard: "credit", businessAfter: 30, lead: 7 }, change: { basic: false }, delay: { credit: 3, money: 5, claim: 30 }, bag: { hours: 24, claim: 21 }, drop: { fares: "FB" }, points: { claim: 90 } }),
  m("Transborder", "flights between Canada and the United States", { bereavement: { retro: 0, fares: "SFB" }, medical: { retro: 7, fares: "SFB" }, military: { when: "before", family: true, fares: "ASFB" }, student: { maxAge: 24, when: "booking", fares: "SF" }, senior: { minAge: 65, when: "booking", fares: "SF" }, group: { min: 10, fares: "SF" },
    refund: { standard: "credit", businessAfter: 14, lead: 7 }, change: { basic: false }, delay: { credit: 3, money: 6, claim: 30 }, bag: { hours: 24, claim: 14 }, drop: { fares: "FB" }, points: { claim: 60 } }),
  m("Atlantic", "flights between Canada and the United Kingdom, Ireland, France, Belgium, the Netherlands, Germany, Switzerland and Austria", { bereavement: { retro: 0, fares: "FB" }, medical: { retro: 0, fares: "FB" }, military: { when: "booking", family: false, fares: "SFB" }, student: { maxAge: 26, when: "booking", fares: "ASF" }, senior: { minAge: 62, when: "before", fares: "SF" }, group: { min: 12, fares: "S" },
    refund: { standard: "none", businessAfter: 30, lead: 14 }, change: { basic: false }, delay: { credit: 3, money: 4, claim: 45 }, bag: { hours: 24, claim: 21 }, drop: { fares: "B" }, points: { claim: 90 } }),
  m("Pacific", "flights between Canada and Japan, South Korea, China, Hong Kong, Taiwan and the Philippines", { bereavement: { retro: 7, fares: "SFB" }, medical: { retro: 21, fares: "ASFB" }, military: { when: "booking", family: false, fares: "FB" }, student: { maxAge: 30, when: "before", fares: "SF" }, senior: { minAge: 60, when: "before", fares: "ASF" }, group: { min: 15, fares: "S" },
    refund: { standard: "credit", businessAfter: 60, lead: 14 }, change: { basic: true }, delay: { credit: 4, money: 6, claim: 60 }, bag: { hours: 48, claim: 30 }, drop: { fares: "B" }, points: { claim: 90 } }),
  m("Caribbean", "flights between Canada and the Caribbean, the Bahamas, Mexico and Central America", { bereavement: { retro: 0, fares: "SFB" }, medical: { retro: 7, fares: "SF" }, military: { when: "booking", family: true, fares: "SF" }, student: { maxAge: 25, when: "booking", fares: "S" }, senior: { minAge: 60, when: "booking", fares: "ASF" }, group: { min: 8, fares: "AS" },
    refund: { standard: "none", businessAfter: 0, lead: 7 }, change: { basic: false }, delay: { credit: 2, money: 4, claim: 21 }, bag: { hours: 12, claim: 14 }, drop: { fares: "FB" }, points: { claim: 30 } }),
  m("Nordic", "flights between Canada and Iceland, Greenland, Norway, Sweden, Denmark and Finland", { bereavement: { retro: 7, fares: "ASFB" }, medical: { retro: 14, fares: "ASFB" }, military: { when: "before", family: true, fares: "SFB" }, student: { maxAge: 26, when: "before", fares: "ASF" }, senior: { minAge: 65, when: "before", fares: "ASFB" }, group: { min: 8, fares: "SF" },
    refund: { standard: "credit", businessAfter: 30, lead: 3 }, change: { basic: true }, delay: { credit: 2, money: 5, claim: 60 }, bag: { hours: 12, claim: 30 }, drop: { fares: "SFB" }, points: { claim: 90 } }),
  m("Mediterranean", "flights between Canada and Portugal, Spain, Italy, Greece, Malta, Cyprus, Turkey, Morocco, Tunisia and Egypt", { bereavement: { retro: 0, fares: "SFB" }, medical: { retro: 0, fares: "SFB" }, military: { when: "booking", family: false, fares: "SF" }, student: { maxAge: 24, when: "booking", fares: "SF" }, senior: { minAge: 62, when: "booking", fares: "SF" }, group: { min: 12, fares: "SF" },
    refund: { standard: "credit", businessAfter: 14, lead: 14 }, change: { basic: false }, delay: { credit: 3, money: 5, claim: 30 }, bag: { hours: 24, claim: 21 }, drop: { fares: "FB" }, points: { claim: 60 } }),
  m("SouthAmerica", "flights between Canada and South America", { bereavement: { retro: 0, fares: "FB" }, medical: { retro: 14, fares: "SFB" }, military: { when: "booking", family: false, fares: "SFB" }, student: { maxAge: 25, when: "booking", fares: "SF" }, senior: { minAge: 65, when: "before", fares: "SF" }, group: { min: 15, fares: "S" },
    refund: { standard: "none", businessAfter: 30, lead: 14 }, change: { basic: false }, delay: { credit: 4, money: 6, claim: 45 }, bag: { hours: 48, claim: 21 }, drop: { fares: "B" }, points: { claim: 60 } }),
  m("MiddleEast", "flights between Canada and the Middle East", { bereavement: { retro: 0, fares: "SFB" }, medical: { retro: 7, fares: "FB" }, military: { when: "before", family: false, fares: "FB" }, student: { maxAge: 24, when: "booking", fares: "S" }, senior: { minAge: 65, when: "booking", fares: "SF" }, group: { min: 10, fares: "S" },
    refund: { standard: "credit", businessAfter: 60, lead: 7 }, change: { basic: false }, delay: { credit: 4, money: 5, claim: 30 }, bag: { hours: 48, claim: 14 }, drop: { fares: "B" }, points: { claim: 30 } }),
  m("Africa", "flights between Canada and Africa south of the Sahara", { bereavement: { retro: 7, fares: "SFB" }, medical: { retro: 21, fares: "SFB" }, military: { when: "booking", family: false, fares: "SFB" }, student: { maxAge: 30, when: "booking", fares: "ASF" }, senior: { minAge: 60, when: "before", fares: "SF" }, group: { min: 12, fares: "S" },
    refund: { standard: "credit", businessAfter: 60, lead: 14 }, change: { basic: false }, delay: { credit: 4, money: 6, claim: 60 }, bag: { hours: 48, claim: 30 }, drop: { fares: "FB" }, points: { claim: 90 } }),
  m("SouthAsia", "flights between Canada and India, Pakistan, Bangladesh, Sri Lanka and Nepal", { bereavement: { retro: 7, fares: "ASFB" }, medical: { retro: 14, fares: "SFB" }, military: { when: "booking", family: false, fares: "FB" }, student: { maxAge: 30, when: "before", fares: "ASF" }, senior: { minAge: 60, when: "before", fares: "ASF" }, group: { min: 10, fares: "AS" },
    refund: { standard: "credit", businessAfter: 30, lead: 7 }, change: { basic: true }, delay: { credit: 3, money: 6, claim: 45 }, bag: { hours: 24, claim: 30 }, drop: { fares: "FB" }, points: { claim: 60 } }),
  m("Oceania", "flights between Canada and Australia, New Zealand and the Pacific islands", { bereavement: { retro: 0, fares: "SFB" }, medical: { retro: 21, fares: "SFB" }, military: { when: "booking", family: true, fares: "ASFB" }, student: { maxAge: 26, when: "booking", fares: "SF" }, senior: { minAge: 62, when: "before", fares: "SF" }, group: { min: 15, fares: "SF" },
    refund: { standard: "credit", businessAfter: 60, lead: 14 }, change: { basic: false }, delay: { credit: 4, money: 6, claim: 60 }, bag: { hours: 48, claim: 30 }, drop: { fares: "B" }, points: { claim: 90 } }),
  m("Northern", "flights to or from an airport in Yukon, the Northwest Territories, Nunavut or Nunavik", { bereavement: { retro: 7, fares: "ASFB" }, medical: { retro: 21, fares: "ASFB" }, military: { when: "before", family: true, fares: "ASFB" }, student: { maxAge: 26, when: "before", fares: "ASF" }, senior: { minAge: 60, when: "before", fares: "ASFB" }, group: { min: 8, fares: "AS" },
    refund: { standard: "credit", businessAfter: 30, lead: 3 }, change: { basic: true }, delay: { credit: 4, money: 6, claim: 60 }, bag: { hours: 48, claim: 30 }, drop: { fares: "SFB" }, points: { claim: 90 } }),
  m("Regional", "flights within Canada of under ninety minutes operated by Skyline Connect, other than Northern flights", { bereavement: { retro: 0, fares: "ASFB" }, medical: { retro: 7, fares: "ASFB" }, military: { when: "booking", family: true, fares: "ASF" }, student: { maxAge: 25, when: "before", fares: "ASF" }, senior: { minAge: 65, when: "before", fares: "ASF" }, group: { min: 8, fares: "AS" },
    refund: { standard: "credit", businessAfter: 0, lead: 3 }, change: { basic: true }, delay: { credit: 2, money: 4, claim: 21 }, bag: { hours: 12, claim: 14 }, drop: { fares: "F" }, points: { claim: 30 } }),
  m("Sun", "seasonal leisure flights sold under the Skyline Sun brand between November and April, whatever their destination", { bereavement: { retro: 0, fares: "SF" }, medical: { retro: 0, fares: "SF" }, military: { when: "booking", family: false, fares: "S" }, student: { maxAge: 24, when: "booking", fares: "S" }, senior: { minAge: 60, when: "booking", fares: "AS" }, group: { min: 8, fares: "AS" },
    refund: { standard: "none", businessAfter: 0, lead: 14 }, change: { basic: false }, delay: { credit: 3, money: 5, claim: 21 }, bag: { hours: 24, claim: 14 }, drop: { fares: "F" }, points: { claim: 30 } }),
  m("Charter", "flights operated for a tour operator or other charterer and sold by the charterer, whatever their destination", { bereavement: { retro: 0, fares: "S" }, medical: { retro: 0, fares: "S" }, military: { when: "booking", family: false, fares: "S" }, student: { maxAge: 24, when: "booking", fares: "S" }, senior: { minAge: 65, when: "booking", fares: "S" }, group: { min: 15, fares: "S" },
    refund: { standard: "none", businessAfter: 0, lead: 14 }, change: { basic: false }, delay: { credit: 4, money: 6, claim: 21 }, bag: { hours: 48, claim: 14 }, drop: { fares: "B" }, points: { claim: 30 } }),
];
// Eight further topics, written as one row of sixteen values each, in the order of the markets above.
const row = (key, field, values) => values.forEach((v, i) => { (MARKETS[i][key] ??= {})[field] = v; });
row("child", "maxAge", [11, 11, 12, 15, 11, 15, 12, 11, 11, 15, 15, 12, 15, 11, 12, 11]);          // a child fare is for ages 2 to maxAge
row("child", "when", ["booking", "booking", "booking", "before", "booking", "before", "booking", "booking", "booking", "before", "before", "booking", "before", "before", "booking", "booking"]);
row("child", "fares", ["ASF", "SF", "SF", "ASF", "AS", "ASFB", "SF", "SF", "S", "SF", "ASF", "SF", "ASFB", "ASF", "AS", "S"]);
row("companion", "when", ["before", "before", "booking", "before", "booking", "before", "booking", "booking", "booking", "before", "before", "before", "before", "before", "booking", "booking"]);
row("companion", "fares", ["ASFB", "SFB", "SFB", "SFB", "SF", "ASFB", "SF", "FB", "FB", "SFB", "ASFB", "SFB", "ASFB", "ASF", "S", "S"]);
row("schedule", "hours", [2, 2, 3, 3, 1, 1, 2, 3, 3, 3, 2, 3, 1, 1, 2, 3]);                       // a departure moved this much makes any booking refundable
row("denied", "claim", [30, 30, 45, 60, 21, 60, 30, 45, 30, 60, 45, 60, 60, 21, 21, 21]);
row("denied", "volunteerMoney", [false, false, true, false, false, true, false, false, false, false, false, true, true, false, false, false]);
row("downgrade", "money", [true, true, true, false, false, true, true, false, true, false, false, true, true, false, false, false]);
row("downgrade", "claim", [30, 30, 60, 60, 14, 60, 30, 30, 30, 60, 30, 60, 60, 14, 14, 14]);
row("damage", "claim", [7, 7, 14, 21, 7, 14, 7, 14, 7, 21, 14, 21, 21, 7, 7, 7]);
row("seat", "claim", [14, 30, 30, 60, 14, 30, 30, 60, 14, 60, 30, 60, 60, 14, 14, 30]);
row("taxes", "claim", [90, 60, 90, 90, 30, 90, 60, 60, 30, 90, 60, 90, 90, 30, 30, 30]);
row("taxes", "fares", ["ASFB", "SFB", "ASFB", "SFB", "SFB", "ASFB", "SFB", "FB", "SFB", "SFB", "ASFB", "SFB", "ASFB", "ASFB", "FB", "B"]);

export const fareSet = (code) => FARES.filter(f => code.includes(f === "Basic" ? "A" : f[0]));
export const market = (name) => MARKETS.find(x => x.name === name);
export const FAMILY = ["Spouse", "Partner", "Child", "Parent", "Sibling", "Grandparent", "Grandchild", "ParentInLaw"], NOT_FAMILY = ["Aunt", "Uncle", "Cousin", "Niece", "Nephew", "Friend"];

// THE ANSWER to a case, worked out from the specification alone (not by the salt). A case says: the market, the
// kind of request, and the facts. Returns whether it is granted and, if not, the first condition it fails.
// `after` is days after travel that the request is made (0: before travel); `atBooking` says it was made when booking.
export function decide(c) {
  const p = market(c.market), fail = (why) => ({ granted: false, why }), ok = (as = null) => ({ granted: true, as });
  const inFares = (code) => fareSet(code).includes(c.fare), timely = (retro) => (c.after === 0 ? true : retro > 0 && c.after <= retro && !c.during);
  const concession = (x, eligible, proofOk) => {
    if (!eligible) return fail("who");
    if (x.when === "booking" ? !(c.after === 0 && c.atBooking) : x.retro !== undefined ? !timely(x.retro) : c.after !== 0) return fail("when");
    if (!inFares(x.fares)) return fail("fare");
    if (!proofOk) return fail("proof");
    if (c.carries) return fail("one concession");
    return ok();
  };
  switch (c.kind) {
    case "bereavement": return concession(p.bereavement, FAMILY.includes(c.relation), ["DeathCertificate", "FuneralNotice"].includes(c.proof));
    case "medical": return concession(p.medical, FAMILY.includes(c.relation), c.proof === "HospitalLetter");
    case "military": return concession(p.military, ["ServingMember", "Veteran"].includes(c.traveller) || (p.military.family && c.traveller === "SpouseOrChildOfMemberOnSameBooking"), c.proof === "MilitaryID");
    case "student": return concession(p.student, c.fullTime && c.age >= 16 && c.age <= p.student.maxAge, c.proof === "StudentCard");
    case "senior": return concession(p.senior, c.age >= p.senior.minAge, c.proof === "GovernmentID");
    case "group": return concession({ ...p.group, when: "booking" }, c.party >= p.group.min && !c.separate, true);
    case "child": return concession(p.child, c.age >= 2 && c.age <= p.child.maxAge, c.proof === "GovernmentID");
    case "companion": return concession(p.companion, c.traveller === "AttendantOfPassengerNeedingAssistance", c.proof === "AssistanceCertificate");
    case "schedule": return c.after !== 0 ? fail("when") : c.shiftHours < p.schedule.hours ? fail("length") : ok("Money");
    case "denied": return !c.onTime ? fail("who") : c.after > p.denied.claim ? fail("when") : ok(c.volunteered && !p.denied.volunteerMoney ? "TravelCredit" : "Money");
    case "downgrade": return c.fare !== "Business" ? fail("fare") : c.after > p.downgrade.claim ? fail("when") : ok(p.downgrade.money ? "Money" : "TravelCredit");
    case "damage": return c.proof !== "BaggageReportNumber" ? fail("proof") : c.after > p.damage.claim ? fail("when") : ok();
    case "seat": return c.voluntary ? fail("cause") : c.after > p.seat.claim ? fail("when") : ok("Money");
    case "taxes": return !c.notTravelled ? fail("who") : !inFares(p.taxes.fares) ? fail("fare") : c.after > p.taxes.claim ? fail("when") : ok("Money");
    case "refund": {
      if (c.cancelled) return ok("Money");
      const before = c.after === 0;
      if (before && c.within24h && c.lead >= p.refund.lead) return ok("Money");
      if (before && c.deathOf && (FAMILY.includes(c.deathOf) || c.deathOf === "Passenger") && ["DeathCertificate", "FuneralNotice"].includes(c.proof)) return ok("Money");
      if (before && (c.fare === "Flex" || c.fare === "Business")) return ok("Money");
      if (before && c.fare === "Standard" && p.refund.standard === "credit") return ok("TravelCredit");
      if (!before && c.fare === "Business" && c.notTravelled && p.refund.businessAfter > 0 && c.after <= p.refund.businessAfter) return ok("TravelCredit");
      return fail(before ? "fare" : "when");
    }
    case "change": return c.after !== 0 ? fail("when") : c.fare === "Flex" || c.fare === "Business" ? ok("NoFee") : c.fare === "Standard" || p.change.basic ? ok("ChangeFee") : fail("fare");
    case "delay": return c.cause !== "WithinSkylineControl" ? fail("cause") : c.hoursLate < p.delay.credit ? fail("length") : c.after > p.delay.claim ? fail("when") : ok("TravelCredit");
    case "bag": return c.bagHours < p.bag.hours ? fail("length") : c.after > p.bag.claim ? fail("when") : c.proof !== "BaggageReportNumber" ? fail("proof") : ok();
    case "drop": return !fareSet(p.drop.fares).includes(c.fare) ? fail("fare") : !c.within24h ? fail("when") : !c.fell ? fail("price") : ok("TravelCredit");
    case "points": return c.after > p.points.claim ? fail("when") : !["BoardingPass", "TicketNumber"].includes(c.proof) ? fail("proof") : ok();
  }
  throw new Error("no such kind of request: " + c.kind);
}
