---
description: De-risk the current branch or a PR in seconds: go or no-go, risk by area, hotspots with the skill to run
argument-hint: "[base-branch | owner/repo#123]"
---

Run the decision.land PR check and act on it, following the `derisk-pr` skill.

- With no argument: `npx -y decision-model-leaderboard pr --local`
- With a branch name: `npx -y decision-model-leaderboard pr --local $ARGUMENTS`
- With `owner/repo#123`: `npx -y decision-model-leaderboard pr $ARGUMENTS`

Show the printed panel to the user in a code block, then follow "Act on it" in the skill.
