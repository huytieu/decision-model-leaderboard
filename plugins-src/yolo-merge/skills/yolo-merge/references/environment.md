# Environment

Screen and full flow scenarios need the build under review running somewhere a browser can reach. `references/screen-targets.md` picks the target: a proved preview, this computer, a cloud rebuild or a tunnel. The QE factory in `references/qe-factory.md` is the exception: it always builds in a cloud sandbox.

## 1. Pick where the build runs

| Option | Use it when | What it proves |
|---|---|---|
| A preview, this computer, a cloud rebuild or a tunnel | Any screen case. `references/screen-targets.md`, sections 2 to 4 | The build of the commit the report names |
| Mocked data only | Nothing can build the back end | The UI only. Say so on every result |
| The whole product with every backend mocked | The factory's `fullapp` stage, with the repo's own driver | The whole front end and its glue. The real back end stays unproved. Keys are in `references/qe-factory.md` |

Ask before you start a cloud sandbox: it costs money and sends the code outside this machine. When the user started the factory, that start is the ask.

## 2. Describe the environment once

Keep the setup in `.yolo-merge/env.yml` in the repo, so every run starts the same way. Draft it from what the repo already has (devcontainer, Dockerfile, compose file, package scripts, README) and show it to the user before the first run. The factory drafts it itself in its `runbook` stage, into `.yolo-merge/runs/<short commit>/runbook/`, proves it in `env`, and reuses it on a rerun of the same commit or of the same patch. A repo `.yolo-merge/env.yml` alone counts as a runbook, and `QE.md` is optional prose. Keys are flat, one `key: value` line each. The factory reads the keys in `references/qe-factory.md`, with `health` and `version`:

```yaml
setup: make setup          # from the head: runs once in a new sandbox
build: make build          # from the head
start: make dev            # from the head: starts the app
port: 3000                 # from the head
health: /api/health        # from the base: answers 200 when the app is ready
version: /api/version      # from the base: returns the commit, preview only
accounts: [owner=TEST_OWNER, viewer=TEST_VIEWER]   # base: names only
backend: local             # base: what start talks to: local, shared, production
preview_backend: test      # base: test, shared or production
mocked: [payments, email]  # base: write nothing when all is real
only_deployed: [webhooks]  # base: not tested here or in the cloud
not_proof: [/storybook]    # base: pages that never count as ran
seed: make seed            # base: only on a disposable local database
```

The bar comes from the base commit and the build from the head. Read the base file with `git show <merge base>:.yolo-merge/env.yml`. No file there: use the head file and say `runbook new in this change`. A missing `health` shows as `ready check: start page`, a missing `mocked` as `mocks not stated`, and a missing `preview_backend` means not known. For several repos, pass the other checkouts by hand.

- Save the sandbox after setup and reuse it. Key the saved copy on the lock files, the setup command and the Docker files, and rebuild when any of them changes. The factory does not save sandboxes. It creates a fresh one per run and deletes it in `cleanup`. It reuses the plan and tests of an earlier commit with the same patch, and runs them again. Results never come from another commit.
- Ask before you use a `.env` file that is already in the repo to start the app, on this computer and on every other target that starts it. Say that its values stay on this machine and out of the evidence, and never copy the file into a sandbox or a snapshot. Without a yes, work from variable names only, such as those in an example env file. The factory sends tracked files, and untracked files git does not ignore. A committed env file stays on this machine, and the run names it and goes on without it. If the build needs that file, ask before the run (`references/qe-factory.md`, section 2).
- Pass secrets at run time from the user's own environment. Keep build secrets apart from run secrets. Never write a value into the plan, the snapshot, a log or a recording. Sign in with test accounts only, because recordings show whatever is on screen.
- Private package registries need their token at setup and their domain on the sandbox's allow list. The factory avoids this for GitHub Packages, and supports no other private registry. The token stays on this machine (`references/qe-factory.md`, section 5).

### Known traps in a cloud sandbox

Expect these on any vendor and with any language.

- **Host check.** A dev server or a web framework can refuse a host name that it does not know, often with 400 or 403. Allow the sandbox domain in its own setting for allowed hosts, or reach the app through a port forward. Changing the repo's config needs the user's yes, and the change stays out of the pull request.
- **Native parts.** Installed packages, virtual environments and build output fit one operating system and one processor type. Install and build in the sandbox, and copy none of them from this machine. The factory has one exception: for the folders in `node_dirs` it installs the Linux packages on this machine with scripts off, ships them, and rebuilds native parts in the sandbox.
- **Private registry.** Packages from a private scope need a registry token in the sandbox. Pass it as a secret name. Without one, upload the installed dependencies instead.
- **Absolute paths.** Harness files that name the local checkout break in the sandbox. Use paths relative to the repo root.
- **Command timeouts.** Remote exec can stop a long command. Start long steps in the background or raise the timeout. The factory sets a timeout on every command it runs in the sandbox and starts servers detached, then stops them by process id.
- **Stop by process id.** A name-pattern kill can also stop the shell that runs it.

## 3. Check it before testing

Before the first scenario: the app is ready (`references/screen-targets.md`, section 6: `health` answers 200, or with no health path the start page answers; a 5xx answer is not ready), the build reports the expected commits, flags are set as planned, seed data exists, and sign-in works. If any check fails, every scenario is "blocked: environment not ready". Do not report those as test failures. In the factory, the `check` key in `env.yml` is this check. It runs right after the build and before any app starts, so it must not call the app: test for the built files and the test runner. A nonzero exit stops the run, and the report says it is blocked.

## 4. Say what was real

The `real` row of the QE panel says what ran for real and what was mocked or stubbed, such as "UI real, orders API mocked". A component mounted alone, or a page on a mocked service, counts as "with mocks". A pass on mocked data proves the UI handles that data. It says nothing about the back end. For a full-app run, the factory's report says the whole product ran in the sandbox with mocked backends. Notes from `markup` are review notes from a picture, never graded results, and the report says so.

## 5. Clean up

Stop or delete every sandbox, tunnel and server the run started, and only those. Report the wall time and the cost of the run. The factory's `cleanup` stage always runs, even after a stop, and records the usage. `QE_KEEP_SANDBOX=1` keeps the sandbox for debugging.
