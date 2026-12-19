"""Build the Volume III private reader, TEI, annotations and review data offline."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import re

import build
import backmatter
import english
from latin_three import make_latin, VOLUME
from volume import CHUNK, publish, OUTPUT
from volume_ai import integrate, prepare, read
import volume_entities as patterns
import semantics

PRIVATE = OUTPUT/'v03'
RESPONSES = VOLUME/'volume-ai'
READER = 'Calov-Volume-III-Reader-0.5.0-Review-2.html'
PATTERN_RUN = 'calov-v03-patterns-001'
METHOD = dict(id='calov-v03-semantics-001',agent='OpenAI Codex (GPT-6) and deterministic rules',
              method='Volume III heading analysis, local subject evidence and discourse markers')

# Prefer the more specific phrase. Never link a bare possessive Dei to a doctrine.
CONCEPTS = r"""
divine-persons|Divine persons|person\w+ divin\w+|divin\w+ person\w+|pluralita\w+ person\w+
divine-essence|Divine essence|essenti\w+ divin\w+|divin\w+ essenti\w+|essentia\w* dei|dei essentia\w*
subsistence|Subsistence|subsistenti\w+|hypostas(?:is|in|i|es|eos|ium)|υποστασ\w+
personal-character|Personal character|charac?t?er\w* (?:personal|hypostatic)\w+|character\w+ (?:filii|patris)|idiomata personalia
consubstantiality|Consubstantiality|(?:con|co)substantial\w+|h?omoousi\w+|ομοουσι\w+|ομοουσ[οω]\w*
father|God the Father|de(?:us|i|um|o) patr(?:i|em|e|is)|deus pater|patris dei|pater deus
paternity|Paternity|paternita\w+|innascibilita\w+|inoriginat\w+|ingenit(?:um|us|i|o)
son|Son of God|fili(?:us|um|o|i|j) dei|dei fili(?:us|um|o|i|j)
sonship|Sonship|filiatio\w*|unigenit\w+|primogenit\w+
generation|Eternal generation|generatio\w* (?:a?etern\w+|fili\w*)|a?etern\w+ generation\w+|ab aeterno genit\w+
preexistence|Preexistence of the Son|prae-?existen\w+|ante-?marian\w+|antemundan\w+
word-logos|The Logos|λογο[συν]|λογω|verbum (?:hypostaticum|aeternum|substantiale)
procession|Procession of the Spirit|processio\w*|procedere (?:a|ex) patre|εκπορευ\w+
spiration|Spiration|spiratio\w*|spirat\w+ (?:activa|passiva)\w*
divine-mission|Sending of a divine person|mission\w+ (?:fili\w*|spirit\w*|s\.|temporal\w+)|missio (?:fili\w*|spirit\w*|s\.|temporal\w+)
creation|Creation|creatio\w*|creat(?:or|ore|oris|orem|ori|io|urae|uras|ura|uram|uris)|creare|creari|creatus|creata|creatum
creation-nothing|Creation out of nothing|(?:e|ex|de) nihilo|ex non ente
six-days|Six days of creation|hexaemer\w+|sex die\w+|oper\w+ (?:primae|secundae|tertiae|quartae|quintae|sextae) diei
angels|Angels|angel(?:us|i|o|orum|is|um|os)
firmament|Firmament|firmament(?:um|i|o)|στερεωμα
primordial-light|Primordial light|lu(?:x|cis|cem|ce) primigen\w+|primigen\w+ lu(?:x|cis|cem|ce)
human-soul|The human soul|anima\w* (?:human\w+|homin\w+)|animae immortalita\w+|immortalita\w+ anim\w+
traducianism|Transmission of the soul|traduc(?:em|is|e|ian\w+)|propagatio\w* anim\w+
preservation|Preservation|conservatio\w*|conservare|conservatur
governance|Governance|gubernatio\w*|gubernare|gubernat\w+
concurrence|Divine concurrence|concurs(?:us|um|u|ui)|concurr\w+|caus\w+ secund\w+
fate|Fate|fatum|fati|fato|fatal\w+
human-end|Ultimate end of man|fin(?:is|em|e) (?:hominis|ultim\w*)|ultim\w+ fin(?:is|em|e)
beatitude|Blessedness|beatitudo|beatitudin\w+|aetern\w+ beatitudin\w+
vision-of-god|Vision of God|visio\w* (?:dei|beatific\w+)
enjoyment|Enjoyment of God|fruitio\w* (?:dei|divin\w+)|deo frui|frui deo|fruition\w+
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
arius|Arius|ari(?:us|um|o|i)
sabellius|Sabellius|sabell(?:ius|io|ii|ium)
samosata|Paul of Samosata|paul\w+ samosaten\w+|samosatenus
photinus|Photinus|photin(?:us|um|i|o)
servetus|Michael Servetus|servet(?:us|i|o|um)
valentin-gentilis|Valentin Gentilis|valentin\w* gentili\w*
socinus|Fausto Sozzini|faust\w* socin\w+
petavius|Denis Pétau|petavi(?:us|i|o|um)|petav\.
maimonides|Maimonides|(?:moses |r\. moses )?(?:maimonid\w+|maimon|ben maimon)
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
moses|Moses|mos(?:es|is|i|en|e)(?! (?:ben |maimon))
david|David|david(?:is|em|e|i)?
paul|Paul the apostle|paul(?:us|um|i)(?! samosat| [iv]+\.)
marcion|Marcion|marcion(?:em|i|is|e)?
"""
def vocabulary():
    entries = []
    for kind, rows in [('Concept',CONCEPTS), ('Person',PERSONS)]:
        for row in rows.strip().splitlines():
            key, label, pattern = row.split('|',2)
            entries.append((key,kind,label,pattern))
    inherited={entry[0] for entry in patterns.PATTERNS}
    entries=[row for row in entries if row[0] not in inherited]
    entries.extend(patterns.PATTERNS)
    lex = re.compile(r'(?<!\w)(?:'+'|'.join(f'({p})' for *_,p in entries)+r')(?!\w)')
    if lex.groups!=len(entries):
        raise ValueError('Use noncapturing groups in the concordance')
    return entries,lex

def prepare_inputs():
    pages,source,records,qa,work = make_latin()
    work.update(full=True,chunkSize=CHUNK,pages=pages,translations=[],volumeRoman='III',
                relatedVolumes=[dict(label='Volume I',href='/'),dict(label='Volume II',href='/v02/')],
                englishSearches=['eternal generation','procession','creation','enjoyment of God'],
                sourceReview='All PAGE file checksums differ from the METS record. All 49,565 lines in the original PAGE export agree with the TEI after whitespace normalization.',
                english=dict(agent='OpenAI Codex (GPT-6)',date='2026-12-19',glossary=read(english.GLOSSARY)))
    work['readingTerms']=read(VOLUME/'reading-terms.json')
    authorities=[]
    entries,lex=vocabulary()
    matches=patterns.enrich(records,authorities,pages,run=PATTERN_RUN,patterns=entries,lex=lex)
    return work,source,records,qa,authorities,matches

def review_citations(records, authorities):
    # Keep the original pattern evidence in the ledger. The numerals on
    # these scans do not support the automated single-verse destinations.
    checks={
        'cal-v3-x0118-03':('bib-acts-7-61','Act. VII.61'),
        'cal-v3-x0301-06':('bib-heb-10-57','Ebr. X.57'),
        'cal-v3-x0999-07':('bib-ps-86-89','Ps. LXXXVI.89'),
        'cal-v3-x1158-04':('bib-acts-7-89','Act. VII.89')
    }
    catalog={a['id']:a for a in authorities}
    pending=[]
    for block in records:
        if block['id'] not in checks:
            continue
        aid,cue=checks[block['id']]
        item=catalog[aid]
        matches=[m for m in block['mentions'] if m['entity']==aid and m['form']==cue]
        if len(matches)!=1 or len(item['terms'])!=1:
            raise ValueError('Recheck Scripture evidence in '+block['id'])
        semantics.suppress_pattern(block,matches[0])
        item['label']=cue+' (unresolved)'
        item['info']='Check the original numbering and possible joined verse numbers against the scan.'
        pending.append(dict(id=block['id'],seq=block['seq'],form=cue,pattern=aid))
    if len(pending)!=len(checks):
        raise ValueError('Incomplete list of disputed locators')
    return pending


def make_data():
    work,source,records,qa,authorities,matches=prepare_inputs()
    pages=work['pages']
    ledger=[]
    en,coverage=integrate(records,authorities,work,RESPONSES,ledger=ledger)
    qa['pendingCitations']=review_citations(records,authorities)
    vocab,_=vocabulary()
    labels={**semantics.LABELS,**{k:label for k,kind,label,_ in vocab}}
    kinds={**semantics.KINDS,**{k:kind for k,kind,label,_ in vocab}}
    outline=read(VOLUME/'headings.json')
    if not set(outline['anchors']) <= {r['id'] for r in records}:
        raise ValueError('Unknown volume III heading')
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
        f"Volume III · {counts['textPages']} of {len(pages)} leaves carry transcribed text. "
        f"English drafts cover {coverage['translated']:,} of {len(records):,} blocks. "
        "Leaves 1276–1289 were transcribed directly from the images by AI. Check the Latin, English, references and the supplied catchword on leaf 978 against the scans before approval."))
    data=dict(work=work,passages=records,authorities=authorities,reviewedOnly=False,
              annotationRun=dict(id=work['snapshot'],agent='AI translation, candidate linking and discourse analysis',
                                 runs=[matches['run'],sem['run'],backmatter.THIRD]))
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
