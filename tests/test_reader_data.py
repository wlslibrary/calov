"""The reading copy preserves text and links, excluding editorial records."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'publisher'))
from reader_data import project, reader_note


def example():
    english = dict(id='t', ids=['b'], seq=1, text='Verify the reference.', note='The print reads 18. Check the scan.',
                   status='draft', agent='AI', date='2026-12-18', packet='private', inputSHA256='private')
    page = dict(id='p', seq=1, blocks=['b'], aiTranscription=True, suppliedCatchword=True,
                filename='image.jpg', scanStatus='inferred', tasks=['private'])
    work = dict(pages=[page], translations=[english], counts=dict(authorities=2, activeAuthorities=1),
                coverage='All leaves.', directory='private', sourceReview='private', review3=dict(tables=['private']),
                correctionVersion='v1', includeTei=False, relatedVolumes=[dict(label='II', href='/v02/')],
                english=dict(version='v1', agent='AI', translated=1, accepted=0, total=1, input='private',
                             glossary=dict(terms=[dict(term='syncretismus', english='syncretism',
                                                       note='Retain the historical theological category.')])),
                readingTerms=[dict(id='b', seq=1, term='hic', english='here', note='Here.')],
                supplement=dict(first=1, last=1, run='private', review='pending'))
    cue = dict(id='x', entity='a', form='hic', role='question', start=0, end=3, review='candidate',
               run='private', packet='private', sourceAuthority='private', additionalEvidence=['private'])
    latin_link = dict(id='i', quote='1', target='b', start=4, end=5, page=1, review='candidate',
                      note='Printed reference to p. 1. Human verification pending.')
    b = dict(id='b', seq=1, text='hic 1', lines=[[0, 5]], originalText='hic 1', links=[latin_link],
             englishLinks=[dict(id='i', start=0, end=6)], divisionReview='private', locatorReview='private',
             scriptureChecks=['private'], verification='private', supersededPatterns=['private'],
             evidenceOrder=['private'], unresolvedPages=['private'], readingNote='The attribution is uncertain.')
    for field in ['discourse', 'mentions', 'topics', 'phrases']:
        b[field] = [cue.copy()]
    a = dict(id='a', info='Printed heading in Index III. Identity requires review.', groupedRecords=['private'],
             aliases=['here'], crossVolume=[dict(href='/v02/#b2', target='b2')])
    return dict(work=work, passages=[b], authorities=[a, dict(id='private', withheld=True)],
                annotationRun=dict(id='v1', runs=['private']), reviewedOnly=False, reviewQueue=['private'])


class ReaderProjection(unittest.TestCase):
    def test_private_fields_and_tasks(self):
        d = example()
        self.assertIs(d, project(d))
        w = d['work']
        self.assertNotIn('private', str(d))
        self.assertEqual('reader', w['audience'])
        self.assertIs(True, w['review3'])
        self.assertEqual('v1', w['correctionVersion'])
        self.assertTrue(w['pages'][0]['aiTranscription'] and w['pages'][0]['suppliedCatchword'])
        self.assertEqual(1, w['counts']['authorities'])
        self.assertEqual('The print reads 18.', w['translations'][0]['note'])
        self.assertIn('uncertain', d['authorities'][0]['info'])
        self.assertEqual('Printed reference to p. 1.', d['passages'][0]['links'][0]['note'])
        self.assertEqual('The attribution is uncertain.', d['passages'][0]['readingNote'])
        self.assertNotIn('Retain', str(w['english']['glossary']))
        self.assertEqual(deepcopy(d), project(d))

    def test_navigation_search_and_provenance(self):
        old = example()
        d = project(deepcopy(old))
        for k in ['readingTerms', 'relatedVolumes']:
            self.assertEqual(old['work'][k], d['work'][k])
        for k in ['id', 'ids', 'text', 'agent', 'date', 'status']:
            self.assertEqual(old['work']['translations'][0][k], d['work']['translations'][0][k])
        b = d['passages'][0]
        for k in ['id', 'text', 'originalText', 'lines', 'englishLinks']:
            self.assertEqual(old['passages'][0][k], b[k])
        for k in ['discourse', 'mentions', 'topics', 'phrases', 'links']:
            self.assertEqual('candidate', b[k][0]['review'])
            for field in ['id', 'start', 'end']:
                self.assertEqual(old['passages'][0][k][0][field], b[k][0][field])
        self.assertEqual('b', b['links'][0]['target'])
        self.assertEqual(old['authorities'][0]['crossVolume'], d['authorities'][0]['crossVolume'])
        self.assertEqual('v1', d['annotationRun']['id'])

    def test_complete_volume_notes(self):
        self.assertEqual('A catchword gives the beginning of the next Latin word.',
                         reader_note('A catchword gives the beginning of the next Latin word. The following page is outside the pilot.'))
        self.assertEqual('The index points to page 314.', reader_note('The index points to page 314, outside this selection.'))

    def test_reader_notes(self):
        raw = 'The type looks like Job. Check whether Joh. X. 34 (John 10:34) is intended.'
        note = reader_note(raw)
        self.assertIn('The type looks like Job.', note)
        self.assertIn('may be Joh. X. 34 (John 10:34)', note)
        self.assertNotIn('Check', note)
        scholarly = 'The scan confirms CCCXXI, 321. Compare John 17:3.'
        self.assertEqual(scholarly, reader_note(scholarly))
        with self.assertRaisesRegex(ValueError, 'Unresolved editorial wording'):
            reader_note('Verify a new attribution against the scan.')


if __name__ == '__main__':
    unittest.main()
