"""Run with python tests/test_reader_tei.py after building the private release."""
import io
import json
from pathlib import Path
import sys
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publisher'))
import reader_data
from reader_tei import clean, T, ID, NS

RELEASE = ROOT / 'build-private/review-3'


class ReaderTEI(unittest.TestCase):
    def setUp(self):
        start = f'<TEI xmlns="{NS}"><teiHeader><fileDesc><titleStmt><title>English draft for review</title></titleStmt></fileDesc></teiHeader>'
        self.latin = (start + '<text><p>Ver<lb break="no"/>bum.</p></text></TEI>').encode()
        self.english = (start + '<text><body><div>'
                        '<ab xml:id="en-p" corresp="source.xml#p">Word.</ab>'
                        '<note type="translator" target="#en-p">Check the image.</note>'
                        '</div></body></text></TEI>').encode()
        self.t = dict(ids=['p'], id='en-p', text='Word.', note='')
        self.data = dict(work=dict(translations=[self.t]))

    def test_remove_or_replace_only_the_attached_note(self):
        s, e = clean(self.latin, self.english, self.data)
        self.assertEqual(s.split(b'</teiHeader>')[1], self.latin.split(b'</teiHeader>')[1])
        self.assertNotIn(b'Check the image.', e)
        self.assertEqual(list(ET.fromstring(e).iter(T + 'note')), [])
        self.t['note'] = 'λόγος & verbum'
        _, e = clean(self.latin, self.english, self.data)
        note, = ET.fromstring(e).iter(T + 'note')
        self.assertEqual((note.get('target'), note.text), ('#en-p', self.t['note']))

    def test_reject_patched_or_misaligned_input(self):
        with self.assertRaisesRegex(ValueError, 'translator note'):
            clean(self.latin, self.english.replace(b'#en-p', b'#other'), self.data)
        self.t['text'] = 'Patched reading.'
        with self.assertRaisesRegex(ValueError, 'alignment'):
            clean(self.latin, self.english, self.data)

    @unittest.skipUnless((RELEASE / 'release.json').is_file(), 'Private release unavailable')
    def test_base_exports(self):
        for spec in json.loads((RELEASE / 'release.json').read_bytes())['volumes']:
            folder = RELEASE / f"v{spec['number']:02}"
            data = reader_data.project(json.loads((folder / 'volume-data.json').read_bytes()))
            base = folder / 'site' / data['work']['base']
            original = (base / 'source.xml').read_bytes()
            english = (base / 'translation.en.xml').read_bytes()
            source, en = clean(original, english, data)
            self.assertEqual(original.partition(b'</teiHeader>')[2], source.partition(b'</teiHeader>')[2])
            ids = {node.get(ID) for _, node in ET.iterparse(io.BytesIO(source)) if ID in node.attrib}
            tree = ET.fromstring(en)
            draft = data['work']['translations']
            self.assertEqual([(a.get(ID), a.get('corresp'), a.text) for a in tree.iter(T + 'ab')],
                             [(t['id'], 'source.xml#' + t['ids'][0], t['text']) for t in draft])
            self.assertTrue(all(t['ids'][0] in ids for t in draft))
            notes = [(n.get('target'), n.text) for n in tree.iter(T + 'note') if n.get('type') == 'translator']
            self.assertEqual(notes, [('#' + t['id'], t['note']) for t in draft if t.get('note')])
            self.assertNotIn(b'Human reviewers must verify', source)
            self.assertNotIn(b'Private editorial review.', en)
            self.assertIn(b'OpenAI Codex', en)
            print(f"Volume {spec['number']} · {len(draft)} aligned blocks · {len(notes)} reader notes")


if __name__ == '__main__':
    unittest.main()
