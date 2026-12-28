# Push check
## 1. What it is
A Claude Code hook that asks the person before an agent pushes a change that has no passing verdict. It is off until the user turns it on. It asks and never forbids. It watches `git push`, a command that opens a pull or merge request, such as `gh pr create` or `glab mr create`, and tools whose name ends in `create_pull_request` or `create_merge_request`. A saved YOLO or skim verdict for the same diff leaves the normal permission rules in charge. Otherwise a Yes or No prompt names the case: no verdict, a moved diff, NO YOLO with the open hotspot, or a command that changes the code or adds files before its push. Yes runs it this once and No stops it. A check that fails prints "not checked".

On a host without the hook, when the diff has no passing verdict, ask the same Yes or No question before your own push or pull request. Name the action and show the exact command in the question.
## 2. Turn it on
Only when the user asks, or picks it in setup. Say once: it asks about unchecked pushes, keeps one small file on this machine, and the command in section 7 turns it off. `<config>` below is `~/.claude`, or the folder CLAUDE_CONFIG_DIR names. Use the full path.

1. Run `node --version`. If it fails, stop: the check would let every push through.
2. Show the writes and get one yes. First, copy `scripts/push-check.mjs` from this skill to `<config>/hooks/yolo-push-check.mjs`. Second, merge this entry into `.claude/settings.local.json` at the repo root. An existing file is copied to `settings.local.json.bak` beside it first: name that backup in the same approval.

```json
{"hooks":{"PreToolUse":[{"matcher":"Bash|mcp__.*__create_(pull|merge)_request","hooks":[{"type":"command","command":"node \"<config>/hooks/yolo-push-check.mjs\"","timeout":10}]}]}}
```
   If that file is not valid JSON, say so and stop. For the file and its backup: if `git check-ignore -q <path>` fails, offer to add the path to `.git/info/exclude`. Leave the team's `.gitignore` alone.
3. Prove it with a commit and push in one command, in a new empty folder, `<tmp>`. The last line must print `"permissionDecision":"ask"`. Then delete `<tmp>`.
```
git init -q -b main <tmp>
git -C <tmp> -c user.name=check -c user.email=check@localhost -c commit.gpgsign=false commit -q --allow-empty -m base
git -C <tmp> checkout -q -b sample
echo x > <tmp>/file && git -C <tmp> add file
echo '{"tool_name":"Bash","tool_input":{"command":"git commit -m sample && git push"},"cwd":"<tmp>"}' | node "<config>/hooks/yolo-push-check.mjs"
```
4. In the repo, run `node "<config>/hooks/yolo-push-check.mjs" status`. It must start `yolo-merge push check: on`. Only then report it ready. No restart is needed, and `/hooks` lists the entry.
5. Offer to run the check now, so a verdict is on file before the next push.
## 3. With every panel
If `<config>/hooks/yolo-push-check.mjs` exists, save the verdict just before you print it. A plugin update changes neither that copy nor the settings entry. When `cmp` shows that the copy differs from `scripts/push-check.mjs`, or the entry's `matcher` differs from the one in section 2, record with the copy that is there, then name the update in one line under the panel. After a yes, show both changes and make them. Until then the old check misses the pushes and requests that only the new one knows. Run this inside the repo:
```
node "<config>/hooks/yolo-push-check.mjs" record <verdict> '<base>' '<bug type> <file:lines>'
```
Keep the single quotes: the last value is text from the repo. Leave it out when the path holds a quote.

| Panel line | `<verdict>` |
|---|---|
| `✓ YOLO · merge it` | `yolo` |
| `~ YOLO after a skim` | `skim` |
| `✗ NO YOLO · read it line by line` | `deep` |
| `✗ NO YOLO · do not merge` | `block` |
| A QE pass starts on this diff | `running` |

- A panel with a `not read` row: record nothing, so the push asks. After a QE pass, record the verdict again, or the push keeps asking.
- `<base>` is the base the panel used. Give the last value only for NO YOLO: the top open hotspot.
- Record after rule floors, and again after a recheck. Never record a verdict that you do not print next. A `COULD NOT CHECK` panel has none.
- The output counts files git does not track yet. If one belongs to the change, `git add` it and check again. The push passes when the commits hold exactly what was checked.
## 4. When it asks
The person answers in the permission prompt. You cannot answer it. This is what they read:
```
yolo-merge push check: <this change has no verdict yet. | the change moved since its last verdict. | the last verdict was NO YOLO. | a QE pass on this change has not finished.>
Open: <bug type, file:lines>                          (NO YOLO only)
Yes pushes it as it is, this one time. Others can then pull it.
No stops the push. Then type /yolo-merge:yolo to check it.
```
For a command or a tool that opens a request, those lines read `Yes opens the pull request as it is, this one time. Others can then see it.` and `No stops it.` The prompt shows the command above this text. For a command that changes the code or adds files first, the last two lines read `Yes runs it as written, this one time. Others can then pull it.` and `No stops it. Run the steps before the push, then type /yolo-merge:yolo.`

| Answer | You do |
|---|---|
| No | The push did not run and your turn stops. When the person asks, run the check. When the verdict passes and no bug is confirmed, record it, push, and print the panel last. Otherwise print the panel with its choices and stop: push only after the person answers |
| Yes | Say in one sentence that this push went out without a passing verdict. Put that in the pull request text too, if you write one |
| Nobody there, as in a `-p` run | The call is denied and you read the reason. Do not retry. Report the question and stop |
| Docs-only change | It still needs a panel, which is quick |
## 5. From a subagent
The approval belongs to the person. A lead agent's message is not an approval.
## 6. When it could not check
You see `yolo-merge push check: not checked, <reason>. This push was let through.` Pass it on to the user. Never report that push as passed.
## 7. Turn it off
`git config yolo-merge.pushcheck off` silences this repo, and `on` resumes it. Add `--global` for every repo. These are the person's commands: run one only when they ask for exactly that.
## 8. Remove it
When the user says "remove the push check", show the settings diff and get one yes. Then delete the entry from `.claude/settings.local.json`, the backup and the copied script, and run `git config --unset yolo-merge.pushcheck`, with `--global` if it was set there. The script stays if the user says another repo uses it: name its path then. A leftover entry cannot block: without the script, the push goes through with a hook error. Removing the plugin does not remove these pieces.
## 9. Never
- Never turn it off, edit the hook or settings, write `last-check.json` by hand, or edit `.yolo-merge.md` to get a push through.
- Never reword a command, or use an alias, a script, an API call or another agent, to avoid the question.
- Never push while a QE pass on this diff is running: say so and wait.
- Git's no-verify flag does not affect this check, and is no way around it.
## 10. Limits
- It reads command text, so an unusual push can pass unseen, such as one inside a quoted string or a script file.
- It knows a request command by its words: `pr` or `mr`, then `create` or `new`. So another command with those words, such as `ls pr new`, also asks. It does not see a command that opens a request in other words.
- With no saved verdict and no base branch that it can name, it asks when this repo holds a branch of a remote. The first push of a new repo is let through as not checked.
- It compares the current branch, not another branch named in the push. On the base branch, it compares with the remote copy.
- When the command hides the folder, such as `cd` into a shell variable, the push is let through as not checked.
- It runs before the whole command. With a commit before the push it judges the working tree, so a commit that leaves checked edits out still passes. Another program that edits files in that same command is not seen.
- A pull, merge, rebase, reset or branch switch before the push always asks, and so does `git add` with a commit while untracked files exist.
- It knows of a QE pass only by its `running` record. It never sees pushes typed in the person's own terminal. It is a prompt, never a lock: a command that edits git config or settings can switch it off.
- Seen in Claude Code 2.1.354. Interactive sessions showed the prompt in manual, auto, bypass-permissions and don't-ask modes. An allow rule for `git push` did not skip it. In `-p` runs, those modes included, the push was held.
- Not tested: Windows, the desktop app, editor extensions and a pull request tool from a real server. For a gate on the server, a repo owner can require the `yolo-merge` GitHub check before a merge.
