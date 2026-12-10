"""Dogfood: label a new issue with a decision model and flag likely duplicates.

Runs from .github/workflows/issue-triage.yml on issues.opened. Reads the event
payload, asks gemini-decision-1 (and jev-1.14 for agreement), applies a label,
and comments with the probabilities so the call is auditable.
"""
import json, os, subprocess
from decide import both

KINDS = {
    'submission': 'proposes a new model, library, dataset or benchmark to add',
    'correction': 'says an existing entry, number or link is wrong or stale',
    'benchmark-request': 'asks to benchmark a model or task',
    'bug': 'the site, CLI or automation is broken',
    'question': 'a usage or general question',
    'spam': 'advertising, off-topic or abusive',
}


def gh(*args):
    return subprocess.run(['gh', *args], capture_output=True, text=True, check=False).stdout


def main():
    ev = json.load(open(os.environ['GITHUB_EVENT_PATH']))['issue']
    repo, num = os.environ['GITHUB_REPOSITORY'], ev['number']
    open_titles = json.loads(gh('issue', 'list', '-R', repo, '--state', 'all', '--limit', '200', '--json', 'number,title') or '[]')
    others = [f"#{i['number']} {i['title']}" for i in open_titles if i['number'] != num][:150]
    entries = [e['name'] for e in json.load(open('data/entries.json'))]
    state = {'issue_title': ev['title'], 'issue_body': (ev.get('body') or '')[:6000],
             'other_issues': others, 'listed_entries': entries[:400]}
    qs = {
        'kind': {'type': 'choice', 'instructions': 'What kind of issue is this?', 'criteria': KINDS},
        'duplicate': {'type': 'noul', 'instructions': 'This issue asks for the same thing as one of other_issues.'},
        'already_listed': {'type': 'noul', 'instructions': 'The thing this issue proposes to add is already in listed_entries.'},
    }
    a, b = both(state, qs, 'issue-triage')
    if not a:
        print('decision model unavailable; leaving issue untriaged')
        return
    kind, p_kind = a['kind']['choice'], max(a['kind'].get('probabilities', {}).values() or [0])
    labels = [kind] if p_kind >= 0.6 else ['needs-triage']
    if a['duplicate']['noul'] >= 0.7:
        labels.append('possible-duplicate')
    if kind == 'submission' and a['already_listed']['noul'] >= 0.7:
        labels.append('already-listed')
    for l in labels:
        gh('label', 'create', l, '-R', repo, '--force')
    gh('issue', 'edit', str(num), '-R', repo, '--add-label', ','.join(labels))
    agree = b and b['kind']['choice'] == kind
    body = (f"Triaged by a decision model (dogfooding this repo).\n\n"
            f"- kind: `{kind}` (p={p_kind:.2f}, gemini-decision-1; jev-1.14 {'agrees' if agree else 'says `' + (b['kind']['choice'] if b else 'n/a') + '`'})\n"
            f"- duplicate of an earlier issue: p={a['duplicate']['noul']:.2f}\n"
            f"- already listed: p={a['already_listed']['noul']:.2f}\n\n"
            f"A maintainer confirms every label.")
    gh('issue', 'comment', str(num), '-R', repo, '--body', body)


if __name__ == '__main__':
    main()
