"""Project existing index destinations onto the English drafts without rewriting them.

An English locator points to the Latin link ID, never to a destination guessed
from the draft. Positions are UTF-16 half-open offsets for JavaScript. A
translation can omit, repeat or transpose a reference. Only unambiguous
occurrences in matching order are clickable. The rest remain review evidence.
"""
from collections import defaultdict
import re


# Read page cues, not arbitrary digits (biblical references, chapter numbers,
# lists and dates often occur next to a genuine locator). A continued number
# needs a page list on its left and punctuation or an extent on its right.
_FIRST = re.compile(r'(?<!\w)(?:pp?\.|pages?)\s*(?P<n>[0-9]+)(?![0-9:])', re.I)
_EXTENT = r'(?:\s*ff?\.| and following| and the following page)'
_NEXT = re.compile(
    rf'(?:{_EXTENT})?\s*[,–-]\s*(?P<n>[0-9]+)(?=$|\n|[.,;–)\]-]|{_EXTENT})',
    re.I,
)
# A few entries resume a list from another column or omit the printed "p.".
# Quote both sides before accepting an exception. Do not make first-of-line
# numbers a general rule. They are frequently ordinals in the English edition.
_UNMARKED = {
    'cal-v2-x0693-03': ('148. 150. voce Dei', '148, 150. The word “God,”'),
    'cal-v2-x0695-03': ('411. spatijs imaginarijs', '411. Imaginary spaces'),
    'cal-v2-x0698-15': ('44. praedestinatione ad peccata', '44. Predestination to sins'),
    'cal-v2-x0700-20': ('447. desiderio Dei', '447. God’s desire'),
    'cal-v2-x0707-06': ('Athei politici 133.', 'Political atheists, 133.'),
    'cal-v2-x0718-09': ('à quibusnam labefactetur? 412.', 'Who undermines it? 412.'),
    'cal-v2-x0718-14': ('non contrariæ 466.', 'They are not opposed, 466.'),
}
_CONTESTED = {
    ('cal-v1-x1330-02', 'p-14e52fa6284d584a'):
        ('p.11', 'The English reads “second and third councils” here. Check whether the '
                 'numerals indicate councils rather than pages. The proposed page 11 '
                 'destination is uncertain.'),
    ('cal-v2-x0674-04', 'p-ff050ebab62ab179'):
        ('3', 'The 3 after p. 38 appears to enumerate “Usefulness” in a list. '
              'The proposed page 3 destination is uncertain.'),
}


def _units(text):
    return len(text.encode('utf-16-le')) // 2


def _cues(block, text):
    """Yield English candidates in reading order, preserving e.g. 053 as printed."""
    cues = []
    for match in _FIRST.finditer(text):
        while match:
            i, j = match.span('n')
            if re.match(r'\.\d', text[j:]):
                # An odd string such as "p. 5.76" cannot mean an assured p. 5.
                j += len(re.match(r'(?:\.\d+)+', text[j:])[0])
                cues.append((i, j, None))
                break
            cues.append((i, j, int(match['n'])))
            match = _NEXT.match(text, j)
    if block['id'] in _UNMARKED:
        latin, english = _UNMARKED[block['id']]
        if block['text'].count(latin) != 1 or text.count(english) != 1:
            raise ValueError('Recheck unmarked number in ' + block['id'])
        pos = text.index(english)
        for number in re.finditer(r'[0-9]+', english):
            cues.append((pos + number.start(), pos + number.end(), int(number[0])))
    return sorted(cues)


def _align(block, text, links, report):
    cues = _cues(block, text)
    keep = []
    latin, english = defaultdict(list), defaultdict(list)
    for i, j, n in cues:
        english[n].append((i, j))
    for link in links:
        contest = _CONTESTED.get((block['id'], link['id']))
        if contest:
            quote, reason = contest
            if quote != link['quote']:
                raise ValueError('Recheck disputed locator in ' + block['id'])
            if reason not in link['note']:
                link['note'] += ' ' + reason
            block['locatorReview'] = reason
            report('Withheld', link, '', reason)
            continue
        number = re.fullmatch(r'(?:(?:pag|p)\s*[.:]?\s*)?([0-9]+)\.?', link['quote'], re.I)
        if not number:
            report('Withheld', link, '', 'The Latin cue has no single identifiable numeral.')
            continue
        n = int(number[1])
        if link.get('page') is not None and n != int(link['page']):
            raise ValueError('Preserve the printed number in ' + block['id'])
        latin[n].append(link)
    for n, source in latin.items():
        options = english[n]
        if len(options) != len(source):
            # Both Lucidus and the Council of Lyons point to 229. Only the
            # Lucidus reference has a Latin link. The other stays in the ledger.
            if (block['id'] == 'cal-v1-x1315-03' and n == 229 and len(source) == 1
                    and source[0]['id'] == 'p-7cf3999138a74e4f'
                    and 'Lucidus de merito universali p.229.' in block['text']):
                options = [(i, j) for i, j in options
                           if text[:j].endswith('Lucidus on universal merit, p. 229')]
            if len(options) != len(source):
                for link in source:
                    report('Withheld', link, '', 'Counts of corresponding marked numerals differ.')
                continue
        for link, (i, j) in zip(source, options, strict=True):
            keep.append((link, i, j))
    keep.sort(key=lambda row: row[0]['start'])
    # Refuse both sides of an inversion. Reordering a phrase in a later
    # translation must not silently transfer a link to another entry.
    accepted = set()
    for k, (link, i, j) in enumerate(keep):
        if (any(end > i for _, _, end in keep[:k]) or
                any(start < j for _, start, _ in keep[k+1:])):
            report('Withheld', link, text[i:j], 'Verify the ordering of Latin and English numerals.')
        else:
            accepted.add((i, j))
            yield dict(id=link['id'], start=_units(text[:i]), end=_units(text[:j]))
    for i, j, n in cues:
        if (i, j) not in accepted:
            reason = ('No matching Latin link. Check the printed reference and page sequence.'
                      if n not in latin or (block['id'] == 'cal-v1-x1315-03' and n == 229)
                      else 'Check competing or reordered page references before assigning a link.')
            context = text[max(0, i-45):i] + '⟦' + text[i:j] + '⟧' + text[j:j+20]
            report('Unlinked', None, context, reason)


def apply(data):
    """Attach clickable English ranges and return review rows for exceptions."""
    translations = {t['ids'][0]: t['text'] for t in data['work']['translations']}
    records = []
    for b in data['passages']:
        if b.get('part') not in ('index', 'errata'):
            continue
        text = translations[b['id']]
        links = sorted(b.get('links', []), key=lambda r: r['start'])

        def report(category, link, cue, reason):
            records.append({
                'Passage': b['id'], 'Leaf': b['seq'], 'Category': category,
                'Latin reference': link['quote'] if link else '', 'English cue': cue,
                'Link': link['id'] if link else '', 'Reason': reason,
                'Status': 'Awaiting human verification', 'Reviewer': '', 'Date': '', 'Comments': '',
            })

        if b['part'] == 'errata':
            # The errata editor supplies whole locator phrases (including a
            # line number when available), not merely the first page numeral.
            anchors = []
            for link in links:
                if 'enStart' in link and 'enEnd' in link:
                    anchors.append(dict(id=link['id'], start=link['enStart'], end=link['enEnd']))
                else:
                    report('Withheld', link, '', 'Verify the English erratum locator.')
        else:
            anchors = list(_align(b, text, links, report))
        anchors.sort(key=lambda a: a['start'])
        utf = text.encode('utf-16-le')
        end = 0
        for a in anchors:
            if not (end <= a['start'] < a['end'] <= len(utf) // 2 and
                    utf[2*a['start']:2*a['end']].decode('utf-16-le').strip()):
                raise ValueError('Invalid English locator in ' + b['id'])
            end = a['end']
        if anchors:
            b['englishLinks'] = anchors
        else:
            b.pop('englishLinks', None)
    return records
