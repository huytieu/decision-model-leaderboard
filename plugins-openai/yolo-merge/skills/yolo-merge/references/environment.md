# Environment

Screen and full flow scenarios need the build under review running somewhere a browser can reach. Most products that test a pull request clone and build the repo in their own sandbox, then snapshot it. A few only test a preview URL the team already deploys. This skill runs on this machine by default and uses the others only when that cannot work. The QE factory in `references/qe-factory.md` is the exception: it always builds in a cloud sandbox.

## 1. Pick where the build runs

| Option | Use it when | What it proves |
|---|---|---|
| This machine | Default. The build runs locally | The stack as built from the pull request heads, limited by this machine |
| The team's preview deployment | Every changed repo already deploys a preview per pull request | The real stack, as deployed |
| A cloud sandbox (an Ubuntu VM with a Playwright browser, from any sandbox vendor) | No preview exists, or a stack of pull requests across repos must run together. The factory uses this | The stack as built from the pull request heads |
| Mocked data only | Nothing can build the back end | The UI only. Say so on every result |
| The whole product with every backend mocked | The factory's `fullapp` stage, with the repo's own driver | The whole front end and its glue. The real back end stays unproved. Keys are in `references/qe-factory.md` |

A cloud sandbox gives the build a stable HTTPS address, so a hosted test runner can reach it without a tunnel. Ask before you start one: it costs money and sends the code outside this machine. When the user started the factory, that start is the ask.

## 2. Describe the environment once

Keep the setup in `.yolo-merge/env.yml` in the repo, so every run starts the same way. Draft it from what the repo already has (devcontainer, Dockerfile, compose file, package scripts, README) and show it to the user before the first run. The factory drafts it itself in its `runbook` stage, into `.yolo-merge/runs/<short commit>/runbook/`, proves it in `env`, and reuses it on a rerun of the same commit or of the same patch. A repo `.yolo-merge/env.yml` alone counts as a runbook, and `QE.md` is optional prose. This template is the wider one for runs you drive yourself. The factory reads only the flat keys in `references/qe-factory.md`, and it ignores nested lists such as `repos`:

```yaml
repos:                 # every repo in the change set, with the pull request head
  - path: .
  - repo: org/backend
    ref: refs/pull/16880/head
setup: make setup      # runs once, then the sandbox is saved
start: make dev HOST=0.0.0.0 PORT=3000
port: 3000
health: /api/health
seed: make seed
sign_in: test user from the TEST_USER and TEST_PASSWORD variables
secrets: [REGISTRY_TOKEN, TEST_USER, TEST_PASSWORD]   # names only, never values
```

- Save the sandbox after setup and reuse it. Key the saved copy on the lock files, the setup command and the Docker files, and rebuild when any of them changes. The factory does not save sandboxes. It creates a fresh one per run and deletes it in `cleanup`. It reuses results instead: the same patch on the same base reuses the plan, tests, results and evidence, and the same patch on a new base reuses the plan and tests.
- Pass secrets at run time from the user's own environment. Keep build secrets apart from run secrets. Never write a value into the plan, the snapshot, a log or a recording. Sign in with test accounts only, because recordings show whatever is on screen.
- Private package registries need their token at setup and their domain on the sandbox's allow list. The factory avoids this: it installs packages on this machine, keeps the token here, and ships the installed packages to the sandbox.

### Known traps in a cloud sandbox

These came up on a first cloud sandbox run. Expect them on any vendor.

- **Dev-server host check.** Vite answers 403 to an unknown host. Add the sandbox domain to `server.allowedHosts`, for example `[".<sandbox domain>"]`. Other dev servers have the same check under another name.
- **Native binaries per OS.** `node_modules` copied from a Mac lacks Linux builds of rollup and esbuild. Install the Linux packages in the sandbox, or install dependencies there. The factory installs the Linux packages on this machine with scripts off, ships them, and rebuilds native parts in the sandbox.
- **Private registry.** Packages from a private scope need a registry token in the sandbox. Pass it as a secret name. Without one, upload the installed dependencies instead. For each `node_dirs` folder, the factory uploads the installed packages and passes no token. Without `node_dirs`, setup runs in the sandbox with no token, and private packages fail there.
- **Absolute paths.** Harness files that name the local checkout break in the sandbox. Use paths relative to the repo root.
- **Command timeouts.** Remote exec often stops a command after about 30 seconds. Start long steps in the background or raise the timeout. The factory sets a timeout on every command it runs in the sandbox and starts servers detached, then stops them by process id.
- **Stop by process id.** A name-pattern kill can also stop the shell that runs it.

## 3. Check it before testing

Before the first scenario: the health check answers, the build reports the expected commits, flags are set as planned, seed data exists, and sign-in works. If any check fails, every scenario is "blocked: environment not ready". Do not report those as test failures. In the factory, the `check` key in `env.yml` is this check. It runs right after the build and before any app starts, so it must not call the app: test for the built files and the test runner. A nonzero exit stops the run, and the report says it is blocked.

## 4. Say what was real

Every result carries a disclosure line: what ran for real and what was mocked or stubbed, such as "UI real, orders API mocked" or "payment provider stubbed". A pass on mocked data proves the UI handles that data. It says nothing about the back end. For a full-app run, the factory's report says the whole product ran in the sandbox with mocked backends. Notes from `markup` are review notes from a picture, never graded results, and the report says so.

## 5. Clean up

Stop or delete every sandbox, tunnel and server the run started, and only those. Report the wall time and the cost of the run. The factory's `cleanup` stage always runs, even after a stop, and records the usage. `QE_KEEP_SANDBOX=1` keeps the sandbox for debugging.
