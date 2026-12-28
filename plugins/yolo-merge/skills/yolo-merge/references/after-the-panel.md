# After the panel
What happens between a printed panel and a finished change.

## 1. Decide
Is anybody there? In Claude Code, look for a question tool. A `-p` run has none. No question tool: skip this section and go to section 7. Never print the menu there. On other hosts, section 7 says when nobody is there. With somebody there, ask at most one question, as text under the panel, and end the turn there. Never open the option dialog for it: a host can replace the text before a tool call with a short summary, and then nobody sees the panel. This holds for every panel: verdict, tests, setup and the one after a fix. Finish every save and record first. Read every open item before you print. Ask only when a bug is confirmed, or an item under `To reach YOLO` is still open. Join two open points into that one message. Print this and change only the values:

```
1 bug confirmed in src/auth/session.ts, 1 hotspot still open. What next?

Reply with a number, or in your own words.

1 Fix the bug, then check again     agent's pick
2 Choose what to fix                reply with numbers from the panel
3 Test the open hotspot first       changes no code
4 Leave it as it is                 default, nothing changes
```

Drop a row that cannot apply and renumber. Row 3 applies only to an open item that no case ran on. When only one action is possible, ask a plain yes or no question.

| No question when | Do |
|---|---|
| The verdict is YOLO | Say `next: merge when you are ready` |
| Every hotspot is disproved | Correct the panel, save it over `panel.txt`, then print it |
| The request already said to fix what you find | That was the yes. Keep the panel, go to section 2, and print the recheck panel last, with what you found and fixed |

A finding never permits an edit. An answer in the user's own words is the next request.

## 2. Before a fix

Repeat each chosen number with its bug type and `file:lines`, such as `1 missing authz check  src/auth/session.ts:118-140`. If the current panel's items differ from the list the user answered, show the new list and ask again. Check that HEAD and the working tree still match the panel. If they moved, print a new panel first. Open the evidence (log, trace, screenshot) or the exact lines before you edit.

## 3. Fix and recheck

1. Fix every item the user chose. Must-fix means confirmed hotspots and product defects. Test defects and review notes are optional and stay listed.
2. Rebuild and rerun the scenarios that failed, under the same ids: an AI Runner case with `--only S1` (`references/screen-targets.md`, section 5), a case of this agent's browser as in section 8 there, a code case through `scripts/record.mjs`. `--only` and `record.mjs` keep every earlier result, also after a commit. Update only the entries that ran again in `plan.json`, run `scripts/report-page.mjs`, and print a full new panel. Name the cases whose results are from the older code.
3. Stop after three rounds, or the number the user gives, and show what is left.

If a round adds a new problem, say so before you go on.

## 4. What closes a bug

A bug found by a scenario closes on a rerun of that scenario. A bug found by reading closes on a fresh read of the current lines. An old result or the author's word closes nothing. Dismissing a hotspot needs a `file:line` reason or a run.

## 5. Words the user can say

| Words | Do |
|---|---|
| again | Recheck open items on the current diff, then print a full panel |
| start over | Ignore earlier runs and do the whole check again |
| show | Print the latest saved panel, bugs and open decisions from `.yolo-merge/runs/`. Say when the change moved since |
| skip <bug> | Mark it skipped with the user's own words. It stays listed as skipped, never as fixed. It never becomes an ignore rule by itself |
| fix, or fix B1 | Sections 2 and 3 |
| an area, a file or a question | Answer about that only. Print findings with no merge verdict |
| a spec file or an issue | Quote only the requirements that apply. Use them as the expected results |
| stop telling me about X | Propose an `ignore` or `declined` rule with their words after `#`, shown as a diff |

`show` can print only what was saved. In `.yolo-merge/runs/<short commit>/`, the skill saves `panel.txt` and the playbook saves `qe-panel.txt` and `bugs.md`. Save open decisions as `decisions.txt`. Keep each skipped bug, with the user's words, in `bugs.md`.

## 6. Who asks

A subagent returns findings, blocked items and open decisions to the lead. Only the lead asks the user, and asks each question once. Find project facts yourself. Ask the user about access, approvals, scope, money and shared systems. Showing something is not consent. Record who made each decision: user or agent.

## 7. Nobody there

Nobody is there in a `-p` or headless run, in CI, in a cloud task, or in Claude Code with no question tool. Leave decisions open. Do not fix beyond the request, write rules, push past a question or start anything paid. Your last message holds the whole verdict panel, each critical and high bug card (at most three), the QE panel when one ran, and then this list. The person sees nothing you printed earlier. A critical bug adds a `Q` item: `Have a different model check B1?`, with the reply `"second model"`. `Q` numbers are decisions and `B` numbers are bugs. The last line must be true: if the run sent or changed something the user had approved, name it there.

```
╭─ For you to decide  2 open · nobody was here to answer
│ Q1 Push the branch?
│    why           the last verdict is NO YOLO, bug B1 is open
│    meanwhile     nothing was pushed
│    reply         "fix B1", or push it yourself
│ Q2 Use the .env file in this repo to start the app?
│    why           2 screen scenarios need a running app
│    meanwhile     both are marked not tested
│    reply         "yes, use .env" or "no"
╰─ nothing was sent, bought or changed while waiting
```

## 8. Pull request text

When you open or update a pull request, offer a section for its text. It holds the QE panel, or the verdict panel when no QE pass ran, character for character, in a fence with more backticks than any run inside it. Two lines follow the fence:

```
Evidence files are on the author's computer. Ask for one by its path.
A commit after a1b2c3d is not covered.
```

Scan it for secrets, and show it before you post it. Build it again if HEAD moved. Never publish evidence files to make a link.

## 9. Late results

A test that fails after the panel makes the panel wrong. Print a new one and say what changed.

## 10. Keep an answer

A lasting answer (test command, rule, name of a test account variable) goes to `.yolo-merge.md`, or to `.yolo-merge/env.yml` if that file already exists. `preview_backend` and `backend` are answers worth keeping too. They go in `env.yml` only, and count once they are on the base branch. Show the change as a diff and write it only on a yes. Write names only, never values.
