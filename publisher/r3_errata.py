"""Review 3. Link the printer's instructions without changing the body text.

One register accepts individually encoded corrections (II) and mapped column
ranges (I). Offsets refer to the unmodified Latin and English in UTF-16 units.
The printed line label is distinct from the proposed destination line ID.
"""
from hashlib import sha256
import json
from pathlib import Path
import re

MAPS = Path(__file__).resolve().parents[1] / 'editions/calov-systema/review-3'
EN_PAGE = re.compile(r'^P\. (\d+), [^·\n]+?(?= · )', re.M)
EN_LOCATOR = re.compile(
    r'(?:P\. (\d+), )?(?:(?:[Ll]ine \d+|(?:last line|(?:second|third) line from the end))'
    r'|In the margin|In the same place)\.'
)


def check(ok, message):
    if not ok:
        raise ValueError('Review errata · ' + message)


def units(s):
    return len(s.encode('utf-16-le')) // 2


def clipped(s, start, end):
    return s.encode('utf-16-le')[start*2:end*2].decode('utf-16-le')


def line_at(block, start):
    return next(line[1] for line in reversed(block['lines']) if line[0] <= start)


def endpos(text, delimiter):
    return text.rindex(delimiter) if delimiter else len(text)


def project_columns(mapping, volume, blocks, english):
    """Resolve pinned, sequential spans. A repeated page or inherited line
    gets its own locator. Do not split a multiline quotation into corrections.
    """
    run = f'calov-v{volume:02d}-errata-003'
    for colno, col in enumerate(mapping['columns'], 1):
        key = col['passage']
        b, en = blocks[key], english[key]['text']
        la = b['text']
        check(b['seq'] == mapping['leaf'] and b['part'] == 'errata', key)
        for name, text in [('latin', la), ('english', en)]:
            check(sha256(text.encode()).hexdigest() == col[name + 'SHA256'],
                  f'{name} column changed in {key}. Realign before release.')
        entries = col['entries']
        starts = []
        pos = 0
        for item in entries:
            mark = item['locator']
            start = la.index(mark, pos)
            starts.append(start)
            pos = start + len(mark)
        starts.append(endpos(la, col.get('latinAfter')))
        en_end = endpos(en, col.get('englishAfter'))
        marks = list(EN_PAGE.finditer(en, 0, en_end))
        check(len(marks) == len(entries) and not starts[0] and not marks[0].start(),
              'Column coverage in ' + key)
        # Reuse the pilot ID and its full quoted span. Never drop a prior link.
        old = {r['start']: r for r in b.get('links', [])}
        check(len(old) == len(b.get('links', [])), 'Duplicate reference in ' + key)
        links = []
        for i, (item, match) in enumerate(zip(entries, marks, strict=True)):
            page, line = item['page'], item['line']
            check(int(match[1]) == page, 'Wrong English page in ' + key)
            start = units(la[:starts[i]])
            latin = la[starts[i]:starts[i+1]].rstrip()
            end = marks[i+1].start() if i+1 < len(entries) else en_end
            translation = en[match.start():end].rstrip()
            target, cue = item['target'], item['cue']
            dest = blocks[target]
            check(dest['text'].count(cue) == 1, 'Recheck contextual cue in ' + target)
            line_id = line_at(dest, units(dest['text'].split(cue, 1)[0]))
            ref = old.pop(start, None)
            if ref:
                check(ref['target'] == target and latin.startswith(ref['quote']) and
                      ref['kind'] == 'erratum', 'Existing link changed in ' + key)
            else:
                quote = item['locator']
                ref = dict(id=f'err-{key}-{start}', kind='erratum', zone=b['zone'],
                           quote=quote, start=start, end=start+units(quote), target=target,
                           run=run, review='candidate')
            if prefix := item.get('prefix'):
                # The isolated p. for 366 precedes the physical column break.
                previous = blocks[prefix['passage']]
                check(previous['text'].endswith(prefix['text']), 'Lost cross-column prefix')
                ref['prefix'] = prefix
            detail = item.get('note', '')
            ref.update(page=page, line=line, reading=cue, targetLine=line_id,
                       enStart=units(en[:match.start()]), enEnd=units(en[:match.end()]),
                       note=' '.join(x for x in [translation, detail,
                           'Proposed location. Verify both scans before emending.'] if x))
            links.append(ref)
            yield b, ref, colno, latin, translation, detail, mapping['imageSHA256']
        check(not old, 'Unmatched existing errata links in ' + key)
        b['links'] = links


def project_individual(blocks, english, pages):
    """Keep each supplement entry and the original destination from Review 2."""
    for key, b in blocks.items():
        if not (item := b.get('correction')):
            continue
        refs = [r for r in b.get('links', []) if r['kind'] == 'erratum']
        check(len(refs) == 1, 'Check correction link at ' + key)
        ref = refs[0]
        en = english[key]['text']
        m = EN_LOCATOR.match(en)
        check(m and (m[1] is None or int(m[1]) == item['page'])
              and ref['page'] == item['page'], 'Check English locator at ' + key)
        ref.update(line=item['line'], enStart=0, enEnd=units(m[0]))
        detail = b.get('readingNote', '')
        if detail and detail not in ref['note']:
            ref['note'] += ' ' + detail
        yield (b, ref, b.get('sourceColumn', ''), b['text'], en, detail,
               pages[b['seq']].get('imageSHA256', ''))


def apply(data):
    """Add bilingual anchors in place. Return one review row per instruction."""
    work = data['work']
    volume = work['volume']
    pages = {p['seq']: p for p in work['pages']}
    blocks = {b['id']: b for b in data['passages']}
    english = {t['ids'][0]: t for t in work['translations']}
    source = MAPS / f'errata-v{volume:02d}.json'
    rows = []
    inputs = [project_individual(blocks, english, pages)]
    if source.exists():
        mapping = json.loads(source.read_text(encoding='utf-8'))
        inputs.append(project_columns(mapping, volume, blocks, english))
    for stream in inputs:
        for b, ref, column, latin, translation, detail, scan_hash in stream:
            key = b['id']
            proposed = blocks[ref['target']]
            leaf = pages[b['seq']]
            p = pages[proposed['seq']]
            check(p['part'] == 'body' and proposed['part'] in ('body', 'margin') and
                  str(p.get('expectedPrinted', p['printed'])) == str(ref['page']),
                  'Destination page mismatch for ' + ref['id'])
            check(clipped(b['text'], ref['start'], ref['end']) == ref['quote'] and
                  latin.startswith(ref['quote']), 'Misaligned Latin ' + key)
            en_label = clipped(english[key]['text'], ref['enStart'], ref['enEnd'])
            check(en_label and translation.startswith(en_label), 'Misaligned English ' + key)
            check(all(m['end'] <= ref['start'] or m['start'] >= ref['end']
                      for m in b['mentions']), 'Overlapping link at ' + key)
            prefix = ref.get('prefix', {})
            rows.append(dict(volume=volume, leaf=b['seq'], column=column,
                             id=ref['id'], passage=key, sourceLine=line_at(b, ref['start']),
                             prefixPassage=prefix.get('passage', ''), prefix=prefix.get('text', ''),
                             latin=latin, english=translation, page=ref['page'], line=ref['line'],
                             latinLocator=ref['quote'], start=ref['start'], end=ref['end'],
                             englishPassage=english[key]['id'], englishLocator=en_label,
                             enStart=ref['enStart'], enEnd=ref['enEnd'],
                             target=ref['target'], targetLeaf=p['seq'],
                             targetLine=ref.get('targetLine', ''), cue=ref.get('reading', ''),
                             note=ref['note'], readingNote=detail, scan=leaf['href'],
                             imageSHA256=scan_hash, targetScan=p['href'],
                             status='Awaiting human verification', reviewer='', date='', comments=''))
    check(len(rows) == len({r['id'] for r in rows}), 'Duplicate correction IDs')
    check(len(rows) == {1: 38, 2: 108, 3: 0}.get(volume, len(rows)),
          f'Check errata coverage in Volume {volume}')
    return rows
