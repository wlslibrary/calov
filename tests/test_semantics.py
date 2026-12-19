"""Regression checks and an optional exhaustive graph integrity check."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'publisher'))
from semantics import annotate, group_candidates, write_graph, HEADINGS, FIELDS, RUN


def check_graph(path):
    """Check JSON-LD references and literal selectors without a remote context."""
    package=json.loads(Path(path).read_bytes())
    nodes=package['@graph']
    graph={node['@id']:node for node in nodes}
    assert len(graph)==len(nodes)
    counts=Counter()
    for key,node in graph.items():
        assert key.startswith('urn:uuid:')
        for field in ('scope','partOf','inScheme','body','run'):
            if field in node:
                assert node[field] in graph,(key,field)
        for peer in node.get('related',[]):
            assert peer!=key and graph[peer]['@type']=='skos:Concept'
            assert key in graph[peer]['related']
        if node['@type']!='oa:Annotation':
            continue
        assert node['field'] in FIELDS
        assert graph[node['run']]['@type']=='prov:Activity'
        counts[node['field']]+=1
        t=node['target']
        if '@id' in t:
            assert node['field']=='topics' and graph[t['@id']]['@type']=='cal:ReadingBlock'
            if 'evidence' in node:
                assert node['evidence'] in graph[t['@id']]['text']
            continue
        passage=graph[t['source']]['text']
        quote,pos=t['selector']
        i,j=pos['start'],pos['end']
        assert 0<=i<j<=len(passage) and passage[i:j]==quote['exact']
        assert passage[:i].endswith(quote['prefix']) and passage[j:].startswith(quote['suffix'])
    return counts


def block(text,key='test1',part='body',role='p'):
    return dict(id=key,seq=50,zone='z-'+key,part=part,role=role,text=text,mentions=[],topics=[])


class TestSemantics(unittest.TestCase):
    def test_steuco_in_second_volume(self):
        record=block('Augustinus Steuchus Eugubinus', 'cal-v2-x0635-05')
        record['mentions']=[dict(id='first-name',start=0,end=10,entity='augustine',
                                  kind='person',form='Augustinus',review='candidate',
                                  run='calov-v02-patterns-001')]
        catalog=[dict(id='augustine',kind='Person',label='Augustine of Hippo',terms=[]),
                 dict(id='ai-qiv-steuco',kind='Person',label='Agostino Steuco',terms=[])]
        run='calov-v02-semantics-001'
        annotate([record],catalog,[],headings={},method=dict(id=run))
        self.assertEqual(record['evidenceOrder'],['first-name'])
        self.assertEqual(record['supersededPatterns'][0]['entity'],'augustine')
        self.assertEqual([(m['form'],m['entity'],m['run']) for m in record['mentions']],
                         [('Augustinus Steuchus','ai-qiv-steuco',run)])

    def test_scopes(self):
        # Repeated numbers legitimately point to different questions.
        q1=block('Quaestio XI. Num Theologiae Obiectum sit Deus?', 'cal-v1-x0106-03',role='level-1-topic-heading')
        q2=block('Quaestio XI. Num obiectum Theologiae sint credenda et agenda?', 'cal-v1-x0109-04',role='level-1-topic-heading')
        arg=block('Quicquid enim. Ergo.','arg')
        index=block('Ergo.','idx','index')
        later=block('Fides implicita.','later')
        rows=[q1,block('Eadem.','before'),q2,arg,index,later]
        annotate(rows,[],[])
        self.assertEqual([r.get('scope') for r in rows],[q1['id']]*2+[q2['id']]*2+[None,None])
        self.assertEqual(q2['discourse'][0]['role'],'question')
        self.assertEqual(arg['topics'],[])
        self.assertNotIn('discourse',index)
        self.assertEqual(len(HEADINGS),254)
        self.assertEqual(sum(1 for _,r,_ in HEADINGS.values() if r=='question'),107)
        q2['text']+='!'
        with self.assertRaisesRegex(ValueError,'Recheck'):
            annotate(rows,[],[])

    def test_semantic_overlap(self):
        r=block('Fides implicita, fides explicita.')
        existing=dict(id='first',start=0,end=5,entity='faith',kind='concept',form='Fides',
                      review='accepted',run='pilot',concept='faith')
        r['mentions'].append(deepcopy(existing))
        c=[dict(id='faith',kind='Concept',label='Faith')]
        annotate([r],c,[])
        self.assertEqual(r['mentions'][0],existing)
        self.assertEqual(r['phrases'][0]['form'],'Fides implicita')
        self.assertEqual(r['phrases'][0]['concept'],'implicit-faith')
        self.assertEqual(r['mentions'][1]['form'],'fides explicita')
        self.assertEqual(len(r['mentions']),2)
        self.assertIn('implicit-faith',c[0]['related'])
        baseline=deepcopy((r,c))
        annotate([r],c,[])
        self.assertEqual((r,c),baseline)

    def test_group_candidates(self):
        b=block('Fides. De fide.')
        proposed=dict(id='ai-fides',kind='Concept',label='Fides',info='Faith in context',
                      aliases=['Faith','Belief'],terms=[[b['zone'],'Fides'],[b['zone'],'fide']],
                      related=['faith','hope'],run='packet-run')
        faith=dict(id='faith',kind='Concept',label='Faith',aliases=['Belief'],
                   terms=[[b['zone'],'Fides']],topics=[[b['zone'],'reference']],related=['ai-fides'])
        hope=dict(id='hope',kind='Concept',label='Hope',related=['ai-fides'])
        authorities=[proposed,faith,hope]
        proposal=dict(source='ai-fides',target='faith',reason='Same subject in context')
        audit=dict(run='packet-run',review='candidate',packet='p1')
        mention=dict(id='m1',form='Fides',start=0,end=5,entity='ai-fides',concept='ai-fides',**audit)
        phrase=dict(id='m2',form='De fide',start=7,end=14,entity='ai-fides',concept='ai-fides',**audit)
        b['mentions']=[mention.copy()]
        b['phrases']=[phrase.copy()]
        candidate=dict(id='t1',concept='ai-fides',role='main-treatment',evidence='De fide',**audit)
        accepted=dict(id='t2',concept='faith',role='reference',evidence='Fides',run='pilot',review='accepted')
        b['topics']=[candidate.copy(),accepted.copy()]

        result=group_candidates([b],authorities,[proposal])
        self.assertEqual(result,dict(groupedIds=1,coincidentSubjects=1,relatedPairs=1))
        self.assertEqual([a['id'] for a in authorities],['faith','hope'])
        self.assertCountEqual(faith['aliases'],['Fides','Belief'])
        self.assertEqual(faith['terms'],proposed['terms'])
        self.assertEqual(faith['groupedRecords'],[dict(id='ai-fides',label='Fides',info='Faith in context',
                         run='packet-run',reason=proposal['reason'],review='candidate')])
        self.assertEqual(faith['related'],['hope'])
        self.assertEqual(hope['related'],['faith'])
        for field,original in [('mentions',mention),('phrases',phrase)]:
            self.assertEqual(b[field],[dict(original,entity='faith',concept='faith',sourceAuthority='ai-fides')])
        # A stronger proposed role must not override an accepted decision.
        extra=dict(candidate,concept='faith',sourceAuthority='ai-fides')
        self.assertEqual(b['topics'],[dict(accepted,additionalEvidence=[extra])])
        self.assertEqual(faith['topics'],[[b['zone'],'reference']])

    def test_invalid_groups(self):
        authorities=[dict(id='ai-fides',kind='Concept'),dict(id='ai-belief',kind='Concept'),
                     dict(id='faith',kind='Concept'),dict(id='luther',kind='Person')]
        proposal=dict(source='ai-fides',target='faith',reason='Shared meaning')
        for proposals in ([dict(proposal,target='luther')], [dict(proposal,reason=' ')],
                          [proposal,proposal], [dict(proposal,target='ai-belief'),dict(proposal,source='ai-belief')]):
            with self.subTest(proposals=proposals), self.assertRaises(ValueError):
                group_candidates([],deepcopy(authorities),proposals)

    def test_boundaries(self):
        a=block('Obiectum. Resp. 1. contr. Mogunt. th. 3. ratio. gratia. spiritus.')
        b=block('Obiicit. Resp. Concedimus. Ergo et igitur.','test2')
        c=block('Fides explicita. Ergo.','test3','furniture','fw')
        d=block('Fides explicita. Ergo.','test4','margin','note')
        annotate([a,b,c,d],[],[])
        self.assertFalse(a['mentions'] or a.get('discourse') or c['mentions'] or c.get('discourse'))
        self.assertEqual([m['role'] for m in b['discourse']],
                        ['objection','reply','concession','inference','inference'])
        self.assertFalse(d.get('discourse'))
        self.assertTrue(d['mentions'])

    def test_unicode_graph(self):
        b=block('𐐀 Æ. Ergo fides implicita. Fides explicita.')
        c=[]
        annotate([b],c,[])
        self.assertEqual(b['discourse'][0]['start'],6)
        self.assertEqual(b['discourse'][0]['run'],RUN)
        d={'work':dict(revision='x',snapshot='test',title='Test'),'passages':[b],'authorities':c}
        with tempfile.TemporaryDirectory() as folder:
            target=Path(folder)/'test.jsonld'
            write_graph(d,target)
            self.assertEqual(check_graph(target),dict(discourse=1,mentions=2))
            first=sha256(target.read_bytes()).digest()
            write_graph(d,target)
            self.assertEqual(first,sha256(target.read_bytes()).digest())
            b['discourse'][0]['start']+=1
            with self.assertRaisesRegex(ValueError,'Invalid source'):
                write_graph(d,target)


if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--graph':
        print('Verified all graph targets, quotations and relations',dict(check_graph(sys.argv[2])))
    else:
        unittest.main()
