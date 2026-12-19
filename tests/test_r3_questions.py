"""Review 3 index checks. No image, network or generated edition required."""
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'publisher'))
import r3_questions


class PrintedQuestions(unittest.TestCase):
    def test_maps(self):
        for volume, count, discrepancies in [(1, 107, 6), (2, 75, 3), (3, 73, 5)]:
            entries = json.loads((r3_questions.MAPS / f'questions-v{volume:02}.json').read_bytes())
            self.assertEqual(len(entries), count)
            self.assertEqual(len({r['target'] for r in entries}), count)
            self.assertEqual(len({(r['source'], r['start']) for r in entries}), count)
            self.assertEqual(sum(re.search('[0-9]+', r['printed'])[0] != r['page']
                                 for r in entries), discrepancies)

    def setUp(self):
        text = '𐌰 First p.92. Next p.92.'
        self.source = dict(id='source', part='index', text=text, seq=140,
                           links=[dict(id='one', start=9, end=13, target='top',
                                       quote='p.92', kind='index', review='candidate')])
        self.heading = dict(id='heading', part='body', scope='heading', seq=111,
                            text='Quaestio XII. Utrum...', discourse=[dict(role='question')])
        self.data = dict(work=dict(volume=4, pages=[dict(seq=140, printed=''),
                                                  dict(seq=111, printed='62')]),
                         passages=[self.source, self.heading])
        self.entry = dict(source='source', start=9, printed='p.92', target='heading',
                          page='62', cue='First', heading='Quaestio XII.')

    def run_map(self, entries):
        with TemporaryDirectory() as tmp, patch.object(r3_questions, 'MAPS', Path(tmp)):
            (Path(tmp) / 'questions-v04.json').write_text(json.dumps(entries))
            return r3_questions.apply(self.data)

    def test_preserve_locator(self):
        row, = self.run_map([self.entry])
        self.assertEqual((row['linkID'], row['previousTarget']), ('one', 'top'))
        self.assertTrue(row['pageDiscrepancy'])
        ref, = self.source['links']
        self.assertEqual((ref['quote'], ref['page'], ref['target']), ('p.92', 92, 'heading'))
        self.assertIn('p. 62', ref['note'])
        self.assertEqual(self.source['text'], '𐌰 First p.92. Next p.92.')

    def test_second_occurrence(self):
        self.run_map([dict(self.entry, new=True, start=20, cue='Next')])
        self.assertEqual([r['target'] for r in self.source['links']], ['top', 'heading'])

    def test_reject_stale_anchors_or_unaccounted_questions(self):
        for changes in [dict(start=8), dict(cue='Other'), dict(page='12'),
                        dict(heading='Question'), dict(new=True)]:
            with self.assertRaises(ValueError):
                self.run_map([dict(self.entry, **changes)])
        with self.assertRaises(ValueError):
            self.run_map([])
        self.source['links'][0]['review'] = 'accepted'
        with self.assertRaises(ValueError):
            self.run_map([self.entry])

    def test_unresolved(self):
        row, = self.run_map([dict(target='heading', page='62', heading='Quaestio XII.',
                                  unresolved='No matching index entry.')])
        self.assertEqual(row['status'], 'Unresolved')
        self.assertEqual(self.source['links'][0]['target'], 'top')


if __name__ == '__main__':
    unittest.main()
