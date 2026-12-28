"""The /pr/ page: the decision.land PR review GitHub App. Install link, a sample check, replay numbers, privacy and price.

The replay numbers come from bench/pr-replay/summary.json when it exists; the page says "running" until then.
"""
import html, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout

esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_SLUG = 'yolo-merge-check'
APP_LIVE = True  # yolo-merge-check registered 2026-12-11
INSTALL = f'https://github.com/apps/{APP_SLUG}/installations/new' if APP_LIVE else f'https://github.com/{layout.REPO}/issues/new?title=GitHub+App+early+access&body=Repo+(owner/name)%3A%0APublic+or+private%3A%0A'
PRICE = '$19 per org per month'

CSS = """
.prh{display:grid;gap:28px;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);align-items:start;margin:8px 0 36px}
@media (max-width:860px){.prh{grid-template-columns:1fr}}
.prh h1{font-size:clamp(32px,4.2vw,48px);line-height:1.05;margin:0 0 14px}
.prcta{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 8px}
.ghbtn{display:inline-flex;align-items:center;gap:8px;background:#1f2328;color:#fff;border:2px solid #1f2328;padding:11px 16px;font-weight:700;text-decoration:none;border-radius:6px}
.ghbtn svg{fill:#fff}
.ghbtn.alt{background:#fff;color:#1f2328}
.ghbtn.alt svg{fill:#1f2328}
.installed{border:3px solid #1a7f37;background:#dafbe1;color:#0f3d1c;padding:12px 16px;margin:16px 0}
.ck{font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;border:1px solid #d1d9e0;border-radius:6px;background:#fff;color:#1f2328;overflow:hidden}
.ck .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #d1d9e0;background:#f6f8fa}
.ck .hd b{flex:1;min-width:0}
.ck .st{font-weight:700;white-space:nowrap}
.ck .st.no{color:#d1242f}.ck .st.go{color:#1a7f37}
.ck .bd{padding:10px 12px;display:grid;gap:10px}
.ck table{border-collapse:collapse;width:100%;border:0;box-shadow:none;margin:0;background:none}
.ck tr,.ck td{border:0;background:none}
@media (max-width:560px){.ck td.f{display:none}}
.ck td{padding:2px 6px 2px 0;vertical-align:top}
.ck td.p{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ck code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;background:#f6f8fa;padding:1px 4px;border-radius:4px;word-break:break-all}
.ck .bar{display:inline-block;height:8px;background:#d1242f;border-radius:2px;vertical-align:middle}
.ck h4{margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#59636e}
.prq{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));margin:10px 0 30px}
.prq div{border:2px solid var(--ink);padding:12px 14px;background:#fff}
.prq b{display:block;margin-bottom:4px}
.prwrap{overflow-x:auto;margin:8px 0 16px}
.prtbl{border-collapse:collapse;width:100%;min-width:640px;font-size:14px}
.prtbl th,.prtbl td{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}
.prtbl td.n{text-align:right;font-variant-numeric:tabular-nums}
"""

GH = '<svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>'


def bar(p):
    return f'<span class="bar" style="width:{max(3, round(p * 90))}px"></span>'


def sample():
    areas = [('auth / permissions', .88, 'src/auth/session.ts'), ('data / migrations', .54, 'db/migrate/0042_users.sql'), ('API contract', .19, 'src/api/user.ts')]
    bugs = [('missing authz check', .81, 'src/auth/session.ts:118-140'), ('unsafe migration', .57, 'db/migrate/0042_users.sql:3-9'), ('null handling', .33, 'src/api/user.ts:52')]
    ar = ''.join(f'<tr><td>{esc(a)}</td><td>{bar(p)}</td><td class="p">{p:.2f}</td><td class="f"><code>{esc(f)}</code></td></tr>' for a, p, f in areas)
    br = ''.join(f'<tr><td>{esc(a)}</td><td class="p">{p:.2f}</td><td><code>{esc(f)}</code></td></tr>' for a, p, f in bugs)
    return f"""<div class="ck" aria-label="Sample check run">
<div class="hd"><b>yolo-merge</b><span class="st no">NO YOLO · read it line by line</span></div>
<div class="bd">
<div>yolo 0.03 · light 0.12 · <b>deep 0.71</b> · block 0.14<br><span style="color:#59636e">Answered in 0.8 s · 23 hunks · $0.0002</span></div>
<div><h4>Risk by area</h4><table>{ar}</table></div>
<div><h4>Likely bug types</h4><table>{br}</table></div>
<div><h4>Tests</h4>needed 0.93 · none changed</div>
<div><h4>Agent handoff</h4><code>/security-review src/auth/session.ts:118-140</code><br><code>/code-review db/migrate/0042_users.sql:3-9</code></div>
</div></div>"""


def replay():
    d = os.path.join(ROOT, 'bench', 'pr-replay')
    names = [('snap', 'SubQ Snap 1.3'), ('gemini', 'Gemini Decision'), ('jev', 'Jev 1.14')]
    if not all(os.path.exists(os.path.join(d, f'{m}-summary.json')) for m, _ in names):
        return '<p>The replay on public PRs is running. Numbers appear here when it finishes.</p>'
    R = {m: json.load(open(os.path.join(d, f'{m}-summary.json'))) for m, _ in names}
    F = {m: json.load(open(os.path.join(d, f'{m}-summary-fixseq.json'))) for m, _ in names}
    pct = lambda v: f'{v * 100:.0f}%'
    s = R['snap']
    rows = ''.join(
        f'<tr><td>{esc(n)}</td><td class="n">{pct(R[m]["catch_rate"])}</td><td class="n">{pct(R[m]["false_alarm_rate"])}</td>'
        f'<td class="n">{pct(R[m]["yolo_on_bad_rate"])}</td><td class="n">{pct(F[m]["hotspot"]["precision_micro"])} vs {pct(F[m]["hotspot"]["baseline_precision_micro"])}</td>'
        f'<td class="n">{pct(F[m]["area_hit"]["hit_rate"])} vs {pct(F[m]["area_hit"]["base_rate_all_areas"])}</td>'
        f'<td class="n">{R[m]["median_latency_ms"] / 1000:.1f} s</td></tr>' for m, n in names)
    nfix = F['snap']['n_total']
    return (f'<p>On {s["n_bad"]} public PRs that were later reverted or fixed, and {s["n_clean"]} similar clean PRs, SubQ Snap said NO YOLO on '
            f'<b>{pct(s["catch_rate"])}</b> of the reverted ones and <b>{pct(s["false_alarm_rate"])}</b> of the clean ones. '
            f'It said "YOLO · merge it" on {pct(s["yolo_on_bad_rate"])} of the reverted PRs.</p>'
            f'<div class="prwrap"><table class="prtbl"><thead><tr><th>Model</th><th>Reverted PRs flagged NO YOLO</th><th>Clean PRs flagged</th><th>Reverted PRs marked YOLO</th>'
            f'<th>Hotspot hit vs random hunks</th><th>Risky area hit vs base rate</th><th>Median time</th></tr></thead><tbody>{rows}</tbody></table></div>'
            f'<p class="small">The hotspot and area columns come from {nfix} more PRs, run on their first commit and scored against the lines later commits fixed. '
            f'Line hotspots are no better than random hunks yet, so read them as places to start. Risky areas hit two to three times the base rate. '
            f'The check uses Snap on public repos because it flags the fewest clean PRs. A later revert is a proxy for a bad PR. '
            f'Method, data and every answer: <a href="https://github.com/{layout.REPO}/tree/main/bench/pr-replay">bench/pr-replay</a>.</p>')


def page(base):
    body = f"""<style>{CSS}</style>
<section class="prh"><div>
<h1>YOLO or no YOLO?</h1>
<p class="lede">Send your PR to Decision Land and know in a second. Decision models read the diff and return YOLO or NO YOLO, the risky areas and the likely bug types, before your reviewer opens the tab.</p>
<div id="installed" class="installed" hidden><b>yolo-merge is installed.</b> To run it now, comment <code>/yolo</code> on any pull request in a repo you picked. After that it runs by itself on every new PR and every push: a summary comment on the PR, notes on the lines to check first, and a yolo-merge check in the Checks tab.</div>
<script>try{{if(/[?&]installation_id=/.test(location.search))document.getElementById('installed').hidden=false}}catch(e){{}}</script>
<div class="prcta"><a class="ghbtn" href="https://claude.ai/customize/plugins/id/484ab375-3a40-4404-b7c7-c05460a2ebf2%40anthropic-plugin-directory?via=directory" data-ev="pr_claude_dir">Add to Claude</a><a class="ghbtn alt" href="{INSTALL}" data-ev="pr_install">{GH}{'Add to GitHub' if APP_LIVE else 'Get the GitHub App early'}</a></div>
<p class="small">{"Free for public repos. No config file, no key, no workflow to edit. Pick repos on GitHub's install screen; every new or updated PR gets a check within seconds." if APP_LIVE else "The GitHub App puts this check on every PR with no key and no config. It opens to early-access repos first; the plugins work today."}</p>
</div>{sample()}</section>

<h2>What the check answers</h2>
<div class="prq">
<div><b>YOLO or NO YOLO</b>Merge it, merge after a skim, read it line by line, or do not merge, each with a probability. YOLO passes the check and NO YOLO fails it, so you can make it required.</div>
<div><b>Risky areas</b>Auth, payments, data and migrations, API contract, concurrency, infra and dependencies, scored for the areas the diff touches.</div>
<div><b>Where to start</b>Likely bug types per hunk with file and line ranges. Treat them as a starting point: on the replay they hit fixes about as often as random hunks.</div>
<div><b>Agent handoff</b>A JSON block and a prompt in the check, with the skill to run on each hotspot. Claude Code, Codex or Copilot can start there.</div>
</div>

<h2 id="plugins">Run it in your coding agent</h2>
<p>Claude Code, Cowork and the Claude apps: <a href="https://claude.ai/customize/plugins/id/484ab375-3a40-4404-b7c7-c05460a2ebf2%40anthropic-plugin-directory?via=directory" data-ev="pr_claude_dir">install yolo-merge from the Claude plugin directory</a>, then type <code>/yolo</code>. Or from the terminal:</p>
<pre><code>/plugin marketplace add huytieu/decision-model-leaderboard
/plugin install yolo-merge@decision-model-leaderboard
/yolo</code></pre>
<p class="small">The plugin starts a fresh reviewer on Claude Opus, and Claude checks each bug in the code. A check takes 2 to 4 minutes. For decision-model speed (about half a second, a few hundredths of a cent per PR) run <code>npx -y yolo-merge</code> with your own OpenRouter key.</p>
<p>Codex:</p>
<pre><code>codex plugin marketplace add huytieu/decision-model-leaderboard
codex plugin add decision-land@decision-land</code></pre>
<p>Any terminal, on your current branch:</p>
<pre><code>OPENROUTER_API_KEY=... npx -y decision-model-leaderboard yolo</code></pre>
<p>The agent prints the panel below, then runs the right skill on each hotspot.</p>
<pre><code>╭─ yolo-merge · decision.land  api#214
│ Add session refresh endpoint
│
│ ✗ NO YOLO · read it line by line  71%
│ yolo merge 0.03  ·  light review 0.12  ·  deep review 0.71  ·  block 0.14
│
│ Risk by area
│ auth/permissions  ██████████████░░  0.88  src/auth/session.ts
│ data/migrations   █████████░░░░░░░  0.54  db/migrate/0042_users.sql
│
│ Hotspots
│ 0.81  missing authz check  src/auth/session.ts:118-140  → /security-review
│ 0.57  unsafe migration     db/migrate/0042_users.sql:3-9  → /code-review
│
│ Tests needed  0.93
│
│ Next  run /security-review on src/auth/session.ts:118-140
╰─ 0.8 s · 23 hunks · $0.00020 · google/gemini-decision-1</code></pre>

<h2 id="replay">Replay on public PRs</h2>
{replay()}

<h2>How it works</h2>
<p>A decision model answers typed questions with probabilities and writes no text. The app asks a fixed set of reviewer questions about the PR and about each large hunk, then turns the answers into a GitHub check. It runs on open and on every push.</p>

<h2>Privacy</h2>
<p>The yolo-merge plugin works inside your coding agent, and its check sends your code to no other service. Optional screen tests and cloud runs send more, and the privacy page lists what. The command line and the decision-land plugin send your diff from your machine to OpenRouter with your own key. decision.land receives nothing from any of these. In the GitHub App, public repos go to SubQ Snap and private repos to a decision model on OpenRouter; the app stores no code. <a href="../privacy/">Privacy</a></p>

<h2>Price</h2>
<p>Public repos: free. Private repos: free for early-access teams while the paid plan is set up. Results stay the same on every plan.</p>

<h2>With CodeRabbit or a human reviewer</h2>
<p>Run this check first. YOLO PRs can merge on a light look; send NO YOLO PRs to the slow review with the risky areas named.</p>
"""
    return layout.doc_page('YOLO or no YOLO?', 'A GitHub App and a coding-agent plugin that return YOLO or NO YOLO, risky areas and likely bugs. The GitHub App answers within seconds. Free for public repos.',
                           'pr/', body, base=base)
