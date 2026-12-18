"""Exercise local English and semantic intake without sending any text off site."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'publisher'))
import volume_ai as ai


class QueueTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.base = ai.load_pilot()
        self.base['authorities'] = []
        passages = self.base['passages']
        ending = next(b for b in passages if b['id']=='cal-v1-b000048')
        ending['text'] = ending['text'].removesuffix('¬')+'tione'
        self.base['work']['pages'].append(dict(seq=277,id='cal-v1-pb0277'))
        self.block = dict(id='test-block',seq=277,role='p',text='gratiae. Fides et fides.',
                          target='',mentions=[],topics=[],zone='test-zone')
        passages.insert(passages.index(ending)+1,self.block)
        self.queue = []
        d, _, _ = self.build()
        self.packet = next(ai.packets(d['passages'],[],d['work']))
        self.response = dict(packet=self.packet['packet'],sha256=self.packet['sha256'],
                             agent='Test fixture',date='2026-12-18',
                             entries={'test-block':{'text':'of grace. Faith & faith.','note':'Test note.'}},
                             new=[dict(id='ai-faith',kind='Concept',label='Faith',info='Test evidence.')],
                             mentions=[dict(block='test-block',authority='ai-faith',form='Fides',occurrence=1)],
                             topics=[dict(block='test-block',authority='ai-faith',role='reference',evidence='fides')])

    def write(self, response):
        (self.folder/(self.packet['packet']+'.json')).write_text(json.dumps(response),encoding='utf8')

    def build(self):
        d = deepcopy(self.base)
        self.queue = []
        xml, report = ai.integrate(d['passages'],d['authorities'],d['work'],self.folder,ledger=self.queue)
        return d,ET.fromstring(xml),report

    def test_coverage_and_context(self):
        data,doc,report = self.build()
        self.assertTrue(self.packet['before']['latin'].endswith('dispensatione'))
        self.assertIn('dispensation',self.packet['before']['englishDraft'])
        self.assertEqual([b['id'] for b in self.packet['blocks']],['test-block'])
        self.assertEqual(report['pending'],1)
        self.assertEqual(len(list(doc.iter(ai.T+'space'))),1)
        self.assertNotIn('files.transkribus.eu',json.dumps(self.packet))
        q = ai.prepare(data,self.folder/'queue',self.folder)
        self.assertEqual(len(q),1)
        self.assertEqual(q[0]['sha256'],self.packet['sha256'])

    def test_import(self):
        self.write(self.response)
        data,doc,report = self.build()
        self.assertEqual(report['pending'],0)
        self.assertEqual(report['extraMentions'],1)
        self.assertEqual(report['extraTopics'],1)
        self.assertEqual(data['authorities'][0]['review'],'candidate')
        unit = doc.find('.//'+ai.T+'ab[@corresp="source.xml#test-block"]')
        self.assertEqual(unit.text,'of grace. Faith & faith.')
        self.assertEqual(unit.get('source'),'urn:sha256:'+ai.english.stamp(self.block))
        self.assertEqual(len(self.queue),3)
        self.assertEqual(ai.prepare(data,self.folder/'queue',self.folder),[])

    def test_review_ledger(self):
        self.write(self.response)
        self.build()
        decisions = [dict(row,reviewer='Test',reason='Test',date='2026-12-18',status=status)
                     for row,status in zip(self.queue,('accepted','rejected','deferred'))]
        path = self.folder/'decisions.json'
        path.write_text(json.dumps(decisions))
        _,_,report = self.build()
        self.assertEqual(report['accepted'],1)
        self.assertEqual(report['extraMentions']+report['extraTopics'],0)
        self.response['entries']['test-block']['text'] += ' Changed.'
        self.write(self.response)
        with self.assertRaisesRegex(ValueError,'Stale editorial decision'):
            self.build()

    def test_reject_invalid(self):
        for change in [
            lambda r:r.update(sha256='bad hash'),
            lambda r:r.update(entries={}),
            lambda r:r.update(status='accepted'),
            lambda r:r['entries']['test-block'].update(text=' '),
            lambda r:r['entries']['test-block'].update(status='accepted'),
            lambda r:r['topics'][0].update(evidence='not present'),
            lambda r:r['mentions'][0].update(form='not present'),
            lambda r:r['mentions'].append(r['mentions'][0]),
            lambda r:r['mentions'][0].update(occurrence=2),
            lambda r:r['mentions'][0].update(block='unknown'),
            lambda r:r['topics'][0].update(authority='unknown')]:
            value = deepcopy(self.response)
            change(value)
            self.write(value)
            with self.assertRaises(ValueError):
                self.build()
        self.write(self.response)
        self.block['text'] += ' changed'
        with self.assertRaisesRegex(ValueError,'Stale evidence'):
            self.build()

    def test_duplicate_keys(self):
        path = self.folder/'sample.json'
        path.write_text('{"a":1,"a":2}')
        with self.assertRaisesRegex(ValueError,'Duplicate JSON key'):
            ai.read(path)

    def test_bounded(self):
        data,_,_ = self.build()
        for i in range(112):
            data['passages'].append(dict(self.block,id='s'+str(i),seq=400+i,text='abc '*400))
        packets = list(ai.packets(data['passages'],[],data['work']))
        keys = [b['id'] for p in packets for b in p['blocks']]
        self.assertEqual(len(keys),113)
        self.assertEqual(len(set(keys)),113)
        for p in packets:
            self.assertLessEqual(sum(len(b['text']) for b in p['blocks']),6000)


if __name__=='__main__':
    unittest.main()
