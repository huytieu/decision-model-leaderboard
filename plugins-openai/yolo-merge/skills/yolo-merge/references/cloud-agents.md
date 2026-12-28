# Cloud agents and other agents

The goal: the panel works inside another coding agent or a cloud agent, where nothing from the user's plugin setup comes along.

It needs three things: this skill, the base branch with enough history, and, in a task nobody watches, the rules for "Nobody there" in `references/after-the-panel.md`. It needs no key and no account, and the panel needs no network.
## Which host
Ask which host only when the user has not said. Set up and report each host on its own: one that works says nothing about another. A host that is not in this table gets the same committed folder, marked "not tested": ask which folder it reads skills from.

| Host | How it gets the skill | State |
|---|---|---|
| Claude Code cloud sessions, first choice | No commit: the user adds the plugin to their Claude account and starts a new session | Documented for account plugins. Not tested with yolo-merge |
| Claude Code cloud sessions, second | A committed copy in `.claude/skills/yolo-merge/` | Documented: skills committed to the repo load. Not tested with yolo-merge |
| Codex | A committed copy in `.agents/skills/yolo-merge/` | Documented for the app, the command line and the editor extension. Codex cloud: not tested |
| Cursor, local or cloud agents | A committed copy in `.cursor/skills/yolo-merge/` | Its docs name this folder for automations. Not tested |

A plugin turned on only on the user's machine is not in a cloud session, and neither is a marketplace listed in the repo's `.claude/settings.json`. A thread inside a Claude project can skip repo skills. Never put the folder into another agent's home folder unasked.
## Add the copy
1. Check the target. If `git check-ignore -q <folder>/SKILL.md` exits 0, git ignores it: say so and stop. If the folder exists, show the change with `git diff --no-index <folder> <this skill's folder>` in place of a new copy.
2. Show the findings and the files to add, then ask for one yes.
3. On a branch, copy this skill's folder, the one that holds `SKILL.md`, as it is.
4. Name the plugin version in the commit message. It is `version` in `.claude-plugin/plugin.json`, two folders above this skill. Not there: write "version unknown".
5. The user commits, or approves the commit. A cloud task clones from the remote, so the commit must be pushed to a branch the task starts from. The user decides about the push.

The copy is fixed. A cloud task never fetches instructions at run time. It holds the skill only, so `/yolo-merge:yolo` does not come with it: the user asks in plain words, or types `/yolo-merge`. The `bug-finder` agent does not come with it either: a general subagent does the review, or this agent when the host has no subagents. To check its age, compare it with the installed skill and offer an update as a diff.
## Base branch in the cloud
A cloud clone can be shallow and hold one branch only. In the cloud task, run checks 1 and 2 from `references/setup.md`. With no merge base, ask before you fetch. With nobody there, fetch only if the task or the committed copy's instructions allow it, else print "could not check".

`<remote>` is the name that `git remote` prints.
1. Shallow: `git fetch --unshallow <remote>`
2. Base still not there: `git fetch <remote> <base>:refs/remotes/<remote>/<base>`
3. Use `<remote>/<base>` as the base. Still no merge base, or no network: print "could not check" with the reason. Never print a verdict.
## Prove it
The user starts one cloud task and asks "can I yolo merge this". That task runs checks 1 and 2, then prints the panel with no further prompt. Then print this, with one row from the table:

```
╭─ yolo-merge setup  <repo folder>
│ <row>
╰─ <last line>
```

| Seen | `<row>` | `<last line>` |
|---|---|---|
| A panel from the task | `✓ cloud agents   on · <host> showed a panel` | `next: check in the cloud as here` |
| No panel, even after "done": ask what the task printed | `? cloud agents   added, not proved` | `next: in a cloud task, ask "can I yolo merge this"` |
| The task found no merge base | `? cloud agents   no merge base in the task` | `do: in that task, reply "fetch"` |

Do not leave a watcher running.
## In a cloud task
- Run the check after the build, and before a push or a pull request.
- Start tests only when the task asks for them. Find the test command first (`references/setup.md`, check 6). Then run the repo's own tests through `scripts/record.mjs`.
- A case that cannot run there reads not tested, with one remedy, such as `reply with the command that runs the tests`.
- Follow "Nobody there" in `references/after-the-panel.md`.
- A cloud task and other hosts have no push check, so the panel before the push is the rule. The gate on the server is the `yolo-merge` GitHub check, once a repo owner requires it.
## Remove
Delete the folder in a commit. For the account route, the user removes the plugin from their Claude account.
