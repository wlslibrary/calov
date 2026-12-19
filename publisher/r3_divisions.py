"""Annotate doubtful divisions, regions without text and image-only leaves.

To prepare a volume, run python publisher/r3_divisions.py build-private/v04
and save its output as a *new* review-3/divisions-v04.json. Inspect the pinned
JPEGs, including both sides of each break. Complete each record in that file.
Use a nearby passage as the anchor for a region with no ID of its own.
Distinguish printed evidence from conjecture and record gaps explicitly.
Use the conversion report after supplements so no supplied leaf is classified
as image-only. The published Latin, its segmentation and its IDs stay intact.
"""
import argparse
import json
from pathlib import Path

MAPS = Path(__file__).resolve().parents[1] / 'editions/calov-systema/review-3'
STATUS = 'Pending human verification'


def _check(condition, detail):
    if not condition:
        raise ValueError('Recheck scans for Review 3: ' + detail)


def template(data, conversion):
    """Generate empty proposals with exact source anchors for this conversion."""
    pages = {p['seq']: p for p in data['work']['pages']}
    leaves = sorted(n for n, p in pages.items() if not p['blocks'])
    _check(leaves == sorted(conversion['untranscribed']), 'image-only coverage changed')
    return dict(
        volume=data['work']['volume'], sourceSHA256=conversion['sourceSHA256'],
        divisions=[dict(j, assessment='', reading='', evidence='')
                   for j in conversion['unresolvedJoins']],
        regions=[dict(region=k, leaf=None, anchor='', assessment='', evidence='')
                 for k in conversion['emptyRegions']],
        imageOnly=[dict(leaf=n, filename=pages[n]['filename'], assessment='', evidence='')
                   for n in leaves])


def apply(data, conversion):
    """Attach provisional scan notes and return rows for the private review tables."""
    expected = template(data, conversion)
    volume = expected['volume']
    journal = json.loads((MAPS / f'divisions-v{volume:02}.json').read_bytes())
    for field in ('volume', 'sourceSHA256'):
        _check(journal[field] == expected[field], 'changed ' + field)
    for section, key in [('divisions', 'source'), ('regions', 'region'), ('imageOnly', 'leaf')]:
        rows = journal[section]
        by_key = {r[key]: r for r in rows}
        _check(len(by_key) == len(rows) == len(expected[section]) and
               set(by_key) == {s[key] for s in expected[section]}, 'coverage of ' + section)
        for stub in expected[section]:
            row = by_key[stub[key]]
            for field, value in stub.items():
                here = f'{field} in {section} record {stub[key]}'
                if field == 'leaf' and section == 'regions':
                    _check(isinstance(row.get(field), int), 'missing ' + here)
                elif field in ('assessment', 'reading', 'evidence', 'anchor'):
                    _check(isinstance(row.get(field), str) and row[field].strip(), 'missing ' + here)
                else:
                    _check(field in row and row[field] == value, 'changed ' + here)

    blocks = {b['id']: b for b in data['passages']}
    pages = {p['seq']: p for p in data['work']['pages']}
    divisions, regions, images = [], [], []
    for r in journal['divisions']:
        a, b = blocks[r['source']], blocks[r['next']]
        _check(a['seq'] == r['seq'] and a['text'].endswith(r['end'])
               and b['text'].startswith(r['start']), 'changed division at ' + r['source'])
        divisions.append(dict(source=a['id'], leaf=a['seq'], next=b['id'], nextLeaf=b['seq'],
                              end=r['end'], catchword=r['catch'] or '', start=r['start'],
                              reason=r['reason'], assessment=r['assessment'], reading=r['reading'],
                              evidence=r['evidence'], scan=pages[a['seq']]['href'],
                              nextScan=pages[b['seq']]['href'], status=STATUS))
    for r in journal['regions']:
        anchor = blocks.get(r['anchor'])
        _check(anchor and anchor['seq'] == r['leaf'] and
               (r['region'] == anchor['id'] or r['region'].startswith(f"facs_{r['leaf']}_")),
               'changed region anchor ' + r['region'])
        regions.append(dict(r, scan=pages[r['leaf']]['href'], status=STATUS))
    for r in journal['imageOnly']:
        page = pages[r['leaf']]
        images.append(dict(r, page=page['id'], scan=page['href'], status=STATUS))

    for row in divisions:
        stop = '' if row['reading'].endswith(('.', '!', '?')) else '.'
        note = f"Proposed reading “{row['reading']}”{stop} {row['evidence']}"
        blocks[row['source']]['divisionReview'] = note
    for row in images:
        pages[row['leaf']]['description'] = row['evidence'] + ' No transcription is recorded for this image.'
    return {'word-divisions': divisions, 'regions': regions, 'image-only': images}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    directory = parser.parse_args().directory
    data = json.loads((directory / 'volume-data.json').read_bytes())
    report = json.loads((directory / 'volume-report.json').read_bytes())
    print(json.dumps(template(data, report['conversion']), ensure_ascii=False, indent=2))
