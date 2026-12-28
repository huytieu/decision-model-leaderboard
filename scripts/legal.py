"""Privacy and terms pages, linked from the plugin manifests and the PR review app."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout

PRIVACY = f"""<h1>Privacy</h1>
<p class="lede">Last updated 2026-12-28. Contact: <a href="mailto:{layout.CONTACT}">{layout.CONTACT}</a>.</p>
<h2>Website</h2>
<p>decision.land counts page views and button clicks without cookies and without personal identifiers. Emails you send to us are kept to answer you and are never sold.</p>
<h2>PR review GitHub App</h2>
<p>When you install the app, GitHub sends us pull request events for the repos you pick. For each PR we send a decision model the diff, the title and description, the repo name, the PR number, the names of the changed files, and the text of the custom rules in your repo. Then we post a check run and comments on the PR. We store no code and no diff. We keep the repo name, PR number, verdict, scores, time and cost to count usage and improve the check.</p>
<p>Public repos go to SubQ Snap. Private repos go to a decision model on OpenRouter (Google Gemini Decision, TypeSafe Jev or OpenAI Decisions). These vendors process the request under their own terms. Uninstall the app on GitHub to stop all processing.</p>
<h2>Plugins, CLI and MCP server</h2>
<p>The plugins, the npm CLI and the MCP server run on your machine. The yolo-merge plugin works inside your coding agent. Your agent sends what it reads to its own model, as it always does. The check starts a second agent as the reviewer. In Claude Code that reviewer runs on Claude Opus, under your own account. The check itself sends your code to no other service. Optional tests send more: AI Runner sends the text and pictures of the pages it opens to the model you set for it, a cloud run copies your source to a boat.dev sandbox, and a tunnel makes your local app reachable from that sandbox. A cloud run or a tunnel starts only after you say yes. The npm CLI and the decision-land plugin send your diff from your machine straight to OpenRouter with your own key. The QE factory is a separate run that you start. It sends code and screenshots to the cloud sandbox and the models you set up. decision.land receives nothing from any of these.</p>
<h2>Children</h2>
<p>decision.land is not directed at people under 18.</p>
"""

TERMS = f"""<h1>Terms</h1>
<p class="lede">Last updated 2026-12-11. Contact: <a href="mailto:{layout.CONTACT}">{layout.CONTACT}</a>.</p>
<p>The code is MIT licensed. The site, the plugins and the PR review app are provided as is, without warranty. A check result is a probability that points to where a person should look. It does not prove that code is safe or unsafe, and you stay responsible for what you merge.</p>
<p>Paid plans renew each month until you cancel. You can cancel at any time, and the plan runs to the end of the paid month. Use of the app must follow GitHub's terms. We may suspend an install that abuses the service, for example by sending generated PRs in bulk.</p>
"""


def pages(base):
    return {
        'privacy/index.html': layout.doc_page('Privacy', 'What decision.land, its plugins and its PR review app collect, send and keep.', 'privacy/', PRIVACY, base=base),
        'terms/index.html': layout.doc_page('Terms', 'Terms for decision.land, its plugins and its PR review app.', 'terms/', TERMS, base=base),
    }
