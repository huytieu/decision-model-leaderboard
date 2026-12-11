#!/usr/bin/env python3
"""Build bench/pr-replay/dataset.jsonl: merged public PRs labeled bad (reverted /
regression-fixed later) or clean. stdlib + gh CLI only. Cached in ./cache, rerunnable.

Usage: python3 collect.py [--bad 100] [--clean 100] [--per-repo-bad 10] [--refresh]
"""
import argparse, gzip, hashlib, json, os, random, re, subprocess, sys, time
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
REPOS = [
    "react/react","vercel/next.js", "vuejs/core", "vitejs/vite", "denoland/deno",
    "pydantic/pydantic", "fastapi/fastapi", "pandas-dev/pandas", "home-assistant/core",
    "langchain-ai/langchain", "kubernetes/kubernetes", "grafana/grafana",
    "prometheus/prometheus", "traefik/traefik", "rust-lang/rust", "tokio-rs/tokio",
    "astral-sh/ruff", "tauri-apps/tauri",
]
SINCE = "2024-01-01"
MAX_LINES = 3000
MAX_FILES, MAX_PATCH, MAX_BODY = 40, 4000, 2000
BUGWORDS = re.compile(r"revert|regress|broke|broken|introduced|caused|bug", re.I)
DOC_EXT = (".md", ".rst", ".txt", ".mdx", ".adoc")
_last_search = [0.0]


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def gh(args, search=False, refresh=False, retries=4):
    """Run `gh api ...`, cached by args. Returns parsed JSON (paginate -> merged list)."""
    key = hashlib.sha1(json.dumps(args).encode()).hexdigest()
    path = os.path.join(CACHE, key + ".json")
    gzp = path + ".gz"
    if not refresh and os.path.exists(gzp):
        with gzip.open(gzp, "rt") as f:
            return json.load(f)
    if not refresh and os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    for attempt in range(retries):
        if search:
            wait = 2.3 - (time.time() - _last_search[0])
            if wait > 0:
                time.sleep(wait)
            _last_search[0] = time.time()
        p = subprocess.run(["gh", "api"] + args, capture_output=True, text=True)
        if p.returncode == 0:
            out = p.stdout.strip()
            if "--paginate" in args and out.startswith("[") is False and "][" in out:
                out = out.replace("][", ",")
            data = json.loads(out) if out else None
            os.makedirs(CACHE, exist_ok=True)
            try:
                with gzip.open(gzp + ".tmp", "wt") as f:
                    json.dump(data, f)
                os.replace(gzp + ".tmp", gzp)
            except OSError as e:
                log("cache write failed (disk full?)", e)
            return data
        err = p.stderr.lower()
        if "404" in err or "not found" in err or "410" in err or "422" in err or "no commit found" in err:
            return None
        if "rate limit" in err or "403" in err or "secondary" in err:
            reset = 60
            r = subprocess.run(["gh", "api", "rate_limit"], capture_output=True, text=True)
            try:
                rl = json.loads(r.stdout)["resources"]
                res = rl["search" if search else "core"]
                if res["remaining"] == 0:
                    reset = max(5, res["reset"] - int(time.time()) + 2)
            except Exception:
                pass
            log("rate limited, sleeping", reset)
            time.sleep(min(reset, 900))
            continue
        log("gh error", args[:3], p.stderr[:200])
        time.sleep(3 * (attempt + 1))
    return None


def search_prs(q, pages=3):
    items = []
    for page in range(1, pages + 1):
        d = gh(["-X", "GET", "search/issues", "-f", "q=" + q, "-f", "per_page=100",
                "-f", "page=%d" % page, "-f", "sort=created", "-f", "order=desc"], search=True)
        if not d or not d.get("items"):
            break
        items += d["items"]
        if len(d["items"]) < 100:
            break
    return items


def is_bot(u):
    return not u or u.get("type") == "Bot" or u.get("login", "").endswith("[bot]")


def docs_only(files):
    return bool(files) and all(
        f["filename"].lower().endswith(DOC_EXT) or f["filename"].lower().startswith(("docs/", "doc/"))
        for f in files)


def pr_detail(repo, n):
    pr = gh(["repos/%s/pulls/%d" % (repo, n)])
    if not pr or not pr.get("merged_at"):
        return None
    files = gh(["repos/%s/pulls/%d/files?per_page=100" % (repo, n)]) or []
    return {"pr": pr, "files": files}


def build_record(repo, n, det):
    pr, files = det["pr"], det["files"]
    return {
        "repo": repo, "number": n, "url": pr["html_url"], "title": pr["title"],
        "body": (pr.get("body") or "")[:MAX_BODY], "merged_at": pr["merged_at"],
        "additions": pr["additions"], "deletions": pr["deletions"],
        "files": [{"filename": f["filename"], "patch": (f.get("patch") or "")[:MAX_PATCH]}
                  for f in files[:MAX_FILES]],
    }


def size_ok(pr):
    return 0 < pr["additions"] + pr["deletions"] <= MAX_LINES


def bucket(rec):
    t = rec["additions"] + rec["deletions"]
    return min(8, max(0, t.bit_length() - 1) // 1) if t else 0


def guess_kind(text):
    t = text.lower()
    for kind, words in [("crash", ("crash", "panic", "segfault", "exception")),
                        ("performance", ("perf", "slow", "latency", "memory leak", "oom")),
                        ("security", ("security", "cve", "vulnerab")),
                        ("build/ci", ("build", "ci ", "lint", "compile", "test fail", "flaky")),
                        ("type/api", ("type error", "typing", "types", "api", "breaking change")),
                        ("regression", ("regression", "regress", "broke", "broken"))]:
        if any(w in t for w in words):
            return kind
    return None


REVERT_REF = re.compile(r"[Rr]everts?\s+(?:https?://github\.com/)?([\w.-]+/[\w.-]+)?(?:/pull/|#)(\d+)")
TITLE_REF = re.compile(r"\(#(\d+)\)")
FIX_REF = re.compile(
    r"(?:regress\w*|introduced|caused|broke|broken|breaks?)\s+(?:\w+\s+){0,3}?(?:in|by|from|with|after)\s+"
    r"(?:PR\s+|pull request\s+|https://github\.com/[\w.-]+/[\w.-]+/pull/|[\w.-]+/[\w.-]+#|#)(\d+)", re.I)


def find_bad_candidates(repo):
    """Return {orig_number: (evidence_pr_item, kind_text)}."""
    found = {}
    for it in search_prs("repo:%s is:pr is:merged Revert in:title merged:>=%s" % (repo, SINCE), pages=3):
        if "pull_request" not in it or not it["title"].lower().startswith("revert"):
            continue
        text = (it["title"] + "\n" + (it.get("body") or ""))
        m = REVERT_REF.search(it.get("body") or "")
        n = None
        if m and (not m.group(1) or m.group(1).lower() == repo.lower()):
            n = int(m.group(2))
        else:
            t = TITLE_REF.findall(it["title"])
            if t:
                n = int(t[-1]) if len(t) == 1 else int(t[0])
        if n and n != it["number"]:
            found.setdefault(n, (it, text, "revert"))
    for q in ['"regression" "introduced in"', '"regression from"', '"bug introduced in"',
              '"regression caused by"', '"broken by"']:
        for it in search_prs("repo:%s is:pr is:merged %s in:title,body merged:>=%s" % (repo, q, SINCE), pages=1):
            if "pull_request" not in it:
                continue
            text = it["title"] + "\n" + (it.get("body") or "")
            for m in FIX_REF.finditer(text):
                n = int(m.group(1))
                if n != it["number"]:
                    found.setdefault(n, (it, text, "fix"))
    return found


def collect_bad(repo, per_repo):
    cands = find_bad_candidates(repo)
    out = []
    # revert evidence first, then fix evidence
    for n, (ev, text, mode) in sorted(cands.items(), key=lambda kv: (kv[1][2] != "revert", -kv[0])):
        if len(out) >= per_repo:
            break
        det = pr_detail(repo, n)
        if not det:
            continue
        pr = det["pr"]
        if is_bot(pr.get("user")) or not size_ok(pr) or pr["title"].lower().startswith("revert"):
            continue
        if docs_only(det["files"]) and "doc" not in ev["title"].lower():
            continue
        if not det["files"] or not any(f.get("patch") for f in det["files"]):
            continue
        if ev.get("closed_at") and ev["closed_at"] <= pr["merged_at"]:
            continue
        rec = build_record(repo, n, det)
        rec["label"] = "bad"
        rec["evidence_url"] = ev["html_url"]
        rec["evidence_kind"] = mode
        rec["bug_kind"] = guess_kind(text) or ("reverted: " + ev["title"][:100] if mode == "revert" else None)
        out.append(rec)
    log("bad", repo, len(cands), "candidates ->", len(out))
    return out


def clean_candidates(repo, want, until, rng):
    """Random merged PRs (older than cutoff) from random 10-day windows."""
    start = datetime.strptime(SINCE, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    span = (until - start).days
    pool = {}
    tries = 0
    while len(pool) < want and tries < 14:
        tries += 1
        a = start + timedelta(days=rng.randrange(0, max(1, span - 10)))
        b = a + timedelta(days=10)
        q = ("repo:%s is:pr is:merged -author:app/dependabot -author:app/renovate "
             "merged:%s..%s" % (repo, a.date(), b.date()))
        items = search_prs(q, pages=1)
        rng.shuffle(items)
        for it in items[:12]:
            if it["title"].lower().startswith("revert") or is_bot(it.get("user")):
                continue
            pool[it["number"]] = it
    return list(pool)


def timeline_flags_bug(repo, n, merged_at):
    """True if a later cross-reference looks like a revert/regression/bug-fix mention."""
    tl = gh(["--paginate", "repos/%s/issues/%d/timeline?per_page=100" % (repo, n)]) or []
    merged = datetime.strptime(merged_at, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    checked_commits = 0
    for ev in tl:
        kind = ev.get("event")
        when = ev.get("created_at")
        if not when:
            continue
        t = datetime.strptime(when, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        if t < merged + timedelta(hours=1):
            continue
        if kind == "cross-referenced":
            iss = (ev.get("source") or {}).get("issue") or {}
            txt = (iss.get("title") or "") + "\n" + (iss.get("body") or "")
            if re.search(r"(#%d\b|/pull/%d\b)" % (n, n), txt) and BUGWORDS.search(txt):
                return True
        elif kind == "referenced" and ev.get("commit_id") and checked_commits < 6:
            checked_commits += 1
            c = gh(["repos/%s/commits/%s" % (repo, ev["commit_id"])])
            msg = ((c or {}).get("commit") or {}).get("message", "")
            if BUGWORDS.search(msg):
                return True
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--bad", type=int, default=100)
    ap.add_argument("--clean", type=int, default=100)
    ap.add_argument("--per-repo-bad", type=int, default=10)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--repos", nargs="*", default=REPOS)
    ap.add_argument("--out", default=os.path.join(HERE, "dataset.jsonl"))
    args = ap.parse_args()
    rng = random.Random(args.seed)
    os.makedirs(CACHE, exist_ok=True)

    bad = []
    for repo in args.repos:
        bad += collect_bad(repo, args.per_repo_bad)
    rng.shuffle(bad)
    bad = bad[:args.bad]
    cnt = {}
    for r in bad:
        cnt[r["repo"]] = cnt.get(r["repo"], 0) + 1

    cutoff = datetime.now(timezone.utc) - timedelta(days=60)
    bad_nums = {(r["repo"], r["number"]) for r in bad}
    pools = {}
    for repo in cnt:
        nums = clean_candidates(repo, cnt[repo] * 3 + 6, cutoff, rng)
        pools[repo] = [n for n in nums if (repo, n) not in bad_nums]
        log("clean pool", repo, len(pools[repo]))

    # cache of fetched clean records, keyed by (repo, n)
    fetched = {}

    def get_clean(repo, n):
        if (repo, n) in fetched:
            return fetched[(repo, n)]
        det = pr_detail(repo, n)
        rec = None
        if det:
            pr = det["pr"]
            if (not is_bot(pr.get("user")) and size_ok(pr) and not docs_only(det["files"])
                    and any(f.get("patch") for f in det["files"])
                    and datetime.strptime(pr["merged_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc) < cutoff):
                rec = build_record(repo, n, det)
        fetched[(repo, n)] = rec
        return rec

    clean, used, rejected = [], set(), 0
    # pair each bad PR with a clean PR in the same repo and a similar size bucket
    for b in sorted(bad, key=lambda r: r["repo"]):
        if len(clean) >= args.clean:
            break
        want = bucket(b)
        best = None
        for n in pools.get(b["repo"], []):
            if (b["repo"], n) in used:
                continue
            rec = get_clean(b["repo"], n)
            if rec and abs(bucket(rec) - want) <= 1:
                best = (n, rec)
                if bucket(rec) == want:
                    break
        # relax: any size in same repo
        if not best:
            for n in pools.get(b["repo"], []):
                if (b["repo"], n) in used:
                    continue
                rec = get_clean(b["repo"], n)
                if rec:
                    best = (n, rec)
                    break
        while best:
            n, rec = best
            used.add((b["repo"], n))
            if timeline_flags_bug(b["repo"], n, rec["merged_at"]):
                rejected += 1
                best = None
                for n2 in pools.get(b["repo"], []):
                    if (b["repo"], n2) in used:
                        continue
                    r2 = get_clean(b["repo"], n2)
                    if r2 and abs(bucket(r2) - want) <= 2:
                        best = (n2, r2)
                        break
                continue
            rec["label"] = "clean"
            clean.append(rec)
            break
    # top up with any remaining clean candidates if bad < clean target
    log("clean picked", len(clean), "rejected for later bug mentions", rejected)

    with open(args.out, "w") as f:
        for r in bad + clean:
            f.write(json.dumps(r) + "\n")
    log("wrote", args.out, "bad", len(bad), "clean", len(clean))


if __name__ == "__main__":
    main()
