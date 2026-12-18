"""Exercise the bilingual enrichment and publication paths without changing the edition."""
import base64
from contextlib import redirect_stdout
from copy import deepcopy
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'publisher'))
import build
import english
import enrich

T = english.T


class English(unittest.TestCase):
    def setUp(self):
        self.latin = (build.VOLUME/'source.xml').read_bytes()
        self.tei = (build.VOLUME/'translation.en.xml').read_bytes()
        self.data = build.project(json.loads(build.read(build.PROJECT/'work.json')), self.latin)

    def test_page_and_block_alignment(self):
        doc = ET.fromstring(self.tei)
        sections = doc.findall(f'{T}text/{T}body/{T}div')
        pages = self.data['work']['pages']
        self.assertEqual(len(sections), 10)
        for section, page in zip(sections, pages, strict=True):
            self.assertEqual(section.get('corresp'), 'source.xml#'+page['id'])
            if page['seq']==929:
                self.assertEqual(list(section), section.findall(T+'space'))
                self.assertEqual(section.find(T+'space').get('unit'), 'page')
            else:
                self.assertTrue(section.findall(T+'ab'))
        queue = english.attach(self.data, self.latin, self.tei, [])
        self.assertEqual(len(queue), 61)
        translations = self.data['work']['translations']
        for t, b in zip(translations, self.data['passages'], strict=True):
            self.assertEqual(t['ids'], [b['id']])
            self.assertEqual(t['seq'], b['seq'])
            self.assertEqual(t['status'], 'draft')
            self.assertTrue(t['text'].strip())
        opening = next(t for t in translations if t['ids']==['cal-v1-p000001'])
        self.assertIn('practical habit', opening['text'].lower())
        self.assertIn('habit', opening['note'].lower())
        self.assertTrue(any(t['ids']==['cal-v1-n000001'] for t in translations))

    def test_missing_duplicate_or_detached(self):
        for defect in ('missing','duplicate','detached'):
            with self.subTest(defect=defect):
                doc = ET.fromstring(self.tei)
                page = doc.find(f'{T}text/{T}body/{T}div')
                first = page.find(T+'ab')
                if defect=='missing':
                    page.remove(first)
                elif defect=='duplicate':
                    page.append(deepcopy(first))
                else:
                    doc.find('.//'+T+'note').set('target','#unknown')
                with self.assertRaises(ValueError):
                    english.attach(self.data,self.latin,ET.tostring(doc),[])

    def test_stale_evidence(self):
        data = deepcopy(self.data)
        opening = next(b for b in data['passages'] if b['role']=='definition')
        opening['text'] += ' changed'
        with self.assertRaisesRegex(ValueError, opening['id']):
            english.attach(data,self.latin,self.tei,[])
        with self.assertRaises(ValueError):
            english.attach(self.data,self.latin+b'\n',self.tei,[])
        with tempfile.TemporaryDirectory() as tmp:
            changed = Path(tmp)/'glossary.json'
            changed.write_text('{"terms": []}',encoding='utf-8')
            with patch.object(english,'GLOSSARY',changed), self.assertRaises(ValueError):
                english.attach(self.data,self.latin,self.tei,[])

    def test_staging_translation(self):
        english.attach(self.data,self.latin,self.tei,[])
        work = self.data['work']
        draft = {k:work['english'][k] for k in ('input','version','date','agent')}
        draft['entries'] = {t['ids'][0]:dict(text=t['text'],note=t['note'])
                            for t in work['translations']}
        staged = english.assemble(self.data,self.latin,draft)
        replay = deepcopy(self.data)
        english.attach(replay,self.latin,staged,[])
        self.assertEqual(replay['work']['translations'],work['translations'])
        draft['entries'].pop('cal-v1-p000001')
        with self.assertRaisesRegex(ValueError,'Missing or extra'):
            english.assemble(self.data,self.latin,draft)

    def test_integrated_packet(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(enrich,'ROOT',Path(tmp)), redirect_stdout(io.StringIO()):
            folder = Path(tmp)/'build-private'
            for action in ('prepare','verify'):
                with patch.object(sys,'argv',['enrich.py',action]):
                    enrich.main()
            task = json.loads((folder/'annotation-input.json').read_bytes())
            review = json.loads((folder/'annotation-review.json').read_bytes())
        self.assertEqual(task['english'], english.packet(self.data,self.latin))
        self.assertEqual(len(task['english']['blocks']),61)
        self.assertEqual(len(task['blocks']),42)
        self.assertEqual(task['input']['masterSHA256'],task['english']['input']['masterSHA256'])
        terms = {t['term']:t['english'] for t in task['english']['glossary']['terms']}
        self.assertEqual(terms['habitus practicus'],'practical habit')
        self.assertEqual(len(review['translationQueue']),61)
        self.assertTrue(review['queue'])

    def test_review_and_no_draft_leakage(self):
        queue = english.attach(deepcopy(self.data),self.latin,self.tei,[])
        decisions = [dict(q,status=status,date='2026-12-18',reviewer='test',reason='test')
                     for q,status in zip(queue,('accepted','rejected','deferred'))]
        read = build.read
        def fixture(path):
            if path.name=='translation-decisions.json':
                return json.dumps(decisions)
            return read(path)
        with tempfile.TemporaryDirectory() as tmp, patch.object(build,'read',fixture), redirect_stdout(io.StringIO()):
            out = Path(tmp)
            private = build.build(out)
            self.assertEqual(len(private['work']['translations']),59)
            self.assertFalse((out/'translation.en.xml').exists())
            # A previous full draft in the same folder must not survive a filtered rebuild.
            (out/'translation.en.xml').write_bytes(self.tei)
            build.build(out,reviewed_only=True)
            public = json.loads((out/'passages.json').read_bytes())['work']
            self.assertEqual([t['id'] for t in public['translations']], [queue[0]['id']])
            self.assertEqual(public['translations'][0]['status'],'accepted')
            self.assertIsNone(public['english']['glossary'])
            self.assertFalse((out/'translation.en.xml').exists())
            html = (out/'index.html').read_bytes()
            self.assertNotIn(base64.b64encode(self.tei),html)
            self.assertNotIn(b'en-cal-v1-p000001',html)
            self.assertNotIn(queue[1]['id'].encode(),html)
            decisions.clear()
            empty = build.build(out,reviewed_only=True)['work']
            self.assertEqual(empty['translations'],[])
            self.assertNotIn('english',empty)
        bad = dict(queue[0],sha256='0'*64,status='accepted',date='2026-12-18',
                   reviewer='test',reason='stale')
        with self.assertRaisesRegex(ValueError,'Stale translation decision'):
            english.attach(self.data,self.latin,self.tei,[bad])


if __name__=='__main__':
    unittest.main()
