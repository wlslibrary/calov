"""Review 3. Screen Scripture links after draft alignment and before publication.

The bounds in scripture-bounds.json derive from the four pinned SIL chapter
tables. Each chapter records max(English, Original) and, only if larger,
max(English, Original, Vulgate, Septuagint). These are reference bounds, not
mappings. A verse in a different numbering scheme is a question for review.

Each row in scripture-review.json contains a mention ID, passage ID, authority
ID, exact form and proposed comparison. These decisions apply to one occurrence
only. For later volumes add rows for doubtful in-range references after comparing
the notes and neighboring text. Never apply a correction to the witness here.
"""
from collections import defaultdict
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1] / 'editions/calov-systema/review-3'
LIMITS = json.loads((ROOT/'scripture-bounds.json').read_bytes())['bounds']
PROPOSALS = json.loads((ROOT/'scripture-review.json').read_bytes())


def classify(ref):
    """A nonempty result suspends a machine link without inferring a substitute."""
    book, ch, first, last = (ref[k] for k in ('book', 'chapter', 'first', 'last'))
    if book not in LIMITS:
        return 'unknown', 'This book needs a reference table before automatic linking.'
    if not 1 <= ch <= len(LIMITS[book]) or not 1 <= first <= last:
        return 'range', 'The chapter or range needs review.'
    n = LIMITS[book][ch-1]
    common, outer = n if isinstance(n, list) else (n, n)
    if last > outer:
        return 'bounds', f'The proposed verse exceeds the chapter limit ({outer}) across the comparison tables.'
    if last > common:
        return 'numbering', 'Possible Vulgate or Septuagint numbering. Verify the passage before linking.'
    return '', ''


def _context(text, mention):
    # Example: "c.III. Ex. V.15" has a chapter number BEFORE the book.
    # Marker v. may have been parsed as Roman five. Avoid ordinary chapter V.
    if not re.fullmatch(r'(?:[1-3][. ]*)?[A-Za-z]+[.:]\s*[vV][.:]\s*\d+(?:[–,\-]\s*\d+)?', mention['form']):
        return ''
    prefix = text.encode('utf-16-le')[:2*mention['start']].decode('utf-16-le')
    if re.search(r'\b(?:(?:cap|c)\.\s*[0-9IVXLC]+|[0-9IVXLC]+\.\s*cap)\.\s*(?:ad\s+)?$', prefix, re.I):
        return 'An earlier chapter number suggests that v. marks the verse.'
    return ''


def _pin_index(records):
    """Refuse stale context decisions, including two matches with the same ID."""
    supplied = {b['id'] for b in records}
    result = {}
    for key, pid, aid, form, prompt in PROPOSALS:
        if pid in supplied:
            if key in result or not prompt.strip():
                raise ValueError('Check Scripture decision '+key)
            result[key] = (pid, aid, form, prompt)
    return result


def apply(data):
    """Return review rows, keeping every original citation and its UTF-16 span."""
    blocks = data['passages']
    work = data['work']
    source = {p['seq']:p for p in work['pages']}
    translations = {t['ids'][0]:t for t in work['translations']}
    catalog = {a['id']:a for a in data['authorities'] if a['kind']=='Scripture'}
    pending = _pin_index(blocks)
    rows = []
    affected = set()
    active = defaultdict(dict)
    for block in blocks:
        pid = block['id']
        page = source[block['seq']]
        prior = list(block.get('supersededPatterns', []))
        for m in list(block.get('mentions', [])) + prior:
            aid = m['entity']
            if aid not in catalog:
                continue
            auth = catalog[aid]
            ref = auth.get('bible') or auth.get('withheldBible')
            # A book name or open range is not a numbered single-verse link.
            code, reason = classify(ref) if ref else ('', '')
            ctx = _context(block['text'], m)
            if ctx and not reason:
                code, reason = 'marker', ctx
            proposal = ''
            if m['id'] in pending:
                exp_pid, exp_key, form, proposal = pending.pop(m['id'])
                if (pid, aid, m['form']) != (exp_pid, exp_key, form):
                    raise ValueError('Recheck Scripture evidence at '+pid)
                if not reason:
                    code, reason = 'context', 'Check the citation against the wording and context.'
            if not reason and m not in prior:
                active[aid].setdefault(m['form'], block['zone'])
                continue
            if not reason:
                code, reason = 'earlier', 'A previous review withheld this identification.'
            if m.get('review')!='candidate':
                raise ValueError('Review a non-candidate Scripture decision manually at '+pid)
            quote = block['text'].encode('utf-16-le')[2*m['start']:2*m['end']].decode('utf-16-le')
            if not quote or quote != m['form']:
                raise ValueError('Recheck Scripture offsets at '+pid)
            if m not in prior:
                if 'evidenceOrder' not in block:
                    block['evidenceOrder'] = [
                        x['id'] for x in block['mentions']
                        if not x.get('packet') and '-semantics-' not in x.get('run','')
                    ]
                block['mentions'].remove(m)
                block.setdefault('supersededPatterns', []).append(m)
            affected.add(aid)
            note = translations[pid].get('note','')
            info = dict(form=quote, reason=reason, proposal=proposal, authority=aid,
                        annotation=m['id'], category=code)
            checks = block.setdefault('scriptureChecks', [])
            if not any(q['annotation']==m['id'] for q in checks):
                checks.append(info)
            rows.append(dict(passage=pid, leaf=page['seq'], printed=page.get('printed',''),
                             **info, withheld=auth.get('withheldLabel',auth['label']),
                             note=note, scan=page.get('href',''), status='Awaiting human verification'))
    if pending:
        raise ValueError('Lost Scripture evidence for '+', '.join(sorted(pending)))
    for aid in affected:
        # Reindex each distinct spelling under its first surviving occurrence.
        a = catalog[aid]
        a['terms'] = [[zone, form] for form, zone in active[aid].items()]
        if not active[aid]:
            # Keep the ID for the evidence ledger. No live Bible or index target.
            a['withheld'] = True
            if 'bible' in a:
                a['withheldBible'] = a.pop('bible')
            a.setdefault('withheldLabel', a['label'])
            a['label'] = a['withheldLabel'].removesuffix(' (unresolved)') + ' (unresolved)'
            a['info'] = 'Automatic link withheld. Check the printed citation and its context.'
    return rows
