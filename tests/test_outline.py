"""Navigation checks against the deposited export. Run python3 tests/test_outline.py."""
from collections import Counter
import json
from pathlib import Path
import sys
import unittest
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'publisher'))
from outline import pages_for


class Pagination(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cfg = json.loads((ROOT/'editions/calov-systema/work.json').read_bytes())
        cls.raw = (ROOT/(cls.cfg['directory']+'.xml')).read_bytes()
        cls.pages = pages_for(cls.raw, cls.cfg)
        cls.by_seq = {p['seq']: p for p in cls.pages}

    def test_locators(self):
        self.assertEqual([p['seq'] for p in self.pages], list(range(1, 1347)))
        self.assertEqual(Counter(p['scanStatus'] for p in self.pages),
                         {'notice': 1, 'verified': 10, 'inferred': 1335})
        self.assertIsNone(self.by_seq[1]['scan'])
        self.assertEqual(self.by_seq[1]['href'], self.cfg['source'])
        for p in self.pages[1:]:
            n = p['seq']
            self.assertEqual(p['id'], f'cal-v1-pb{n:04d}')
            self.assertEqual(p['surface'], f'cal-v1-s{n:04d}')
            self.assertEqual(p['scan'], n-1)
            self.assertEqual('canvas' in p, p['scanStatus']=='verified')
            query = parse_qs(urlparse(p['href']).query)
            self.assertEqual(json.loads(query['tify'][0]), {'pages':[p['scan']]})
        for anchor in self.cfg['pages']:
            self.assertEqual(anchor, {k:self.by_seq[anchor['seq']][k] for k in anchor})

    def test_printed_numbers(self):
        self.assertEqual(sum(bool(p['printed']) for p in self.pages), 1244)
        self.assertEqual([p['seq'] for p in self.pages if p['printed']=='4'], [13,53])
        self.assertEqual([p['seq'] for p in self.pages if p['printed']=='474'], [523,527])
        self.assertEqual(self.by_seq[245]['printedRaw'], '196.')
        self.assertEqual(self.by_seq[245]['printed'], '196')
        self.assertIsNone(self.by_seq[929]['printed'])
        self.assertIsNone(self.by_seq[930]['printed'])
        self.assertEqual([self.by_seq[n]['printed'] for n in range(945,951)],
                         ['896', '896 - I', '896 - II', '896 - III', '896 - IV', '897'])
        self.assertEqual([(p['seq'],p['printed'],p['expectedPrinted'])
                          for p in self.pages if p['printStatus']=='anomaly'],
                         [(385,'36','336'),(459,'40','410'),(461,'42','412'),
                          (470,'46','421'),(527,'474','478'),(528,'475','479'),
                          (1026,'975','973')])

    def test_structure(self):
        self.assertEqual([p['seq'] for p in self.pages if 'description' in p],
                         [1,2,3,4,5,6,9,11,929,1341,1342,1343,1344,1345,1346])
        self.assertEqual([p['seq'] for p in self.pages if p['part']=='index' and p['toc']],
                         [1270,1293,1296,1327])
        self.assertEqual([self.by_seq[n]['group'] for n in (50,140,317,497,816)],
                         ['Caput I','Caput II','Caput III','Caput IV','Caput V'])
        self.assertEqual(self.by_seq[139]['group'], 'Caput I')
        self.assertEqual(self.by_seq[927]['group'], 'Caput V')
        self.assertEqual(self.by_seq[929]['group'], 'Supplement')
        self.assertEqual(self.by_seq[1340]['part'], 'errata')
        self.assertEqual(self.by_seq[1341]['part'], 'leaf')
        self.assertEqual(sum(p['toc'] for p in self.pages), 38)

    def test_mismatched_page_rejected(self):
        bad = self.raw.replace(b'<pb facs="#facs_140"', b'<pb facs="#facs_141"', 1)
        with self.assertRaisesRegex(ValueError, 'surface or page order'):
            pages_for(bad, self.cfg)


if __name__ == '__main__':
    unittest.main()
