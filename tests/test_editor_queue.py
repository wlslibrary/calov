"""Private queue regression tests. The small release uses an arbitrary new volume."""
import csv
import hashlib
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publisher'))
import editor_queue

RELEASE = ROOT / 'build-private/review-3'


class EditorQueue(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.v = self.folder / 'v04'
        (self.v / 'tables').mkdir(parents=True)
        counts = dict.fromkeys(['regions', 'scripture-checks', 'english-locators',
                                'question-links', 'errata', 'image-only'], 0)
        counts['word-divisions'] = 2
        spec = dict(number=4, revision='r', review=dict(tables=counts, latinLinks=0))
        release = dict(volumes=[spec], seriesTables={'authority-review': 0, 'translation-checks': 0})
        (self.folder / 'release.json').write_text(json.dumps(release))
        pages = [dict(seq=i, id=f'leaf-{i}', filename=f'{i}.jpg', printed=str(i + 10))
                 for i in range(1, 5)]
        passages = [dict(id=f'p{i}', seq=i, text=f'Latin {i}') for i in range(1, 5)]
        translations = [dict(ids=[p['id']], text=f"English {p['seq']}") for p in passages]
        self.data = dict(work=dict(volume=4, revision='r', pages=pages, translations=translations),
                         passages=passages)
        self.rows = [dict(source=f'p{i}', next=f'p{i+1}', leaf=i, nextLeaf=i+1,
                          assessment='Possible lacuna', reading='verbum', evidence='A\nB',
                          end='ver-', start='bum', Reviewer='', Comments='') for i in (1, 3)]

    def build(self):
        (self.v / 'volume-data.json').write_text(json.dumps(self.data))
        with (self.v / 'tables/word-divisions.csv').open('w', encoding='utf-8-sig', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=self.rows[0].keys())
            writer.writeheader()
            writer.writerows(self.rows)
        return editor_queue.build(self.folder)

    def test_new_volume_and_record_numbers(self):
        a, b = self.build()
        self.assertEqual((a['url'], a['other']), ('/v04/#p1', '/v04/#p2'))
        self.assertEqual(a['title'], 'Compare another copy at pp. 11–12')
        self.assertEqual((a['record'], b['record']), (1, 2))
        self.assertRegex(a['fingerprint'], r'^[0-9a-f]{64}$')
        self.assertNotEqual(a['id'], b['id'])

    def test_stable_identity_and_local_stale_evidence(self):
        a, b = self.build()
        self.rows.reverse()
        self.rows[1].update(Reviewer='Editor', Comments='Follow up')
        self.assertEqual(self.build(), [dict(a, record=2), dict(b, record=1)])
        self.rows[1]['evidence'] = 'Revised reading'
        changed, unchanged = self.build()
        self.assertEqual(changed['id'], a['id'])
        self.assertNotEqual(changed['fingerprint'], a['fingerprint'])
        self.assertEqual(unchanged['fingerprint'], b['fingerprint'])
        self.data['work']['translations'][1]['text'] = 'Changed destination'
        self.assertNotEqual(self.build()[0]['fingerprint'], changed['fingerprint'])

    def test_malformed_and_omitted_records(self):
        self.rows[1]['next'] = 'unknown'
        with self.assertRaisesRegex(ValueError, 'destination'):
            self.build()
        self.rows[1] = self.rows[0]
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            self.build()
        self.rows.pop()
        with self.assertRaisesRegex(ValueError, 'records'):
            self.build()

    @unittest.skipUnless((RELEASE / 'release.json').is_file(), 'Full private release unavailable')
    def test_built_release(self):
        cases = editor_queue.build(RELEASE)
        self.assertEqual(len({r['id'] for r in cases}), len(cases))
        self.assertTrue(all(re.fullmatch('[0-9a-f]{64}', r['fingerprint']) for r in cases))
        self.assertTrue(all(not r[k] or re.fullmatch(r'/(?:v[0-9]{2,}/)?#[\w.-]+', r[k])
                            for r in cases for k in ('url', 'other')))
        metadata = json.loads((RELEASE / 'release.json').read_bytes())
        if metadata['reader'] != '0.6.0' or len(metadata['volumes']) != 3:
            return
        self.assertEqual(len(cases), 2231)
        self.assertEqual(sum(r['group'] == 'check' for r in cases), 494)
        self.assertEqual(sum(r['note'] for r in cases), 307)
        self.assertEqual(len({(r['vol'], r['leaf']) for r in cases if r['note']}), 252)
        # The original follow-up register, with its private hostname stripped.
        original = [{k: v for k, v in r.items() if k not in ('id', 'fingerprint')} for r in cases]
        raw = json.dumps(original, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
        self.assertEqual(hashlib.sha256(raw.encode()).hexdigest(),
                         '083eda6eac5505d177bbb15b5f798222e5ef26e4f0a52ba6bd68b1186645d771')


if __name__ == '__main__':
    unittest.main()
