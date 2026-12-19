"""Build private editorial cases from the tables of a Review 3 release.

The case key uses the volume, table and the source item's identifier. A row
number is a convenience for opening the CSV, never an identity. Reordering a
table or adding a volume must not invalidate decisions. Evidence changes to
the row, its cited passages or their translation require a fresh decision.
"""
import csv
from functools import partial
import hashlib
import json
from pathlib import Path
import re


# Older locator rows express these cautions in prose. New tables may instead
# set Review to 'flagged' without having to introduce another wording here.
INDEX_CAUTIONS = (
    'The first number', 'A single question', 'The number after', 'The type at',
    'Check the repeated', 'The printed quod', 'The index reverses',
)
SERIES = ('authority-review', 'translation-checks')
EDITOR_FIELDS = {'reviewer', 'date', 'comments', 'status', 'review status'}


def _digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(raw.encode('utf-8')).hexdigest()


def _rows(folder, path, expected):
    """Keep 1-based data record numbers even when a CSV field spans lines."""
    if not expected and not (folder / path).exists():
        return []
    with (folder / path).open(encoding='utf-8-sig', newline='') as stream:
        reader = csv.DictReader(stream, strict=True)
        fields = reader.fieldnames or []
        if not fields or len(set(fields)) != len(fields):
            raise ValueError('Check column headings in ' + path)
        rows = list(enumerate(reader, 1))
    if len(rows) != expected:
        raise ValueError(f'{path} contains {len(rows)} records, expected {expected}')
    for record, row in rows:
        if None in row or None in row.values():
            raise ValueError(f'Malformed record {record} in {path}')
    return rows


def _volume(folder, spec, series):
    n = spec['number']
    prefix = f'v{n:02}/'
    root = '/' if n == 1 else '/' + prefix
    data = json.loads((folder / prefix / 'volume-data.json').read_bytes())
    work = data['work']
    if work['volume'] != n or work['revision'] != spec['revision']:
        raise ValueError('Wrong volume or revision in ' + prefix)
    pages = {p['seq']: p for p in work['pages']}
    blocks = {b['id']: b for b in data['passages']}
    english = {t['ids'][0]: t for t in work['translations']}
    leaves = {p['id']: p['seq'] for p in pages.values()}
    leaves.update({b['id']: b['seq'] for b in blocks.values()})
    if len(leaves) != len(work['pages']) + len(data['passages']) or blocks.keys() != english.keys():
        raise ValueError('Check passage, page and translation identifiers in ' + prefix)
    counts = dict(spec['review']['tables'], locators=spec['review']['latinLinks'],
                  verification=sum('transcription' in b for b in blocks.values()))
    names = {}
    for b in blocks.values():
        for layer in ('mentions', 'phrases', 'topics'):
            for term in b.get(layer, []):
                if 'entity' in term:
                    names.setdefault(term['entity'], b['id'])

    def context(key):
        if not key:
            return None
        if key not in leaves or not re.fullmatch(r'[A-Za-z][A-Za-z0-9._-]*', key):
            raise ValueError('Invalid reader destination ' + key)
        p = pages[leaves[key]]
        translation = english.get(key, {})
        return [key, p['seq'], p['printed'], p['filename'], blocks.get(key, {}).get('text'),
                translation.get('text'), translation.get('note')]

    cases = []

    def add(name, path, record, row, identity, kind, leaf, title, details, anchor='', other='',
            *, group='check', note=False, priority=5):
        leaf = int(leaf or 0)
        if leaf and not anchor:
            anchor = pages[leaf]['id']
        if not identity or not all(identity) or (anchor and leaves.get(anchor) != leaf):
            raise ValueError(f'Check identity and leaf at {path} record {record}')
        case = f'q-v{n:02}-{name}-' + _digest(identity)[:24]
        evidence = {k: v for k, v in row.items() if k.lower() not in EDITOR_FIELDS}
        fingerprint = _digest([case, evidence, context(anchor), context(other)])
        cases.append(dict(
            id=case, fingerprint=fingerprint, vol=n, kind=kind, leaf=leaf,
            printed=pages[leaf]['printed'] if leaf else '', group=group, note=note,
            priority=priority, title=title.strip(),
            details=[text.strip() for text in details if text and text.strip()],
            anchor=anchor, url=root + '#' + anchor if anchor else '',
            other=root + '#' + other if other else '', file=path, record=record))

    def table(name):
        if name in series:
            path = 'series/' + name + '.csv'
            rows = ((i, r) for i, r in series[name] if int(r['Volume']) == n)
        else:
            path = prefix + 'tables/' + name + '.csv'
            rows = _rows(folder, path, counts[name])
        for i, row in rows:
            yield row, partial(add, name, path, i, row)

    for r, put in table('word-divisions'):
        gap = r['assessment'] == 'Possible lacuna'
        if gap:
            left, right = (pages[int(r[key])] for key in ('leaf', 'nextLeaf'))
            if left['printed'] and right['printed']:
                span = f"pp. {left['printed']}–{right['printed']}"
            else:
                span = f"leaves {left['seq']}–{right['seq']}"
            title = 'Compare another copy at ' + span
        else:
            title = r['assessment'] + ' · ' + r['reading']
        put([r['source']], 'Possible gaps' if gap else 'Word divisions', r['leaf'], title,
            [r['evidence'], 'Proposed reading · ' + r['reading'] if gap else '',
             'Break · ' + r['end'] + '  /  ' + r['start']], r['source'], r['next'],
            note=True, priority=0 if gap else 3)
    for r, put in table('regions'):
        put([r['region']], 'Empty text regions', r['leaf'], r['assessment'],
            [r['evidence'], r['region']], r['anchor'], priority=1)
    for r, put in table('scripture-checks'):
        put([r['annotation']], 'Scripture', r['leaf'], r['form'] + ' · ' + r['category'],
            [r['reason'], r['proposal'], 'Withheld identification · ' + r['withheld'], r['note']],
            r['passage'], note=True)
    for r, put in table('english-locators'):
        withheld = r['Category'] == 'Withheld'
        # Unlinked numerals have no Latin link ID. Their marked context
        # distinguishes repeated numerals within the same passage.
        put([r['Passage'], r['Link'] or r['English cue']], 'English references', r['Leaf'],
            r['Category'] + ' · ' + (r['Latin reference'] or 'English page reference'),
            [r['Reason'], r['English cue']], r['Passage'], note=withheld,
            priority=2 if withheld else 6)
    for r, put in table('question-links'):
        if not r['source']:
            put([r['target']], 'Unresolved questions', leaves[r['target']], r['heading'],
                [r['note']], r['target'], priority=2)
            continue
        diff = r['pageDiscrepancy'] == 'True'
        put([r['target']], 'Question page differences' if diff else 'Other questions', r['leaf'],
            r['printed'] + ' → p. ' + r['targetPage'] + ' · ' + r['heading'],
            [r['note'], r['cue']], r['source'], r['target'], group='check' if diff else 'routine',
            priority=2 if diff else 9)
    for r, put in table('locators'):
        if ('recorded page label differs' in r['Note'] or r['Note'].startswith(INDEX_CAUTIONS)
                or r['Review'] == 'flagged'):
            put([r['ID']], 'Other index readings', r['Leaf'], r['Printed reference'],
                [r['Note']], r['Passage'], r['Destination passage'], priority=4)
    for r, put in table('authority-review'):
        sample = names.get(r['Authority'], '')
        put([r['Authority']], 'Names and concepts', leaves.get(sample, 0),
            r['Kind'] + ' · ' + r['Label'], [r['Reason'], r['Authority'],
            'The link opens a sample occurrence.' if sample else 'Find the label in the reader’s Index.'],
            sample)
    for r, put in table('translation-checks'):
        put([r['Passage'], r['Latin cue']], 'English wording', r['Leaf'], r['Latin cue'],
            ['Compare the draft in context with these possible renderings · ' + r['Expected English forms'],
             r['Latin'], r['English draft'], r['Translation note']], r['Passage'], priority=2)
    for r, put in table('verification'):
        unresolved = r['Unresolved locators']
        put([r['Passage']], 'Unresolved references' if unresolved else 'Supplied transcription',
            r['Leaf'], 'Check ' + unresolved if unresolved else r['Section'] + ' · ' + r['Block type'],
            [r['Reading note'], r['Latin'], r['English']], r['Passage'],
            group='check' if unresolved else 'routine', priority=4 if unresolved else 10)
    for r, put in table('errata'):
        put([r['id']], 'Printer’s corrections', r['leaf'], r['latin'],
            [r['english'], r['note'], r['readingNote']], r['passage'], r['target'],
            group='routine', priority=8)
    for r, put in table('image-only'):
        put([r['page']], 'Leaves without text', r['leaf'], r['assessment'], [r['evidence']],
            r['page'], group='routine', priority=9)
    return cases


def build(folder):
    """Return the ordered private queue. Fail on a missing table, bad link or ambiguous ID."""
    folder = Path(folder)
    release = json.loads((folder / 'release.json').read_bytes())
    specs = release['volumes']
    numbers = {v['number'] for v in specs}
    if not numbers or len(numbers) != len(specs) or any(type(n) is not int or n < 1 for n in numbers):
        raise ValueError('Invalid release volume numbers')
    series = {}
    for name in SERIES:
        rows = _rows(folder, 'series/' + name + '.csv', release['seriesTables'][name])
        if any(int(r['Volume']) not in numbers for _, r in rows):
            raise ValueError('Unknown volume in ' + name)
        series[name] = rows
    cases = []
    for spec in specs:
        cases.extend(_volume(folder, spec, series))
    if len({r['id'] for r in cases}) != len(cases):
        raise ValueError('Duplicate editorial case. Check source identifiers.')
    cases.sort(key=lambda x: (x['priority'], x['vol'], x['leaf'], x['record']))
    return cases
