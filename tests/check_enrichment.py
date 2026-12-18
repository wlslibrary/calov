"""Exercise evidence matching and review on memory copies only."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'publisher'))
import build
from enrich import packet, attach


class Enrichment(unittest.TestCase):
    def setUp(self):
        self.xml = (build.VOLUME/'source.xml').read_bytes()
        self.base = build.project(json.loads(build.read(build.PROJECT/'work.json')),self.xml)
        self.proposals = json.loads(build.read(build.VOLUME/'annotations.json'))

    def test_minimum_input(self):
        task = packet(self.base,self.xml)
        self.assertEqual(task['input'],self.proposals['run']['input'])
        self.assertEqual(len(task['blocks']),42)
        self.assertFalse(any(b['part']=='furniture' for b in task['blocks']))
        for private in ('files.transkribus.eu','data:image','imgUrl','userId','sourceNotice','sources/'):
            self.assertNotIn(private,json.dumps(task))

    def test_reviews(self):
        queue = attach(deepcopy(self.base),self.xml,self.proposals,[])
        self.assertEqual(len(queue),36)
        decisions=[]
        for id_,status in [('abarbinel-page','accepted'),('abarbinel','deferred'),('theology','rejected'),
                           ('ibn-ezra','accepted')]:
            item = next(i for i in queue if i['id']==id_)
            decisions.append(dict(item,status=status,reviewer='test fixture',date='2026-12-18',reason='test'))
        d = deepcopy(self.base)
        attach(d,self.xml,self.proposals,decisions,reviewed_only=True)
        self.assertEqual([r['id'] for r in d['authorities']],['ibn-ezra'])
        self.assertEqual([r['id'] for b in d['passages'] for r in b.get('links',[])],['abarbinel-page'])
        self.assertEqual(sum(len(b['mentions']) for b in d['passages']),3)
        self.assertEqual([b['text'] for b in d['passages']],[b['text'] for b in self.base['passages']])
        decisions[0]['sha256']='0'*64
        with self.assertRaisesRegex(ValueError,'Stale review'):
            attach(deepcopy(self.base),self.xml,self.proposals,decisions)

    def test_invalid_proposals(self):
        for change in [
            lambda d:d.update(status='accepted'),
            lambda d:d['records'][0].update(review='accepted'),
            lambda d:d['records'][0]['terms'].append(['facs_50_r_18','invented']),
            lambda d:d['records'][0]['terms'].append(['facs_50_tr_1','Theologia']),
            lambda d:d['records'][0]['terms'].append(['facs_999','Theologia']),
            lambda d:d['records'][0]['terms'].append(d['records'][0]['terms'][0]),
            lambda d:d['links'][0].update(target='missing'),
            lambda d:d['links'][0].update(reading='invented reading'),
            lambda d:d['records'][2]['bible'].update(last=1),
            lambda d:d['run']['input'].update(blocksSHA256='changed'),
        ]:
            batch=deepcopy(self.proposals)
            change(batch)
            with self.assertRaises(ValueError):
                attach(deepcopy(self.base),self.xml,batch,[])
        with self.assertRaisesRegex(ValueError,'Stale AI evidence'):
            attach(deepcopy(self.base),self.xml+b'\n',self.proposals,[])


if __name__=='__main__':
    unittest.main()
