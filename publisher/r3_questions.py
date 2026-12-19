"""Tie printed index locators to particular question headings, preserving the print.

The map for volume N is editions/calov-systema/review-3/questions-vNN.json.
The source block, UTF-16 locator start, exact printed quote and preceding cue
distinguish even repeated numerals within a column. The destination is a
passage ID qualified by a heading prefix and its own printed label. Both
readings stay intact. The proposed link may differ from a page-only match.

For a question without a defensible index match, record only its target,
heading prefix, page and an 'unresolved' explanation. No link is fabricated.
Include every question identified by the discourse layer in the review.
"""
import json
from pathlib import Path
import re


MAPS = Path(__file__).resolve().parents[1] / 'editions/calov-systema/review-3'


def _check(condition, message):
    if not condition:
        raise ValueError('Review printed question links: ' + message)


def _locate(src, entry):
    """Require a unique existing match or an explicit, nonoverlapping new one."""
    block = src['id']
    quote = entry['printed']
    start = entry['start']
    end = start + len(quote.encode('utf-16-le')) // 2
    raw = src['text'].encode('utf-16-le')
    _check(src['part'] == 'index' and 0 <= start < end <= len(raw) // 2 and
           raw[start*2:end*2].decode('utf-16-le') == quote, 'changed locator in ' + block)
    _check(entry['cue'] and raw[:start*2].decode('utf-16-le').rstrip().endswith(entry['cue']),
           'changed index wording in ' + block)
    links = src.setdefault('links', [])
    matches = [link for link in links if link['start'] == start]
    if entry.get('new'):
        for layer in ('links', 'mentions', 'phrases'):
            _check(not any(m['start'] < end and start < m['end'] for m in src.get(layer, [])),
                   'overlapping new reference in ' + block)
        link = dict(id=f'question-{block}-{start}', start=start, end=end, kind='index',
                    quote=quote, review='candidate', run='calov-review-3-questions')
        links.append(link)
        links.sort(key=lambda ref: ref['start'])
        return link
    _check(len(matches) == 1 and matches[0]['end'] == end and
           matches[0]['quote'] == quote and matches[0]['kind'] == 'index',
           'changed index link at ' + block + ' ' + quote)
    return matches[0]


def apply(data):
    """Apply the volume's decisions to fresh built data and return editorial rows."""
    work = data['work']
    number = work['volume']
    entries = json.loads((MAPS / f'questions-v{number:02}.json').read_bytes())
    blocks = {b['id']: b for b in data['passages']}
    pages = {p['seq']: p['printed'] for p in work['pages']}
    questions = {k for k, b in blocks.items() if b.get('scope') == k and
                 any(d['role'] == 'question' for d in b.get('discourse', []))}
    targets = {e['target'] for e in entries}
    _check(targets == questions, 'unaccounted or unexpected headings ' +
           str(sorted(questions ^ targets)))
    rows = []
    seen = set()
    for e in entries:
        dst = blocks[e['target']]
        label = pages[dst['seq']]
        _check(dst['part'] == 'body' and str(label) == str(e['page']) and
               e['heading'] and dst['text'].startswith(e['heading']),
               'changed question heading ' + dst['id'])
        row = dict(source='', leaf='', linkID='', printed='', target=dst['id'],
                   targetLeaf=dst['seq'], targetPage=label, previousTarget='', cue='',
                   heading=dst['text'], note='', pageDiscrepancy='', status='Pending human verification')
        if e.get('unresolved'):
            _check(not e.get('source'), 'unresolved question also has an index match')
            row.update(status='Unresolved', note=e['unresolved'])
            rows.append(row)
            continue
        src = blocks[e['source']]
        ref = _locate(src, e)
        _check(ref.get('review') == 'candidate' and not ref.get('question'),
               'preserve existing editorial decision ' + ref['id'])
        _check(ref['id'] not in seen, 'duplicate locator ' + ref['id'])
        seen.add(ref['id'])
        numbers = re.findall(r'[0-9]+', e['printed'])
        _check(len(numbers) == 1, 'expected a single locator at ' + src['id'])
        printed = int(numbers[0])
        _check(ref.get('page', printed) == printed, 'unexpected index page at ' + src['id'])
        if src.get('indexQuestion'):
            _check(src['indexQuestion'] == dst['id'], 'conflict with existing match ' + src['id'])
        mismatch = str(printed) != str(label)
        detail = e.get('reason', '')
        # Keep earlier explanations, particularly the two-clause entry in III.
        if (src.get('indexQuestion') and ref.get('target') == dst['id']
                and (not mismatch or f'p. {label}' in ref['note'])):
            note = ' '.join(filter(None, [detail, ref['note']]))
        else:
            note = ' '.join(filter(None, [
                f'The index reads {e["printed"]}.',
                f'The matching question begins on p. {label} (leaf {dst["seq"]}).',
                detail, 'Proposed from the wording. Check against the scans.'
            ]))
        row.update(source=src['id'], leaf=src['seq'], linkID=ref['id'], printed=e['printed'],
                   previousTarget=ref.get('target', ''), cue=e['cue'], note=note,
                   pageDiscrepancy=mismatch)
        ref.update(target=dst['id'], page=printed, note=note,
                   question=True, pageDiscrepancy=mismatch)
        rows.append(row)
    return rows
