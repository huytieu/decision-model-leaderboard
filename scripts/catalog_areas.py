"""Fixed area taxonomy and the rules that place an entry in one area. Used by ingest_lists.py and areas.py."""
import re

AREAS = [
    'Hosted decision APIs', 'Open decision models', 'Inference engines & runtimes', 'SDKs & integrations',
    'Classification & routing', 'Verification & guardrails', 'Scoring & ranking', 'Agent decisions',
    'Browser & OS action', 'CLI & pipelines', 'Evaluation & benchmarks', 'Calibration & research',
    'Data labeling & curation', 'Domain tools', 'Creative & media', 'Voice & conversation',
    'Games & simulation', 'Robotics & physical', 'Finance', 'Compliance & legal', 'Related lists & discussions',
]
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

# Keyword fallback, checked in order against name + description.
KW = [
    ('Inference engines & runtimes', r'\b(inference engine|runtime|serving|serve[sd]?|llama\.cpp|vllm|onnx|gguf|ollama|mlx|tensorrt|webgpu|quantiz)'),
    ('Browser & OS action', r'\b(browser|computer[- ]use|desktop|screen|gui agent|playwright|accessibility tree|macos|android)'),
    ('Voice & conversation', r'\b(voice|speech|audio|call center|conversation|dialog|transcri|phone)'),
    ('Robotics & physical', r'\b(robot|drone|embodied|vehicle|sensor|iot)'),
    ('Finance', r'\b(trading|trader|stock|crypto|portfolio|invoice|fintech|payments?|bank|finance|financial|market)'),
    ('Compliance & legal', r'\b(compliance|legal|contract|regulat|gdpr|audit|policy check|privacy|license check)'),
    ('Games & simulation', r'\b(game|chess|poker|simulat|npc|minecraft|puzzle|roguelike|tetris|snake)'),
    ('Creative & media', r'\b(image gen|video|music|creative|art\b|photo|illustrat|design tool|podcast|3d|animation|slide)'),
    ('Evaluation & benchmarks', r'\b(benchmark|leaderboard|eval(uation|s)?\b|test suite|harness|calibration curve|reliability diagram)'),
    ('Data labeling & curation', r'\b(label|annotat|curat|dataset|dedup|data cleaning|synthetic data)'),
    ('Verification & guardrails', r'\b(guard|verif|moderat|safety|injection|policy|approve|permission|gate|firewall|validat|hallucinat|fact[- ]check|review)'),
    ('Scoring & ranking', r'\b(rank|rerank|scor(e|ing)|rubric|rating|prioriti|judge|preference|reward)'),
    ('Agent decisions', r'\b(agent|tool call|tool choice|tool selection|next action|orchestrat|handoff|escalat|coding)'),
    ('Classification & routing', r'\b(classif|rout(e|er|ing)|triage|categor|intent|tagging|sentiment|spam|label|sort)'),
    ('CLI & pipelines', r'\b(cli\b|command[- ]line|terminal|shell|pipeline|workflow|cron|github action|git hook|etl|script)'),
    ('SDKs & integrations', r'\b(sdk|client|adapter|plugin|integration|provider|wrapper|binding|library|package|middleware|crate|gem)\b'),
    ('Calibration & research', r'\b(paper|research|study|calibrat|reproduc|ablation|analysis|probe|theory|arxiv)'),
]
SECTION = [  # (section regex, area or None for keyword fallback or a callable name)
    (r'hosted apis|models / hosted|provider integrations', 'Hosted decision APIs'),
    (r'open source$|open models|open weights|extraction models', 'Open decision models'),
    (r'inference techniques|runtimes|serving', 'Inference engines & runtimes'),
    (r'infra|sdks|framework integrations|guides and cookbooks|official resources|official$|community clients|system one & jev', 'SDKs & integrations'),
    (r'classification|routing', 'Classification & routing'),
    (r'verification|guardrails$|content moderation|review & verification', 'Verification & guardrails'),
    (r'scoring', 'Scoring & ranking'),
    (r'agent decisions|agent tools|^agents', 'Agent decisions'),
    (r'browser|screen & device', 'Browser & OS action'),
    (r'cli & pipelines', 'CLI & pipelines'),
    (r'evaluation & benchmarking|benchmark|leaderboard|baselines|component datasets|probes & studies|^evaluation', 'Evaluation & benchmarks'),
    (r'calibration|open reproductions|papers|foundations|microscope|train & adapt|shape before|sold against|name comes from', 'Calibration & research'),
    (r'data labeling', 'Data labeling & curation'),
    (r'creative|media', 'Creative & media'),
    (r'voice', 'Voice & conversation'),
    (r'game|demos', 'Games & simulation'),
    (r'robotics', 'Robotics & physical'),
    (r'finance', 'Finance'),
    (r'compliance', 'Compliance & legal'),
    (r'related|articles|commentary|docs & ecosystem|news', 'Related lists & discussions'),
    (r'adaptive|code navigation|context|data & search|search & data|domain|apps & utilities|scientific|applications|built with jev|routing, data', 'Domain tools'),
]
LINKISH = re.compile(r'https://(?:news\.ycombinator\.com|x\.com|twitter\.com|(?:www\.)?reddit\.com|medium\.com|substack\.com|youtu|www\.youtube|linkedin\.com|dev\.to|thoughtworks\.com|[^/]*blog[^/]*)', re.I)
PAPER = re.compile(r'arxiv\.org|openreview\.net|doi\.org|aclanthology|huggingface\.co/papers', re.I)


def kw_area(text):
    t = text.lower()
    for area, rx in KW:
        if re.search(rx, t):
            return area
    return None


def area_for_listed(section, name, desc, url):
    sec = re.sub(r'^full list / ', '', re.sub(r'^[^\w]+', '', section), flags=re.I).lower()
    text = f'{name} {desc}'
    if PAPER.search(url):
        return 'Calibration & research'
    base = None
    for rx, area in SECTION:
        if re.search(rx, sec):
            base = area
            break
    gh = 'github.com' in url
    if base == 'Related lists & discussions':
        if gh and not re.search(r'awesome|curated list|list of', text, re.I):
            return kw_area(text) or 'Domain tools'
        return 'Related lists & discussions'
    if base in ('SDKs & integrations', 'Domain tools', 'Calibration & research', 'Open decision models', 'Games & simulation', None):
        kw = kw_area(text)
        if base == 'SDKs & integrations' and kw in ('Inference engines & runtimes', 'Evaluation & benchmarks'):
            return kw
        if base == 'Open decision models' and kw == 'Inference engines & runtimes' and re.search(r'engine|runtime|server|serving', text, re.I):
            return kw
        if base == 'Games & simulation' and kw == 'Robotics & physical' and re.search(r'robot', text, re.I):
            return kw
        if base == 'Calibration & research' and 'open reproductions' in sec and re.search(r'weights|model|checkpoint|adapter|fine-?tun', text, re.I):
            return 'Open decision models'
        if base in ('Domain tools', None):
            return kw or 'Domain tools'
    if base == 'Agent decisions' and 'guardrails' in sec and kw_area(text) == 'Verification & guardrails':
        return 'Verification & guardrails'
    return base or 'Domain tools'


CAT_AREA = {'benchmark': 'Evaluation & benchmarks', 'eval-harness': 'Evaluation & benchmarks', 'dataset': 'Evaluation & benchmarks',
            'reward-model': 'Scoring & ranking', 'judge-model': 'Scoring & ranking', 'reranker': 'Scoring & ranking',
            'guard-classifier': 'Verification & guardrails', 'router': 'Classification & routing',
            'classifier': 'Classification & routing', 'typed-output-lib': 'SDKs & integrations'}


def area_for_existing(e):
    cat, kind, name = e.get('category'), (e.get('kind') or '').split()[0], e['name']
    text = f"{name} {e.get('what', '')}"
    if re.search(r'awesome|radar', name, re.I):
        return 'Related lists & discussions'
    if kind == 'paper':
        return 'Calibration & research'
    if cat in CAT_AREA:
        return CAT_AREA[cat]
    if cat == 'decision-api':
        if re.search(r'llama\.cpp|transformers', name, re.I):
            return 'Inference engines & runtimes'
        return {'hosted-api': 'Hosted decision APIs', 'service': 'Hosted decision APIs', 'open-weights': 'Open decision models'}.get(kind, 'SDKs & integrations')
    return kw_area(text) or 'Domain tools'


CAT_FOR_AREA = {'Hosted decision APIs': 'decision-api', 'Open decision models': 'decision-api', 'Classification & routing': 'router',
                'Verification & guardrails': 'guard-classifier', 'Scoring & ranking': 'judge-model', 'Evaluation & benchmarks': 'eval-harness',
                'SDKs & integrations': 'typed-output-lib', 'Inference engines & runtimes': 'typed-output-lib'}
KIND_FOR_AREA = {'Hosted decision APIs': 'hosted-api', 'Open decision models': 'open-weights', 'Evaluation & benchmarks': 'benchmark',
                 'Related lists & discussions': 'link'}

AREA_DESC = {
    'Hosted decision APIs': 'Vendor endpoints that return typed, calibrated answers',
    'Open decision models': 'Open-weight decision models and their checkpoints',
    'Inference engines & runtimes': 'Servers and runtimes that run decision models locally or at scale',
    'SDKs & integrations': 'Client libraries, framework adapters, provider listings and cookbooks',
    'Classification & routing': 'Triage, intent, tagging and model or tool routing',
    'Verification & guardrails': 'Checks, gates, moderation and policy enforcement',
    'Scoring & ranking': 'Rubric scoring, reranking, preference and reward models',
    'Agent decisions': 'Choosing the next step, tool or escalation inside an agent loop',
    'Browser & OS action': 'Picking the next click, key or window action',
    'CLI & pipelines': 'Command-line tools, hooks and batch pipelines',
    'Evaluation & benchmarks': 'Benchmarks, leaderboards, harnesses and datasets',
    'Calibration & research': 'Papers, studies, reproductions and calibration work',
    'Data labeling & curation': 'Labeling, dedupe and dataset curation',
    'Domain tools': 'Applications for one industry or workflow',
    'Creative & media': 'Image, video, music and design tools',
    'Voice & conversation': 'Speech, calls and dialogue',
    'Games & simulation': 'Games, simulations and interactive demos',
    'Robotics & physical': 'Robots, devices and sensors',
    'Finance': 'Trading, payments and finance workflows',
    'Compliance & legal': 'Contracts, policy and regulatory checks',
    'Related lists & discussions': 'Awesome lists, articles, threads and talks',
}
