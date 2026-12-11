"""Build plugins/yolo-merge/: the small folder the Claude and Codex directories scan.

The directory version carries only the yolo-merge skill and the /yolo command: no MCP server
(the Claude directory takes local MCP servers only from Verified organizations) and no service promotion.
Skill and command are copied from the repo root; a test checks they match.
"""
import json, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'plugins', 'yolo-merge')
PLUGIN_VERSION = '0.2.1'  # bump for every directory resubmission
DESC = ("YOLO or no YOLO? Claude reads your branch's diff and answers fixed reviewer questions with probabilities: the verdict, "
        "risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Runs locally with git. A skill and a /yolo command.")
LINKS = {
    'homepage': 'https://decision.land/pr/',
    'repository': 'https://github.com/huytieu/decision-model-leaderboard',
    'privacyPolicyUrl': 'https://decision.land/privacy/',
    'termsOfServiceUrl': 'https://decision.land/terms/',
    'supportUrl': 'https://github.com/huytieu/decision-model-leaderboard/issues',
    'documentationUrl': 'https://github.com/huytieu/decision-model-leaderboard/tree/main/plugins/yolo-merge',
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
    # Only the logo: the directory refuses images it cannot check (GIFs); the README links to them in the repo.
    os.makedirs(os.path.join(OUT, 'assets'))
    shutil.copy(os.path.join(ROOT, 'assets', 'logo.png'), os.path.join(OUT, 'assets', 'logo.png'))
    shutil.copy(os.path.join(ROOT, 'LICENSE'), os.path.join(OUT, 'LICENSE'))
    v = PLUGIN_VERSION
    author = {'name': 'Huy Tieu', 'url': 'https://github.com/huytieu'}
    kw = ['code-review', 'pull-request', 'merge', 'risk', 'yolo', 'decision-model']
    dump(os.path.join(OUT, '.claude-plugin', 'plugin.json'), {
        'name': 'yolo-merge', 'displayName': 'yolo-merge', 'version': v, 'description': DESC,
        'author': author, 'license': 'MIT', 'keywords': kw, **LINKS})
    codex = json.load(open(os.path.join(ROOT, '.codex-plugin', 'plugin.json')))
    codex.update({'name': 'yolo-merge', 'version': v, 'description': DESC, 'keywords': kw, 'homepage': LINKS['homepage']})
    i = codex['interface']
    i['displayName'] = 'yolo-merge'
    i['longDescription'] = i['longDescription'].split('\n\nLocal diffs')[0].replace('Decision models read your diff and answer', 'Your agent reads the diff with git and answers') + "\n\nRuns locally with git. Nothing is sent anywhere."
    i['defaultPrompt'] = ['Can I yolo merge this branch?', 'Run yolo-merge on owner/repo#123 and tell me where to look first.']
    dump(os.path.join(OUT, '.codex-plugin', 'plugin.json'), codex)
    open(os.path.join(OUT, 'README.md'), 'w').write(f"""# yolo-merge (v{v})

YOLO or no YOLO? Run `/yolo` on a branch. Claude reads the diff with git and answers a fixed set of reviewer questions with probabilities. It prints one panel: the verdict, risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then it reads those lines first.

![yolo-merge panel](https://raw.githubusercontent.com/huytieu/decision-model-leaderboard/main/assets/yolo-demo.gif)

## What it checks

- **Verdict:** YOLO · merge it, YOLO after a skim, NO YOLO · read it line by line, or NO YOLO · do not merge.
- **Risk by area:** auth, payments, data and migrations, API contract, concurrency, infra and CI, dependencies, UI.
- **Hotspots:** missing authz, injection, race, null handling, off by one, breaking API, unsafe migration, swallowed error, performance, secret leak, each with `file:lines` and `/security-review` or `/code-review`.
- **Tests needed.**

## Results

![Replay results on 200 merged public PRs](https://raw.githubusercontent.com/huytieu/decision-model-leaderboard/main/assets/yolo-results.gif)

The same questions, answered by a decision model on 200 merged public PRs from 17 open-source repos (100 later reverted, 100 clean): NO YOLO on 59% of reverted PRs and 34% of clean ones; YOLO on 1% of reverted ones. The demo above is grafana/grafana#134997, merged and then reverted in #135224. Method and data: https://decision.land/pr/ .

## Data

Everything runs in your Claude Code session with `git diff`. The plugin sends nothing to any other service and installs nothing.

Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
""")


if __name__ == '__main__':
    sync()
    print('synced', OUT)
