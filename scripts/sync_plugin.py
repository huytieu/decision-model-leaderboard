"""Build plugins/yolo-merge/: the small folder the Claude and Codex directories scan.

The directory version carries only the yolo-merge skill and the /yolo command: no MCP server
(the Claude directory takes local MCP servers only from Verified organizations) and no service promotion.
Skill and command are copied from the repo root; a test checks they match.
"""
import json, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'plugins', 'yolo-merge')
PLUGIN_VERSION = '0.3.0'  # bump for every directory resubmission
DESC = ("YOLO or no YOLO? Claude reads your branch's diff and answers fixed reviewer questions with probabilities: the verdict, "
        "risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Runs locally with git. A skill and a /yolo command.")
LINKS = {
    'homepage': 'https://decision.land/pr/',
    'repository': 'https://github.com/huytieu/decision-model-leaderboard',
    'privacyPolicyUrl': 'https://decision.land/privacy/',
    'termsOfServiceUrl': 'https://decision.land/terms/',
    'supportUrl': 'https://github.com/huytieu/decision-model-leaderboard/issues',
}

def dump(path, d):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(d, f, indent=2); f.write('\n')

def sync():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    # Directory build: local-only skill (git diff + Claude's own review), no package, no network.
    SRC = os.path.join(ROOT, 'plugins-src', 'yolo-merge')
    shutil.copytree(os.path.join(SRC, 'skills'), os.path.join(OUT, 'skills'))
    shutil.copytree(os.path.join(SRC, 'commands'), os.path.join(OUT, 'commands'))
    # No image files: the directory refuses images it cannot check. The README links to them in the repo.
    shutil.copy(os.path.join(ROOT, 'LICENSE'), os.path.join(OUT, 'LICENSE'))
    v = PLUGIN_VERSION
    author = {'name': 'Huy Tieu', 'url': 'https://github.com/huytieu'}
    kw = ['code-review', 'pull-request', 'merge', 'risk', 'yolo', 'decision-model']
    dump(os.path.join(OUT, '.claude-plugin', 'plugin.json'), {
        'name': 'yolo-merge', 'displayName': 'yolo-merge', 'version': v, 'description': DESC,
        'author': {'name': 'Huy Tieu'}, 'license': 'MIT', 'keywords': kw, **LINKS})
    # No Codex manifest here: the Claude directory flags any web address outside plugin.json link fields.
    open(os.path.join(OUT, 'README.md'), 'w').write(f"""# yolo-merge (v{v})

YOLO or no YOLO? Run /yolo on a branch. Claude reads the diff and answers a fixed set of reviewer questions with probabilities. It prints one panel with the verdict, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then it reads those lines first.

## What it checks

- Verdict: YOLO, merge it; YOLO after a skim; NO YOLO, read it line by line; or NO YOLO, do not merge.
- Risk by area: auth, payments, data and migrations, API contract, concurrency, infra and CI, dependencies, UI.
- Hotspots: missing authz, injection, race, null handling, off by one, breaking API, unsafe migration, swallowed error, performance, secret leak. Each has a file and line range and the review skill to run.
- Tests needed.

## Example

```
╭─ yolo-merge  feature/admin-routes vs main
│ Adds two admin routes
│
│ ✗ NO YOLO · do not merge  62%
│
│ Risk by area
│ auth/permissions  ████████████████  1.00  demo/admin.js
│ data/migrations   ███████████████░  0.97  demo/admin.js
│
│ Hotspots
│ injection            0.90  demo/admin.js:5-8    → /security-review
│ missing authz check  0.85  demo/admin.js:10-13  → /security-review
│
│ Tests needed  0.80
╰─ 1 file · 2 hunks
```

## Results

The same reviewer questions, answered by a decision model on 200 merged public pull requests from 17 open-source repositories (100 later reverted, 100 clean), flagged NO YOLO on 59% of the reverted ones and 34% of the clean ones, and gave YOLO to 1% of the reverted ones. The plugin homepage has the method, the data and an animated demo.

## Data

Everything runs in your Claude Code session on your local git checkout. The plugin sends nothing to any other service and installs nothing.

License: MIT.
""")



if __name__ == '__main__':
    sync()
    print('synced', OUT)
