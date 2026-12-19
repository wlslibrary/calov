"""Series cross-links and glossaries on a small two-volume fixture."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'publisher'))
import r3_lexicon as lex


def volume(n, path):
    pid = {2: 'cal-v2-x0535-04', 3: 'cal-v3-x1191-06'}[n]
    other = f'cal-v{n}-x0001-01'
    alias, name = {2: ('ai-hist-faustus', 'Fausto Sozzini'), 3: ('socinus', 'Faustus Socinus')}[n]
    people = [dict(kind='Person', id=alias, label=name),
              dict(kind='Person', id='ai-v2-socinus', label='Socinus'),
              dict(kind='Person', id='unresolved-cyril', label='Cyril')]
    concept = dict(kind='Concept', id='middle-knowledge', label='Middle knowledge')
    verse = dict(kind='Scripture', id=f'bib-{n}', label='John 1:1',
                 bible=dict(book='John', scheme='test', chapter=1, first=1, last=1))
    block = dict(id=pid, seq=1, text='Scientia média', part='body', role='p',
                 mentions=[dict(entity=a['id'], form=a['label']) for a in people+[verse]],
                 topics=[dict(concept=concept['id'], role='main-treatment')])
    heading = dict(id=other, seq=1, text='Quaestio', part='body', role='heading', mentions=[],
                   topics=[dict(concept=concept['id'], role='main-treatment')])
    work = dict(volume=n, volumeLabel=f'Volume {n}', pages=[dict(seq=1, printed='1', blocks=[other, pid])],
                translations=[dict(ids=[other], text='Question'), dict(ids=[pid], text='Middle knowledge')])
    terms = [dict(term='scientia media', english='middle knowledge', note='See the question.', id=pid, seq=1)]
    folder = path / f'v{n:02}'
    folder.mkdir()
    (folder / 'reading-terms.json').write_text(json.dumps(terms))
    return dict(work=work, passages=[heading, block], authorities=[concept, verse, *people])


class Concordance(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        path = Path(scratch.name)
        self.volumes = [volume(i, path) for i in (2, 3)]
        register = json.loads(lex.REGISTER.read_bytes())
        register['examples'] = {'middle-knowledge': register['examples']['middle-knowledge']}
        (path / 'lexicon.json').write_text(json.dumps(register))
        with_paths = patch.multiple(lex, PROJECT=path, REGISTER=path / 'lexicon.json')
        with_paths.start()
        self.addCleanup(with_paths.stop)

    def test_identity_and_pinned_targets(self):
        original = deepcopy(self.volumes)
        rows = lex.apply(self.volumes)
        self.assertEqual(rows, lex.apply(self.volumes))
        self.assertEqual(len(rows['concordance']), 6)
        self.assertEqual(len(rows['authority-review']), 4)
        self.assertEqual(len(rows['terminology']), 2)
        self.assertFalse(rows['translation-checks'])
        for data, other, before in zip(self.volumes, reversed(self.volumes), original):
            self.assertEqual(data['work']['translations'], before['work']['translations'])
            self.assertEqual(data['passages'], before['passages'])
            concept, verse, named, surname, uncertain = data['authorities']
            self.assertEqual(concept['authorityKey'], 'concept:middle-knowledge')
            self.assertEqual(named['authorityKey'], 'person:faustus-socinus')
            self.assertEqual(named['id'], before['authorities'][2]['id'])
            self.assertNotIn('crossVolume', surname)
            self.assertNotIn('crossVolume', uncertain)
            target = other['work']['readingTerms'][0]['id']
            for a, remote in zip([concept, verse, named], other['authorities']):
                link, = a['crossVolume']
                self.assertEqual(link['target'], target)
                self.assertEqual(link['authority'], remote['id'])
                self.assertEqual(link['href'], f"/v{other['work']['volume']:02}/#{target}")
                self.assertEqual(link['count'], 2 if a is concept else 1)

    def test_verse_evidence(self):
        for change in (dict(openEnded=True), dict(scheme='other'), dict(last=2),
                       dict(first=0), dict(chapter=None), dict(book='Acts')):
            pair = deepcopy(self.volumes)
            pair[1]['authorities'][1]['bible'].update(change)
            lex.apply(pair)
            self.assertNotIn('crossVolume', pair[0]['authorities'][1])
        self.volumes[1]['authorities'][1]['withheld'] = True
        lex.apply(self.volumes)
        self.assertNotIn('crossVolume', self.volumes[0]['authorities'][1])
        self.volumes[1]['authorities'][1]['withheld'] = False
        b = self.volumes[1]['passages'][-1]
        b['supersededPatterns'] = [b['mentions'].pop()]
        lex.apply(self.volumes)
        self.assertNotIn('crossVolume', self.volumes[0]['authorities'][1])

    def test_fail_on_changed_evidence(self):
        renamed = deepcopy(self.volumes)
        renamed[0]['authorities'][2]['label'] = 'Lelio Sozzini'
        with self.assertRaisesRegex(ValueError, 'Changed label'):
            lex.apply(renamed)
        self.volumes[0]['passages'][-1]['topics'].clear()
        with self.assertRaisesRegex(ValueError, 'Revisit example'):
            lex.apply(self.volumes)

    def test_flag_draft_without_replacing_it(self):
        self.volumes[0]['work']['translations'][-1]['text'] = 'A different rendering'
        row, = lex.apply(self.volumes)['translation-checks']
        self.assertEqual(row['Latin cue'], 'scientia media')
        self.assertEqual(row['English draft'], 'A different rendering')
        self.assertEqual(self.volumes[0]['work']['translations'][-1]['text'], row['English draft'])
