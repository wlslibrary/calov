"""Tests for the Scripture review pass. No images or network access required."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'publisher'))
import r3_scripture as sr


def sample(text='Joh. V.1', ch=5, verse=1, prefix='', run='calov-v04-patterns-001'):
    authority = 'bib-john-'+str(ch)+'-'+str(verse)
    units = lambda t: len(t.encode('utf-16-le'))//2
    ref = dict(book='John', chapter=ch, first=verse, last=verse)
    item = dict(entity=authority, id='sample-1', form=text, start=units(prefix),
                end=units(prefix+text), run=run, review='candidate', **ref)
    b = dict(id='example', seq=1, text=prefix+text, zone='zone', mentions=[item])
    a = dict(id=authority, kind='Scripture', label=f'John {ch}:{verse}', bible=ref,
             terms=[['zone',text]])
    w = dict(pages=[dict(seq=1,printed='1')], translations=[dict(ids=['example'],text='A draft.')])
    return dict(passages=[b], authorities=[a], work=w)


class References(unittest.TestCase):
    def test_schemes(self):
        def code(book,chapter,first,last=None):
            return sr.classify(dict(book=book,chapter=chapter,first=first,last=last or first))[0]
        self.assertEqual(code('Ps',119,176),'')
        self.assertEqual(code('Ps',24,78),'bounds')
        self.assertEqual(code('Ps',23,9),'numbering')
        self.assertEqual(code('Dan',3,61),'numbering')
        self.assertEqual(code('Acts',10,43),'')
        self.assertEqual(code('Acts',10,83),'bounds')
        self.assertEqual(code('1Tim',3,16,17),'bounds')
        self.assertEqual(code('Gal',5,70),'bounds')
        self.assertEqual(code('Heb',10,57),'bounds')
        self.assertEqual(code('John',22,1),'range')
        self.assertEqual(code('John',1,2,1),'range')

    def test_marker_is_local(self):
        self.assertEqual(sr.apply(sample()),[])
        self.assertEqual(sr.apply(sample(prefix='𝔊 c.XV. '))[0]['category'],'marker')

    def test_hold_and_replay(self):
        data = sample(verse=88)
        w = deepcopy(data['work'])
        b = data['passages'][0]
        rows = sr.apply(data)
        self.assertEqual(rows, sr.apply(data))
        self.assertFalse(b['mentions'])
        self.assertEqual(b['supersededPatterns'][0]['id'],'sample-1')
        self.assertTrue(data['authorities'][0]['withheld'])
        self.assertNotIn('bible',data['authorities'][0])
        self.assertEqual(data['work'],w)

    def test_only_one_mention(self):
        data = sample()
        other = deepcopy(data['passages'][0])
        other.update(id='other',zone='zone2')
        other['mentions'][0]['id']='sample-2'
        data['passages'].append(other)
        data['work']['translations'].append(dict(ids=['other'],text='A second draft.'))
        with patch.object(sr,'PROPOSALS',[['sample-1','example','bib-john-5-1','Joh. V.1','Compare.']]):
            self.assertEqual(sr.apply(data)[0]['category'],'context')
        self.assertEqual(other['mentions'][0]['id'],'sample-2')
        self.assertEqual(data['authorities'][0]['terms'],[['zone2','Joh. V.1']])
        self.assertIn('bible',data['authorities'][0])

    def test_reject_stale_evidence(self):
        with patch.object(sr,'PROPOSALS',[['sample-1','example','bib-john-5-1','changed','Compare.']]):
            with self.assertRaises(ValueError):
                sr.apply(sample())
