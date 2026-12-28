# No verdict
For a change that could not be read, or no change at all. Print only this shape, with the values that fit:
```
╭─ yolo-merge  feat/session-ttl vs ?
│ ? COULD NOT CHECK · no base branch found
│ tried            origin/HEAD, main, master
│ means            no verdict, so do not read this as a pass
╰─ do: /yolo-merge:yolo <base branch>
```
Leave out the `tried` and `means` rows when they add nothing. The other cases:

| Case | First row | Last row |
|---|---|---|
| Outside git | `? COULD NOT CHECK · this folder is not a git repo` | `do: open this session in the repo` |
| Shallow clone with no merge base. In a cloud task, first follow "Base branch in the cloud" in `references/cloud-agents.md` | `? COULD NOT CHECK · history stops before the base` | `do: reply "fetch" and I get it from the remote` |
| Diff unreadable | `? COULD NOT CHECK · git could not print the diff` | `do: fix the git error above, then /yolo-merge:yolo` |
| Nothing changed | `- NOTHING TO CHECK · this branch matches main` | `next: change something, then /yolo-merge:yolo` |
