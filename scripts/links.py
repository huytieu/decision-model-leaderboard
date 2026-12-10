"""One links map for the whole site: data/links.json.

  import links
  links.link_names(text, base)    escaped HTML with every known model or tool name wrapped in a link
  links.name_link(name, base)     one name as a link (exact or alias)
  links.official(name)            the maker's own page (Hugging Face, GitHub, docs) or None
  links.chip(href, label, tip)    the small "source" chip that sits after a number
  links.sourced(text, base, ...)  link_names plus a source chip after each parenthesis that holds a number
  links.unlinked(html)            names that appear in the visible text of a page without a link (used by check_links.py)

A name in data/links.json must be a link on every governed page (links.json "governed"). To link a new model, add one row there.
"""
import html, json, os, re
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = 'https://github.com/huytieu/decision-model-leaderboard'
esc = lambda s: html.escape(str(s if s is not None else ''), quote=True)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')[:80]
_R = None


def registry():
    """{lowercase alias: record}, plus the compiled matcher. Read once."""
    global _R
    if _R is None:
        doc = json.load(open(os.path.join(ROOT, 'data', 'links.json')))
        entries = {e['name']: e for e in json.load(open(os.path.join(ROOT, 'data', 'entries.json')))}
        by, recs, cased = {}, [], []
        for m in doc['models']:
            e = entries.get(m.get('entry')) if m.get('entry') else None
            if m.get('entry') and not e:
                raise SystemExit(f"links.json: entry not found in data/entries.json: {m['entry']}")
            rec = {'name': m['name'], 'page': f"models/{slug(e['name'])}/" if e else None,
                   'official': (e['url'] if e else m.get('url')), 'url': m.get('url')}
            recs.append(rec)
            for a in [m['name']] + m.get('aliases', []):
                by[a.lower()] = rec
                cased.append(a)
        alts = sorted(set(cased), key=len, reverse=True)
        rx = re.compile(r'(?<![\w./-])(' + '|'.join(re.escape(a) for a in alts) + r')(?![\w-])(?!\.\w)')
        _R = {'by': by, 'rx': rx, 'governed': tuple(doc.get('governed', [])), 'recs': recs}
    return _R


def href(rec, base):
    return base + rec['page'] if rec['page'] else rec['url']


def name_link(name, base, cls='mname'):
    rec = registry()['by'].get(str(name).lower())
    if not rec:
        return esc(name)
    ext = '' if rec['page'] else ' rel="noopener" target="_blank"'
    return f'<a class="{cls}" href="{esc(href(rec, base))}"{ext}>{esc(name)}</a>'


def official(name):
    rec = registry()['by'].get(str(name).lower())
    return rec['official'] if rec else None


def link_names(text, base, cls='mname'):
    """HTML-escape text and link every registered name in it. Returns HTML."""
    text = str(text if text is not None else '')
    R = registry()
    out, pos = [], 0
    for m in R['rx'].finditer(text):
        out.append(esc(text[pos:m.start()]))
        out.append(name_link(m.group(1), base, cls))
        pos = m.end()
    out.append(esc(text[pos:]))
    return ''.join(out)


def names_in(text):
    return [R for R in (registry()['by'].get(m.group(1).lower()) for m in registry()['rx'].finditer(str(text))) if R]


def chip(href_, label='source', tip=''):
    return f'<a class="src" href="{esc(href_)}" rel="noopener" title="{esc(tip)}">{esc(label)}</a>'


BENCH_URL = REPO + '/blob/main/data/bench-results.json'
TASKS_URL = REPO + '/blob/main/data/tasks.json'
BENCH_WORDS = re.compile(r'measured|safety|nli|sentiment|ordinal|\bece\b|brier|exact|calibration|llmbar|food-101|sst-2|toxicchat|diff pairs', re.I)


def sourced(text, base, cls='mname'):
    """link_names, then one source chip after every parenthesis that holds a digit.
    Measured numbers point at data/bench-results.json; any other number points at the first named model's own page,
    or at data/tasks.json, where the number is stored."""
    text = str(text if text is not None else '')
    out, pos = [], 0
    for m in re.finditer(r'\(([^()]*\d[^()]*)\)', text):
        out.append(link_names(text[pos:m.end()], base, cls))
        inner = m.group(1)
        recs = names_in(text[:m.start()])
        if BENCH_WORDS.search(inner):
            out.append(chip(BENCH_URL, 'bench', 'Measured in our benchmark run, data/bench-results.json'))
        elif recs and recs[-1]['official']:
            out.append(chip(recs[-1]['official'], 'source', 'The maker\'s own page for this model'))
        else:
            out.append(chip(TASKS_URL, 'source', 'Stored in data/tasks.json'))
        pos = m.end()
    tail = text[pos:]
    out.append(link_names(tail, base, cls))
    bare = re.sub(r'\([^()]*\)', '', registry()['rx'].sub('', text))  # digits left outside names and parentheses
    if re.search(r'\d', bare):
        if BENCH_WORDS.search(text):
            out.append(chip(BENCH_URL, 'bench', 'Measured in our benchmark run, data/bench-results.json'))
        else:
            out.append(chip(TASKS_URL, 'source', 'Stored in data/tasks.json'))
    return ''.join(out)


class _Strip(HTMLParser):
    SKIP = {'a', 'script', 'style', 'pre', 'code', 'title', 'head', 'svg', 'button', 'textarea', 'noscript'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth, self.out, self.in_main = 0, [], False

    def handle_starttag(self, t, a):
        if t in self.SKIP:
            self.depth += 1

    def handle_endtag(self, t):
        if t in self.SKIP and self.depth:
            self.depth -= 1

    def handle_data(self, d):
        if not self.depth:
            self.out.append(d)


def visible_text(page):
    """Visible text outside links, code and head; the header and footer carry no model names."""
    m = re.search(r'<main[^>]*>(.*?)</main>', page, re.S)
    p = _Strip()
    p.feed(m.group(1) if m else page)
    return ' '.join(p.out)


def unlinked(page):
    return sorted({m.group(1) for m in registry()['rx'].finditer(visible_text(page))})
