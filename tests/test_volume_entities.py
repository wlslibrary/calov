"""Candidate linking contract, independent of network, source images and models."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'publisher'))
from volume_entities import enrich, RUN


def make(text,seq=1,role='p',part='body'):
    return dict(id=f'b{seq}',seq=seq,part=part,zone=f'z{seq}',role=role,text=text,
                mentions=[],topics=[])


def entries(b):
    return [m['entity'] for m in sorted(b['mentions'],key=lambda m:m['start'])]


class CandidateTests(unittest.TestCase):
    def test_forms_offsets_and_rerun(self):
        b=make('𐌰 Praedestinatio, prædestinationem, praedestinatiōne, ἀρχέτυπος, '
               'θεολογία, SCRIPTURÆ, Scripturae, salutem aeternam, articulos fidei.')
        original=b['text']
        authorities=[]
        enrich([b],authorities,[])
        self.assertEqual(entries(b), ['predestination']*3+['archetypal-theology',
                         'theology','holy-scripture','holy-scripture',
                         'eternal-salvation','articles-of-faith'])
        for m in b['mentions']:
            logical=original.encode('utf-16-le')[m['start']*2:m['end']*2].decode('utf-16-le')
            self.assertEqual(m['form'],logical)
            self.assertEqual((m['run'],m['review']),(RUN,'candidate'))
        self.assertEqual(b['text'],original)
        self.assertFalse(b['topics'])
        saved=deepcopy((b,authorities))
        enrich([b],authorities,[])
        self.assertEqual((b,authorities),saved)

    def test_protect_prior_spans_and_review(self):
        b=make('per fidem. Luthero. per fidem. Fides.')
        first=dict(id='pilot-1',start=0,end=9,entity='faith',form='per fidem',review='accepted')
        b['mentions']=[first]
        b['links']=[dict(id='r',start=11,end=18,kind='index',review='candidate')]
        existing=dict(id='faith',kind='Concept',terms=[['z1','per fidem']],review='accepted')
        a=[deepcopy(existing)]
        enrich([b],a,[])
        self.assertEqual(entries(b),['faith']*3)
        self.assertEqual(b['mentions'][0],first)
        self.assertEqual([m['review'] for m in b['mentions']],['accepted','candidate','candidate'])
        self.assertEqual(a[0]['review'],'accepted')
        self.assertEqual(a[0]['terms'][0],existing['terms'][0])
        self.assertEqual(len({m['id'] for m in b['mentions']}),3)

    def test_scripture(self):
        b=make('Matth. XVI.16,17. 1. Cor. II.2,6. seqq. Rom. VIII.28–30. '
               'Matth. XXIX.3. Joh. LXI.10. Ps. CXIX.176. Eph. IV.8. Eph. IV.8.')
        a=[dict(id='matt',kind='Scripture',terms=[],
                bible=dict(scheme='pilot',book='Matt',chapter=16,first=16,last=17))]
        r=enrich([b],a,[])
        self.assertEqual(entries(b),['matt','bib-1cor-2-2','bib-rom-8-28-30','bib-ps-119-176',
                                   'bib-eph-4-8','bib-eph-4-8'])
        self.assertEqual(r['mentionsByKind']['Scripture'],6)
        self.assertEqual(len(a),5)
        self.assertEqual(len(a[-1]['terms']),1)
        self.assertEqual(b['mentions'][1]['form'],'1. Cor. II.2')

    def test_numbered_book_after_chapter(self):
        b=make('1.Cor. XIII. 1.Joh. III.2.')
        enrich([b],[],[])
        self.assertEqual(entries(b),['bib-1john-3-2'])
        self.assertEqual(b['mentions'][0]['form'],'1.Joh. III.2')

    def test_index_links_only_to_unique_printed_labels(self):
        blocks=[make('Text',1),make('Text',2),make('Text',3),make('Text',4),
                make('p.1,2,3. pag.999. p.2',9,'index-column','index')]
        pages=[dict(seq=i,part='body',printed=str(p)) for i,p in enumerate((1,2,3,3),1)]
        result=enrich(blocks,[],pages)
        self.assertEqual(result['indexLinks'],3)
        self.assertEqual(result['unresolvedLocators'],2)
        self.assertEqual([(l['quote'],l['target']) for l in blocks[-1]['links']],
                         [('p.1','b1'),('2','b2'),('p.2','b2')])

    def test_headings(self):
        raw=b'''<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body><div>
          <pb n="1297"/><ab facs="#z1297"><level-1-index-entry>
          <hi>Josephus Acosta</hi></level-1-index-entry></ab></div></body></text></TEI>'''
        blocks=[make('An Theologia?',1,'level-2-topic-heading'),
                make('An Theologia et Philosophia?',2,'level-1-topic-heading'),
                make('Josephus Acosta de coactione',1297,'index-column','index'),
                make('Theologia',4,'fw','furniture')]
        a=[]
        r=enrich(blocks,a,[],raw)
        self.assertEqual(r['topics'],1)
        self.assertEqual(blocks[0]['topics'][0]['concept'],'theology')
        self.assertFalse(blocks[1]['topics'])
        self.assertEqual(a[-1]['kind'],'Index heading')
        self.assertEqual(a[-1]['label'],'Josephus Acosta')
        self.assertFalse(blocks[3]['mentions'])

    def test_distinct_entity_classes(self):
        b=make('Calixtus, Anno 1643, Witebergae, Colloquio Marpurgensi, '
               'Augustanae Confessionis. Sociniani. Anno 2028. 1530.')
        a=[]
        enrich([b],a,[])
        self.assertEqual(entries(b),['calixtus','1643','wittenberg','marburg-colloquy',
                                     'augsburg-confession','socinians'])
        self.assertEqual({item['kind'] for item in a},
                         {'Person','Date','Place','Event','Work','Group'})

    def test_divided_author_heading(self):
        raw='''<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body><div>
          <pb n="1323"/><ab facs="#z1323">
          <level-1-index-entry continued="true"><hi>Paulus Scarpius Vene¬</hi></level-1-index-entry>
          <lb/><level-1-index-entry continued="true"><hi>tus</hi></level-1-index-entry>
          </ab></div></body></text></TEI>'''.encode()
        b=make('Paulus Scarpius Venetus Theolog.',1323,'index-column','index')
        authorities=[]
        enrich([b],authorities,[],raw)
        self.assertEqual([m['form'] for m in b['mentions']],['Paulus Scarpius Venetus'])
        self.assertEqual([a['label'] for a in authorities],['Paulus Scarpius Venetus'])


if __name__=='__main__':
    unittest.main()
