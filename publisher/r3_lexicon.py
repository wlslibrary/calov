"""Cross-volume discovery and editorial terminology checks for the Systema.

Apply after the local annotation and Scripture reviews. The heading register
maps a series code to [preferred label, eligible local ID, ...]. Confirm the
referent before adding an ID. Shared spelling alone is never an instruction to
merge. An alternative label must be explicit in variantLabels. Examples may
pin a preferred passage for a heading, provided the local annotation exists.
Local records, grouped evidence and draft texts keep their original identity.
"""
from collections import defaultdict
import json
from pathlib import Path
import re
from unicodedata import normalize

PROJECT = Path(__file__).resolve().parents[1] / 'editions/calov-systema'
REGISTER = PROJECT / 'review-3/lexicon.json'
UNCERTAIN = re.compile(r'unspecified|unresolved|identity uncertain|unidentified|ambiguous|\?', re.I)


def check(ok, message):
    if not ok:
        raise ValueError('Review series lexicon: ' + message)


def _rules(register):
    rules = {}
    for kind, headings in register['headings'].items():
        check(kind in ('Concept', 'Person'), 'Unexpected class ' + kind)
        for key, (preferred, *ids) in headings.items():
            variants = register['variantLabels'].get(key, [])
            check(preferred and ids and not UNCERTAIN.search(preferred), key)
            for aid in ids:
                check((kind, aid) not in rules, 'Competing identifiers for ' + aid)
                rules[kind, aid] = (kind.lower() + ':' + key, preferred, variants)
    return rules


def _verse(a):
    """Keep the numbering scheme and exact endpoints. Never infer a range from a label."""
    b = a.get('bible') or {}
    if a.get('withheld') or b.get('openEnded') or not b.get('scheme') or not b.get('book'):
        return None
    chapter, first = b.get('chapter'), b.get('first')
    end, last = b.get('endChapter', chapter), b.get('last', first)
    if not all(type(n) is int and n > 0 for n in (chapter, first, end, last)):
        return None
    if (chapter, first) > (end, last):
        return None
    return f"scripture:{b['scheme']}:{b['book']}.{chapter}.{first}-{end}.{last}"


def _refs(data):
    # Only current annotations count. A superseded pattern can survive in
    # a source ledger or terms list without providing an active destination.
    linked = defaultdict(dict)
    for b in data['passages']:
        for m in b['mentions'] + b.get('phrases', []):
            linked[m['entity']][b['id']] = b
        for m in b['topics']:
            linked[m['concept']][b['id']] = b
    return linked


def _best(aid, blocks, examples, terms):
    def score(b):
        main = any(t['concept'] == aid and t['role'] == 'main-treatment' for t in b['topics'])
        # A heading that names the subject is usually more useful than a
        # paragraph that merely inherits the surrounding heading's topic.
        explicit = any(m['entity'] == aid for m in b['mentions'] + b.get('phrases', []))
        return (b['id'] in examples, b['part'] == 'body', b['role'] != 'note',
                main, b['id'] in terms, explicit, 'heading' in b['role'],
                b['part'] != 'furniture', -b['seq'])
    return max(blocks.values(), key=score)


def _sample(b, aid):
    for m in b['mentions'] + b.get('phrases', []):
        if m['entity'] == aid and m.get('form'):
            return m['form']
    for m in b['topics']:
        if m['concept'] == aid and m.get('evidence'):
            return m['evidence']
    return b['text'][:140]


def _reading_terms(data, output):
    w = data['work']
    v = w['volume']
    terms = json.loads((PROJECT / f'v{v:02}' / 'reading-terms.json').read_bytes())
    check(terms and len({row['term'] for row in terms}) == len(terms), f'Glossary in {v}')
    source = {b['id']: b for b in data['passages']}
    english = {key: t for t in w['translations'] for key in t['ids']}
    for row in terms:
        key = row['id']
        check(key in source and key in english and source[key]['seq'] == row['seq'] and
              source[key]['part'] == 'body' and w['pages'][row['seq']-1]['seq'] == row['seq'] and
              all(row[k].strip() for k in ('term','english','note')), 'Glossary evidence ' + key)
        output.append({'Volume': v, 'Latin headword': row['term'], 'English gloss': row['english'],
                       'Context': row['note'], 'Passage': key, 'Leaf': row['seq'],
                       'Printed label': w['pages'][row['seq']-1]['printed'],
                       'Latin': source[key]['text'], 'English draft': english[key]['text'],
                       'Status': 'Proposed', 'Reviewer': '', 'Comments': ''})
    w['readingTerms'] = terms
    return {row['id'] for row in terms}


def _fold(text):
    text = ''.join(c for c in normalize('NFD', text.casefold()) if not 0x300 <= ord(c) <= 0x36f)
    return ' '.join(text.replace('æ', 'ae').replace('œ', 'oe').split())


def _audit(data, register, output):
    """Screen selected exact phrases for review. Near synonyms and inflections
    may be appropriate. Never rewrite the translation from this signal.
    """
    w = data['work']
    eng = {key: t for t in w['translations'] for key in t['ids']}
    phrases = [(latin, re.compile(r'(?<!\w)' + re.escape(_fold(latin)) + r'(?!\w)'),
                equivalents, re.compile(r'(?<!\w)(?:' + '|'.join(re.escape(_fold(e))
                for e in equivalents) + r')(?!\w)')) for latin, equivalents in register['translationChecks'].items()]
    for b in data['passages']:
        if b['part'] != 'body':
            continue
        text = _fold(b['text'])
        for term, pattern, equivalents, translation in phrases:
            if not pattern.search(text):
                continue
            draft = eng[b['id']]['text']
            if translation.search(_fold(draft)):
                continue
            output.append({'Volume': w['volume'], 'Passage': b['id'], 'Leaf': b['seq'],
                           'Printed label': w['pages'][b['seq']-1]['printed'],
                           'Latin cue': term, 'Expected English forms': ' / '.join(equivalents),
                           'Latin': b['text'], 'English draft': draft,
                           'Translation note': eng[b['id']].get('note',''),
                           'Status': 'Check in context', 'Reviewer': '', 'Comments': ''})


def apply(volumes):
    """Link each candidate series key to one extant example per other volume."""
    register = json.loads(REGISTER.read_bytes())
    rules = _rules(register)
    out = {'concordance': [], 'terminology': [], 'authority-review': [], 'translation-checks': []}
    groups, labels = defaultdict(dict), defaultdict(list)
    seen, pins = set(), set()

    def flag(v, a, reason):
        out['authority-review'].append({'Volume': v, 'Authority': a['id'], 'Label': a['label'],
            'Kind': a['kind'], 'Reason': reason, 'Reviewer': '', 'Comments': ''})

    for data in volumes:
        w = data['work']
        v = w['volume']
        check(v not in seen, f'Duplicate volume {v}')
        seen.add(v)
        terms = _reading_terms(data, out['terminology'])
        _audit(data, register, out['translation-checks'])
        refs = _refs(data)
        catalog = {a['id']: a for a in data['authorities']}
        check(len(catalog) == len(data['authorities']) and set(refs) <= catalog.keys(),
              f'Duplicate or missing local authority in {v}')
        for a in data['authorities']:
            kind, aid, label = a['kind'], a['id'], a['label']
            for k in ('crossVolume', 'authorityKey', 'preferredLabel'):
                a.pop(k, None)
            if a.get('withheld') or aid not in refs or kind not in ('Person','Concept','Scripture'):
                continue
            title = label
            if kind == 'Scripture':
                sk = _verse(a)
                if not sk:
                    flag(v, a, 'No closed, structured locus. Compare the source before linking.')
                    continue
            else:
                if UNCERTAIN.search(aid + ' ' + label):
                    flag(v, a, 'Uncertain identity. Keep separate from named persons.')
                    continue
                labels[kind, _fold(label)].append((v, a))
                entry = rules.get((kind, aid))
                if not entry:
                    continue
                sk, title, variants = entry
                check(label in (title, *variants), 'Changed label for ' + aid)
            check(v not in groups[sk], 'Competing authorities within one volume for ' + sk)
            examples = register['examples'].get(sk.split(':', 1)[1], []) if kind == 'Concept' else []
            target = _best(aid, refs[aid], examples, terms)
            if target['id'] in examples:
                pins.add((sk, target['id']))
            seq = target['seq']
            page = w['pages'][seq - 1]
            check(page['seq'] == seq and target['id'] in page['blocks'], 'Missing target ' + aid)
            prefix = '/' if v == 1 else f'/v{v:02}/'
            nav = dict(volume=v, label=w['volumeLabel'], target=target['id'], seq=seq,
                       printed=page['printed'], count=len(refs[aid]), authority=aid,
                       href=prefix + '#' + target['id'])
            groups[sk][v] = (a, title, nav, _sample(target, aid))

    for code, examples in register['examples'].items():
        for pid in examples:
            number = int(pid.split('-')[1][1:])
            if number in seen:
                check(('concept:' + code, pid) in pins, 'Revisit example ' + pid)
    for sk, members in sorted(groups.items()):
        if len(members) < 2:
            continue
        labels_here = sorted({title for _, title, _, _ in members.values()} |
                             {a['label'] for a, _, _, _ in members.values()})
        for v, (a, title, nav, evidence) in sorted(members.items()):
            a['authorityKey'] = sk
            a['crossVolume'] = [row[2] for n, row in sorted(members.items()) if n != v]
            if title != a['label']:
                a['preferredLabel'] = title
            for word in labels_here:
                if word != a['label'] and word not in a.setdefault('aliases', []):
                    a['aliases'].append(word)
            out['concordance'].append({'Series key': sk, 'Kind': a['kind'], 'Heading': title,
                'Volume': v, 'Local identifier': a['id'], 'Local label': a['label'],
                'Distinct passages': nav['count'], 'Example': nav['target'], 'Leaf': nav['seq'],
                'Printed label': nav['printed'], 'Evidence': evidence,
                'Basis': 'Exact reference' if a['kind']=='Scripture' else 'Series register',
                'Status': 'Candidate', 'Reviewer': '', 'Comments': ''})
    for entries in labels.values():
        if len(entries) > 1 and (len({a.get('authorityKey') for _, a in entries}) != 1 or
                                 'authorityKey' not in entries[0][1]):
            for v, a in entries:
                flag(v, a, 'Same heading on distinct records. Compare context and identities before combining.')
    return out
