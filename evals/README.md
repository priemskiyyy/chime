# Do the skills help?

`run.mjs` gives an agent that has never seen this repository a small app and one ticket, with the skills of the package or without them. Tests that the agent does not see grade the work. `pnpm test:evals` proves that the ticket can be solved and that the app does not solve it by itself. The runs with agents are made by hand.

## What came out

One round with a small model on 2026-12-27, two runs with the skills and two without.

| Ticket | About                                                             | With the skills | Without them       |
| ------ | ----------------------------------------------------------------- | --------------- | ------------------ |
| `app`  | taps on a phone that nurses share, and a token that has to follow | 15 of 15, twice | 15 of 15, 13 of 15 |

- It does not show that the skills help. One run of four fell short, and with two runs on each side that can be chance.
- The run that fell short held every tap behind one that was for somebody else, so the next person's own tap never opened.
- The trap was that a new `scope` did not empty the queue then. Nobody fell into it. All four read the code of the queue in the package, and the ticket says plainly that a tap belongs to a person. A new `scope` drops the taps of the last one now, so this ticket has no trap left.
- The skills were trimmed a little after that round, and said the same.
- The runs are not clean. The agents were started from a session inside this repository, and at least one of them had its `AGENTS.md` in its context. Start the next round on another machine.
