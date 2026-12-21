"""Build plugins/yolo-merge/ (Claude directory) and plugins-openai/yolo-merge/ plus its ZIP (ChatGPT and Codex directory).

The directory version carries only the yolo-merge skill and the /yolo command: no MCP server
(the Claude directory takes local MCP servers only from Verified organizations) and no service promotion.
Skill and command are copied from the repo root; a test checks they match.
"""
import json, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'plugins', 'yolo-merge')
PLUGIN_VERSION = '0.7.0'  # bump for every directory resubmission
DESC = ("YOLO or no YOLO? Claude reads your branch's diff and answers fixed reviewer questions with probabilities: the verdict, "
        "risk by area, likely bug types pinned to file and line, and the skill to run on each hotspot. Then it acts as the QE: it decides what to test, runs a test plan "
        "through your test runner CLI or its own browser and reports bugs and coverage with proof. "
        "The panel and the in-session QE pass run locally with git. The plugin also describes a QE factory that lives in the repository: it builds the product in a cloud sandbox, "
        "runs the plan, marks up screenshots and posts a check run. A skill and a /yolo command.")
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
    shutil.copy(os.path.join(SRC, 'SECURITY.md'), os.path.join(OUT, 'SECURITY.md'))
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
- QE route: sorts the change into frontend only, backend only or full flow, and loads that playbook. Frontend: every UI state with worst-case mock data, layout shift on a slow connection, a UI critique. Backend: every caller, a contract diff, old clients and data, deploy order. Full flow: the seam between front and back end first, then both.
- QE pass: maps each change to the behaviors it can alter, then picks scenarios by verdict and bug type (wrong role, hostile input, concurrent calls, shared state, boundaries, old request shapes, migration up and down). Code scenarios run with the repo's own tests; screen scenarios run through your test runner CLI, the agent's own browser and computer use, or the QE factory. Every pass and every bug needs a machine check and saved evidence, and each bug comes with a card: steps, expected, actual, snapshot and evidence.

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

The plugin itself runs in your Claude Code session on your local git checkout. It sends nothing to any other service and installs nothing. The QE factory is separate: it lives in the repository, not in the plugin, and you start it yourself. It builds the product in a cloud sandbox, so it sends code and screenshots out and writes a check run. The plugin only describes it.

License: MIT.
""")


OPENAI_OUT = os.path.join(ROOT, 'plugins-openai', 'yolo-merge')
OPENAI_SHORT = 'YOLO or no YOLO?'
OPENAI_LONG = (
    "Reads your branch's diff and answers fixed reviewer questions with probabilities, then tests the change.\n\n"
    "You get:\n\n"
    "\u2022 YOLO or NO YOLO: merge it, merge after a skim, read it line by line, or do not merge.\n\n"
    "\u2022 Risk by area: auth, payments, data and migrations, API contract, concurrency, infra, dependencies, UI.\n\n"
    "\u2022 Hotspots: likely bug types pinned to file and line.\n\n"
    "\u2022 QE route: frontend only, backend only or full flow, each with its own playbook (UI states and mock data, callers and backward compatibility, or the seam between them).\n\n"
    "\u2022 QE pass: the verdict sets the test depth. It maps each change to the behaviors it can alter and writes a test plan that runs through your test runner CLI or the agent's own browser and computer use. Every pass and every bug comes back with proof: a machine check plus screenshots, video or logs. You get the bugs found and a coverage map.\n\n"
    "The plugin itself runs locally with git and sends nothing to any other service. The QE factory it describes is a separate run you start, in a cloud sandbox.")

def sync_openai():
    """Portable plugin for the ChatGPT and Codex directory: plugin.json at the root, skills only (no commands, no hooks)."""
    import zipfile
    if os.path.isdir(OPENAI_OUT):
        shutil.rmtree(OPENAI_OUT)
    os.makedirs(OPENAI_OUT)
    SRC = os.path.join(ROOT, 'plugins-src', 'yolo-merge')
    shutil.copytree(os.path.join(SRC, 'skills'), os.path.join(OPENAI_OUT, 'skills'))
    shutil.copy(os.path.join(ROOT, 'LICENSE'), os.path.join(OPENAI_OUT, 'LICENSE'))
    os.makedirs(os.path.join(OPENAI_OUT, 'assets'))
    shutil.copy(os.path.join(ROOT, 'assets', 'logo.png'), os.path.join(OPENAI_OUT, 'assets', 'logo.png'))
    dump(os.path.join(OPENAI_OUT, 'plugin.json'), {
        '$schema': 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
        'name': 'yolo-merge', 'version': PLUGIN_VERSION, 'description': DESC.replace(' A skill and a /yolo command.', '').replace('Claude reads', 'Reads'),
        'author': {'name': 'Huy Tieu', 'url': 'https://github.com/huytieu'},
        'homepage': LINKS['homepage'], 'repository': LINKS['repository'], 'license': 'MIT',
        'keywords': ['code-review', 'pull-request', 'merge', 'risk', 'qe', 'testing'],
        'extensions': {'com.openai': {'interface': {
            'displayName': 'yolo-merge', 'shortDescription': OPENAI_SHORT, 'longDescription': OPENAI_LONG,
            'developerName': 'Huy Tieu', 'category': 'Coding', 'capabilities': [],
            'defaultPrompt': ['Can I yolo merge this branch?', 'What should I test before merging this branch?'],
            'websiteURL': LINKS['homepage'], 'supportURL': LINKS['supportUrl'],
            'privacyPolicyURL': LINKS['privacyPolicyUrl'], 'termsOfServiceURL': LINKS['termsOfServiceUrl'],
            'logo': './assets/logo.png', 'composerIcon': './assets/logo.png'}}}})
    os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
    zpath = os.path.join(ROOT, 'dist', f'yolo-merge-openai-{PLUGIN_VERSION}.zip')
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for base, _, files in os.walk(OPENAI_OUT):
            for f in sorted(files):
                full = os.path.join(base, f)
                z.write(full, os.path.relpath(full, OPENAI_OUT))
    return zpath

if __name__ == '__main__':
    sync()
    print('synced', OPENAI_OUT, '->', sync_openai())
    print('synced', OUT)
