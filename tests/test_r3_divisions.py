"""Review 3 scan annotations without a generated edition, scans or network."""
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'publisher'))
import r3_divisions


class ScanAnnotations(unittest.TestCase):
    def test_review_coverage(self):
        for volume, counts in [(1, (25, 4, 15)), (2, (11, 0, 12)), (3, (5, 1, 11))]:
            path = r3_divisions.MAPS / f'divisions-v{volume:02}.json'
            journal = json.loads(path.read_bytes())
            self.assertEqual(volume, journal['volume'])
            for (section, key), n in zip([('divisions', 'source'), ('regions', 'region'),
                                         ('imageOnly', 'leaf')], counts):
                rows = journal[section]
                self.assertEqual(len(rows), n)
                self.assertEqual(len({r[key] for r in rows}), n)
                self.assertTrue(all(r['assessment'] and r['evidence'] for r in rows))
            self.assertTrue(all(r['reading'] for r in journal['divisions']))

    def setUp(self):
        pages = [dict(id='a', seq=1, filename='a.jpg', blocks=['p'], href='first'),
                 dict(id='b', seq=2, filename='b.jpg', blocks=['q'], href='second'),
                 dict(id='c', seq=3, filename='c.jpg', blocks=[], href=None)]
        self.data = dict(work=dict(volume=4, pages=pages),
                         passages=[dict(id='p', seq=1, text='mo¬'), dict(id='q', seq=2, text='do')])
        self.qa = dict(sourceSHA256='abc', untranscribed=[3], emptyRegions=['facs_1_r_5'],
                       unresolvedJoins=[dict(source='p', next='q', reason='Unclear',
                                             seq=1, end='mo¬', start='do', catch=None)])
        self.journal = r3_divisions.template(self.data, self.qa)
        self.journal['divisions'][0].update(assessment='Join', reading='modo', evidence='The cue reads “do”.')
        self.journal['regions'][0].update(assessment='Cue', leaf=1, anchor='p', evidence='Missing cue.')
        self.journal['imageOnly'][0].update(assessment='Binding', evidence='Back cover.')

    def apply(self, journal):
        with TemporaryDirectory() as tmp, patch.object(r3_divisions, 'MAPS', Path(tmp)):
            (Path(tmp) / 'divisions-v04.json').write_text(json.dumps(journal))
            return r3_divisions.apply(self.data, self.qa)

    def test_no_text_change(self):
        original = deepcopy(self.qa)
        result = self.apply(self.journal)
        self.assertEqual(self.apply(self.journal), result)
        self.assertEqual(self.qa, original)
        self.assertEqual([(b['id'], b['text']) for b in self.data['passages']], [('p', 'mo¬'), ('q', 'do')])
        self.assertIn('modo', self.data['passages'][0]['divisionReview'])
        self.assertIn('Back cover.', self.data['work']['pages'][-1]['description'])
        self.assertEqual(result['word-divisions'][0]['nextScan'], 'second')
        self.assertTrue(all(row['status'] == 'Pending human verification'
                            for table in result.values() for row in table))

    def test_missing_or_changed_evidence_stops_release(self):
        original = deepcopy(self.data)
        for section, change in [('divisions', dict(catch='do')), ('divisions', dict(reading=' ')),
                                ('regions', dict(leaf=2)), ('imageOnly', dict(filename='other.jpg'))]:
            journal = deepcopy(self.journal)
            journal[section][0].update(change)
            with self.assertRaises(ValueError):
                self.apply(journal)
        for change in [dict(regions=[]), dict(sourceSHA256='def'), dict(divisions=[])]:
            with self.assertRaises(ValueError):
                self.apply(dict(self.journal, **change))
        self.assertEqual(self.data, original)

    def test_check_against_actual_blocks_after_supplement(self):
        self.data['passages'][1]['text'] = 'domus'
        self.data['passages'][0]['text'] = 'no¬'
        with self.assertRaises(ValueError):
            self.apply(self.journal)
        self.data['work']['pages'][2]['blocks'] = ['s']
        with self.assertRaises(ValueError):
            r3_divisions.template(self.data, self.qa)


if __name__ == '__main__':
    unittest.main()
