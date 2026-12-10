"""Dogfood: a weekly growth and GTM loop where decision models make every call.

1. Signals: stars, forks, traffic and referrers for this repo.
2. Listing targets: active awesome lists and directories; a decision model scores fit
   and the chance a maintainer accepts a link.
3. Conversations: recent Hacker News and Reddit threads; a decision model picks the ones
   where sharing the leaderboard answers a real question.
4. Weekly post: a decision model picks the topic from this week's changes.
Output: one GitHub issue with a checklist. Nothing is posted outside GitHub without a human.
Usage: python3 scripts/growth_loop.py [--dry-run]
"""
import json, os, sys, urllib.parse, urllib.request
from decide import ask, both

REPO = os.environ.get('GITHUB_REPOSITORY', 'huytieu/decision-model-leaderboard')
DRY = '--dry-run' in sys.argv
UA = {'User-Agent': 'decision-model-leaderboard-growth/0.1'}
LIST_QUERIES = ['awesome llm', 'awesome llm-as-a-judge', 'awesome reward model', 'awesome llm evaluation',
                'awesome llm routing', 'awesome ai agents', 'awesome llmops', 'awesome guardrails']
TALK_QUERIES = ['decision model', 'LLM as a judge', 'reward model benchmark', 'LLM router', 'llm classifier calibration']


def get(url, headers=None):
    h = dict(UA)
    h.update(headers or {})
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=30) as r:
        return json.loads(r.read())


def gh_headers():
    t = os.environ.get('GH_TOKEN') or os.environ.get('GITHUB_TOKEN')
    return {'Authorization': 'Bearer ' + t, 'Accept': 'application/vnd.github+json'} if t else {}


def signals():
    s = {}
    try:
        r = get(f'https://api.github.com/repos/{REPO}', gh_headers())
        s.update(stars=r['stargazers_count'], forks=r['forks_count'], watchers=r['subscribers_count'])
        s['views'] = get(f'https://api.github.com/repos/{REPO}/traffic/views', gh_headers()).get('count')
        s['referrers'] = get(f'https://api.github.com/repos/{REPO}/traffic/popular/referrers', gh_headers())[:8]
    except Exception as e:
        s['note'] = f'partial signals: {e}'
    return s


def listing_targets():
    seen, rows = set(), []
    for q in LIST_QUERIES:
        url = 'https://api.github.com/search/repositories?' + urllib.parse.urlencode(
            {'q': f'{q} in:name stars:>=150 pushed:>=2026-08-01', 'sort': 'stars', 'per_page': 10})
        try:
            items = get(url, gh_headers()).get('items', [])
        except Exception:
            continue
        for r in items:
            if r['full_name'] in seen or r['full_name'] == REPO:
                continue
            seen.add(r['full_name'])
            rows.append({'repo': r['full_name'], 'stars': r['stargazers_count'], 'url': r['html_url'],
                         'description': r.get('description') or '', 'pushed': r['pushed_at'][:10]})
    qs = {
        'fit': {'type': 'score', 'instructions': 'How well does a benchmarked atlas of decision models, reward models, LLM judges, guard classifiers and routers fit `target_list`?',
                'criteria': ['off-topic', 'loosely related AI list', 'LLM tooling list with a fitting section', 'LLM evaluation, judging or routing list', 'exact topic']},
        'accept': {'type': 'noul', 'instructions': 'An active maintainer of this list would accept a pull request adding one line that links to the atlas.'},
    }
    for r in rows:
        a = ask({'target_list': r}, qs, use_case='listing-target')
        if a:
            r['fit'] = a['fit']['score']
            r['p_accept'] = round(a['accept']['noul'], 2)
    rows = [r for r in rows if r.get('fit', 0) >= 2.5 and r.get('p_accept', 0) >= 0.5]
    return sorted(rows, key=lambda r: (r['fit'], r['p_accept'], r['stars']), reverse=True)[:12]


def conversations():
    threads = []
    for q in TALK_QUERIES:
        try:
            hn = get('https://hn.algolia.com/api/v1/search_by_date?' + urllib.parse.urlencode(
                {'query': q, 'tags': '(story,comment)', 'hitsPerPage': 15}))
            for h in hn['hits']:
                threads.append({'where': 'hn', 'url': f"https://news.ycombinator.com/item?id={h['objectID']}",
                                'text': (h.get('title') or h.get('comment_text') or '')[:1500]})
        except Exception:
            pass
        try:
            rd = get('https://www.reddit.com/search.json?' + urllib.parse.urlencode({'q': q, 'sort': 'new', 't': 'week', 'limit': 15}))
            for c in rd['data']['children']:
                d = c['data']
                threads.append({'where': 'reddit/' + d['subreddit'], 'url': 'https://www.reddit.com' + d['permalink'],
                                'text': (d['title'] + '\n' + d.get('selftext', ''))[:1500]})
        except Exception:
            pass
    qs = {
        'asks': {'type': 'noul', 'instructions': 'Someone in this thread asks or debates which model, judge, classifier or router to use for a decision task, or how these compare.'},
        'welcome': {'type': 'noul', 'instructions': 'A short reply that links a free, benchmarked comparison table would be on-topic and not read as spam here.'},
    }
    picks, agree = [], 0
    for t in threads:
        a, b = both(t, qs, 'reply-target')
        if not a:
            continue
        p = a['asks']['noul'] * a['welcome']['noul']
        if b:
            agree += int((b['asks']['noul'] * b['welcome']['noul'] >= 0.5) == (p >= 0.5))
        if p >= 0.5:
            picks.append({**t, 'p': round(p, 2)})
    return sorted(picks, key=lambda t: -t['p'])[:10], {'threads': len(threads), 'model_agreement': agree}


def weekly_topic():
    changes = []
    if os.path.exists('data/changelog.md'):
        changes = open('data/changelog.md').read()[-4000:]
    topics = {
        'new-entries': 'new models or tools added this week',
        'benchmark': 'a benchmark result or ranking change',
        'use-case': 'a worked use case: one task, which model wins, and why',
        'dogfood': 'what the decision models decided while running this repo',
    }
    a = ask({'changelog_tail': changes}, {'topic': {'type': 'choice', 'instructions': 'Which weekly post would interest builders choosing a decision model most?', 'criteria': topics}}, use_case='weekly-topic')
    return a['topic'] if a else None


def main():
    report = {'signals': signals(), 'targets': listing_targets()}
    report['threads'], report['thread_stats'] = conversations()
    report['topic'] = weekly_topic()
    lines = ['Weekly growth loop. Decision models ranked every item below; a human acts on each box.', '',
             f"**Signals:** {json.dumps(report['signals'])}", '', '### Lists to submit to']
    lines += [f"- [ ] [{t['repo']}]({t['url']}) ({t['stars']} stars, fit {t['fit']:.1f}/4, p_accept {t['p_accept']:.2f})" for t in report['targets']] or ['- none this week']
    lines += ['', '### Threads worth a reply']
    lines += [f"- [ ] {t['where']}: {t['url']} (p {t['p']})" for t in report['threads']] or ['- none this week']
    lines += ['', f"Thread scan: {report['thread_stats']['threads']} threads; gemini-decision-1 and jev-1.14 agreed on {report['thread_stats']['model_agreement']}.",
              '', '### Weekly post topic',
              (f"{report['topic']['choice']} (p {report['topic']['probabilities'][report['topic']['choice']]:.2f})" if report['topic'] else 'decision model unavailable')]
    body = '\n'.join(lines)
    if DRY:
        print(body)
        return
    import subprocess
    subprocess.run(['gh', 'issue', 'create', '-R', REPO, '--title', 'Growth loop: weekly report', '--label', 'growth', '--body', body], check=False)


if __name__ == '__main__':
    main()
