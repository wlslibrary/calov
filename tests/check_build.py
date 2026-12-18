"""Smoke-test both readers from a local checkout. No hosting or network."""
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]


def payload(page, key):
    return re.search(r'id="'+key+r'">(.*?)</script>',page,re.S)[1]


class Pilot(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run([sys.executable, 'publisher/build.py', '--offline'],cwd=ROOT,check=True)
        cls.folder=ROOT/'dist'
        cls.offline=(ROOT/'build-private/Calov-Volume-1.html').read_text(encoding='utf8')
        cls.data=json.loads((cls.folder/'passages.json').read_bytes())
        cls.by_zone={b['zone']:b for b in cls.data['passages']}

    def test_targets_and_readings(self):
        blocks=self.by_zone
        self.assertEqual(len(blocks),61)
        self.assertEqual(sum(len(b['lines']) for b in blocks.values()),367)
        self.assertIn('cognitionis',blocks['facs_50_r_18']['text'])
        self.assertNotIn('Professor publicus',blocks['facs_10_tr_1']['text'])
        self.assertTrue(blocks['facs_51_r_39']['text'].startswith('θεόλογος '))
        self.assertTrue(blocks['facs_198_tr_1']['text'].endswith('exponitur'))
        self.assertTrue(blocks['facs_199_tr_1']['originalText'].startswith('nitur '))
        self.assertFalse(blocks['facs_199_tr_1']['text'].startswith('nitur '))
        self.assertEqual(blocks['facs_1296_r_5']['links'][0]['target'],blocks['facs_198_tr_1']['id'])
        self.assertEqual(blocks['facs_1340_r_9']['links'][0]['target'],blocks['facs_199_tr_1']['id'])
        self.assertEqual(blocks['facs_1296_r_5']['links'][1]['target'],blocks['facs_51_tr_2']['id'])
        self.assertEqual(len(self.data['authorities']),33)
        self.assertEqual(sum(len(b['mentions']) for b in blocks.values()),62)
        self.assertEqual(sum(len(b['topics']) for b in blocks.values()),17)
        for b in blocks.values():
            for m in b['mentions']:
                self.assertEqual(m['form'],b['text'][m['start']:m['end']])
                self.assertEqual(m['review'],'candidate')
        self.assertEqual(len(self.data['work']['translations']),61)
        self.assertEqual(len(self.data['work']['pages']),10)

    def test_bundles(self):
        public=(self.folder/'index.html').read_text(encoding='utf8')
        self.assertEqual(json.loads(payload(public,'pictures')),{})
        self.assertNotIn('data:image/jpeg',public)
        images=json.loads(payload(self.offline,'pictures'))
        self.assertEqual(len(images),11) # Ten leaves plus the provider's terms.
        for seq,data in images.items():
            (original,)=(ROOT/self.data['work']['directory']).glob(f'{int(seq):04d}_*.jpg')
            self.assertEqual(base64.b64decode(data.split(',')[1]),original.read_bytes())
        for page in [public,self.offline]:
            self.assertNotIn('TEST ONLY',page)
            self.assertNotIn('<!--',page)
            self.assertEqual(json.loads(payload(page,'records')),self.data)
            self.assertEqual(base64.b64decode(payload(page,'master')),(self.folder/'source.xml').read_bytes())
            self.assertEqual(base64.b64decode(payload(page,'englishXML')),(self.folder/'translation.en.xml').read_bytes())
            self.assertNotIn('files.transkribus.eu',page)
            self.assertNotIn('example-annotation-1',page)
            self.assertNotIn('test-v1-p1',page)
            self.assertIn('Theologia est Habitus Practicus',page.split('</div>')[0])

    def test_style_boundaries(self):
        paragraph=self.by_zone['facs_50_tr_1']
        def styles_at(phrase):
            offset=paragraph['text'].index(phrase)
            return {flag for a,z,*flags in paragraph['styles'] if a<=offset<z for flag in flags}
        self.assertEqual(styles_at('ἐξετασει'),{'italic','lang:grc'})
        self.assertEqual(styles_at('Verè'),{'italic'})
        self.assertEqual(styles_at('revelationem divinam'),set())

    def test_integrity(self):
        manifest=json.loads((self.folder/'manifest.json').read_bytes())
        for name,sha in manifest['sha256'].items():
            self.assertEqual(hashlib.sha256((self.folder/name).read_bytes()).hexdigest(),sha)
        for path,sha in manifest['inputs'].items():
            self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),sha)

    def test_browser_fixture(self):
        # srcdoc keeps the local visual check independent of a server or file URL permissions.
        template=(ROOT/'tests/reader.html').read_text(encoding='utf8')
        marker='/* built reader */""'
        self.assertEqual(template.count(marker),1)
        reader=json.dumps((self.folder/'index.html').read_text(encoding='utf8')).replace('<',r'\u003c')
        (ROOT/'build-private/reader-check.html').write_text(template.replace(marker,reader),encoding='utf8')


if __name__=='__main__':
    unittest.main()
