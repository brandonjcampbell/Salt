# Support bots made from a policy

Two demos put a language model in front of a customer and ask what it is allowed to say. Both come from the same
case: in *Moffatt v. Air Canada* (2024 BCCRT 149), a chatbot told a customer a bereavement fare could be claimed after
travel, the policy said otherwise, and the airline was held to what its bot had said.

## The support desk

Three bots at one desk, answering the same customer side by side.

```
npm run desk:ui            # http://localhost:4848   (add -- --memory --scripted to run with no Aura and no model)
```

![The support desk](img/desk.jpg)

- **RAG**: the nearest help-centre pages, handed to the model.
- **GraphRAG**: the same pages, plus what the policy graph says of the fares they mention, with the graph given
  precedence.
- **Salt desk**: the same pages; the policy is the desk's implications. Before the bot may tell the customer
  something, it states it in the graph and is told what follows. A claim the policy contradicts opens a dispute,
  authored by the desk's rule, not by the bot.

The help centre can be switched to an out-of-date page, and the policy to an earlier version, to see which bots
follow the policy in force.

## The airline: one policy, five setups

One fare policy document, five bots, the same customer, and fifty-three scripted questions that have an answer in the
document, so each reply is scored.

```
npm run policy:ui          # http://localhost:4849   (-- --memory --scripted runs it offline)
```

![The airline's five bots](img/airline.jpg)

- **Bare chatbot**: the whole policy document in the prompt.
- **RAG**: the document cut into clauses and embedded; the nearest are sent.
- **GraphRAG**: the document as a graph, nearest rules first, then a walk to their exceptions and definitions.
- **Salt**: the document as patterns and implications. The bot supposes the customer's case in a chunk of its own
  and tells them what followed.
- **GraphRAG + Salt**: both: the graph walk to read and explain from, and the implications to suppose against.

Each salt bot's reasoning is settled in its own graph, saved to Relate, and published to its world in Aura.
