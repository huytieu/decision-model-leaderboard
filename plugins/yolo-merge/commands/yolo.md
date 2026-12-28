---
description: YOLO or no YOLO? Verdict, risk by area and hotspots for the current branch, plus setup and recheck
argument-hint: "[base-branch | setup | preview | here | cloud | tunnel | again | show | question]"
---

Load the yolo-merge skill first and follow it. The paths below are inside that skill's folder: read them with the file tool, never search the disk for them and never `cd` there. In every `next:` and `do:` line, write the command name this host lists, such as `/yolo-merge:yolo`. Pass on everything the user typed after the command.

| Typed | Do |
|---|---|
| Nothing, or a branch name | The check, steps 1 to 4 of the skill, with that branch as the base |
| `preview`, `here`, `cloud` or `tunnel`, alone or after a branch | The check, then its screen cases on that target, `references/screen-targets.md`. The word names the target. `cloud`, `tunnel` and any fork still wait for a yes |
| `setup`, or a request to check, turn on or off, or remove a part, or add AI Runner (a command that takes a plain-language case and drives a browser) | `references/setup.md` |
| Starts with `again`, `show`, `skip`, `fix` or `start over` | `references/after-the-panel.md` |
| `qe` | The QE factory. Run the readiness checks in `references/qe-factory.md`, section 2, say what a run sends and costs, and wait for a yes. The word alone never starts a run |
| Anything else | An area or a question. See the table at the top of the skill |

If one word is both a branch name and a word above, ask which the user means. For a check, print the panel in a code block, then follow "Act on it" in the skill.
