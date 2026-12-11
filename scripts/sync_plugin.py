"""Build plugins/yolo-merge/: the small folder the Claude and Codex directories scan.

The directory version carries only the yolo-merge skill and the /yolo command: no MCP server
(the Claude directory takes local MCP servers only from Verified organizations) and no service promotion.
Skill and command are copied from the repo root; a test checks they match.
"""
import json, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'plugins', 'yolo-merge')
DESC = ("YOLO or no YOLO? Decision models read your branch's diff in about a second and return the verdict, "
        "risk by area and likely bug types pinned to file and line, with the skill to run on each hotspot. A skill and a /yolo command.")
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
    shutil.copytree(os.path.join(ROOT, 'skills', 'yolo-merge'), os.path.join(OUT, 'skills', 'yolo-merge'))
    shutil.copytree(os.path.join(ROOT, 'commands'), os.path.join(OUT, 'commands'))
    shutil.copytree(os.path.join(ROOT, 'assets'), os.path.join(OUT, 'assets'))
    shutil.copy(os.path.join(ROOT, 'LICENSE'), os.path.join(OUT, 'LICENSE'))
    v = json.load(open(os.path.join(ROOT, 'packages', 'yolo-merge', 'package.json')))['version']
    author = {'name': 'Huy Tieu', 'url': 'https://github.com/huytieu'}
    kw = ['code-review', 'pull-request', 'merge', 'risk', 'yolo', 'decision-model']
    dump(os.path.join(OUT, '.claude-plugin', 'plugin.json'), {
        'name': 'yolo-merge', 'displayName': 'yolo-merge', 'version': v, 'description': DESC,
        'author': author, 'license': 'MIT', 'keywords': kw, **LINKS})
    codex = json.load(open(os.path.join(ROOT, '.codex-plugin', 'plugin.json')))
    codex.update({'name': 'yolo-merge', 'version': v, 'description': DESC, 'keywords': kw, 'homepage': LINKS['homepage']})
    i = codex['interface']
    i['displayName'] = 'yolo-merge'
    i['longDescription'] = i['longDescription'].split('\n\nLocal diffs')[0] + "\n\nLocal diffs go to a decision model on OpenRouter with your own OPENROUTER_API_KEY. Nothing goes to decision.land."
    i['defaultPrompt'] = ['Can I yolo merge this branch?', 'Run yolo-merge on owner/repo#123 and tell me where to look first.']
    dump(os.path.join(OUT, '.codex-plugin', 'plugin.json'), codex)
    open(os.path.join(OUT, 'README.md'), 'w').write(f"""# yolo-merge (v{v})

YOLO or no YOLO? The `/yolo` command and the `yolo-merge` skill run decision models on your branch's diff in about a second. They print the verdict (YOLO or NO YOLO), risk by area, likely bug types with file and line, and the skill to run on each hotspot. Your agent then reads those lines first.

The command runs `npx -y yolo-merge` (npm package `yolo-merge`, MIT). It needs `OPENROUTER_API_KEY`; get one at https://openrouter.ai/keys .

## Real results

![yolo-merge on grafana/grafana#134997](assets/yolo-demo.gif)

grafana/grafana#134997 ("Authz: Honor existing alerting config permissions") was merged on 2026-10-16 and reverted in grafana/grafana#135224. yolo-merge returns NO YOLO, with auth/permissions at 1.00, in about half a second, for $0.0002.

![Replay results on 200 merged public PRs](assets/yolo-results.gif)

Replay on 200 merged public PRs from 17 large open-source repos (100 later reverted or fixed, 100 clean), default model Gemini Decision 1:

| | Reverted PRs | Clean PRs |
|---|---|---|
| NO YOLO | 59% | 34% |
| YOLO · merge it | 1% | 3% |

Median 0.58 s per PR, $0.16 for all 200. A reverted PR almost never gets YOLO; a NO YOLO is a pointer for where to read first, not proof of a bug. Method, data and the two other models: https://decision.land/pr/ and `bench/pr-replay/` in the source repo.

## Data

Your diff goes from your machine to a decision model on OpenRouter (Gemini Decision by default) under your own key. decision.land receives nothing and keeps nothing.

## Attribution in results

The panel header reads `yolo-merge · decision.land`, and the `--markdown` output ends with a link to https://decision.land/pr/ . decision.land is the open project that builds this check and publishes its benchmark on 350 public PRs. The results carry no ads, affiliate links or offers.

Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
""")

if __name__ == '__main__':
    sync()
    print('synced', OUT)
