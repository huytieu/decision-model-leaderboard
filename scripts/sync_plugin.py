"""Build plugins/decision-land/: the small folder the Claude and Codex directories scan.

The repo is too large for the directory's validator, so the plugin ships from this subfolder.
Skills, commands and manifests are copied from the repo root; run this after editing them (a test checks they match).
"""
import json, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'plugins', 'decision-land')

def sync():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    for d in ['skills', 'commands', 'assets', '.claude-plugin', '.codex-plugin']:
        shutil.copytree(os.path.join(ROOT, d), os.path.join(OUT, d))
    os.remove(os.path.join(OUT, '.claude-plugin', 'marketplace.json'))
    # No .mcp.json: the Claude directory accepts local MCP servers only from Verified organizations.
    # The MCP server stays available with `claude mcp add decision-models -- npx -y decision-model-leaderboard mcp`.
    for f in ['LICENSE']:
        shutil.copy(os.path.join(ROOT, f), os.path.join(OUT, f))
    v = json.load(open(os.path.join(ROOT, 'package.json')))['version']
    open(os.path.join(OUT, 'README.md'), 'w').write(f"""# Decision Land plugin (v{v})

YOLO or no YOLO? The `/yolo` command and the `yolo-merge` skill run decision models on your branch's diff in about a second. They print the verdict (YOLO or NO YOLO), risk by area, likely bug types with file and line, and the skill to run on each hotspot. The `decision-models` skill and MCP server pick and call the right decision model for classify, route, gate, score and moderate jobs.

The command runs `npx -y decision-model-leaderboard yolo`. Local diffs go from your machine to a decision model on OpenRouter with your own `OPENROUTER_API_KEY`; decision.land receives nothing. The MCP server is not part of this plugin; add it with `claude mcp add decision-models -- npx -y decision-model-leaderboard mcp`.

Benchmark on 350 public PRs, method and data: https://decision.land/pr/ . Source: https://github.com/huytieu/decision-model-leaderboard . Privacy: https://decision.land/privacy/ . License: MIT.
""")

if __name__ == '__main__':
    sync()
    print('synced', OUT)
