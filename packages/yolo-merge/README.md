# yolo-merge

![yolo-merge demo](https://raw.githubusercontent.com/huytieu/decision-model-leaderboard/main/assets/yolo-demo.gif)

YOLO or no YOLO? Decision models read your branch's diff in about a second and print the verdict, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot.

```bash
npx -y yolo-merge                 # current branch against its base
npx -y yolo-merge main --json     # pick the base, JSON output
npx -y yolo-merge owner/repo#123  # a public GitHub PR (needs gh)
```

```
╭─ yolo-merge · decision.land  grafana/grafana#134997
│ Authz: Honor existing alerting config permissions
│
│ ✗ NO YOLO · read it line by line  58%
│
│ Risk by area
│ auth/permissions  ████████████████  1.00  pkg/services/authz/rbac/mapper.go
│ API contract      ██████░░░░░░░░░░  0.35  pkg/services/authz/rbac/mapper.go
╰─ 0.5 s · 3 hunks · $0.00018 · subq-snap-1.3
```

That PR was merged and then reverted in grafana/grafana#135224.

Local diffs go from your machine to a decision model on OpenRouter with your own `OPENROUTER_API_KEY`. Nothing goes to decision.land.

The panel header and the `--markdown` footer name decision.land, the open project that builds this check and its benchmark (350 public PRs: https://decision.land/pr/). There are no ads or affiliate links.

Claude Code and Codex plugin, with a `/yolo` command: https://github.com/huytieu/decision-model-leaderboard/tree/main/plugins/yolo-merge . MIT.
