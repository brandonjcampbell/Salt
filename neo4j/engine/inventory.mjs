// THE RUNNER'S INVENTORY. The formalism's lines say what there is. What each verb does is how the runner
// evaluates it, in code, and that code is meant to exist. The engine obeys the formalism when each verb has one
// evaluation, that evaluation is triggered by statements made with the verb, and nothing else in the engine is
// treated specially. This is the list of what is treated specially today, kept honest by test/inventory.test.mjs.
//
// keyed: "yes"    statements made with the verb are what trigger the behaviour
//        "partly" the behaviour exists and reads such statements, but the runner itself goes another way
//        "no"     the behaviour exists and no statement with the verb is made or read
export const VERBS = [
  { verb: "is", does: "Carries through: if a is b and b is c, then a is c. Decides what a thing is.", where: "Graph.isA", keyed: "yes" },
  { verb: "specifies", does: "Carries through as narrowing: a narrower verb's product counts as the wider one's.", where: "formalism narrows, productKinds; Graph.isA for statements", keyed: "yes" },
  { verb: "implies", does: "Where the first pattern has an occurrence, the runner realizes an occurrence of the second, once.", where: "Runner.implications, Runner.fireImplication", keyed: "yes",
    note: "A rule is its implies statement between two patterns, and the statement's id is the rule's id. Nothing joins a name to it. What is realized is the runner's conclusion. Strictly an author would have to take it up; that is the whole point of Salt, so for now it is taken up automatically: the realized statement carries the client's name, and its firing points to the runner's record. (Brandon, 29 November.)" },
  { verb: "includes", does: "Decides what is in a scope: only its Scoper's inclusions count. The Scoper is the author of the scope.", where: "formalism members; Runner.runsHere", keyed: "partly",
    note: "A rule another author wrote runs here once a scope of this client's includes it. The older list of authors (graph.runs) still works beside it, and a rule's market or tank is still an ordinary condition in its pattern, not a scope." },
  { verb: "isn't", does: "Tells two things apart, one way. In a pattern, a distinction between two placeholders asks that they differ.", where: "formalism isDistinct; splitBody (isDistinction); cypher-rules translate", keyed: "yes",
    note: "A pattern writes that two placeholders differ as a distinction, [a:Player, isn't, b:Player]. The runner answers it from the names, since two names are two concepts; nobody asserts it of each pair. Since 29 November neither runner holds placeholders apart unasked, anywhere, a NOT included (Brandon, Question 23: yes, and push it all the way). a game's bundle files now state the 32 distinctions their patterns relied on; the airline's and the desk's needed none. They are written in the older form, NEQ, which the original Salt core also reads." },
  { verb: "observes", does: "Finds the occurrences of a pattern. NOT is part of it: the runner finding no occurrence of a narrower pattern, as of the moment. An observation is of a pattern, by the runner, and holds every statement needed to show the pattern applies.", where: "matchBody, matchDelta; splitBody and hasMatch for NOT; Runner.record, Runner.whatItIs", keyed: "partly",
    note: "With graph.records on, the runner leaves the observation: a scope of its own that includes the statements the pattern's clauses matched and the is statements that make each thing the kind the pattern asked for, and that instantiates the pattern. What a NOT found missing cannot be included, since it is not there; the observation holds as of when it was made. No statement uses the word observes. Off by default." },
  { verb: "instantiates", does: "Says which pattern an occurrence is a case of.", where: "Runner.record; the firing record", keyed: "partly",
    note: "With graph.records on, the runner makes what it matched into an observation, a scope of its own that includes those statements, and states that the observation instantiates the pattern. The runner is the author. It is off by default, because it adds a concept and several statements for every firing." },
  { verb: "supersedes", does: "One thing takes another's place for the runner. A superseded rule is not realized. Nothing is unsaid: the old rule and its implies statement still stand.", where: "isSuperseded, supersede, reviseImplication", keyed: "yes",
    note: "Lines 53 to 56, numbered in on 29 November on Brandon's word. It is said of implies statements: this statement supersedes that one, by the statement's own author. A rule with no name can be superseded. The old word SUPERSEDES, and the old way of saying it of a rule's name, are still understood." },
];
// (Supersedes was proposed outside the lines and is now lines 53 to 56. Nothing is proposed now.)
export const PROPOSED_VERBS = [];
// Special treatment with no verb. Each is a question for the formalism: a verb it is missing, a part of how an
// existing verb is evaluated, or something the engine should not be treating specially. `decided` records an
// answer Brandon has given. `found` records what Claude found and did, which Brandon has not yet reviewed.
export const UNKEYED = [
  { what: "Placeholders", where: "parseVar: a name and a type, as in c:Claim", question: "How does an author say part of a pattern stands for any case?",
    decided: "The Salt Runner's domain for the time being, like layers: the formalism does not address it yet. (Brandon, 29 November.)" },
  { what: "Arithmetic and comparison", where: "evalExpr, filtersHold", question: "Verbs with their own evaluation, such as less than?",
    decided: "The Salt Runner's domain for the time being, like layers: the formalism does not address it yet. (Brandon, 29 November.)" },
  { what: "Numbers and text", where: "isText, text", question: "Are values concepts, and are they asserted?",
    decided: "The Salt Runner's domain for the time being, like layers: the formalism does not address it yet. (Brandon, 29 November.)" },
  { what: "Time", where: "asOf, events, admissible", question: "The formalism has no line for when.",
    decided: "The Salt Runner's domain for the time being, like layers: the formalism does not address it yet. (Brandon, 29 November.)" },
  { what: "HAS and PLACED", where: "STD_CONTEXTS", question: "Two engine words with no line.",
    decided: "Extensions of the formalism, to be listed with time; and, with time, left in the Salt Runner's domain for the time being. (Brandon, 29 November.)" },
  { what: "Minting", where: "mintFresh, MINT", question: "How does a realized thing that is new get its name and its author?",
    decided: "If an implication results in a mint, the runner can be the author (Brandon, 29 November; Question 26: change it). Done in both runners: the new thing is named under the client's runner, Fork1#ann.runner. What it is, is a realized statement and carries the client's name." },
  { what: "Subject and target typing", where: "SUBJECT, TARGET", question: "The formalism types a relation's ends with lines such as inclusion is of scope. Should an author's verb do the same?",
    found: "Not the runner's treatment at all: SUBJECT and TARGET are read by the explorer and by the prompt given to an LLM, and the engine checks nothing against them. Since 29 November an author can say it the formalism's way (coin, in formalism.mjs): boards specifies is; boarding is relation; boarding specifies existence; boards implies boarding; boarding is of passenger; boarding is to flight. Nothing is checked against these lines either. (Claude's finding.)",
    decided: "No for now, on both: the runner concludes nothing about a statement's ends from these lines, and an author's verb needs no noun. (Brandon, 29 November, Questions 20 and 21.)" },
  { what: "A rule's name", where: "IMPLICATION_OF, GENERATES", question: "The name says which two patterns a rule is of. Is a named implication a concept, or only the statement?",
    decided: "A label. The rule is the implies statement, and the name is what someone called it. (Brandon, 29 November.) Since 29 November a rule's id is its implies statement's, and there is no concept for the name: IMPLICATION_OF and GENERATES are gone, and nothing in the graph joins a name to a rule (Brandon: nothing; remember we said so if it bugs later). The label on the rule's first pattern is how it is shown and found (ruleLabel, ruleNamed). Two rules with the same first pattern share a label." },
  { what: "Layers", where: "LAYER_RANK: engine, rule, content, runtime", question: "Are these scopes?",
    decided: "The Salt Runner's domain for now. Not specified by the formalism and not a scope: a layer has no Scoper and cuts across authors. (Brandon, 29 November.)" },
  { what: "The Neo4j runners", where: "cypher-rules, relate-reasoner", question: "They fire rules their own way and do not yet read implies statements.",
    found: "Two things, 29 November. (1) The rename had left the Relate runner writing the predicate as is while its rules asked for IS, so typed rules could not have matched. The database now keeps the formalism's word, and a rule or question written with the old word is turned to it on the way in. (2) The Relate runner can read its rules from the graph (rulesFromGraph): held implies statements, not superseded, run here by inclusion, the same as the Salt Runner. The translated Cypher for a game's 38 rules is the same as from the bundle. Run against real Relate by Brandon on 29 November, from the bundle and from the graph: both passed every check with the same counts (621 and 357 firings). Reading from the graph is now the default for the carried game and the live game. The replay harness (cypher-replay) has no graph and still reads the bundle." },
];
