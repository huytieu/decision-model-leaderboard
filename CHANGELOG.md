# Changelog

## yolo-merge plugin 0.9.1 (2026-12-28)

- **The panel is visible again in full-screen Claude Code.** Newer versions replace text that comes before a question dialog with a short summary, so a check showed the question and hid the verdict. Every panel now comes last in its message, with the choices as text below it: the verdict, setup, the test report and the recheck after a fix. Reply with a number or in your own words.
- **Test report:** the bug cards and the report come together in the last message.

## yolo-merge plugin 0.9.0 (2026-12-28)

Many parts fitted only the kind of repo that yolo-merge was built on. This release replaces lists of names with what git, the repo and its tools say themselves.

- **Base branch:** the check asks git which branch is the default, on any remote. A copy that is only behind another copy no longer counts. When git cannot tell, the check says that the base is a guess.
- **Setup:** it finds web pages, test commands and start commands in any language and build tool, and in a repo with several apps.
- **Push check:** it also asks before a pull or merge request on GitLab, Azure and Gitea. If you turned it on, run setup again to copy the new script and setting.
- **Previews:** an address counts as proved only when it was built from this commit and made for this pull request alone. For any other address the check asks you, and the default is no. It asks more often than before, for example when a workflow of your own deploys to an environment that is only called `Preview`.
- **Results:** a change in a submodule marks an older result. `report.html` shows evidence with any file name.
- **QE run:** it works with any Playwright setup, in pnpm and Yarn workspaces, and in repos that serve no app, which get tests in their own test runner. A result finds its scenario in Python, Go, Rust and Java test names. The picture review covers every project of the repo.
- **Tests on the older code:** the base commit now runs in the same folder as the pull request, with its own setup and build. Before, a Python project could test the new code twice, and a new bug could read as an old one. We tried this in the cloud with code tests. With browser tests it has not run in the cloud yet.
- **Older users:** it finds the callers of changed code in any language, and of a changed database column in the usual migration tools. It names a changed code file that it cannot read.
- **QE report:** it shows the picture of the failure and never of a passing retry. A failed sign-in and its recording stay out of the published evidence. Your git hooks run on the evidence push, and the evidence goes only to the repo of the pull request on GitHub. A failed test of the repo itself no longer leaves the result green.
- **GitHub App:** a `block` rule with Windows line ends, spaces, `{a,b}` or after the 40th line now applies. A path with a space needs quotes. A rule line that the check cannot read is named. One large file no longer hides the others, and an older review no longer replaces a newer one. A slow pattern in a repo's rules cannot stop the server. File names cannot switch off a rule, and path rules see every file that GitHub lists.
- **Model endpoint:** it runs the Claude model that you ask for. Before, `fable` or a full version name could run Sonnet.

## yolo-merge plugin 0.8.2 (2026-12-28)

- A rerun with `--only` on a preview or in the cloud no longer stops because of an untracked file. It names a new file that can be a part of the fix. A changed tracked file still stops it.
- The older-code mark is fast on a large change. All changed files go through one git call.
- A second run joins a first result only on the same target and the same code. A data file that the app writes while it runs, such as `data.json` or `dev.db`, does not count. When the source changes between two runs, the last line names the cases to run again.
- Edits to a project's own files count, also when a name starts with `yolo-merge`. Only new test files of the skill are left out.
- `report.html` says when a result has no recorded code version, such as one from the agent's own browser.
- The tunnel step card comes while the run waits. The tunnel command now runs in the background.

## yolo-merge plugin 0.8.1 (2026-12-28)

- The check cites the right lines. It could give a line number counted in the diff output, past the end of the file. Before the panel prints, a small script now shows the code at each cited place and marks a place that does not exist. Your session corrects it. It never prints env files, keys, certificates or files that hold tokens or credentials.
- The bug finder takes its line numbers from the file, no longer from the diff.
- The bug finder is told to send no request to another computer. In one of our test runs it had looked up a public file.
- A failed screen case can run again alone, with `--only S1`. The other cases and their results stay, and so does the earlier result of that case with its pictures. After you commit the fix, it takes them from the earlier run of the branch. On a preview or in the cloud it stops before any cost when the fix is not committed.
- `report.html` covers all cases after a fix. It marks each result that was made on older code, and shows every run of a case. A commit or a `git add` alone marks nothing.
- The screen case command now prints where the cases run, which case runs and how it ended. It runs in the foreground, so you see these lines during the run. When it is stopped, the finished cases stay and its last line names the cases to go on with.
- A code case prints its name and its command when it starts.
- The first-run lines no longer depend on a folder that the session itself makes. The facts script says if this is the first run.

## yolo-merge plugin 0.8.0 (2026-12-28)

- The check is simpler: a fresh reviewer on Opus looks for bugs with a short, open prompt. Your session then opens each line it cites and decides the verdict. The fixed questions and the list of left-out places are gone.
- A fault that the code proves reads as a fault. A question is only for what the repo cannot show. Missing test runs alone never hold a clean change back.
- On real pull requests one check took 2 to 4 minutes and cost about 1.30 US dollars at API prices, with the bug finder on Opus.
- The verdict follows the harm. NO YOLO needs a fault that ordinary use reaches and that does real harm, or missing asked-for behavior of that weight. A small, rare or cosmetic fault gives YOLO after a skim, and the panel names it.
- The panel names the kind of change, who must look at it, asked-for behavior that is missing, and whether tests and CI ran.
- The QE pass starts when you ask for tests, and no longer after every panel.
- Setup: say "set up yolo-merge" or run `/yolo setup`. Its core checks only read. A push check, a GitHub check, the QE factory and cloud coding agents stay off until you pick them.
- Push check (opt-in, Claude Code): asks you before an agent pushes a change that has no passing verdict.
- The panel adds a proof level per hotspot (`ran`, `read`, `unknown`), the steps to reach YOLO, who checked it, and a "could not check" form. Each panel is saved under `.yolo-merge/runs/`.
- `/yolo` also takes `setup`, `again`, `show`, `skip`, `fix`, `start over`, `qe`, `preview`, `here`, `cloud`, `tunnel` or a question.
- New skill references for what follows a panel, for what yolo-merge sends and costs, and for cloud coding agents. New guide: `docs/yolo-merge-setup.md`.
- The README and the marketplace entry no longer say that the plugin runs decision models. The command line and the Decision Land plugin still do.
- Screen cases run on a proved preview of the pull request, on this computer, in a cloud rebuild or through a tunnel.
- AI Runner, a command that drives a browser from a plain-language case, is the engine for screen cases once you add it. Without it the agent's own browser drives them, and the panel says so.
- Bug cards carry a severity. Coverage lists each behavior by name. The QE panel shows time and cost per confirmed bug.
- A fresh agent grades the test results by default.
- Each case names what it was asked to prove. Check commands leave a record that the agent did not write.
- A QE run writes a local `report.html` with each case, its state and its pictures. On a clean YOLO verdict it reports the tests in one line.
- The push check says when a QE pass has not finished, and names a push or a pull request.
- The QE factory reports a code test as a bug only when it failed twice.
- A QE factory run that stopped goes on with the same command on the same commit, and keeps its finished stages. After a usage limit, screen cases that have a verdict are kept too.
- The QE factory stops in time to report when `QE_MINUTES` is set.
- The QE factory settles doubtful findings with small programs against the real browser, library or server.
- The QE factory calls wrong handling of a valid input a bug, and lowers the severity when the input is rare.
- Gradle and Maven builds get their private GitHub Packages in the sandbox without the token. The report names a package that GitHub refuses.
- The QE factory lists older users of the shared code that a change edits, and the older places that make the values its new rules read, and plans a test for each. A High bug needs an ordinary trigger and a shown effect.
- The QE factory calls a failure a bug from this pull request only with evidence of the cause: the test passes on the base commit, or a changed line produces the fault and no note says it is older. A failed build needs the compiler's or tool's message.
- A failed build no longer ends a `self-contained` factory run. It counts as a bug only when the base commit builds and this commit fails twice.
- The QE factory repairs a drafted setup, build or start command once.
- `--check_result` gives the QE factory the panel of the check, so its plan tests those points.
- `--as-of` tests an earlier commit with the pull request text of that time.
- The QE factory's title says "Not settled" when a point is open. Its report lists what a reviewer saw in the screenshots and the tests.
- A file that looks like a secret stays out of a factory upload, and the run names it.
- Repo rules count from the base branch. The GitHub check reads them from the base once its server is updated.
- GitHub check, once its server is updated: only the pull request's author, or an owner, member or collaborator of the repo, can start a review with `/yolo`.
- GitHub check, once its server is updated: a green check turns neutral, "Partly checked", when a rules file or a part of the change could not be read. A rules file over 1 MB counts as not read.
- GitHub check, once its server is updated: when a path rule raises the verdict, the check and the comment name the rule and show no percentage beside the verdict.
- GitHub check, once its server is updated: a delivery that GitHub sends twice starts one review.
- The privacy page and the guides name everything the GitHub check sends.

Known limits:

- The check is strict. In our tests it stopped 3 of 12 clean changes for small points.
- It finds about as many bugs as asking Claude Opus directly, or slightly fewer. What it adds is the verdict, the setup, the tests and the proof.
- These results come from pull requests in two repos. Your repo can give other results.

## 0.4.4 (2026-12-16)

- Gemini Decision 2 (`google/gemini-decision-2`, released 2026-12-15) is the default OpenRouter model for `ask`, `compare`, `decide()` and the MCP `gemini` alias. `gemini-1` keeps Gemini Decision 1.
- Benchmark: Decision 2 ran on the same text, photo and audio items as the 2026-12-10 run. Text accuracy is about equal to Decision 1; photos 0.975 against 0.925 and spoken words 1.000 against 0.967 (`bench/results.md`, `bench/media/results.md`).
- New `bench/hotdog`: both Gemini versions on 60 COCO photos, one yes/no question and one choice question per call. Page: https://decision.land/hotdog/
- Catalog entry and `data/pricing.json` row for Gemini Decision 2 ($0.10 per 1M input tokens, output free).

## 0.3.0 (2026-12-10)

- `pick_model` takes free-text jobs ("refund emails", "which alerts should page on-call"). It matches against the task catalog, the use cases and the office room items, returns the top 3 with `match_confidence`, and returns `matched: false` with "no measured match" below 0.45.
- Every pick now carries the model id and provider, the endpoint, a curl command and JSON body that match `bench/clients.py`, the response shape (verified against real calls in `bench/calls.jsonl`: results are under `answers.<question key>`), the threshold, measured accuracy with n and a source link, cost per 1M calls, latency p50, an open-source alternative with a link, and an `evidence` flag (`measured` or `vendor numbers`). Missing fields are `null` with a reason, never invented.
- Cost per 1M calls is an estimate: measured mean input tokens times the vendor list price, with the price page and quote. New `data/pricing.json` (checked 2026-12-10): Snap $0.04, Jev $0.042, Gemini Decision 1 $0.10, GPT-6 Luna $0.10 per 1M input tokens, output free. Snap's price comes from subq.ai/snap; it is free until 2026-12-13.
- `benchmark` rows add `input_tokens`, `cost_estimate_usd` and `cost_estimate_per_1m_calls_usd`. `cost_usd` stays the vendor-billed figure (null for SubQ, which returns no cost field).
- New `replay_check` tool and `dml replay "<task>"`: a Python script that replays N of your own inputs through your current LLM and the picked decision model and reports agreement, fallback share and disagreements. The MCP makes no network call.
- `dml pick` prints the full pick and takes `--json`.
- Tests: `npm test` runs unit tests for every tool and golden outputs for 10 queries; CI runs them on every push.
- Ordinal-scoring task gains grading keywords.

## 0.2.0

- Prompt `scan_repo`, `request_service` tool, use-case patterns.
