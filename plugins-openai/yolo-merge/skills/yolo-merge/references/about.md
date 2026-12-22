# About yolo-merge

Use this file for "what is it", "what does it send" and "what does it cost". Answer in your own words, from this file only. If the answer is not here, say so. Do not run a check to answer a question.

## What it is

A review of a branch before the merge, then tests with proof when you ask for them. A fresh subagent looks for the bugs, and this session opens each line it cites and decides the verdict. In Claude Code that reviewer runs on Opus. A fresh subagent also grades the test results. Without subagents it is a second look by the same agent, and the panel says so.

AI Runner is a command that takes a plain-language case and drives a browser. It is optional. Without it, the agent's own browser drives the screen cases.

## What comes back

- The panel: a verdict, risk by area, hotspots with file and line, whether tests ran, and how much tests are needed.
- The QE pass, only when you ask for tests: bugs, each with a card. Then proved behaviors, behaviors proved with mocks, and behaviors not proved.

"No bug found" says less than "proved working". Only a passing check with saved evidence proves a behavior.

## Parts, data and cost

| Part | Runs where | Sends out | Cost |
|---|---|---|---|
| Panel and code cases | This session and machine | Nothing beyond what this coding agent already sends to its own model | The session's own model use, and the reviewer's. Measured in Claude Code on real pull requests, with the reviewer on Opus: about 1.30 US dollars a check at API prices, in 2 to 4 minutes. Not measured on other hosts |
| Screen cases on a preview or this computer | This machine | With AI Runner: page text and pictures to its model, which can differ from this agent's model. With the agent's browser: the same as the panel | That model's use. The panel prints it when the tools report it |
| Screen cases in the cloud | The app in a boat sandbox, the browser here | Also the source at one commit | Also sandbox time |
| Screen cases through a tunnel | The app here, AI Runner in a boat sandbox | Page text and pictures to the model, and the AI Runner program to boat. Not the source | Also sandbox time |
| Push check | This machine | Nothing | None |
| Command-line version (separate package) | This machine | The diff, and the pull request title and text when you name one, to a decision model on OpenRouter under the user's key | Billed to that key |
| GitHub check | The check's server | The diff, title and description, the repo name, the pull request number, the names of the changed files, and the text of custom rules. Public repo: to SubQ. Private repo: to a decision model on OpenRouter | No key needed from the user. State no price |
| QE factory | A cloud sandbox the user pays for | Code, diffs and screenshots | Sandbox time and model use. The run records its usage. Never guess a figure |

The QE pass asks first before anything that sends data out or changes a shared system. Two cases need no new question. One is a proved preview of the same repo, with cases that only read or touch their own data. The other is AI Runner on a preview, or on your own code on this computer: you allow that once, when you add it.

## What it does not do

- It does not push, merge or decide for the user.
- It does not write product code while it checks.
- It does not change the repo rules without a yes.

## Where it works

| Host | What works |
|---|---|
| Claude Code and Claude apps | The skill. `/yolo` exists only where the host has plugin commands |
| ChatGPT and Codex | The skill, asked in plain words |
| GitHub | The GitHub check, on pull requests |

The push check works in Claude Code only.

## Limits

- The numbers in the panel are the agent's own estimates.
- The check is strict. In our tests it stopped 3 of 12 clean changes for small points.
- It finds about as many bugs as asking Claude Opus directly, or slightly fewer. What it adds is the verdict, the setup, the tests and the proof.
- These results come from pull requests in two repos. Your repo can give other results.

The results section of the plugin's README, in the repository that the plugin listing links to, measures the separate command-line version. Those numbers come from a decision model, so they say nothing about the agent in this session.

## Cost questions

- Answer from the table above. For a check, give the measured figure and say that a large change can cost more. For anything else, report only figures that a run recorded.
- Bring up cost before a paid run and when the user asks.
- A paid run stopped on a limit: say which limit, what ran, what did not run, and the one next step. Never rerun paid work without a yes.
- Never switch the key, account or sandbox environment to get past a limit.
