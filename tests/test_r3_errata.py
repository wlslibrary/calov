"""Check Review 3 printer instructions without a build or any source images."""
from hashlib import sha256
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publisher'))
import r3_errata


class PrinterInstructions(unittest.TestCase):
    def test_volume_one_map(self):
        source = json.loads((r3_errata.MAPS / 'errata-v01.json').read_bytes())
        manifest = (ROOT / 'docs/edition/volume-01.sha256').read_text()
        self.assertIn(source['imageSHA256'], manifest)
        left, right = [col['entries'] for col in source['columns']]
        self.assertEqual((len(left), len(right)), (25, 13))
        self.assertEqual([r['cue'] for r in left if r['page'] == 57 and r['line'] == '7'],
                         ['Thomas,', 'Poletanus'])
        self.assertEqual(right[0]['page'], 366)
        self.assertEqual(right[0]['prefix']['passage'], source['columns'][0]['passage'])

    def setUp(self):
        latin = 'p.9. l.1. 𐌰\neod. l. Read B.'
        en = 'P. 9, line 1 · Read 𐌰.\nP. 9, line 1 · Read B.'
        self.blocks = dict(src=dict(text=latin, seq=21, part='errata', zone='main',
                                    links=[dict(id='pilot', kind='erratum', start=0, end=4,
                                                quote='p.9.', target='dest')]),
                           dest=dict(text='𐌰 A\nB', lines=[[0, 'a'], [5, 'b']]))
        self.en = dict(src=dict(text=en))
        self.mapping = dict(leaf=21, imageSHA256='hash', columns=[dict(
            passage='src', latinSHA256=sha256(latin.encode()).hexdigest(),
            englishSHA256=sha256(en.encode()).hexdigest(), entries=[
                dict(page=9, line=1, locator='p.9.', target='dest', cue='A'),
                dict(page=9, line=1, locator='eod.', target='dest', cue='B')])])

    def project(self):
        return list(r3_errata.project_columns(self.mapping, 4, self.blocks, self.en))

    def test_distinct_cues_and_offsets(self):
        self.project()
        first, second = self.blocks['src']['links']
        self.assertEqual((first['id'], first['targetLine'], second['targetLine']),
                         ('pilot', 'a', 'b'))
        self.assertEqual(second['start'], len('p.9. l.1. 𐌰\n') + 1)
        self.assertEqual(second['enStart'], len('P. 9, line 1 · Read 𐌰.\n') + 1)
        self.assertEqual(self.project(), self.project())

    def test_stale_or_ambiguous_anchor(self):
        self.blocks['dest']['text'] += ' B'
        with self.assertRaisesRegex(ValueError, 'contextual cue'):
            self.project()
        self.en['src']['text'] += ' '
        with self.assertRaisesRegex(ValueError, 'english column changed'):
            self.project()

    def test_preserve_individual_instruction(self):
        ref = dict(kind='erratum', target='dest', page=9, note='Original.')
        b = dict(seq=21, correction=dict(page=9, line='1'), text='p.9.', links=[ref],
                 readingNote='With note.')
        en = dict(src=dict(text='P. 9, line 1. Read A.'))
        for _ in range(2):
            list(r3_errata.project_individual(dict(src=b), en, {21: {}}))
        self.assertEqual((ref['target'], ref['note']), ('dest', 'Original. With note.'))
        self.assertEqual(ref['enEnd'], len('P. 9, line 1.'))


if __name__ == '__main__':
    unittest.main()
