"""Reader copies of the base TEI. The private editorial files are never written here."""
import re
import xml.etree.ElementTree as ET

NS = 'http://www.tei-c.org/ns/1.0'
T = '{' + NS + '}'
ID = '{http://www.w3.org/XML/1998/namespace}id'

# Apply these only to the edition's own header text. Leave the witness,
# transcriber observations, names, citations and quoted text untouched.
_WORDING = {
    'Transcription for editorial review': 'Provisional transcription',
    'Review 2 with provisional': 'transcription with provisional',
    'Working transcription for editorial review. Publication and reuse terms are under review.':
        'Provisional transcription by Wisconsin Lutheran Seminary Library.',
    'Human reviewers must verify the supplement against the scans.':
        'The supplemental transcription is unverified.',
    'typographic evidence for review.': 'typographic evidence.',
    'Prefer abbr within choice.': 'The reading follows abbr within choice.',
    'The ten pilot leaves': 'The ten originally encoded leaves',
    'Their readings and sources await review.': 'Their readings and sources are tentative.',
    'The supplied catchword and index require human review.':
        'The supplied catchword and index are provisional.',
    ' Human verification pending.': ' The supplied readings are provisional.',
    'English draft for review': 'English draft',
    'AI-generated English translation and notes, pending editorial review':
        'AI-generated English translation and notes, provisional',
    'English working translation': 'English draft translation',
    'Private editorial review.': 'Provisional English translation by Wisconsin Lutheran Seminary Library.',
    ' Human review required.': '',
    ' and require verification.': ' and remain provisional.',
    'Only available translations are included. ': '',
    'The pilot wording': 'The wording',
    ' Editorial decisions are separate.': '',
}


def _header(root, work, translation=False):
    header = root.find(T + 'teiHeader')
    if root.tag != T + 'TEI' or header is None:
        raise ValueError('Expected a TEI document with a header')
    for node in header.iter():
        if node.tag not in {T + s for s in ('title', 'edition', 'p', 'note', 'change', 'resp')}:
            continue
        if not node.text or node.get('type') == 'transcriber':
            continue
        for old, new in _WORDING.items():
            node.text = node.text.replace(old, new)
    if work.get('provider') == 'Göttingen':
        ppn = re.search(r'PPN[0-9]+[0-9X]', work['source']).group()
        source = header.find(T + 'fileDesc/' + T + 'sourceDesc')
        credit = ET.SubElement(source, T + 'bibl', {'type': 'facsimile'})
        credit.text = 'Göttingen State and University Library (SUB Göttingen), '
        ET.SubElement(credit, T + 'idno', {'type': 'shelfmark'}).text = work['shelfmark']
        ET.SubElement(credit, T + 'ref', {'target': 'https://resolver.sub.uni-goettingen.de/purl?' + ppn}).text = ppn
    if translation:
        # Workflow snapshot and response hashes describe the internal draft
        # package. Keep the reading digest, passage digests and agent credits.
        for bibl in header.iter(T + 'bibl'):
            for item in bibl.findall(T + 'idno'):
                if item.get('type') in ('snapshot', 'responsesSHA256'):
                    bibl.remove(item)
        revision = header.find(T + 'revisionDesc')
        if revision is not None:
            revision.set('status', 'draft')
            change = ET.Element(T + 'change')
            change.text = 'Base reader edition. Translator notes are abridged. Later corrections are separate.'
            change.tail = '\n      '
            revision.insert(0, change)


def clean(source: bytes, english: bytes, data: dict) -> tuple[bytes, bytes]:
    """Return a base pair using the reader projection's notes, before live corrections."""
    ET.register_namespace('', NS)
    # Keep the entire facsimile, mixed-content Latin and apparatus byte-identical.
    header, end, rest = source.partition(b'</teiHeader>')
    if not end:
        raise ValueError('Missing base transcription header')
    latin = ET.fromstring(header + end + b'</TEI>')
    _header(latin, data['work'])
    prefix = ET.tostring(latin, encoding='utf-8', xml_declaration=True)
    source = prefix.removesuffix(b'</TEI>') + rest

    en = ET.fromstring(english)
    _header(en, data['work'], translation=True)
    translations = data['work']['translations']
    by_passage = {t['ids'][0]: t for t in translations}
    if len(translations) != len(by_passage):
        raise ValueError('Ambiguous English passage')
    by_id = {}
    for block in en.iter(T + 'ab'):
        key = block.get('corresp', '').removeprefix('source.xml#')
        t = by_passage.get(key)
        if (not t or t['id'] != block.get(ID) or t['id'] in by_id or
                ''.join(block.itertext()) != t['text']):
            raise ValueError('English base reading or alignment differs at ' + key)
        by_id[t['id']] = t
    if len(by_id) != len(translations):
        raise ValueError('Incomplete base English TEI')
    seen = set()
    for page in en.iter(T + 'div'):
        for note in page.findall(T + 'note'):
            if note.get('type') != 'translator':
                continue
            key = note.get('target', '').removeprefix('#')
            if key not in by_id or key in seen or len(note):
                raise ValueError('Check translator note at ' + key)
            seen.add(key)
            value = by_id[key].get('note')
            if value:
                note.text = value
            else:
                page.remove(note)
    if any(t.get('note') and key not in seen for key, t in by_id.items()):
        raise ValueError('Missing translator note in base TEI')
    return source, ET.tostring(en, encoding='utf-8', xml_declaration=True)
