"""Full Volume I checks against the original export, using only the standard library."""
from pathlib import Path
import json
import sys
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'publisher'))
import build
import latin_volume
import outline
from check_tei import EXPORT, T, ID, region_lines


def regions(root):
    return [el for el in root.find(T+'text').iter() if el.get('facs') and
            el.tag not in (T+'lb',T+'pb')]


class Volume(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cfg = json.loads(build.read(build.PROJECT/'work.json'))
        cls.raw = EXPORT.read_bytes()
        cls.pilot = build.project(cfg,latin_volume.MASTER.read_bytes())
        pages = outline.pages_for(cls.raw,cfg)
        xml,cls.rows,cls.qa = latin_volume.convert(cls.raw,cls.pilot,pages)
        cls.root = ET.fromstring(xml)

    def test_sources(self):
        source = ET.fromstring(self.raw)
        self.assertEqual(len(list(self.root.iter(T+'surface'))),1346)
        self.assertEqual(len(self.qa['untranscribed']),15)
        self.assertIsNone(self.root.find('.//'+T+'graphic'))
        for a,b in zip(source.iter(T+'zone'),self.root.iter(T+'zone'),strict=True):
            self.assertEqual(a.get(ID),b.get(ID))
            self.assertEqual(a.get('points'),b.get('points'))
        before,after = regions(source),regions(self.root)
        self.assertEqual(len(before),8896)
        count = 0
        for a,b,r in zip(before,after,self.rows,strict=True):
            self.assertEqual(a.get('facs'),b.get('facs'))
            self.assertEqual(b.get(ID),r['id'])
            lines = region_lines(b)
            for i,(raw,out,ref) in enumerate(zip(region_lines(a),lines,r['lines'],strict=True)):
                self.assertEqual(raw[:2],out[:2])
                self.assertEqual(raw[0],'#'+ref[1])
                last = i+1==len(lines)
                divided = (r.get('continuation') or r.get('columnEnd')) if last else r['lines'][i+1][3]
                if not last and lines[i+1][0]=='#facs_50_tr_1_tl_19':
                    divided = True  # Reviewed division between two words, "in actu".
                self.assertEqual(raw[2],out[2]+('¬' if divided else ''),raw[0])
                count += 1
        self.assertEqual(count,52899)

    def test_pilot_anchors_and_margins(self):
        index = {b['id']:b for b in self.rows}
        self.assertEqual(len(index),8896)
        for p in self.pilot['passages']:
            b = index[p['id']]
            self.assertEqual(b['zone'],p['zone'])
            expected = p['text']
            if b['id']=='cal-v1-b000048':
                self.assertTrue(expected.endswith('dispensa¬'))
                expected = expected[:-1]+'tione'
            self.assertEqual(b['text'],expected)
        for b in self.rows:
            if b['role']=='note':
                anchor = index[b['target']]
                self.assertEqual(anchor['seq'],b['seq'])
                self.assertNotIn(anchor['role'],('fw','note'))

    def test_joins(self):
        self.assertEqual(self.qa['pageJoins'],416)
        self.assertEqual(self.qa['columnJoins'],9)
        self.assertEqual(len(self.qa['unresolvedJoins']),25)
        review = {item['seq'] for item in self.qa['unresolvedJoins']}
        self.assertTrue({156,202,210,553,750}<=review)
        for b in self.rows:
            if b.get('originalText'):
                printed = (b.get('startOfWord','')+' '+b['text'][:b.get('lineEnd')]).lstrip()
                self.assertEqual(printed,b['originalText'],b['id'])
            if b.get('preceding'):
                self.assertEqual(b['seq'],b['preceding']+1)
            self.assertEqual(b['lines'][0][0],0)
            self.assertLess(b['lines'][-1][0],len(b['text']))
            self.assertTrue(all(l[0]<r[0] for l,r in zip(b['lines'],b['lines'][1:])))
            self.assertTrue(all(0<=a<z<=len(b['text']) for a,z,*_ in b['styles']),b['id'])


if __name__=='__main__':
    unittest.main()
