#!/usr/bin/env python3
"""Build fixseq.jsonl: merged PRs with 3+ commits. Input for the model is the FIRST commit's
diff vs the PR base; ground truth is what later commits in the same PR touched/fixed.
Shares helpers and the cache with collect.py. Rerunnable.

Usage: python3 collect_fixseq.py [--n 150] [--per-repo 9]
"""
import argparse, json, os, random, re, sys
from datetime import datetime, timedelta, timezone
import collect as C

FIX_MSG = re.compile(r"\b(fix|fixes|fixed|bug|handle|null|undefined|correct|oops|missing|broken|crash|error|regress|wrong|revert|resolve|edge case|forgot|mistake)\b", re.I)
REVIEW_MSG = re.compile(r"address(ed|ing)?\s+(review|comment|feedback)|review (comment|feedback|fix)|per review|as (suggested|requested)|code review|pr feedback|apply suggestion|requested changes|nit", re.I)
SKIP_MSG = re.compile(r"^(merge|update branch|rebase)|merge (branch|remote|pull)|\brebase\b|\b(typo|format|formatting|lint|prettier|whitespace|style|black|ruff format|gofmt|cargo fmt|fmt|ci|changelog|bump)\b", re.I)
FEAT_MSG = re.compile(r"\b(add|adds|added|support|implement|test|tests|docs?|feat|feature|extend)\b", re.I)
TEST_FILE = re.compile(r"(^|/)(tests?|__tests__|spec)(/|$)|(\.|_)(test|spec)\.\w+$|_test\.(go|py)$", re.I)
HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@", re.M)


def trunc_files(files):
    return [{"filename": f["filename"], "patch": (f.get("patch") or "")[:C.MAX_PATCH]} for f in files[:C.MAX_FILES]]


def old_ranges(patch):
    out = []
    for m in HUNK.finditer(patch or ""):
        a = int(m.group(1)); b = int(m.group(2) if m.group(2) is not None else 1)
        out.append([a, a + max(b, 1) - 1])
    return out


def parse_t(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def classify(commit, cfiles, comments, author, first_date):
    """Return (kind, review_info) or (None, None) to skip."""
    msg = (commit["commit"]["message"] or "").split("\n")[0]
    if len(commit.get("parents", [])) > 1 or SKIP_MSG.search(msg):
        return None, None
    if not cfiles:
        return None, None
    cdate = parse_t(commit["commit"]["committer"]["date"])
    ranges = {f["filename"]: old_ranges(f.get("patch")) for f in cfiles}
    file_hit = line_hit = False
    for c in comments:
        if (c.get("user") or {}).get("login") == author or c["path"] not in ranges:
            continue
        if not (first_date < parse_t(c["created_at"]) < cdate):
            continue
        file_hit = True
        ln = c.get("original_line") or c.get("line") or 0
        if any(a - 15 <= ln <= b + 15 for a, b in ranges[c["path"]]):
            line_hit = True
    info = {"file_comment_before": file_hit, "line_comment_before": line_hit}
    only_tests = all(TEST_FILE.search(f["filename"]) for f in cfiles)
    info["adds_tests"] = any(TEST_FILE.search(f["filename"]) and f.get("additions", 0) > 0 for f in cfiles)
    if line_hit or REVIEW_MSG.search(msg) and file_hit or (file_hit and FIX_MSG.search(msg)):
        return "review_fix", info
    if only_tests:
        return "feature_add", info
    if FIX_MSG.search(msg):
        return "self_fix", info
    if file_hit and not FEAT_MSG.search(msg):
        return "review_fix", info
    return "feature_add", info


def build(repo, n):
    d = C.pr_detail(repo, n)  # cached, gives pr + files
    if not d:
        return None
    pr = d["pr"]
    if C.is_bot(pr.get("user")) or not C.size_ok(pr) or not (3 <= pr.get("commits", 0) <= 25):
        return None
    if C.docs_only(d["files"]):
        return None
    commits = C.gh(["--paginate", "repos/%s/pulls/%d/commits?per_page=100" % (repo, n)]) or []
    if len(commits) < 3:
        return None
    first = commits[0]
    cmp_ = C.gh(["repos/%s/compare/%s...%s" % (repo, pr["base"]["sha"], first["sha"])])
    ff = (cmp_ or {}).get("files")
    if ff is None:
        fc = C.gh(["repos/%s/commits/%s" % (repo, first["sha"])])
        ff = (fc or {}).get("files")
    if not ff or not any(f.get("patch") for f in ff):
        return None
    if sum(f.get("additions", 0) + f.get("deletions", 0) for f in ff) > C.MAX_LINES:
        return None
    comments = C.gh(["--paginate", "repos/%s/pulls/%d/comments?per_page=100" % (repo, n)]) or []
    author = (pr.get("user") or {}).get("login")
    first_date = parse_t(first["commit"]["committer"]["date"])
    later = []
    for c in commits[1:11]:
        cd = C.gh(["repos/%s/commits/%s" % (repo, c["sha"])])
        if not cd:
            continue
        cf = cd.get("files") or []
        kind, info = classify(cd, cf, comments, author, first_date)
        if not kind:
            continue
        later.append({
            "sha": c["sha"], "message": (c["commit"]["message"] or "")[:300], "kind": kind,
            **info,
            "files": [{"filename": f["filename"], "old_ranges": old_ranges(f.get("patch")),
                       "additions": f.get("additions", 0), "deletions": f.get("deletions", 0)} for f in cf[:40]],
        })
    if not later:
        return None
    return {
        "repo": repo, "number": n, "url": pr["html_url"], "title": pr["title"],
        "body": (pr.get("body") or "")[:C.MAX_BODY], "merged_at": pr["merged_at"],
        "n_commits": len(commits), "first_sha": first["sha"],
        "first_commit_additions": sum(f.get("additions", 0) for f in ff),
        "first_commit_deletions": sum(f.get("deletions", 0) for f in ff),
        "first_commit_files": trunc_files(ff),
        "later_fixes": later,
        "has_fix": any(l["kind"] in ("review_fix", "self_fix") for l in later),
        "has_review_fix": any(l["kind"] == "review_fix" for l in later),
        "adds_tests_later": any(l.get("adds_tests") for l in later),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=150)
    ap.add_argument("--per-repo", type=int, default=9)
    ap.add_argument("--seed", type=int, default=11)
    ap.add_argument("--out", default=os.path.join(C.HERE, "fixseq.jsonl"))
    a = ap.parse_args()
    rng = random.Random(a.seed)
    until = datetime.now(timezone.utc) - timedelta(days=3)
    out, per = [], {}
    for repo in C.REPOS:
        pool = C.clean_candidates(repo, a.per_repo * 8, until, rng)
        got = 0
        for n in pool:
            if got >= a.per_repo:
                break
            rec = build(repo, n)
            if rec:
                out.append(rec); got += 1
        per[repo] = got
        C.log("fixseq", repo, "pool", len(pool), "->", got)
    rng.shuffle(out)
    out = out[:a.n]
    with open(a.out, "w") as f:
        for r in out:
            f.write(json.dumps(r) + "\n")
    C.log("wrote", a.out, len(out), "has_fix", sum(r["has_fix"] for r in out), "review_fix", sum(r["has_review_fix"] for r in out))


if __name__ == "__main__":
    main()
