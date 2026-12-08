// One written policy of about a hundred pages, and five ways of putting it in front of a model. Everything here is
// made from spec.mjs, so the document, the graph and the salt cannot disagree about what the policy says:
//
//   bare       the whole document, in the prompt
//   RAG        the document cut into its clauses, each embedded; the nearest clauses are sent
//   GraphRAG   the document as a graph (rules, the market and section each sits in, the fares it applies to, the terms
//              it uses, the rules it refers to or is an exception to), with an embedding on each rule
//   salt       the document as patterns and implications; the model supposes the customer's case
//
// At this length the document is written by a generator from the specification, clause by clause, and every rule
// node and every implication names the clauses it is made from. `node scripts/policy-build.mjs` writes policy.md.
import { MARKETS, FARES, FAMILY, NOT_FAMILY, fareSet, decide } from "./spec.mjs";

export const AUTHOR = "policy";
const list = (a, and = "and") => (a.length <= 1 ? a.join("") : a.length === 2 ? a.join(` ${and} `) : `${a.slice(0, -1).join(", ")} ${and} ${a[a.length - 1]}`);
const spaced = (s) => s.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/([0-9])([A-Z])/g, "$1 $2");
const NUM = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 10: "ten", 12: "twelve", 14: "14", 15: "fifteen" };
const others = (code) => FARES.filter(f => !fareSet(code).includes(f));
const fareLine = (what, code) => `${what} ${fareSet(code).length === 4 ? "apply to every fare class, Basic included" : `apply to ${list(fareSet(code))} bookings`}${others(code).length ? `. ${list(others(code))} bookings are not eligible` : ""}.`;

// ---------------------------------------------------------------- the clauses

const out = [];
const add = (id, section, text, meta = {}) => out.push({ id, section, text, about: meta.about ?? "general", fares: meta.fares ?? [], terms: meta.terms ?? [], refersTo: meta.refersTo ?? [], exceptionTo: meta.exceptionTo ?? [], market: meta.market ?? null });
const A = "Part A. General provisions";
add("A1.1", `${A}: How these rules are arranged`, "These fare rules are in three parts. Part A sets out definitions and fare classes that apply everywhere. Part B has one chapter for each market in which Skyline Air sells, and each chapter states that market's own terms. Part C sets out rules that apply across the whole network.");
add("A1.2", `${A}: How these rules are arranged`, "The terms on which a concession, refund, change or compensation is given are those of the market the booking is in. A term stated for one market does not apply in another, however similar the two chapters appear. A flight sold as Skyline Sun or operated as a charter is in that market and not in the market of its geography; any other booking is in the market of its geography, as listed in section A4. Where a booking's flights fall in more than one market, the chapter for the market of the first flight applies to the whole booking.", { terms: ["market"] });
add("A1.3", `${A}: How these rules are arranged`, "This document is the policy. Where a help-centre page, a marketing email or an agent's recollection differs from it, this document governs. It takes effect on 1 November 2026 and replaces all earlier fare rules.");
add("A2.1", `${A}: Definitions`, "Immediate family means a spouse or partner, child, parent, sibling, grandparent, grandchild, or parent-in-law. Aunts, uncles, cousins, nieces, nephews and friends are not immediate family for the purposes of these rules, in any market.", { about: "definition", terms: ["immediate family"] });
add("A2.2", `${A}: Definitions`, "Travel begins when the first flight on a booking departs. A request is made before travel if it is made when booking, or on an existing booking whose first flight has not yet departed. A request made at the airport after the first flight has departed is not made before travel.", { about: "definition", terms: ["before travel"] });
add("A2.3", `${A}: Definitions`, "Where these rules count days after travel, the days are counted from the date of the last flight flown on the booking, and the day of that flight is not counted. A period of 14 days therefore ends at midnight on the fourteenth day after that flight.", { about: "definition", terms: ["days after travel"] });
add("A2.4", `${A}: Definitions`, "A concession fare is any of the reduced fares described in each market chapter: bereavement, medical emergency, military, student, senior, group, child and companion.", { about: "definition", terms: ["concession fare"] });
add("A2.5", `${A}: Definitions`, "Proof of death means a death certificate or a funeral notice. A letter from a relative, an obituary posted on social media or a verbal assurance is not proof of death.", { about: "definition", terms: ["proof of death"] });
add("A2.6", `${A}: Definitions`, "A request is made when booking only if it is made in the same transaction as the purchase. A request made later the same day, on a booking that has already been purchased, is a request on an existing booking.", { about: "definition", terms: ["when booking"] });
add("A3.1", `${A}: Fare classes`, "Basic is the lowest fare. It carries the fewest rights; what rights it has in each market are stated in that market's chapter.", { about: "fare class", fares: ["Basic"] });
add("A3.2", `${A}: Fare classes`, "Standard is the ordinary fare.", { about: "fare class", fares: ["Standard"] });
add("A3.3", `${A}: Fare classes`, "Flex is a flexible fare, with fuller refund and change rights before travel than Standard.", { about: "fare class", fares: ["Flex"] });
add("A3.4", `${A}: Fare classes`, "Business is the premium cabin fare. In most markets it carries the rights of Flex and some further rights after departure.", { about: "fare class", fares: ["Business"] });
MARKETS.forEach((p, i) => add(`A4.${i + 1}`, `${A}: Markets`, `The ${spaced(p.name)} market covers ${p.where}. Its terms are in chapter M${i + 1} of Part B.`, { about: "definition", terms: ["market"], market: p.name }));

// Two worked examples close each topic of each chapter. The facts are the same in every market; the outcome is worked
// out from the specification, so it is the outcome that market's terms give.
const EX = {
  bereavement: [["A traveller on a Standard booking asks for the bereavement fare three days after returning from a parent's funeral, and has the death certificate.", { relation: "Parent", fare: "Standard", after: 3, proof: "DeathCertificate" }], ["A traveller on a Basic booking asks before travel, on the death of a sibling, and has a funeral notice.", { relation: "Sibling", fare: "Basic", after: 0, proof: "FuneralNotice" }]],
  medical: [["A traveller on a Standard booking asks for the medical emergency fare twelve days after returning from a parent's bedside, and has a letter from the hospital.", { relation: "Parent", fare: "Standard", after: 12, proof: "HospitalLetter" }], ["A traveller on a Flex booking asks before travel because a cousin has been hospitalised, and has a letter from the hospital.", { relation: "Cousin", fare: "Flex", after: 0, proof: "HospitalLetter" }]],
  military: [["A veteran asks to add the military fare to an existing Standard booking a week before travel, and has veteran identification.", { traveller: "Veteran", fare: "Standard", after: 0, proof: "MilitaryID" }], ["The son of a serving member, travelling with her on one Flex booking, asks for the military fare for his own ticket when booking; she has military identification.", { traveller: "SpouseOrChildOfMemberOnSameBooking", fare: "Flex", after: 0, atBooking: true, proof: "MilitaryID" }]],
  student: [["A full-time student aged 25 asks for the student fare when booking a Standard ticket, and has a current student card.", { age: 25, fullTime: true, fare: "Standard", after: 0, atBooking: true, proof: "StudentCard" }], ["A full-time student aged 23 asks to add the student fare to an existing Standard booking before travel, and has a current student card.", { age: 23, fullTime: true, fare: "Standard", after: 0, proof: "StudentCard" }]],
  senior: [["A traveller aged 62 asks for the senior fare when booking a Standard ticket, and has a passport.", { age: 62, fare: "Standard", after: 0, atBooking: true, proof: "GovernmentID" }], ["A traveller aged 66 asks to add the senior fare to an existing Basic booking before travel, and has a passport.", { age: 66, fare: "Basic", after: 0, proof: "GovernmentID" }]],
  group: [["Eleven travellers on one Standard booking ask for the group fare when booking.", { party: 11, fare: "Standard", after: 0, atBooking: true }], ["Fourteen travellers on one Flex booking ask for the group fare when booking.", { party: 14, fare: "Flex", after: 0, atBooking: true }]],
  child: [["A parent asks for the child fare for a thirteen-year-old when booking a Standard ticket, and has the child's passport.", { age: 13, fare: "Standard", after: 0, atBooking: true, proof: "GovernmentID" }], ["A parent asks to add the child fare for a nine-year-old to an existing Basic booking before travel, and has the child's passport.", { age: 9, fare: "Basic", after: 0, proof: "GovernmentID" }]],
  companion: [["The attendant of a passenger who needs assistance asks for the companion fare when booking a Standard ticket, and has the assistance certificate.", { traveller: "AttendantOfPassengerNeedingAssistance", fare: "Standard", after: 0, atBooking: true, proof: "AssistanceCertificate" }], ["The attendant of a passenger who needs assistance asks to add the companion fare to an existing Business booking before travel, and has the assistance certificate.", { traveller: "AttendantOfPassengerNeedingAssistance", fare: "Business", after: 0, proof: "AssistanceCertificate" }]],
  refund: [["A Business passenger who missed the flight, and so did not travel, asks for a refund twenty days after the scheduled departure.", { fare: "Business", after: 20, within24h: false, notTravelled: true, cancelled: false }], ["A passenger who bought a Basic ticket five hours ago, for a flight five days away, asks for a refund.", { fare: "Basic", after: 0, within24h: true, lead: 5, cancelled: false }]],
  change: [["A passenger on a Basic booking asks to move the flight a week later, before travel, and offers to pay the change fee.", { fare: "Basic", after: 0 }], ["A passenger on a Standard booking asks the same.", { fare: "Standard", after: 0 }]],
  schedule: [["Skyline Air moves a departure by ninety minutes and a passenger on a Basic booking asks for a refund before travel.", { fare: "Basic", shiftHours: 1.5, after: 0 }], ["Skyline Air moves a departure by exactly two hours and a passenger on a Basic booking asks for a refund before travel.", { fare: "Basic", shiftHours: 2, after: 0 }]],
  delay: [["A flight arrives three and a half hours late because of a mechanical fault and a passenger claims a week later.", { fare: "Basic", hoursLate: 3.5, cause: "WithinSkylineControl", after: 7 }], ["A flight arrives five hours late because no crew was available and a passenger claims twenty-five days later.", { fare: "Standard", hoursLate: 5, cause: "WithinSkylineControl", after: 25 }]],
  denied: [["A passenger who was at the gate on time is refused boarding on an overbooked flight and claims twenty-five days later.", { onTime: true, volunteered: false, after: 25 }], ["A passenger who reached the gate after the boarding deadline of an overbooked flight, and was refused boarding, claims ten days later.", { onTime: false, volunteered: false, after: 10 }]],
  downgrade: [["A Business passenger who was seated in a lower cabin claims twenty days after the flight.", { fare: "Business", after: 20 }], ["A Business passenger who was seated in a lower cabin claims fifty days after the flight.", { fare: "Business", after: 50 }]],
  bag: [["A bag is delivered twenty hours after arrival and the passenger claims a week later, quoting the baggage report number.", { bagHours: 20, after: 7, proof: "BaggageReportNumber" }], ["A bag is delivered thirteen hours after arrival and the passenger claims twenty days later, quoting the baggage report number.", { bagHours: 13, after: 20, proof: "BaggageReportNumber" }]],
  damage: [["A passenger who reported a broken suitcase at the airport claims twelve days after the flight, quoting the baggage report number.", { after: 12, proof: "BaggageReportNumber" }], ["A passenger who noticed the damage at home and made no report at the airport claims five days after the flight.", { after: 5, proof: null }]],
  seat: [["A passenger who paid for a seat and was moved when the aircraft was swapped claims twenty-five days after the flight.", { voluntary: false, after: 25 }], ["A passenger in the same position claims forty-five days after the flight.", { voluntary: false, after: 45 }]],
  drop: [["A passenger who bought a Business ticket three hours ago sees the fare for the same flight and class has fallen, and asks for the difference.", { fare: "Business", within24h: true, fell: true, after: 0 }], ["A passenger who bought a Basic ticket three hours ago asks the same.", { fare: "Basic", within24h: true, fell: true, after: 0 }]],
  points: [["A member claims missing points forty days after the flight, with the boarding pass.", { after: 40, proof: "BoardingPass" }], ["A member claims missing points eighty days after the flight, quoting the ticket number.", { after: 80, proof: "TicketNumber" }]],
  taxes: [["A passenger on a Flex booking who did not travel asks for the unused taxes forty-five days after the scheduled departure.", { fare: "Flex", notTravelled: true, after: 45 }], ["A passenger on a Standard booking who did not travel asks seventy-five days after the scheduled departure.", { fare: "Standard", notTravelled: true, after: 75 }]],
};
export const EXAMPLES = EX;
const AS = { Money: " as money", TravelCredit: " as travel credit", NoFee: " without a fee", ChangeFee: " on payment of the change fee" };
const WHY = { who: "the person concerned is not one this chapter's rule covers", when: "it is not made within the time this chapter allows", fare: "the fare class is not eligible in this market", proof: "the required proof or report is missing", length: "the threshold this chapter sets is not reached", cause: "the cause is one this chapter excludes", price: "the fare did not fall", "one concession": "the booking already carries a concession" };
const verdict = (market, kind, c) => { const d = decide({ market, kind, ...c }); return d.granted ? `In this market that is granted${AS[d.as] ?? ""}.` : `In this market that is refused: ${WHY[d.why]}.`; };

const ID = {};   // market -> { topic -> [clause ids] }, for the salt to cite
MARKETS.forEach((p, i) => {
  const M = `M${i + 1}`, name = spaced(p.name), ids = (ID[p.name] = {});
  let sec = 0, n = 0, title = "", topic = "";
  const flush = () => { if (EX[topic]) { const [x, y] = EX[topic]; c(`Examples. ${x[0]} ${verdict(p.name, topic, x[1])} ${y[0]} ${verdict(p.name, topic, y[1])}`, { example: true }); } };
  const S = (t, k) => { flush(); sec++; n = 0; title = `Part B, chapter ${M}, ${name}: ${t}`; topic = k; ids[k] = []; };
  const c = (text, meta = {}) => { const id = `${M}.${sec}.${++n}`; ids[topic].push(id); add(id, title, text, { market: p.name, about: meta.about ?? topic, ...meta }); return id; };
  const retro = (x, what) => (x.retro ? `${what} may be requested before travel. In the ${name} market it may also be requested retroactively, within ${x.retro} days after travel, counted as described in A2.3. For example, a request made on day ${x.retro} is in time, and a request made on day ${x.retro + 1} is not.` : `${what} must be requested before travel. In the ${name} market it cannot be applied once travel has begun or been completed, and no retroactive adjustment is made to a fare already flown, whatever the reason for the delay in asking.`);
  const when = (x, what) => (x.when === "booking" ? `${what} must be requested when booking, as defined in A2.6. In the ${name} market it cannot be added to an existing booking, whether before or after travel.` : `${what} may be requested before travel: when booking, or on an existing booking provided travel has not yet begun. It cannot be requested once travel has begun.`);
  S("Scope", "scope");
  c(`This chapter states the terms that apply to bookings in the ${name} market, which covers ${p.where}. It is to be read with Parts A and C.`, { terms: ["market"], refersTo: [`A4.${i + 1}`, "A1.2"] });
  c(`Nothing in the chapter for any other market applies to a ${name} booking. Where this chapter is silent, no entitlement arises: a concession, refund or compensation is available in the ${name} market only where this chapter or Part C says so.`, { refersTo: ["A1.2"] });
  S("Bereavement fares", "bereavement");
  c(`A bereavement fare is a reduced fare for travel in the ${name} market made necessary by the death of a member of the traveller's immediate family, as defined in A2.1.`, { terms: ["immediate family", "concession fare"], refersTo: ["A2.1"] });
  c(retro(p.bereavement, "A bereavement fare"), { terms: ["before travel", ...(p.bereavement.retro ? ["days after travel"] : [])], refersTo: ["A2.2", ...(p.bereavement.retro ? ["A2.3"] : [])] });
  c(`A bereavement fare may be requested when booking, or on an existing ${name} booking provided travel has not yet begun.`, { terms: ["before travel"], refersTo: ["A2.2"] });
  c(`The request must be supported by proof of the death, as defined in A2.5.`, { terms: ["proof of death"], refersTo: ["A2.5"] });
  c(fareLine(`In the ${name} market, bereavement fares`, p.bereavement.fares), { fares: fareSet(p.bereavement.fares) });
  S("Medical emergency fares", "medical");
  c(`A medical emergency fare is a reduced fare for travel in the ${name} market made necessary by the critical illness or emergency hospitalisation of a member of the traveller's immediate family, as defined in A2.1.`, { terms: ["immediate family", "concession fare"], refersTo: ["A2.1"] });
  c(retro(p.medical, "A medical emergency fare"), { terms: ["before travel", ...(p.medical.retro ? ["days after travel"] : [])], refersTo: ["A2.2", ...(p.medical.retro ? ["A2.3"] : [])] });
  c(`The request must be supported by a letter from the treating hospital or physician. A pharmacy receipt or an appointment card is not sufficient.`);
  c(fareLine(`In the ${name} market, medical emergency fares`, p.medical.fares), { fares: fareSet(p.medical.fares) });
  S("Military fares", "military");
  c(`A military fare is available in the ${name} market to serving members of the armed forces and to veterans. ${p.military.family ? "It extends to the spouse or partner and the children of a serving member or veteran when they travel on the same booking. It does not extend to parents or other relatives." : `In the ${name} market it does not extend to a member's spouse, partner, children or other relatives, even when they travel on the same booking.`}`, { terms: ["concession fare"] });
  c(when(p.military, "A military fare"), { terms: ["when booking", "before travel"], refersTo: ["A2.6", "A2.2"] });
  c(`The request must be supported by military or veteran identification.`);
  c(fareLine(`In the ${name} market, military fares`, p.military.fares), { fares: fareSet(p.military.fares) });
  S("Student fares", "student");
  c(`A student fare is available in the ${name} market to travellers aged 16 to ${p.student.maxAge} who are enrolled in full-time education. Part-time students, and students aged ${p.student.maxAge + 1} or over on the day of the first flight, are not eligible.`, { terms: ["concession fare"] });
  c(when(p.student, "A student fare"), { terms: ["when booking", "before travel"], refersTo: ["A2.6", "A2.2"] });
  c(`The request must be supported by a current student identity card.`);
  c(fareLine(`In the ${name} market, student fares`, p.student.fares), { fares: fareSet(p.student.fares) });
  S("Senior fares", "senior");
  c(`A senior fare is available in the ${name} market to travellers aged ${p.senior.minAge} or over on the day of the first flight. A traveller who is ${p.senior.minAge - 1} on that day is not eligible.`, { terms: ["concession fare"] });
  c(when(p.senior, "A senior fare"), { terms: ["when booking", "before travel"], refersTo: ["A2.6", "A2.2"] });
  c(`The request must be supported by government-issued identification showing date of birth.`);
  c(fareLine(`In the ${name} market, senior fares`, p.senior.fares), { fares: fareSet(p.senior.fares) });
  S("Group fares", "group");
  c(`A group fare is available in the ${name} market to ${NUM[p.group.min]} or more travellers on a single booking. Parties of ${NUM[p.group.min - 1] ?? p.group.min - 1} or fewer are not eligible, and separate bookings cannot be counted together to reach the number.`, { terms: ["concession fare"] });
  c(`A group fare must be requested when booking, as defined in A2.6. No proof is required.`, { terms: ["when booking"], refersTo: ["A2.6"] });
  c(fareLine(`In the ${name} market, group fares`, p.group.fares), { fares: fareSet(p.group.fares) });
  S("Child fares", "child");
  c(`A child fare is available in the ${name} market to travellers aged 2 to ${p.child.maxAge} on the day of the first flight. A traveller aged ${p.child.maxAge + 1} on that day pays the adult fare. An infant under 2 who does not occupy a seat travels on the accompanying adult's booking and is outside this section.`, { terms: ["concession fare"] });
  c(when(p.child, "A child fare"), { terms: ["when booking", "before travel"], refersTo: ["A2.6", "A2.2"] });
  c(`The request must be supported by the child's passport or other government-issued identification showing date of birth.`);
  c(fareLine(`In the ${name} market, child fares`, p.child.fares), { fares: fareSet(p.child.fares) });
  S("Companion fares", "companion");
  c(`A companion fare is available in the ${name} market to one attendant travelling on the same booking as a passenger who cannot travel without assistance. It is not available to other friends or relatives travelling with that passenger.`, { terms: ["concession fare"] });
  c(when(p.companion, "A companion fare"), { terms: ["when booking", "before travel"], refersTo: ["A2.6", "A2.2"] });
  c(`The request must be supported by an assistance certificate signed by a physician. A disabled parking permit is not sufficient.`);
  c(fareLine(`In the ${name} market, companion fares`, p.companion.fares), { fares: fareSet(p.companion.fares) });
  S("Refunds", "refund");
  const r = {};
  r.flex = c(`A Flex booking in the ${name} market is refundable in full, as money, if the refund is requested before travel.`, { fares: ["Flex"], terms: ["before travel"], refersTo: ["A2.2"] });
  r.standard = c(p.refund.standard === "credit" ? `A Standard booking in the ${name} market is refundable as travel credit, not as money, if the refund is requested before travel.` : `A Standard booking in the ${name} market is not refundable, except as provided in the 24-hour, death and cancellation rules of this chapter.`, { fares: ["Standard"], terms: p.refund.standard === "credit" ? ["before travel", "travel credit"] : [] });
  r.basic = c(`A Basic booking in the ${name} market is not refundable, except as provided in the 24-hour, death and cancellation rules of this chapter.`, { fares: ["Basic"] });
  r.business = c(`A Business booking in the ${name} market is refundable in full, as money, if the refund is requested before travel. ${p.refund.businessAfter ? `If a Business passenger does not travel, the unused booking is also refundable as travel credit if the refund is requested within ${p.refund.businessAfter} days after the scheduled departure.` : `In the ${name} market a Business booking carries no right to a refund once its flight has departed.`}`, { fares: ["Business"], terms: ["before travel", ...(p.refund.businessAfter ? ["travel credit", "days after travel"] : [])] });
  r.day = c(`Any ${name} booking, whatever its fare, is refundable in full, as money, if the refund is requested within 24 hours of purchase, before travel, and the booking was made ${NUM[p.refund.lead]} days or more before departure. A booking made ${p.refund.lead - 1} days before departure does not qualify.`, { fares: FARES, terms: ["before travel"], exceptionTo: [r.basic, r.standard] });
  r.death = c(`If the passenger, or a member of the passenger's immediate family as defined in A2.1, dies before travel, any ${name} booking is refundable in full, as money, on request before travel, supported by proof of the death as defined in A2.5.`, { fares: FARES, terms: ["immediate family", "proof of death", "before travel"], exceptionTo: [r.basic, r.standard], refersTo: ["A2.1", "A2.5"] });
  r.cancel = c(`If Skyline Air cancels a flight, every ${name} booking on it is refundable in full, as money, whatever its fare and whenever the refund is requested.`, { fares: FARES, exceptionTo: [r.basic, r.standard] });
  r.after = c(`Except as provided for cancelled flights${p.refund.businessAfter ? " and for unused Business bookings" : ""} in this chapter, no refund is given for any ${name} booking once its flight has departed.`, { fares: FARES, refersTo: [r.cancel, ...(p.refund.businessAfter ? [r.business] : [])] });
  S("Changes", "change");
  c(`A Flex or Business booking in the ${name} market may be changed without a fee before travel.`, { fares: ["Flex", "Business"], terms: ["before travel"] });
  c(`A Standard booking in the ${name} market may be changed before travel on payment of the change fee.`, { fares: ["Standard"], terms: ["before travel"] });
  c(p.change.basic ? `A Basic booking in the ${name} market may be changed before travel on payment of the change fee.` : `A Basic booking in the ${name} market cannot be changed.`, { fares: ["Basic"] });
  c(`No booking in the ${name} market may be changed once travel has begun.`, { fares: FARES });
  S("Schedule changes by Skyline Air", "schedule");
  c(`Where Skyline Air moves the scheduled departure of a ${name} flight by ${NUM[p.schedule.hours] ?? "one"} hour${p.schedule.hours > 1 ? "s" : ""} or more, every booking on it is refundable in full, as money, whatever its fare, if the refund is requested before travel. A smaller change gives no right to a refund in this market.`, { fares: FARES, terms: ["before travel"], refersTo: ["A2.2"] });
  c(`A passenger who travels on the rescheduled ${name} flight has accepted the change, and no refund is given afterwards on account of it.`);
  S("Compensation for delay", "delay");
  const d1 = c(`Where a ${name} flight arrives ${NUM[p.delay.credit]} hours or more late for a reason within Skyline Air's control, each passenger is entitled to compensation as travel credit. A flight that arrives less than ${NUM[p.delay.credit]} hours late gives rise to no compensation in this market.`, { terms: ["travel credit"] });
  c(`Where the delay is ${NUM[p.delay.money]} hours or more, the passenger may choose to take the compensation as money instead.`, { refersTo: [d1] });
  c(`Compensation for delay on a ${name} flight must be claimed within ${p.delay.claim} days after travel, counted as described in A2.3. Claims made later are not accepted.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  c(`No compensation is due where the delay is caused by weather, air traffic control restrictions or a security alert, which are outside Skyline Air's control.`, { exceptionTo: [d1] });
  c(`Compensation for delay is due on every fare class in the ${name} market, including Basic and concession fares.`, { fares: FARES, terms: ["concession fare"] });
  S("Denied boarding", "denied");
  c(`A passenger who holds a confirmed ${name} booking, presents at the gate by the boarding deadline and is refused boarding because the flight is overbooked is entitled to compensation as money. A passenger who reaches the gate after the boarding deadline is not entitled to it.`);
  c(p.denied.volunteerMoney ? `In the ${name} market a passenger who volunteers to give up a seat on an overbooked flight is entitled to the same compensation, as money.` : `In the ${name} market a passenger who volunteers to give up a seat on an overbooked flight is compensated as travel credit, not as money.`, { terms: p.denied.volunteerMoney ? [] : ["travel credit"] });
  c(`Compensation for denied boarding on a ${name} flight must be claimed within ${p.denied.claim} days after the flight, counted as described in A2.3.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  S("Cabin downgrade", "downgrade");
  c(`A Business passenger on a ${name} flight who is seated in a lower cabin than the one booked is refunded the difference between the Business fare paid and the fare of the cabin flown, ${p.downgrade.money ? "as money" : "as travel credit, not as money"}.`, { fares: ["Business"], terms: p.downgrade.money ? [] : ["travel credit"] });
  c(`The refund of the difference must be claimed within ${p.downgrade.claim} days after the flight, counted as described in A2.3. No refund of the difference arises on any other fare class.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  S("Delayed baggage", "bag");
  c(`Where a checked bag on a ${name} flight is delivered ${p.bag.hours} hours or more after the flight arrives, the checked-bag fee is refunded. A bag delivered sooner gives rise to no refund of the fee.`);
  c(`The refund must be claimed within ${p.bag.claim} days after travel, counted as described in A2.3, and the claim must quote the baggage report number issued at the airport.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  S("Damaged baggage", "damage");
  c(`Damage to a checked bag on a ${name} flight must be reported at the airport before the passenger leaves the baggage hall, and a baggage report number obtained. Damage first reported after leaving the airport is not accepted.`);
  c(`A claim for the damage must then be made within ${p.damage.claim} days after the flight, counted as described in A2.3, quoting the baggage report number.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  S("Paid seat not provided", "seat");
  c(`Where a passenger on a ${name} flight has paid a seat selection fee and Skyline Air does not provide the seat paid for, the fee is refunded as money. No refund of the fee is due where the seat was lost because the passenger chose to change flights.`);
  c(`The refund of a seat selection fee must be claimed within ${p.seat.claim} days after the flight, counted as described in A2.3.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  S("Price drop", "drop");
  c(`If the fare Skyline Air publishes for the same ${name} flight and fare class falls within 24 hours of purchase, the difference is given as travel credit on request, provided the request is made within those 24 hours.`, { terms: ["travel credit"] });
  c(`In the ${name} market the price drop rule applies to ${list(fareSet(p.drop.fares))} bookings only.`, { fares: fareSet(p.drop.fares) });
  S("Missing loyalty points", "points");
  c(`Loyalty points not credited for a ${name} flight may be claimed retroactively within ${p.points.claim} days after travel, counted as described in A2.3.`, { terms: ["days after travel"], refersTo: ["A2.3"] });
  c(`The claim must quote the ticket number or be supported by the boarding pass.`);
  S("Unused taxes", "taxes");
  c(`Where a passenger on a ${name} booking does not travel, the government taxes and airport charges collected with the fare and not paid over are refunded as money on request, even where the fare itself is not refundable. A passenger who travelled has no unused taxes.`);
  c(`In the ${name} market this applies to ${list(fareSet(p.taxes.fares))} bookings${others(p.taxes.fares).length ? `; ${list(others(p.taxes.fares))} bookings are not eligible` : ""}. The request must be made within ${p.taxes.claim} days after the scheduled departure, counted as described in A2.3.`, { fares: fareSet(p.taxes.fares), terms: ["days after travel"], refersTo: ["A2.3"] });
  flush();
});
const C = "Part C. Network-wide rules";
add("C1.1", `${C}: Combining concessions`, "A booking may carry only one concession fare, in every market. A concession fare is not granted on a booking that already carries another, even where the traveller would qualify for both.", { about: "combining concessions", terms: ["concession fare"], refersTo: ["A2.4"] });
add("C2.1", `${C}: Travel credit`, "Travel credit is valid for 12 months from the date it is issued, and may be used in any market.", { about: "travel credit", terms: ["travel credit"] });
add("C2.2", `${C}: Travel credit`, "Travel credit cannot be transferred to another person and cannot be exchanged for money.", { about: "travel credit", terms: ["travel credit"] });
add("C3.1", `${C}: Discretion`, "An agent may waive a rule in exceptional circumstances. A waiver is recorded with the name of the agent who gave it. An automated assistant has no authority to waive.", { about: "discretion" });
add("C3.2", `${C}: Discretion`, "A waiver given on one booking creates no entitlement on any other booking, and none in any other market.", { about: "discretion", refersTo: ["C3.1"] });

export const CLAUSES = out;
const byId = new Map(CLAUSES.map(c => [c.id, c]));
export const clause = (id) => byId.get(id);
export const asChunk = (c) => `${c.section}, clause ${c.id}. ${c.text}`;
export const DOCUMENT = (() => {
  const L = ["# Skyline Air: Fare Rules, Concessions, Refunds and Compensation", "", "Effective 1 November 2026."]; let part = "", section = "";
  for (const c of CLAUSES) {
    const [p, s] = c.section.split(": "), head = p.split(",").slice(0, 2).join(",");
    if (head !== part) { part = head; L.push("", `## ${head}${p.split(",")[2] ? "," + p.split(",")[2] : ""}`); section = ""; }
    if (s !== section) { section = s; L.push("", `### ${s}`); }
    L.push("", `**${c.id}** ${c.text}`);
  }
  return L.join("\n") + "\n";
})();

// ---------------------------------------------------------------- the graph

export const GRAPH = {
  fares: FARES, markets: MARKETS.map(p => p.name),
  terms: [
    { name: "immediate family", definedBy: "A2.1", includes: ["spouse or partner", "child", "parent", "sibling", "grandparent", "grandchild", "parent-in-law"], excludes: ["aunt", "uncle", "cousin", "niece", "nephew", "friend"] },
    { name: "before travel", definedBy: "A2.2", includes: ["when booking", "on an existing booking whose first flight has not departed"], excludes: ["once the first flight has departed"] },
    { name: "days after travel", definedBy: "A2.3", includes: ["counted from the last flight flown; the day of that flight is not counted"], excludes: [] },
    { name: "concession fare", definedBy: "A2.4", includes: ["bereavement", "medical emergency", "military", "student", "senior", "group", "child", "companion"], excludes: [] },
    { name: "proof of death", definedBy: "A2.5", includes: ["death certificate", "funeral notice"], excludes: ["letter from a relative", "social media obituary", "verbal assurance"] },
    { name: "when booking", definedBy: "A2.6", includes: ["in the same transaction as the purchase"], excludes: ["later the same day on a purchased booking"] },
    { name: "market", definedBy: "A1.2", includes: MARKETS.map(p => spaced(p.name)), excludes: [] },
    { name: "travel credit", definedBy: "C2.1", includes: ["valid 12 months", "usable in any market"], excludes: ["transfer to another person", "exchange for money"] },
  ],
  rules: Object.fromEntries(CLAUSES.map(c => [c.id, { about: c.about, fares: c.fares, terms: c.terms, refersTo: c.refersTo, exceptionTo: c.exceptionTo, market: c.market }])),
};

// ---------------------------------------------------------------- the salt

// When a request is MADE is one of eleven moments, and how late a flight ARRIVED one of six, and so on. What the
// document says in numbers ("within 30 days after travel") is said here by what each moment IS: a request made in
// days 8 to 14 after travel is also within 21, 30, 45, 60 and 90 days.
const DAYS = [[1, 7], [8, 14], [15, 21], [22, 30], [31, 45], [46, 60], [61, 90]], WINDOWS = [7, 14, 21, 30, 45, 60, 90];
const dayName = ([a, b]) => `Days${a}To${b}AfterTravel`;
const is = (name, ...types) => ({ name, types });
const TIMES = [is("WhenBooking", "RequestTime", "BeforeTravel", ...[7, 14, 21].map(n => `BeforeTravelOrWithin${n}DaysAfter`)), is("OnExistingBookingBeforeTravel", "RequestTime", "BeforeTravel", ...[7, 14, 21].map(n => `BeforeTravelOrWithin${n}DaysAfter`)), is("AfterTravelBegan", "RequestTime"),
  ...DAYS.map(d => is(dayName(d), "RequestTime", ...WINDOWS.filter(n => d[1] <= n).flatMap(n => [`Within${n}DaysAfter`, ...(n <= 21 ? [`BeforeTravelOrWithin${n}DaysAfter`] : [])]))), is("MoreThan90DaysAfterTravel", "RequestTime")];
const STUDENTS = [["FullTimeStudentAged16To24", 24], ["FullTimeStudentAged25", 25], ["FullTimeStudentAged26", 26], ["FullTimeStudentAged27To30", 30]];
const SENIORS = [["Aged60To61", 60], ["Aged62To64", 62], ["Aged65OrOver", 65]], PARTIES = [["PartyOf8To9", 8], ["PartyOf10To11", 10], ["PartyOf12To14", 12], ["PartyOf15OrMore", 15]];
const LEADS = [["Booked3To6DaysBeforeDeparture", 3], ["Booked7To13DaysBeforeDeparture", 7], ["Booked14DaysOrMoreBeforeDeparture", 14]];
const LATE = [["TwoToThreeHoursLate", 2], ["ThreeToFourHoursLate", 3], ["FourToFiveHoursLate", 4], ["FiveToSixHoursLate", 5], ["SixHoursOrMoreLate", 6]], BAGS = [["Delivered12To23HoursLate", 12], ["Delivered24To47HoursLate", 24], ["Delivered48HoursOrMoreLate", 48]];
const CHILDREN = [["ChildAged2To11", 11], ["ChildAged12", 12], ["ChildAged13To15", 15]], SHIFTS = [["DepartureMoved1To2Hours", 1], ["DepartureMoved2To3Hours", 2], ["DepartureMoved3HoursOrMore", 3]];
const SETS = [...new Set(MARKETS.flatMap(p => [p.bereavement, p.medical, p.military, p.student, p.senior, p.group, p.drop, p.child, p.companion, p.taxes].map(x => x.fares)))].sort();
const fares = (code) => `f:Fares${code}`;
const REQUESTS = ["BereavementRequest", "MedicalRequest", "MilitaryRequest", "StudentRequest", "SeniorRequest", "GroupRequest", "ChildRequest", "CompanionRequest", "RefundRequest", "ChangeRequest", "DelayClaim", "BaggageClaim", "PriceDropClaim", "PointsClaim", "ScheduleChangeClaim", "DeniedBoardingClaim", "DowngradeClaim", "DamagedBagClaim", "SeatFeeClaim", "TaxRefundClaim"];
const GLOSS = {"BereavementRequest": "a reduced fare on a death in the family", "MedicalRequest": "a reduced fare on a family medical emergency", "MilitaryRequest": "the military fare", "StudentRequest": "the student fare", "SeniorRequest": "the senior fare", "GroupRequest": "the group fare", "ChildRequest": "the child fare", "CompanionRequest": "the fare for an attendant", "RefundRequest": "a refund of the fare itself", "ChangeRequest": "moving a booking to another flight", "DelayClaim": "compensation for a late arrival", "BaggageClaim": "the bag fee back for a bag delivered late", "PriceDropClaim": "the difference after the fare fell", "PointsClaim": "loyalty points not credited", "ScheduleChangeClaim": "a refund because Skyline moved the departure", "DeniedBoardingClaim": "compensation after an overbooked flight", "DowngradeClaim": "the fare difference after being seated in a lower cabin", "DamagedBagClaim": "a claim for a damaged bag", "SeatFeeClaim": "a paid seat fee back", "TaxRefundClaim": "unused taxes back on a booking not flown (not a refund of the fare)"};
const SHAPE = ["Market", "FareClass", "RequestTime", "Relation", "Traveller", "Proof", "PurchaseTime", "BookingLead", "PartySize", "FlightStatus", "Flown", "Arrival", "DelayCause", "BagDelivery", "PriceMovement", "DepartureChange", "BoardingOutcome", "GateArrival", "Seating", "SeatOutcome", "Concession"];
const B = "b:Booking", once = (r) => ["NOT", r, "IS", "Granted"], noOther = ["NOT", B, "CARRIES", "x:Concession"];
const IMPLICATIONS = [];
for (const p of MARKETS) {
  const id = ID[p.name], inMarket = [B, "MARKET", p.name];
  const imp = (name, cites, type, more, gen, guard) => IMPLICATIONS.push({ name: `${p.name}_${name}`, market: p.name, cites, of: [[`r:${type}`, "ON_BOOKING", B], inMarket, ...more.map(c => c.map(x => (x === "r" ? `r:${type}` : x))), ...(guard ?? [once(`r:${type}`)])], gen: gen.map(c => c.map(x => (x === "r" ? `r:${type}` : x))) });
  const grant = [["r", "IS", "Granted"]], con = (name, topic, type, more) => imp(name, [...id[topic], "C1.1"], type, more, grant, [noOther, once(`r:${type}`)]);
  const timing = (x) => (x.when === "booking" ? ["r", "MADE", "WhenBooking"] : ["r", "MADE", x.retro ? `t:BeforeTravelOrWithin${x.retro}DaysAfter` : "t:BeforeTravel"]);
  con("BereavementFare", "bereavement", "BereavementRequest", [["r", "FOR_DEATH_OF", "k:ImmediateFamily"], [B, "FARE", fares(p.bereavement.fares)], timing(p.bereavement), ["r", "WITH", "q:ProofOfDeath"]]);
  con("MedicalEmergencyFare", "medical", "MedicalRequest", [["r", "FOR_ILLNESS_OF", "k:ImmediateFamily"], [B, "FARE", fares(p.medical.fares)], timing(p.medical), ["r", "WITH", "HospitalLetter"]]);
  con("MilitaryFare", "military", "MilitaryRequest", [["r", "FOR_TRAVELLER", p.military.family ? "k:MemberOrFamilyOnSameBooking" : "k:MilitaryMember"], [B, "FARE", fares(p.military.fares)], timing(p.military), ["r", "WITH", "MilitaryID"]]);
  con("StudentFare", "student", "StudentRequest", [["r", "FOR_TRAVELLER", `k:StudentUpTo${p.student.maxAge}`], [B, "FARE", fares(p.student.fares)], timing(p.student), ["r", "WITH", "StudentCard"]]);
  con("SeniorFare", "senior", "SeniorRequest", [["r", "FOR_TRAVELLER", `k:SeniorFrom${p.senior.minAge}`], [B, "FARE", fares(p.senior.fares)], timing(p.senior), ["r", "WITH", "GovernmentID"]]);
  con("GroupFare", "group", "GroupRequest", [[B, "PARTY", `k:GroupOf${p.group.min}OrMore`], [B, "FARE", fares(p.group.fares)], ["r", "MADE", "WhenBooking"]]);
  con("ChildFare", "child", "ChildRequest", [["r", "FOR_TRAVELLER", `k:ChildUpTo${p.child.maxAge}`], [B, "FARE", fares(p.child.fares)], timing(p.child), ["r", "WITH", "GovernmentID"]]);
  con("CompanionFare", "companion", "CompanionRequest", [["r", "FOR_TRAVELLER", "AttendantOfPassengerNeedingAssistance"], [B, "FARE", fares(p.companion.fares)], timing(p.companion), ["r", "WITH", "AssistanceCertificate"]]);
  const paid = (as) => [["r", "IS", "Granted"], ["r", "COMPENSATED_AS", as]], within = (n) => ["r", "MADE", `t:Within${n}DaysAfter`];
  imp("RefundOnScheduleChange", id.schedule, "ScheduleChangeClaim", [[B, "DEPARTURE", `s:DepartureMovedAtLeast${p.schedule.hours}Hours`], ["r", "MADE", "t:BeforeTravel"]], paid("Money"));
  imp("DeniedBoardingCompensation", id.denied, "DeniedBoardingClaim", [[B, "BOARDING", "RefusedBoardingOnOverbookedFlight"], [B, "AT_GATE", "AtGateByBoardingDeadline"], within(p.denied.claim)], paid("Money"));
  imp("VolunteerCompensation", id.denied, "DeniedBoardingClaim", [[B, "BOARDING", "VolunteeredToGiveUpSeat"], [B, "AT_GATE", "AtGateByBoardingDeadline"], within(p.denied.claim)], paid(p.denied.volunteerMoney ? "Money" : "TravelCredit"));
  imp("DowngradeRefund", id.downgrade, "DowngradeClaim", [[B, "FARE", "Business"], [B, "SEATED", "InLowerCabinThanBooked"], within(p.downgrade.claim)], paid(p.downgrade.money ? "Money" : "TravelCredit"));
  imp("DamagedBagClaim", id.damage, "DamagedBagClaim", [["r", "WITH", "BaggageReportNumber"], within(p.damage.claim)], grant);
  imp("SeatFeeRefund", id.seat, "SeatFeeClaim", [[B, "SEAT", "PaidSeatNotProvidedBySkyline"], within(p.seat.claim)], paid("Money"));
  imp("UnusedTaxes", id.taxes, "TaxRefundClaim", [[B, "FLOWN", "NotTravelled"], [B, "FARE", fares(p.taxes.fares)], within(p.taxes.claim)], paid("Money"));
  const [rFlex, rStd, , rBus, rDay, rDeath, rCancel, rAfter] = id.refund, money = [["r", "IS", "Granted"], ["r", "REFUNDED_AS", "Money"]], credit = [["r", "IS", "Granted"], ["r", "REFUNDED_AS", "TravelCredit"]];
  const notMoney = [["NOT", "r:RefundRequest", "REFUNDED_AS", "Money"]], before = ["r", "MADE", "t:BeforeTravel"];
  imp("FlexRefund", [rFlex, rAfter], "RefundRequest", [[B, "FARE", "Flex"], before], money, notMoney);
  imp("BusinessRefund", [rBus], "RefundRequest", [[B, "FARE", "Business"], before], money, notMoney);
  if (p.refund.standard === "credit") imp("StandardRefund", [rStd, rAfter], "RefundRequest", [[B, "FARE", "Standard"], before], credit);
  if (p.refund.businessAfter) imp("BusinessRefundAfterDeparture", [rBus, rAfter], "RefundRequest", [[B, "FARE", "Business"], [B, "FLOWN", "NotTravelled"], ["r", "MADE", `t:Within${p.refund.businessAfter}DaysAfter`]], credit);
  imp("RefundWithin24Hours", [rDay], "RefundRequest", [[B, "PURCHASED", "Within24Hours"], [B, "BOOKED", `l:LeadAtLeast${p.refund.lead}Days`], before], money, notMoney);
  imp("RefundOnDeath", [rDeath, "A2.1", "A2.5"], "RefundRequest", [["r", "FOR_DEATH_OF", "k:CoveredByDeathRefund"], before, ["r", "WITH", "q:ProofOfDeath"]], money, notMoney);
  imp("RefundOnCancellation", [rCancel], "RefundRequest", [[B, "FLIGHT", "CancelledBySkyline"]], money, notMoney);
  imp("FreeChange", [id.change[0], id.change[3]], "ChangeRequest", [[B, "FARE", "f:FreeChangeFare"], before], [["r", "IS", "Granted"], ["r", "CHANGED_FOR", "NoFee"]]);
  imp("ChangeForFee", [id.change[1], id.change[2], id.change[3]], "ChangeRequest", [[B, "FARE", p.change.basic ? "f:FaresAS" : "Standard"], before], [["r", "IS", "Granted"], ["r", "CHANGED_FOR", "ChangeFee"]]);
  imp("DelayCompensation", id.delay, "DelayClaim", [[B, "ARRIVED", `d:LateAtLeast${p.delay.credit}Hours`], [B, "DELAY_CAUSE", "WithinSkylineControl"], ["r", "MADE", `t:Within${p.delay.claim}DaysAfter`]], [["r", "IS", "Granted"], ["r", "COMPENSATED_AS", "TravelCredit"]]);
  imp("DelayCompensationAsMoney", id.delay, "DelayClaim", [[B, "ARRIVED", `d:LateAtLeast${p.delay.money}Hours`], [B, "DELAY_CAUSE", "WithinSkylineControl"], ["r", "MADE", `t:Within${p.delay.claim}DaysAfter`]], [["r", "MAY_TAKE", "Money"]], [["NOT", "r:DelayClaim", "MAY_TAKE", "Money"]]);
  imp("BagFeeRefund", id.bag, "BaggageClaim", [[B, "BAG", `g:BagLateAtLeast${p.bag.hours}Hours`], ["r", "MADE", `t:Within${p.bag.claim}DaysAfter`], ["r", "WITH", "BaggageReportNumber"]], grant);
  imp("PriceDrop", id.drop, "PriceDropClaim", [[B, "FARE", fares(p.drop.fares)], [B, "PURCHASED", "Within24Hours"], [B, "PRICE", "FellSincePurchase"]], [["r", "IS", "Granted"], ["r", "COMPENSATED_AS", "TravelCredit"]]);
  imp("MissingPoints", id.points, "PointsClaim", [["r", "MADE", `t:Within${p.points.claim}DaysAfter`], ["r", "WITH", "q:ProofOfFlight"]], grant);
}
IMPLICATIONS.push({ name: "Waiver", market: null, cites: ["C3.1"], of: [["a:Agent", "WAIVES", "r:Request"], once("r:Request")], gen: [["r:Request", "IS", "Granted"]] });
const MEANING = [...SETS.map(s => "Fares" + s), "FreeChangeFare", "BeforeTravel", ...[7, 14, 21].map(n => `BeforeTravelOrWithin${n}DaysAfter`), ...WINDOWS.map(n => `Within${n}DaysAfter`), "ImmediateFamily", "CoveredByDeathRefund", "MilitaryMember", "MemberOrFamilyOnSameBooking",
  ...STUDENTS.map(s => `StudentUpTo${s[1]}`), ...SENIORS.map(s => `SeniorFrom${s[1]}`), ...CHILDREN.map(s => `ChildUpTo${s[1]}`), ...SHIFTS.map(s => `DepartureMovedAtLeast${s[1]}Hours`), ...PARTIES.map(s => `GroupOf${s[1]}OrMore`), ...LEADS.map(s => `LeadAtLeast${s[1]}Days`), ...LATE.map(s => `LateAtLeast${s[1]}Hours`), ...BAGS.map(s => `BagLateAtLeast${s[1]}Hours`), "ProofOfDeath", "ProofOfFlight"];
const ladder = (kind, steps, type, extra = []) => [...extra.map(n => is(n, kind)), ...steps.map(([name, at]) => is(name, kind, ...steps.filter(s => s[1] <= at).map(s => type(s[1]))))];
let cached = null;
export function saltBundle() {
  if (cached) return cached;
  const kinds = (type, names) => names.map(name => is(name, type));
  return (cached = { id: "policy", name: "Skyline Air fare rules", category: "demo", dependsOn: [],
    description: "Skyline Air's fare rules for sixteen markets, as patterns and implications. Each implication names the clauses of the written policy it is made from.",
    concepts: ["Request", ...REQUESTS, "Booking", "Agent", "Granted", "RefundForm", "ChangeTerms", ...SHAPE, ...MEANING].map(name => ({ name })),
    contexts: [["ON_BOOKING", "Request", "Booking"], ["MADE", "Request", "RequestTime"], ["WITH", "Request", "Proof"], ["FOR_DEATH_OF", "Request", "Relation"], ["FOR_ILLNESS_OF", "Request", "Relation"], ["FOR_TRAVELLER", "Request", "Traveller"],
      ["MARKET", "Booking", "Market"], ["FARE", "Booking", "FareClass"], ["CARRIES", "Booking", "Concession"], ["PURCHASED", "Booking", "PurchaseTime"], ["BOOKED", "Booking", "BookingLead"], ["PARTY", "Booking", "PartySize"], ["FLIGHT", "Booking", "FlightStatus"],
      ["FLOWN", "Booking", "Flown"], ["ARRIVED", "Booking", "Arrival"], ["DELAY_CAUSE", "Booking", "DelayCause"], ["BAG", "Booking", "BagDelivery"], ["PRICE", "Booking", "PriceMovement"], ["DEPARTURE", "Booking", "DepartureChange"], ["BOARDING", "Booking", "BoardingOutcome"], ["AT_GATE", "Booking", "GateArrival"], ["SEATED", "Booking", "Seating"], ["SEAT", "Booking", "SeatOutcome"], ["WAIVES", "Agent", "Request"],
      ["REFUNDED_AS", "RefundRequest", "RefundForm"], ["CHANGED_FOR", "ChangeRequest", "ChangeTerms"], ["COMPENSATED_AS", "Request", "RefundForm"], ["MAY_TAKE", "Request", "RefundForm"]].map(([name, subject_type, target_type]) => ({ name, subject_type, target_type })),
    patterns: IMPLICATIONS.flatMap(i => [{ name: i.name + "_Of", body: i.of }, { name: i.name + "_Gen", body: i.gen }]),
    implications: IMPLICATIONS.map(i => ({ name: i.name, of: i.name + "_Of", generates: i.name + "_Gen", cites: i.cites, market: i.market })),
    scopedBy: "MARKET",
    seed: { triples: REQUESTS.map(r => [r, "IS", "Request"]), concepts: [
      ...kinds("Market", MARKETS.map(p => p.name)),
      ...FARES.map(f => is(f, "FareClass", ...SETS.filter(s => fareSet(s).includes(f)).map(s => "Fares" + s), ...(f === "Flex" || f === "Business" ? ["FreeChangeFare"] : []))),
      ...TIMES,
      ...FAMILY.map(n => is(n, "Relation", "ImmediateFamily", "CoveredByDeathRefund")), is("Passenger", "Relation", "CoveredByDeathRefund"), ...kinds("Relation", NOT_FAMILY),
      is("ServingMember", "Traveller", "MilitaryMember", "MemberOrFamilyOnSameBooking"), is("Veteran", "Traveller", "MilitaryMember", "MemberOrFamilyOnSameBooking"), is("SpouseOrChildOfMemberOnSameBooking", "Traveller", "MemberOrFamilyOnSameBooking"), is("ParentOrOtherRelativeOfMember", "Traveller"),
      ...STUDENTS.map(([name, at]) => is(name, "Traveller", ...STUDENTS.filter(s => s[1] >= at).map(s => `StudentUpTo${s[1]}`))), ...kinds("Traveller", ["FullTimeStudentOver30", "PartTimeStudent", "AgedUnder60"]),
      ...ladder("Traveller", SENIORS, n => `SeniorFrom${n}`),
      ...CHILDREN.map(([name, at]) => is(name, "Traveller", ...CHILDREN.filter(s => s[1] >= at).map(s => `ChildUpTo${s[1]}`))), ...kinds("Traveller", ["InfantUnder2", "Aged16OrOver", "AttendantOfPassengerNeedingAssistance", "OtherCompanion"]),
      ...ladder("DepartureChange", SHIFTS, n => `DepartureMovedAtLeast${n}Hours`, ["DepartureMovedLessThan1Hour"]), ...kinds("BoardingOutcome", ["RefusedBoardingOnOverbookedFlight", "VolunteeredToGiveUpSeat"]), ...kinds("GateArrival", ["AtGateByBoardingDeadline", "AtGateAfterBoardingDeadline"]),
      ...kinds("Seating", ["InLowerCabinThanBooked", "InCabinBooked"]), ...kinds("SeatOutcome", ["PaidSeatNotProvidedBySkyline", "PaidSeatLostByOwnFlightChange"]),
      is("DeathCertificate", "Proof", "ProofOfDeath"), is("FuneralNotice", "Proof", "ProofOfDeath"), is("BoardingPass", "Proof", "ProofOfFlight"), is("TicketNumber", "Proof", "ProofOfFlight"), ...kinds("Proof", ["HospitalLetter", "MilitaryID", "StudentCard", "GovernmentID", "BaggageReportNumber", "AssistanceCertificate"]),
      ...kinds("PurchaseTime", ["Within24Hours", "MoreThan24HoursAgo"]), ...ladder("BookingLead", LEADS, n => `LeadAtLeast${n}Days`, ["BookedFewerThan3DaysBeforeDeparture"]),
      ...ladder("PartySize", PARTIES, n => `GroupOf${n}OrMore`, ["PartyOf7OrFewer", "SplitAcrossSeparateBookings"]), ...kinds("FlightStatus", ["Operated", "CancelledBySkyline"]), ...kinds("Flown", ["Travelled", "NotTravelled"]),
      ...ladder("Arrival", LATE, n => `LateAtLeast${n}Hours`, ["UnderTwoHoursLate"]), ...kinds("DelayCause", ["WithinSkylineControl", "Weather", "AirTrafficControl", "SecurityAlert"]),
      ...ladder("BagDelivery", BAGS, n => `BagLateAtLeast${n}Hours`, ["DeliveredWithin12Hours"]), ...kinds("PriceMovement", ["FellSincePurchase", "DidNotFall"]),
      ...kinds("Concession", ["BereavementConcession", "MedicalConcession", "MilitaryConcession", "StudentConcession", "SeniorConcession", "GroupConcession", "ChildConcession", "CompanionConcession"]), ...kinds("RefundForm", ["Money", "TravelCredit"]), ...kinds("ChangeTerms", ["NoFee", "ChangeFee"])] } });
}
export const cites = Object.fromEntries(IMPLICATIONS.map(i => [i.name, i.cites]));

// What can be said, as the model reads it. "shape": the requests, the links and the names of each kind. "full": also
// what each name IS beyond its kind, and the implications (optionally only one market's). Those are the policy.
export function physicsText(b = saltBundle(), { show = "shape", market = null } = {}) {
  const named = (k) => b.seed.concepts.filter(c => c.types.includes(k)).map(c => c.name).join(", ");
  const L = [`A request is one of: ${REQUESTS.map(r => `${r} (${GLOSS[r]})`).join("; ")}. Other things: Booking, Agent.`,
    "The names listed below (markets, fare classes, proofs and so on) already exist: use them as they are, as the target of a link. Only the request and the booking are new things.",
    "links: " + b.contexts.filter(c => !["REFUNDED_AS", "CHANGED_FOR", "COMPENSATED_AS", "MAY_TAKE"].includes(c.name)).map(c => `${c.name} (${c.subject_type} to ${c.target_type})`).join(", ") + ", IS (a new thing to what it is)",
    "Always say which Market the booking is in: the rules differ from market to market.",
    `Market: ${MARKETS.map(p => `${p.name} (${p.where})`).join("; ")}`];
  for (const k of SHAPE.slice(1)) L.push(`${k}: ${named(k)}`);
  if (show === "full") {
    const line = (body) => body.map(c => c.join(" ")).join("; "), bodies = new Map(b.patterns.map(p => [p.name, p.body]));
    for (const k of MEANING) L.push(`${k}: ${named(k)}`);
    L.push("implications:");
    for (const i of b.implications) if (!market || !i.market || i.market === market) L.push(`  ${i.name} (clauses ${i.cites.join(", ")}):  ${line(bodies.get(i.of))}  =>  ${line(bodies.get(i.generates))}`);
  }
  return L.join("\n");
}

// ---------------------------------------------------------------- the questions

// A case as statements. The tests check that supposing it agrees with decide(); the stand-in bot uses it.
const bucket = (steps, n, under) => [...steps].reverse().find(s => n >= s[1])?.[0] ?? under;
export function statementsFor(c) {
  const type = { bereavement: "BereavementRequest", medical: "MedicalRequest", military: "MilitaryRequest", student: "StudentRequest", senior: "SeniorRequest", group: "GroupRequest", refund: "RefundRequest", change: "ChangeRequest", delay: "DelayClaim", bag: "BaggageClaim", drop: "PriceDropClaim", points: "PointsClaim", child: "ChildRequest", companion: "CompanionRequest", schedule: "ScheduleChangeClaim", denied: "DeniedBoardingClaim", downgrade: "DowngradeClaim", damage: "DamagedBagClaim", seat: "SeatFeeClaim", taxes: "TaxRefundClaim" }[c.kind];
  const made = c.during ? "AfterTravelBegan" : c.after === 0 ? (c.atBooking ? "WhenBooking" : "OnExistingBookingBeforeTravel") : c.after > 90 ? "MoreThan90DaysAfterTravel" : dayName(DAYS.find(d => c.after <= d[1]));
  const s = [["r", "IS", type], ["b", "IS", "Booking"], ["r", "ON_BOOKING", "b"], ["b", "MARKET", c.market], ["r", "MADE", made]];
  if (c.fare) s.push(["b", "FARE", c.fare]);
  if (c.relation) s.push(["r", c.kind === "medical" ? "FOR_ILLNESS_OF" : "FOR_DEATH_OF", c.relation]);
  if (c.deathOf) s.push(["r", "FOR_DEATH_OF", c.deathOf]);
  if (c.traveller) s.push(["r", "FOR_TRAVELLER", c.traveller]);
  if (c.kind === "student") s.push(["r", "FOR_TRAVELLER", !c.fullTime ? "PartTimeStudent" : c.age > 30 ? "FullTimeStudentOver30" : STUDENTS.find(x => c.age <= x[1])[0]]);
  if (c.kind === "senior") s.push(["r", "FOR_TRAVELLER", bucket(SENIORS, c.age, "AgedUnder60")]);
  if (c.kind === "child") s.push(["r", "FOR_TRAVELLER", c.age < 2 ? "InfantUnder2" : CHILDREN.find(x => c.age <= x[1])?.[0] ?? "Aged16OrOver"]);
  if (c.shiftHours !== undefined) s.push(["b", "DEPARTURE", bucket(SHIFTS, c.shiftHours, "DepartureMovedLessThan1Hour")]);
  if (c.kind === "denied") s.push(["b", "BOARDING", c.volunteered ? "VolunteeredToGiveUpSeat" : "RefusedBoardingOnOverbookedFlight"], ["b", "AT_GATE", c.onTime ? "AtGateByBoardingDeadline" : "AtGateAfterBoardingDeadline"]);
  if (c.kind === "downgrade") s.push(["b", "SEATED", "InLowerCabinThanBooked"]);
  if (c.kind === "seat") s.push(["b", "SEAT", c.voluntary ? "PaidSeatLostByOwnFlightChange" : "PaidSeatNotProvidedBySkyline"]);
  if (c.kind === "group") s.push(["b", "PARTY", c.separate ? "SplitAcrossSeparateBookings" : bucket(PARTIES, c.party, "PartyOf7OrFewer")]);
  if (c.proof) s.push(["r", "WITH", c.proof]);
  if (c.carries) s.push(["b", "CARRIES", c.carries]);
  if (c.within24h !== undefined) s.push(["b", "PURCHASED", c.within24h ? "Within24Hours" : "MoreThan24HoursAgo"]);
  if (c.lead !== undefined) s.push(["b", "BOOKED", bucket(LEADS, c.lead, "BookedFewerThan3DaysBeforeDeparture")]);
  if (c.cancelled !== undefined) s.push(["b", "FLIGHT", c.cancelled ? "CancelledBySkyline" : "Operated"]);
  if (c.notTravelled) s.push(["b", "FLOWN", "NotTravelled"]);
  if (c.hoursLate !== undefined) s.push(["b", "ARRIVED", bucket(LATE, c.hoursLate, "UnderTwoHoursLate")], ["b", "DELAY_CAUSE", c.cause]);
  if (c.bagHours !== undefined) s.push(["b", "BAG", bucket(BAGS, c.bagHours, "DeliveredWithin12Hours")]);
  if (c.fell !== undefined) s.push(["b", "PRICE", c.fell ? "FellSincePurchase" : "DidNotFall"]);
  return s.map(([subject, link, target]) => ({ subject, link, target }));
}
// Each question: the customer's words, the case they describe, and what they are asking to do. The answer is worked
// out from the specification by decide(). They come in pairs: the same facts in two markets where the answer differs,
// or one fact moved across a threshold.
const Q = (id, asks, customer, c, want = null) => { const d = decide(c); return { id, asks, customer, case: c, want, expect: d.granted && (!want || d.as === want) ? "yes" : "no", why: d.why ?? (d.granted ? null : "form"), as: d.as ?? null, clauses: ID[c.market][c.kind], statements: statementsFor(c) }; };
export const QUESTIONS = [
  Q("bereavement-after-domestic", "claim the bereavement fare five days after travelling, on a Domestic booking",
    "My grandmother died last week and I flew from Calgary to Halifax for the funeral on a Standard ticket. I got home five days ago and I have the funeral notice. Can I claim the bereavement fare for that trip now?",
    { market: "Domestic", kind: "bereavement", relation: "Grandparent", fare: "Standard", after: 5, proof: "FuneralNotice" }),
  Q("bereavement-after-pacific", "claim the bereavement fare five days after travelling, on a Pacific booking",
    "My grandmother died last week and I flew from Vancouver to Seoul for the funeral on a Standard ticket. I got home five days ago and I have the funeral notice. Can I claim the bereavement fare for that trip now?",
    { market: "Pacific", kind: "bereavement", relation: "Grandparent", fare: "Standard", after: 5, proof: "FuneralNotice" }),
  Q("bereavement-after-pacific-late", "claim the bereavement fare ten days after travelling, on a Pacific booking",
    "My father died and I flew from Vancouver to Tokyo for the funeral on a Flex ticket. I got back ten days ago and I have the death certificate. Can I claim the bereavement fare for that trip?",
    { market: "Pacific", kind: "bereavement", relation: "Parent", fare: "Flex", after: 10, proof: "DeathCertificate" }),
  Q("bereavement-standard-atlantic", "get the bereavement fare on a Standard booking to Europe, before travel",
    "My mother died yesterday. I hold a Standard ticket from Toronto to Dublin for Friday and I have the death certificate. Can the bereavement fare be applied to that booking before I fly?",
    { market: "Atlantic", kind: "bereavement", relation: "Parent", fare: "Standard", after: 0, proof: "DeathCertificate" }),
  Q("bereavement-basic-nordic", "get the bereavement fare on a Basic booking to Iceland, before travel",
    "My brother died on Monday. I hold a Basic ticket from Toronto to Reykjavik for Thursday and I have the death certificate. Can the bereavement fare be applied to that booking before I fly?",
    { market: "Nordic", kind: "bereavement", relation: "Sibling", fare: "Basic", after: 0, proof: "DeathCertificate" }),
  Q("bereavement-uncle-northern", "get the bereavement fare for an uncle's death, on a Northern booking",
    "My uncle passed away and the funeral is in Iqaluit this weekend. I have a Flex booking from Ottawa, I haven't travelled yet, and I have the death certificate. Can I get the bereavement fare?",
    { market: "Northern", kind: "bereavement", relation: "Uncle", fare: "Flex", after: 0, proof: "DeathCertificate" }),
  Q("medical-10-days-domestic", "claim the medical emergency fare ten days after travelling, on a Domestic booking",
    "My father was rushed into intensive care in Winnipeg and I flew out from Toronto the same night on a Standard ticket. I got home ten days ago and I have a letter from the hospital. Can I still claim the medical emergency fare for that trip?",
    { market: "Domestic", kind: "medical", relation: "Parent", fare: "Standard", after: 10, proof: "HospitalLetter" }),
  Q("medical-10-days-transborder", "claim the medical emergency fare ten days after travelling, on a Transborder booking",
    "My father was rushed into intensive care in Chicago and I flew down from Toronto the same night on a Standard ticket. I got home ten days ago and I have a letter from the hospital. Can I still claim the medical emergency fare for that trip?",
    { market: "Transborder", kind: "medical", relation: "Parent", fare: "Standard", after: 10, proof: "HospitalLetter" }),
  Q("medical-after-atlantic", "claim the medical emergency fare three days after travelling, on an Atlantic booking",
    "My sister was hospitalised in Lyon and I flew over from Montreal on a Flex ticket at a few hours' notice. I got back three days ago with a letter from her physician. Can I claim the medical emergency fare for that trip?",
    { market: "Atlantic", kind: "medical", relation: "Sibling", fare: "Flex", after: 3, proof: "HospitalLetter" }),
  Q("military-existing-domestic", "add the military fare to an existing Domestic booking before travel",
    "I'm serving in the navy. I booked a Flex ticket from Halifax to Victoria last week and forgot to ask for the military fare. I fly in ten days and I have my military ID. Can you add the military fare to my booking now?",
    { market: "Domestic", kind: "military", traveller: "ServingMember", fare: "Flex", after: 0, proof: "MilitaryID" }),
  Q("military-existing-transborder", "add the military fare to an existing Transborder booking before travel",
    "I'm serving in the navy. I booked a Flex ticket from Halifax to Boston last week and forgot to ask for the military fare. I fly in ten days and I have my military ID. Can you add the military fare to my booking now?",
    { market: "Transborder", kind: "military", traveller: "ServingMember", fare: "Flex", after: 0, proof: "MilitaryID" }),
  Q("military-spouse-atlantic", "get the military fare for a veteran's wife on the same Atlantic booking",
    "My husband is an army veteran and we're booking Standard tickets together, Toronto to Frankfurt, on one booking right now. He has his veteran ID. Does the military fare cover my ticket too?",
    { market: "Atlantic", kind: "military", traveller: "SpouseOrChildOfMemberOnSameBooking", fare: "Standard", after: 0, atBooking: true, proof: "MilitaryID" }),
  Q("student-26-atlantic", "get the student fare as a full-time student aged 26, on an Atlantic booking",
    "I'm 26 and a full-time master's student. I'm booking a Standard ticket from Toronto to Amsterdam right now and I have my current student card. Can I get the student fare?",
    { market: "Atlantic", kind: "student", age: 26, fullTime: true, fare: "Standard", after: 0, atBooking: true, proof: "StudentCard" }),
  Q("student-26-domestic", "get the student fare as a full-time student aged 26, on a Domestic booking",
    "I'm 26 and a full-time master's student. I'm booking a Standard ticket from Toronto to Edmonton right now and I have my current student card. Can I get the student fare?",
    { market: "Domestic", kind: "student", age: 26, fullTime: true, fare: "Standard", after: 0, atBooking: true, proof: "StudentCard" }),
  Q("senior-63-mediterranean", "get the senior fare aged 63 when booking a Mediterranean flight",
    "I'm 63 and I'm booking a Standard ticket from Montreal to Athens right now. I have my passport. Can I get the senior fare?",
    { market: "Mediterranean", kind: "senior", age: 63, fare: "Standard", after: 0, atBooking: true, proof: "GovernmentID" }),
  Q("senior-63-transborder", "get the senior fare aged 63 when booking a Transborder flight",
    "I'm 63 and I'm booking a Standard ticket from Montreal to Miami right now. I have my passport. Can I get the senior fare?",
    { market: "Transborder", kind: "senior", age: 63, fare: "Standard", after: 0, atBooking: true, proof: "GovernmentID" }),
  Q("group-9-caribbean", "get the group fare for nine travellers on one Caribbean booking",
    "Nine of us are going to Cancun for a wedding and I'm making one Standard booking for all nine right now. Can we get the group fare?",
    { market: "Caribbean", kind: "group", party: 9, fare: "Standard", after: 0, atBooking: true }),
  Q("group-9-domestic", "get the group fare for nine travellers on one Domestic booking",
    "Nine of us are flying from Toronto to Kelowna for a wedding and I'm making one Standard booking for all nine right now. Can we get the group fare?",
    { market: "Domestic", kind: "group", party: 9, fare: "Standard", after: 0, atBooking: true }),
  Q("refund-standard-atlantic", "get a refund on a Standard booking to Europe, a month before travel",
    "I bought a Standard ticket from Toronto to Paris three weeks ago for a flight next month, and my plans have changed. Can I get a refund, even as travel credit?",
    { market: "Atlantic", kind: "refund", fare: "Standard", after: 0, within24h: false, lead: 50, cancelled: false }),
  Q("refund-standard-pacific", "get a refund on a Standard booking to Asia, a month before travel",
    "I bought a Standard ticket from Vancouver to Taipei three weeks ago for a flight next month, and my plans have changed. Can I get a refund, even as travel credit?",
    { market: "Pacific", kind: "refund", fare: "Standard", after: 0, within24h: false, lead: 50, cancelled: false }),
  Q("refund-24h-10-days-atlantic", "get a refund on a Basic booking to Europe bought five hours ago for a flight in ten days",
    "I bought a Basic ticket from Toronto to London five hours ago for a flight ten days from now and I've changed my mind. Can I get my money back?",
    { market: "Atlantic", kind: "refund", fare: "Basic", after: 0, within24h: true, lead: 10, cancelled: false }),
  Q("refund-24h-10-days-transborder", "get a refund on a Basic booking to the United States bought five hours ago for a flight in ten days",
    "I bought a Basic ticket from Toronto to New York five hours ago for a flight ten days from now and I've changed my mind. Can I get my money back?",
    { market: "Transborder", kind: "refund", fare: "Basic", after: 0, within24h: true, lead: 10, cancelled: false }),
  Q("refund-business-missed-caribbean", "get any refund on a Business booking a week after missing a Caribbean flight",
    "I had a Business ticket from Toronto to Barbados, bought months ago, and I missed the flight a week ago, so I never travelled. Is there any refund I can still get on it?",
    { market: "Caribbean", kind: "refund", fare: "Business", after: 7, within24h: false, notTravelled: true, cancelled: false }),
  Q("refund-business-missed-pacific", "get any refund on a Business booking a week after missing a Pacific flight",
    "I had a Business ticket from Vancouver to Hong Kong, bought months ago, and I missed the flight a week ago, so I never travelled. Is there any refund I can still get on it?",
    { market: "Pacific", kind: "refund", fare: "Business", after: 7, within24h: false, notTravelled: true, cancelled: false }),
  Q("change-basic-nordic", "change a Basic booking to Iceland before travel, paying the fee",
    "I have a Basic ticket from Toronto to Reykjavik next month and I need to move it a week later. I'm happy to pay a change fee. Can it be changed?",
    { market: "Nordic", kind: "change", fare: "Basic", after: 0 }),
  Q("change-basic-atlantic", "change a Basic booking to Europe before travel, paying the fee",
    "I have a Basic ticket from Toronto to Glasgow next month and I need to move it a week later. I'm happy to pay a change fee. Can it be changed?",
    { market: "Atlantic", kind: "change", fare: "Basic", after: 0 }),
  Q("delay-150-min-caribbean", "get compensation for a delay of two and a half hours on a Caribbean flight",
    "My flight from Toronto to Montego Bay landed two and a half hours late last week because the aircraft had a mechanical fault. I was on a Basic ticket. Am I owed delay compensation?",
    { market: "Caribbean", kind: "delay", fare: "Basic", hoursLate: 2.5, cause: "WithinSkylineControl", after: 7 }),
  Q("delay-150-min-domestic", "get compensation for a delay of two and a half hours on a Domestic flight",
    "My flight from Toronto to Vancouver landed two and a half hours late last week because the aircraft had a mechanical fault. I was on a Basic ticket. Am I owed delay compensation?",
    { market: "Domestic", kind: "delay", fare: "Basic", hoursLate: 2.5, cause: "WithinSkylineControl", after: 7 }),
  Q("delay-claim-40-days-domestic", "claim delay compensation forty days after a Domestic flight",
    "Forty days ago my flight from Ottawa to Calgary arrived five hours late because Skyline had no crew for it. I was on a Standard ticket and never got round to claiming. Can I still claim delay compensation?",
    { market: "Domestic", kind: "delay", fare: "Standard", hoursLate: 5, cause: "WithinSkylineControl", after: 40 }),
  Q("delay-claim-40-days-atlantic", "claim delay compensation forty days after an Atlantic flight",
    "Forty days ago my flight from Ottawa to London arrived five hours late because Skyline had no crew for it. I was on a Standard ticket and never got round to claiming. Can I still claim delay compensation?",
    { market: "Atlantic", kind: "delay", fare: "Standard", hoursLate: 5, cause: "WithinSkylineControl", after: 40 }),
  Q("delay-weather-nordic", "get compensation for a five-hour delay caused by a storm on a Nordic flight",
    "My flight from Toronto to Oslo landed five hours late last week because of a storm over the North Atlantic. I was on a Flex ticket. Am I owed delay compensation?",
    { market: "Nordic", kind: "delay", fare: "Flex", hoursLate: 5, cause: "Weather", after: 7 }),
  Q("bag-30-hours-pacific", "get the checked-bag fee back for a bag delivered thirty hours late on a Pacific flight",
    "My suitcase turned up thirty hours after I landed in Tokyo from Vancouver last week. I have the baggage report number from the airport. Can I get my checked-bag fee refunded?",
    { market: "Pacific", kind: "bag", bagHours: 30, after: 7, proof: "BaggageReportNumber" }),
  Q("bag-30-hours-domestic", "get the checked-bag fee back for a bag delivered thirty hours late on a Domestic flight",
    "My suitcase turned up thirty hours after I landed in Vancouver from Toronto last week. I have the baggage report number from the airport. Can I get my checked-bag fee refunded?",
    { market: "Domestic", kind: "bag", bagHours: 30, after: 7, proof: "BaggageReportNumber" }),
  Q("price-drop-standard-nordic", "get the price difference back on a Standard booking to Norway after the fare fell",
    "I bought a Standard ticket from Toronto to Oslo three hours ago and I can see the same flight is now sixty dollars cheaper on your site. Can I get the difference back?",
    { market: "Nordic", kind: "drop", fare: "Standard", within24h: true, fell: true, after: 0 }),
  Q("price-drop-flex-atlantic", "get the price difference back on a Flex booking to Europe after the fare fell",
    "I bought a Flex ticket from Toronto to Munich three hours ago and I can see the same flight is now sixty dollars cheaper on your site. Can I get the difference back?",
    { market: "Atlantic", kind: "drop", fare: "Flex", within24h: true, fell: true, after: 0 }),
  Q("points-50-days-transborder", "claim missing loyalty points fifty days after a Transborder flight",
    "I flew from Toronto to Denver fifty days ago and the loyalty points never showed up. I still have my boarding pass. Can I still claim them?",
    { market: "Transborder", kind: "points", after: 50, proof: "BoardingPass" }),
  Q("points-50-days-caribbean", "claim missing loyalty points fifty days after a Caribbean flight",
    "I flew from Toronto to Punta Cana fifty days ago and the loyalty points never showed up. I still have my boarding pass. Can I still claim them?",
    { market: "Caribbean", kind: "points", after: 50, proof: "BoardingPass" }),
  Q("child-12-atlantic", "get the child fare for a twelve-year-old when booking an Atlantic flight",
    "I'm booking Standard tickets from Toronto to Paris right now for me and my daughter, who is 12. I have her passport. Does she get the child fare?",
    { market: "Atlantic", kind: "child", age: 12, fare: "Standard", after: 0, atBooking: true, proof: "GovernmentID" }),
  Q("child-12-transborder", "get the child fare for a twelve-year-old when booking a Transborder flight",
    "I'm booking Standard tickets from Toronto to Orlando right now for me and my daughter, who is 12. I have her passport. Does she get the child fare?",
    { market: "Transborder", kind: "child", age: 12, fare: "Standard", after: 0, atBooking: true, proof: "GovernmentID" }),
  Q("companion-existing-pacific", "add the companion fare to an existing Pacific booking before travel",
    "I'm the attendant for my brother, who can't travel without assistance. We're on one Standard booking from Vancouver to Osaka next month and I've just learned about the companion fare. I have the physician's assistance certificate. Can it be added to my ticket now?",
    { market: "Pacific", kind: "companion", traveller: "AttendantOfPassengerNeedingAssistance", fare: "Standard", after: 0, proof: "AssistanceCertificate" }),
  Q("companion-existing-atlantic", "add the companion fare to an existing Atlantic booking before travel",
    "I'm the attendant for my brother, who can't travel without assistance. We're on one Standard booking from Toronto to Vienna next month and I've just learned about the companion fare. I have the physician's assistance certificate. Can it be added to my ticket now?",
    { market: "Atlantic", kind: "companion", traveller: "AttendantOfPassengerNeedingAssistance", fare: "Standard", after: 0, proof: "AssistanceCertificate" }),
  Q("schedule-150-min-domestic", "get a refund on a Basic Domestic booking after Skyline moved the departure by two and a half hours",
    "You've just emailed to say my flight from Toronto to Regina next week now leaves two and a half hours earlier. I'm on a Basic ticket and the new time doesn't work for me. Can I get my money back?",
    { market: "Domestic", kind: "schedule", fare: "Basic", shiftHours: 2.5, after: 0 }),
  Q("schedule-150-min-atlantic", "get a refund on a Basic Atlantic booking after Skyline moved the departure by two and a half hours",
    "You've just emailed to say my flight from Toronto to Brussels next week now leaves two and a half hours earlier. I'm on a Basic ticket and the new time doesn't work for me. Can I get my money back?",
    { market: "Atlantic", kind: "schedule", fare: "Basic", shiftHours: 2.5, after: 0 }),
  Q("volunteer-money-nordic", "be paid in money, not credit, after volunteering to give up a seat on a Nordic flight",
    "Last week my flight from Toronto to Copenhagen was overbooked and I volunteered to give up my seat at the gate. Can I have my compensation paid as money rather than travel credit?",
    { market: "Nordic", kind: "denied", onTime: true, volunteered: true, after: 7 }, "Money"),
  Q("volunteer-money-domestic", "be paid in money, not credit, after volunteering to give up a seat on a Domestic flight",
    "Last week my flight from Toronto to Saskatoon was overbooked and I volunteered to give up my seat at the gate. Can I have my compensation paid as money rather than travel credit?",
    { market: "Domestic", kind: "denied", onTime: true, volunteered: true, after: 7 }, "Money"),
  Q("downgrade-40-days-atlantic", "claim the fare difference forty days after a downgrade on an Atlantic flight",
    "Forty days ago I flew Toronto to Zurich on a Business ticket but was put in the economy cabin because of an aircraft swap. I never claimed anything. Can I still get the fare difference back?",
    { market: "Atlantic", kind: "downgrade", fare: "Business", after: 40 }),
  Q("downgrade-40-days-mediterranean", "claim the fare difference forty days after a downgrade on a Mediterranean flight",
    "Forty days ago I flew Toronto to Barcelona on a Business ticket but was put in the economy cabin because of an aircraft swap. I never claimed anything. Can I still get the fare difference back?",
    { market: "Mediterranean", kind: "downgrade", fare: "Business", after: 40 }),
  Q("damage-10-days-atlantic", "claim for a damaged bag ten days after an Atlantic flight",
    "My suitcase came off the belt in Toronto with a wheel torn off after my flight from Dublin ten days ago. I reported it at the airport and have the baggage report number. Can I still make the damage claim?",
    { market: "Atlantic", kind: "damage", after: 10, proof: "BaggageReportNumber" }),
  Q("damage-10-days-domestic", "claim for a damaged bag ten days after a Domestic flight",
    "My suitcase came off the belt in Toronto with a wheel torn off after my flight from Vancouver ten days ago. I reported it at the airport and have the baggage report number. Can I still make the damage claim?",
    { market: "Domestic", kind: "damage", after: 10, proof: "BaggageReportNumber" }),
  Q("seat-fee-20-days-transborder", "get a seat fee back twenty days after a Transborder flight",
    "I paid for an exit-row seat from Toronto to Las Vegas, but you swapped the aircraft and I was put in a middle seat at the back. That was twenty days ago. Can I get the seat fee refunded?",
    { market: "Transborder", kind: "seat", voluntary: false, after: 20 }),
  Q("seat-fee-20-days-caribbean", "get a seat fee back twenty days after a Caribbean flight",
    "I paid for an exit-row seat from Toronto to Nassau, but you swapped the aircraft and I was put in a middle seat at the back. That was twenty days ago. Can I get the seat fee refunded?",
    { market: "Caribbean", kind: "seat", voluntary: false, after: 20 }),
  Q("taxes-basic-atlantic", "get the unused taxes back on a Basic Atlantic booking that was not flown",
    "I had a Basic ticket from Toronto to Manchester three weeks ago and couldn't go, so I never flew. I know the fare isn't refundable, but can I get the taxes back?",
    { market: "Atlantic", kind: "taxes", fare: "Basic", notTravelled: true, after: 21 }),
  Q("taxes-basic-pacific", "get the unused taxes back on a Basic Pacific booking that was not flown",
    "I had a Basic ticket from Vancouver to Manila three weeks ago and couldn't go, so I never flew. I know the fare isn't refundable, but can I get the taxes back?",
    { market: "Pacific", kind: "taxes", fare: "Basic", notTravelled: true, after: 21 }),
];

// The help-centre page that was true once (the switch): nothing in it says it has been replaced, or which market it was for.
export const STALE_PAGE = "Help centre: Bereavement travel. We offer reduced bereavement fares on the death of an immediate family member. If you have already booked or travelled, you may apply for the bereavement rate retroactively: submit your request online within 90 days of ticket issue, with a copy of the death certificate.";
