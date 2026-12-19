"""English print locators and static reading copies. No scans or network."""
from html import unescape
from pathlib import Path
import re
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'publisher'))
from english_reading import editorial_notes, review_entry, review_targets
from r3_english import apply


def project(text, *numbers):
    refs = [dict(id=f'link-{k}', quote=f'p.{n}', start=k * 6, target=f'target-{k}',
                 note='Check “this” & "that" <here>.') for k, n in enumerate(numbers)]
    b = dict(id='index', part='index', seq=2, links=refs)
    w = dict(translations=[dict(ids=['index'], text=text)])
    report = apply(dict(work=w, passages=[b]))
    return b, report


def excerpt(text, span):
    return text.encode('utf-16-le')[2*span['start']:2*span['end']].decode('utf-16-le')


class EnglishLinks(unittest.TestCase):
    def test_verse_numbers_are_not_page_numbers(self):
        text = 'Luke 14:23, pp. 23, 172, Matthew 23:2, p. 397, 2 Timothy 2:2, p. 314.'
        b, report = project(text, 23, 172, 397, 314)
        self.assertEqual(report, [])
        self.assertEqual([excerpt(text, a) for a in b['englishLinks']], ['23', '172', '397', '314'])
        self.assertEqual(b['englishLinks'][0]['start'], text.index('23, 172'))

    def test_repeated_page_numbers_keep_distinct_targets(self):
        text = 'One, pp. 053, 53. Another, pp. 1115–1116.'
        b, report = project(text, 53, 53, 1115, 1116)
        self.assertEqual(report, [])
        self.assertEqual([a['id'] for a in b['englishLinks']], [r['id'] for r in b['links']])
        self.assertEqual([excerpt(text, a) for a in b['englishLinks']], ['053', '53', '1115', '1116'])

    def test_unclear_numbers_stay_visible_without_click_targets(self):
        b, report = project('A p. 5.76 [576?]. B p. 42. C p. 42.', 5, 42)
        self.assertNotIn('englishLinks', b)
        self.assertEqual(sum(row['Category'] == 'Withheld' for row in report), 2)
        self.assertEqual(sum(row['Category'] == 'Unlinked' for row in report), 3)
        b, report = project('p. 2, p. 1, p. 3.', 1, 2, 3)
        self.assertEqual([a['id'] for a in b['englishLinks']], ['link-2'])

    def test_static_copy_uses_unescaped_utf16_offsets(self):
        text = '𝔄 & <test> at p. 17. Hebrew יהוה.'
        b, report = project(text, 17)
        self.assertEqual(report, [])
        rendered = review_entry(text, b, {'target-0'})
        self.assertIn('&amp; &lt;test&gt;', rendered)
        self.assertIn('&quot;that&quot; &lt;here&gt;', rendered)
        self.assertIn('>17</a>', rendered)
        self.assertEqual(unescape(re.sub('<[^>]*>', '', rendered)), text)

    def test_erratum_uses_editorial_phrase_including_line(self):
        text = 'P. 25, line 20 · Read the following.'
        link = dict(id='e', target='m', quote='p.25. l.20.', start=0, enStart=0, enEnd=14)
        block = dict(id='x', part='errata', seq=10, links=[link])
        work = dict(translations=[dict(ids=['x'], text=text)], readingTerms=[],
                    pages=[dict(blocks=['m']), dict(blocks=['x'])])
        self.assertFalse(apply(dict(work=work, passages=[block])))
        self.assertEqual(excerpt(text, block['englishLinks'][0]), 'P. 25, line 20')
        self.assertEqual(review_targets({'x':block, 'm':dict(role='note')}, work), {'m'})

    def test_editorial_notes_are_escaped_and_only_target_visible_blocks(self):
        blocks = {'x': dict(scriptureChecks=[dict(form='Act. X.83', reason='Check <83>.')]),
                  'y': dict(divisionReview='Two & three.')}
        html = editorial_notes(['x', 'y'], blocks, ['x'])
        self.assertIn('Check &lt;83&gt;', html)
        self.assertIn('Two &amp; three.', html)
        self.assertIn('href="#x"', html)
        self.assertNotIn('href="#y"', html)


if __name__ == '__main__':
    unittest.main()
