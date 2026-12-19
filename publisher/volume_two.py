"""Build the Volume II private reader, TEI, annotations and review data offline."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import re

import build
import backmatter
import english
from latin_two import make_latin, VOLUME
from volume import CHUNK, publish, OUTPUT
from volume_ai import integrate, prepare, read
import volume_entities as patterns
import semantics

PRIVATE = OUTPUT/'v02'
RESPONSES = VOLUME/'volume-ai'
READER = 'Calov-Volume-II-Reader-0.5.0-Review-2.html'
PATTERN_RUN = 'calov-v02-patterns-001'
METHOD = dict(id='calov-v02-semantics-001',agent='OpenAI Codex (GPT-6) and deterministic rules',
              method='Volume II heading analysis, local subject evidence and discourse markers')

# Prefer the more specific phrase. Never link a bare possessive Dei to a doctrine.
CONCEPTS = r"""
theology-end|End of theology|fin(?:is|em|e) theologiae|theologiae fin(?:is|em)
theology-division|Division of theology|partition\w* theologiae|theologiae partition\w*
theology-subject|Subject of theology|sub[ij]ect\w+ theologiae
salvation-means|Means of salvation|medi(?:a|is|orum) salutis|salutis medi(?:a|is|orum)
enjoyment|Enjoyment of God|fruitio\w* dei|deo frui|frui deo
knowledge-innate|Innate knowledge of God|(?:notiti|cogniti)\w+ (?:dei )?(?:natura )?insit\w+|insit\w+ (?:naturalis )?(?:dei )?(?:notiti|cogniti)\w+
knowledge-acquired|Acquired knowledge of God|(?:notiti|cogniti)\w+ (?:dei )?acquisit\w+|acquisit\w+ (?:dei )?(?:notiti|cogniti)\w+
knowledge-natural|Natural knowledge of God|natural\w+ (?:dei )?(?:notiti|cogniti)\w+(?: dei)?|(?:dei )?(?:notiti|cogniti)\w+ (?:dei )?natural\w+(?: dei)?
knowledge-revealed|Revealed knowledge of God|(?:notiti|cogniti)\w+ (?:dei )?revelat\w+|revelat\w+ (?:dei )?(?:notiti|cogniti)\w+
knowledge-god|Knowledge of God|(?:notiti|cogniti)\w+ dei|dei (?:notiti|cogniti)\w+
god-existence|Existence of God|deum esse|deus exist\w+|existentia\w* dei|quod deus sit|quod sit deus
name-yhwh|Tetragrammaton and Jehovah|tetragrammat\w*|[ij]ehov(?:ah?|ae|am)|יהוה
name-elohim|Elohim|elohim|אלהים
name-adonai|Adonai|adonai|אדני
name-theos|The name θεός|θεοσ|θεον|θεου
divine-names|Names of God|nom(?:en|in\w+) (?:dei|divin\w+)|dei nom(?:en|in\w+)
divine-definition|Description and definition of God|(?:descri|defini)\w+ dei|dei (?:descri|defini)\w+
divine-spirit|Spirituality of God|deus (?:est )?spiritus|spiritus est deus|spiritualita\w+ dei
divine-infinite|Infinity of God|infinit(?:as|at\w+|udo|udin\w+) (?:dei|divin\w+)|dei infinit\w+|essentia\w* (?:dei )?infinit\w+
divine-attributes|Attributes of God|attribut(?:a|um|is|i|o|orum) (?:dei|divin\w+)|divin\w+ attribut\w+|dei attribut\w+
divine-perfection|Perfection of God|perfectio\w* (?:dei|divin\w+)|deus perfectissim\w+
divine-majesty|Divine majesty|maiest\w+ (?:divin\w+|dei)|majest\w+ (?:divin\w+|dei)
divine-blessed|Blessedness of God|beatit(?:udo|udin\w+) (?:divin\w+|dei)|dei beatitud\w+
divine-glory|Glory of God|gloria\w* (?:divin\w+|dei)|divin\w+ gloria\w*
worship|Divine worship|cultu\w* divin\w+|divin\w+ cultu\w*|adoratio\w*|λατρεια\w*
divine-affections|Affections attributed to God|affect\w+ (?:in deo|dei|divin\w+)
divine-unity|Unity of God|unita\w+ (?:dei|divin\w+)|un(?:um|us|i) (?:deum|deus|deo)|deus unus
divine-simple|Simplicity of God|simplicit\w+ (?:dei|divin\w+)|essentia\w* (?:dei )?simplicissim\w+|dei simplicit\w+
divine-truth|Truth of the divine essence|verita\w+ dei (?:essential\w+)?|verita\w+ essential\w+
divine-immutable|Immutability of God|immutabilita\w+(?: dei)?|deus immutabilis
divine-good|Goodness of God|bonita\w+ (?:dei|divin\w+)|summum bonum
divine-holy|Holiness of God|sanctita\w+ (?:dei|divin\w+)|deus sanctissim\w+
sin-cause|Cause of sin|caus\w+ (?:per accidens )?peccati|peccati caus\w+|au(?:c)?tor\w* peccati
divine-immense|Immensity of God|immensita\w+(?: dei)?|deus immensus
divine-eternal|Eternity of God|aeternita\w+ (?:divin\w+|dei)|dei aeternita\w+|deus aeternus
divine-life|Divine life|vita\w* (?:dei|divin\w+)|dei vita\w*
divine-immortal|Immortality of God|immortalita\w+ (?:dei|divin\w+)
divine-intellect|Divine intellect|intellectu\w* (?:dei|divin\w+)|divin\w+ intellectu\w*
will-revealed|Revealed will and will of sign|volunta\w+ (?:dei )?(?:revelat\w+|signi)
will-hidden|Hidden will and good pleasure|volunta\w+ (?:dei )?(?:arcan\w+|beneplaciti|abscondit\w+)
will-antecedent|Antecedent and consequent will|volunta\w+ (?:dei )?(?:anteceden\w+|consequen\w+)
will-conditional|Conditional will|volunta\w+ (?:dei )?conditionat\w+
divine-freedom|Freedom of God|liberta\w+ (?:dei|divin\w+|voluntatis divinae)|dei liberta\w+
divine-omnipotent|Omnipotence|omnipoten\w+
middle-knowledge|Middle knowledge|scientia\w* medi\w+|medi\w+ scientia\w*
foreknowledge|Divine foreknowledge|praescientia\w*|praevisi\w+ dei|dei praevisi\w+
contingent-future|Future contingents|futur\w+ contingent\w+|contingent\w+ futur\w+
divine-decree|Divine decree|decret\w+ (?:dei|divin\w+)|divin\w+ decret\w+
divine-omniscient|Omniscience|omniscien\w+
divine-justice|Divine justice|[ij]ustitia\w* (?:dei|divin\w+)|dei [ij]ustitia\w*
divine-mercy|Divine mercy|misericordia\w* (?:dei|divin\w+)|dei misericordia\w*
divine-veracity|Divine veracity|veracita\w+ (?:dei|divin\w+)|dei veracita\w*
divine-omnipresent|Omnipresence|omnipraesen\w+|ubiquita\w+|praesentia\w* (?:dei|divin\w+)
"""
PERSONS = r"""
ai-hist-crell|Johann Crell|crell(?:ius|ium|io|ii|i|\.)
ai-sec-vorst|Conrad Vorstius|vorst(?:ius|ium|io|ii|i|\.)
ai-hist-episcopius|Simon Episcopius|episcop(?:ius|ium|io|ii|\.)
ai-qiv-macc|Johannes Maccovius|maccov(?:ius|ium|io|ii|i|\.)
ai-qiv-smalc|Valentin Smalcius|smalc(?:ius|ium|io|ii|i|\.)
ai-qiv-basil|Basil of Caesarea|basili(?:us|um|o|i)
ai-qiv-polanus|Amandus Polanus|polan(?:us|um|o|i)
ai-qiv-wendelin|Marcus Friedrich Wendelin|wendelin(?:us|um|o|i)
ai-antonius-walaeus|Antonius Walaeus|walae(?:us|um|o|i)
ai-bartholomaeus-keckermann|Bartholomäus Keckermann|keckerm(?:ann\w*|\.)
ai-ludwig-crocius|Ludwig Crocius|lud(?:ov(?:icus|ico)?\.?|wig) croci\w+
ai-qiv-jc|Johann Crocius|[ij]oh(?:ann(?:es|i)?)?\.? croci\w+
crocius-unresolved|Crocius (identity uncertain)|croci(?:us|um|o|i)
zanchi|Girolamo Zanchi|zanch(?:ius|ium|io|ii|\.)
daneau|Lambert Daneau|danae(?:us|um|o|i)
piscator|Johannes Piscator|piscator(?:is|em|e|i)?
rutherford|Samuel Rutherford|rhetorfort\w*|rutherfor\w+
cyril-unspecified|Cyril (identity uncertain)|cyrill(?:us|um|o|i)
justin-martyr|Justin Martyr|[ij]ustin\w* martyr\w*
moses|Moses|mos(?:es|is|i|en|e)
david|David|david(?:is|em|e|i)?
paul|Paul the apostle|paul(?:us|um|i)
marcion|Marcion|marcion(?:em|i|is|e)?
"""
def vocabulary():
    entries = []
    for kind, rows in [('Concept',CONCEPTS), ('Person',PERSONS)]:
        for row in rows.strip().splitlines():
            key, label, pattern = row.split('|',2)
            entries.append((key,kind,label,pattern))
    entries.extend(patterns.PATTERNS)
    lex = re.compile(r'(?<!\w)(?:'+'|'.join(f'({p})' for *_,p in entries)+r')(?!\w)')
    if lex.groups!=len(entries):
        raise ValueError('Use noncapturing groups in the concordance')
    return entries,lex

def prepare_inputs():
    pages,source,records,qa,work = make_latin()
    work.update(full=True,chunkSize=CHUNK,pages=pages,translations=[],volumeRoman='II',
                relatedVolumes=[dict(label='Volume I',href='/')],
                englishSearches=['natural knowledge','middle knowledge','divine will','omnipresence'],
                sourceReview='All PAGE file checksums differ from the METS record. All 24,927 lines in the original PAGE export agree with the TEI after whitespace normalization.',
                english=dict(agent='OpenAI Codex (GPT-6)',date='2026-12-18',glossary=read(english.GLOSSARY)))
    authorities=[]
    entries,lex=vocabulary()
    matches=patterns.enrich(records,authorities,pages,run=PATTERN_RUN,patterns=entries,lex=lex)
    return work,source,records,qa,authorities,matches

def make_data():
    work,source,records,qa,authorities,matches=prepare_inputs()
    pages=work['pages']
    ledger=[]
    en,coverage=integrate(records,authorities,work,RESPONSES,ledger=ledger)
    vocab,_=vocabulary()
    labels={**semantics.LABELS,**{k:label for k,kind,label,_ in vocab}}
    kinds={**semantics.KINDS,**{k:kind for k,kind,label,_ in vocab}}
    outline=read(VOLUME/'headings.json')
    if not set(outline['anchors']) <= {r['id'] for r in records}:
        raise ValueError('Unknown volume II heading')
    sem=semantics.annotate(records,authorities,pages,method=METHOD,headings=outline['anchors'],
                           labels_by_id=labels,kinds=kinds,edges_to_add=outline['related'])
    sem.update(semantics.group_candidates(records,authorities,[]))
    source,en=backmatter.extend(work,source,records,qa,authorities,coverage,ledger,vocabulary())
    translated={t['ids'][0] for t in work['translations']}
    for b in records:
        pages[b['seq']-1]['blocks'].append(b['id'])
    for p in pages:
        p['englishCount']=sum(k in translated for k in p['blocks'])
        p['hasEnglish']=bool(p['englishCount'])
    counts={k:sum(len(b.get(k,())) for b in records) for k in ('mentions','topics','links','lines','discourse','phrases')}
    counts.update(passages=len(records),authorities=len(authorities),textPages=sum(bool(p['blocks']) for p in pages))
    work.update(counts=counts,uncertain=len(qa['unresolvedJoins']),coverage=(
        f"Volume II · {counts['textPages']} of {len(pages)} leaves carry transcribed text. "
        f"English drafts cover {coverage['translated']:,} of {len(records):,} blocks. "
        "Leaves 678–720 were transcribed directly from the images by AI. Check the Latin, English, references and errata against the scans before approval."))
    data=dict(work=work,passages=records,authorities=authorities,reviewedOnly=False,
              annotationRun=dict(id=work['snapshot'],agent='AI translation, candidate linking and discourse analysis',
                                 runs=[matches['run'],sem['run'],backmatter.METHOD]))
    report=dict(snapshot=work['snapshot'],counts=counts,conversion=qa,annotations=matches,semantics=sem,english=coverage)
    return data,source,en,report,ledger

if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--site-only',action='store_true')
    parser.add_argument('--queue',action='store_true',help='Prepare pending requests against pre-annotation readings')
    args=parser.parse_args()
    if args.queue:
        work,_,records,_,authorities,_=prepare_inputs()
        jobs=prepare(dict(work=work,passages=records,authorities=authorities),PRIVATE/'ai-queue',RESPONSES)
        print(len(jobs),'remaining translation batches')
    else:
        publish(PRIVATE,offline=not args.site_only,builder=make_data,edition=VOLUME,filename=READER)
