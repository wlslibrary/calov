"""Deterministic stand-off suggestions. Never edit the witness or grant approval."""
from collections import Counter, defaultdict
from hashlib import sha256
from functools import lru_cache
import re
import unicodedata
import xml.etree.ElementTree as ET

RUN = 'calov-v01-patterns-001'

# Candidates, not equivalents. Match longer collocations before single words.
# Patterns run against a separate case- and accent-folded string.
A = r'a(?:e|m|s|rum)?'
O = r'(?:us|um|i|o|os|is|orum)'
T = r'(?:s|tis|ti|te|tem|tes|tibus|tum)'
N = r'(?:o|onis|one|onem|oni|ones|onum|onibus)'
F = r'fide(?:s|i|m)?'
SCRIPT = r'scriptur'+A+r'|scripturis'
THEOL = 'theologi'+A
REVEAL = 'revelati'+N
SAL = 'salu'+T
CONF = 'confessi'+N
ART = 'articul'+O
LEXICON = {
    'Concept': (
        ('eternal-salvation', 'Eternal salvation', rf'{SAL} aetern{A}|aetern{A} {SAL}'),
        ('knowledge-of-salvation', 'Knowledge of salvation', rf'cogniti{N} salutis|γνωσ[ιε]\w* τησ σωτηριασ'),
        ('archetypal-theology', 'Archetypal theology', rf'{THEOL} archetyp{A}|αρχετυποσ'),
        ('ectypal-theology', 'Ectypal theology', rf'{THEOL} ectyp{A}|εκτυποσ'),
        ('theology', 'Theology', THEOL+'|θεολογια[σν]?'),
        ('religion', 'Religion', 'religi'+N),
        ('christian-religion', 'Christian religion', rf'religi{N} christian{A}|christian{A} religi{N}'),
        ('revelation', 'Divine revelation', rf'{REVEAL}(?: divin{A})?|divin{A} {REVEAL}'),
        ('holy-scripture', 'Holy Scripture', rf'(?:sacr{A} |sacris |s\. )?(?:{SCRIPT})(?: sacr{A}| sacris)?'),
        ('word-of-god', 'Word of God', r'verb(?:um|i|o|a|is) dei|dei verb(?:um|i|o|a|is)'),
        ('scriptural-canon', 'Canon of Scripture', rf'canon(?:em|e|i|is)? (?:scripturae|scripturarum|biblic{O})'),
        ('inspiration', 'Inspiration', 'inspirati'+N),
        ('perspicuity', 'Perspicuity', 'perspicuita'+T),
        ('infallibility', 'Infallibility', 'infallibilita'+T),
        ('interpretation', 'Interpretation', 'interpretati'+N),
        ('divine-authority', 'Divine authority', rf'au?torita{T} divin{A}|divin{A} au?torita{T}'),
        ('law-and-gospel', 'Law and gospel', r'(?:lex|leg(?:em|is|e|i)) et evangel(?:ium|ii|io)'),
        ('gospel', 'Gospel', r'evangeli(?:um|i|o|a|is|orum)'),
        ('articles-of-faith', 'Articles of faith', rf'{ART} fidei|fidei {ART}'),
        ('fundamental-articles', 'Fundamental articles', rf'{ART} fundamental\w+|fundamental\w+ {ART}'),
        ('faith', 'Faith', F),
        ('grace', 'Divine grace', rf'(?:dei grati{A}|grati{A} dei|grati{A} divin{A}|divin{A} grati{A})'),
        ('free-will', 'Free will', r'liber(?:um|i|o) arbitri(?:um|i|o)'),
        ('predestination', 'Predestination', 'praedestinati'+N),
        ('election', 'Election', 'electi'+N),
        ('reprobation', 'Reprobation', 'reprobati'+N),
        ('providence', 'Providence', 'providenti'+A),
        ('eternal-life', 'Eternal life', rf'vit{A} aetern{A}|aetern{A} vit{A}'),
        ('original-sin', 'Original sin', r'peccat(?:um|i|o) original(?:is|e|i)|original(?:is|e|i) peccat(?:um|i|o)'),
        ('sin', 'Sin', r'peccat(?:um|i|o|a|is|orum)'),
        ('justification', 'Justification', '[ij]ustificati'+N),
        ('sanctification', 'Sanctification', 'sanctificati'+N),
        ('redemption', 'Redemption', 'redempti'+N),
        ('regeneration', 'Regeneration', 'regenerati'+N),
        ('forgiveness-of-sins', 'Forgiveness of sins', rf'remissi{N} peccatorum|peccatorum remissi{N}'),
        ('repentance', 'Repentance', 'p(?:oe|ae|e)nitenti'+A),
        ('absolution', 'Absolution', 'absoluti'+N),
        ('good-works', 'Good works', r'bon(?:a|orum|is) oper(?:a|um|ibus)|oper(?:a|um|ibus) bon(?:a|orum|is)'),
        ('resurrection', 'Resurrection', 'resurrecti'+N),
        ('incarnation', 'Incarnation', 'incarnati'+N),
        ('trinity', 'Trinity', 'trinita'+T),
        ('holy-spirit', 'Holy Spirit', r'spirit(?:us|ui|um|u) (?:sanct(?:us|i|o|um)|s\.)|sanct(?:us|i|o|um) spirit(?:us|ui|um|u)'),
        ('messiah', 'Messiah', r'messi(?:as|am|a|ae)'),
        ('adiaphora', 'Adiaphora', r'adiaphor(?:um|i|o|a|is|orum)|αδιαφορα'),
        ('divinity-of-christ','Divinity of Christ',rf'divinita{T} christi|deita{T} christi'),
        ('transubstantiation','Transubstantiation','transsubstantiati'+N+'|transubstantiati'+N),
        ('church', 'Church', 'ecclesi'+A+'|ecclesiis'),
        ('sacraments', 'Sacrament', r'sacrament(?:um|i|o|a|is|orum)'),
        ('baptism', 'Baptism', 'baptism'+O+'|baptisma(?:tis|ti|te)?'),
        ('lords-supper', 'Lord’s Supper', rf'c(?:oe|ae|e)n{A} (?:domini|dominic{A})|eucharisti{A}'),
        ('real-presence', 'Real presence', rf'real(?:is|em|i) praesenti{A}|praesenti{A} real(?:is|em|i)'),
        ('syncretism', 'Syncretism', 'syncretism'+O),
        ('heresy', 'Heresy', r'haeres(?:is|eos|in|im|i|es|ium|ibus)'),
        ('schism', 'Schism', r'schisma(?:tis|ti|te|ta|tum|tibus)?'),
        ('idolatry', 'Idolatry', 'idolol?atri'+A),
        ('philosophy', 'Philosophy', 'philosophi'+A),
    ),
    'Group': (
        ('socinians','Socinians', r'socinian(?:i|is|orum|os)'),
        ('calvinists','Calvinists',r'calvinian(?:i|is|orum|os)'),
        ('lutherans','Lutherans',r'lutheran(?:i|is|orum|os)'),
        ('syncretists','Syncretists',r'syncretist(?:ae|is|arum|as)'),
        ('remonstrants','Remonstrants',r'remonstrant(?:es|ibus|ium)'),
        ('anabaptists','Anabaptists',r'anabaptist(?:ae|is|arum|as)'),
    ),
    'Person': (
        ('abraham-calov', 'Abraham Calov', rf'(?:abraham(?:i)? )?calov(?:{O}|i{O})'),
        ('luther', 'Martin Luther', rf'(?:martin{O} )?luther(?:{O})?'),
        ('ibn-ezra', 'Abraham ibn Ezra', r'aben ezra?'),
        ('abarbinel', 'Abarbinel / Abrabanaël', r'abarbinel|abrabanael'),
        ('augustine', 'Augustine of Hippo', rf'(?:s\. )?augustin(?:{O}|\.)'),
        ('theodore-beza', 'Theodore Beza', rf'(?:theodor(?:{O}|\.) )?bez{A}'),
        ('calvin', 'John Calvin', rf'(?:joh(?:an)?\. )?calvin(?:{O}|\.)'),
        ('calixtus', 'Georg Calixt', rf'(?:georg{O} )?calixt(?:{O}|\.)'),
        ('latermann', 'Johannes Latermann', rf'latermann?(?:{O}|\.)?|laterm\.'),
        ('hornejus', 'Conrad Horneius', rf'(?:conrad\. )?horne[ij]{O}'),
        ('dreier', 'Christian Dreier', rf'(?:christian{O} )?dre[ij]er{O}'),
        ('bellarmine', 'Robert Bellarmine', rf'bellarmin{O}|bellarm\.'),
        ('chemnitz', 'Martin Chemnitz', rf'chemniti{O}|chemnitz(?:i{O})?'),
        ('melanchthon', 'Philip Melanchthon', r'(?:phil\. )?melanchthon(?:is|em|i|e)?'),
        ('gerhard', 'Johann Gerhard', rf'joh(?:an)?\. gerhard{O}'),
        ('flacius', 'Matthias Flacius Illyricus', rf'flaci{O}(?: illyric{O})?'),
        ('arminius', 'Jacobus Arminius', 'armini'+O),
        ('erasmus', 'Erasmus', 'erasm'+O),
        ('athanasius', 'Athanasius', 'athanasi'+O),
        ('cyprian', 'Cyprian', 'cyprian'+O),
        ('tertullian', 'Tertullian', 'tertullian'+O),
        ('chrysostom', 'John Chrysostom', 'chrysostom'+O+r'|chrysost\.'),
        ('origen', 'Origen', r'origen(?:es|is|i|e|em)'),
        ('aquinas', 'Thomas Aquinas', rf'thom{A} (?:de aquino|aquinat\w*)'),
        ('bucer', 'Martin Bucer', 'bucer'+O),
        ('zwingli', 'Huldrych Zwingli', '[zt]wingli'+O),
        ('musculus', 'Wolfgang Musculus', 'wolfg\\. muscul'+O),
        ('athanasius-kircher','Athanasius Kircher', 'athanasi'+O+' kircher'+O),
        ('aristotle', 'Aristotle', r'aristotel(?:es|is|em|i|e)'),
        ('plato', 'Plato', 'plat'+N),
        ('jesus-christ', 'Jesus Christ', rf'(?:[ij]esu[sm]? )?christ(?:us|i|o|um|e)'),
    ),
    'Work': (
        ('augsburg-confession','Augsburg Confession',rf'augustan{A} {CONF}|{CONF} augustan{A}'),
        ('formula-concord', 'Formula of Concord', rf'formul{A} concordiae|concordiae formul{A}'),
        ('apostles-creed', 'Apostles’ Creed', r'symbol(?:um|i|o) (?:apostolic(?:um|i|o)|apostolorum)'),
        ('nicene-creed', 'Nicene Creed', r'symbol(?:um|i|o) nica?en(?:um|i|o)'),
        ('athanasian-creed', 'Athanasian Creed', r'symbol(?:um|i|o) athanasian(?:um|i|o)'),
        ('old-testament', 'Old Testament', r'(?:vetus|veter(?:is|i|e)) testament(?:um|i|o)|testament(?:um|i|o) veter(?:is|i|e)'),
        ('new-testament', 'New Testament', r'nov(?:um|i|o) testament(?:um|i|o)|testament(?:um|i|o) nov(?:um|i|o)'),
        ('vulgate', 'Vulgate', rf'(?:versi{N} |editi{N} )vulgat{A}'),
    ),
    'Event': (
        ('leipzig','Leipzig colloquy',r'colloqui(?:um|i|o) lipsiens(?:e|i|is)'),
        ('marburg-colloquy','Marburg colloquy',r'colloqui(?:um|i|o) marpurgens(?:e|i|is)'),
        ('thorn-colloquy','Colloquy of Thorn',r'(?:colloqui(?:um|i|o) thoruniens(?:e|i|is)|thoruniens(?:e|i|is) colloqui(?:um|i|o))'),
        ('dort','Synod of Dort',rf'synod{O} dordracen{A}|dordracen{A} synod{O}'),
        ('trent','Council of Trent',r'concili(?:um|i|o) tridentin(?:um|i|o)|tridentin(?:um|i|o) concili(?:um|i|o)'),
    ),
    'Place': (
        ('regiomonti','Königsberg',r'regiomont(?:i|um|o)'),
        ('wittenberg','Wittenberg',r'wit{1,2}e(?:n)?berg(?:ae|am|a|\.)'),
        ('leipzig-city','Leipzig','lipsi'+A),
        ('helmstedt','Helmstedt',r'helm(?:stadi|aestadi|stedi)(?:i|o|um)'),
        ('marburg','Marburg','marpurg'+A),
        ('danzig','Gdańsk / Danzig',r'gedan(?:i|o|um)'),
        ('rome','Rome','rom'+A),
        ('jerusalem','Jerusalem',r'[ij]erusalem|hierosolym(?:a|is|am|ae)'),
        ('geneva','Geneva','genev'+A),
        ('germany','Germany','germani'+A),
        ('poland','Poland','poloni'+A),
        ('saxony','Saxony','saxoni'+A),
    ),
}


# Roman chapters, Arabic verses. Keep historical numbering and book abbreviations.
# Chapter ceilings reject obvious misreadings but are not verse validation.
BOOKS = """
Gen|Genesis|50|Gen Genes
Exod|Exodus|40|Ex Exod
Lev|Leviticus|27|Lev Levit
Num|Numbers|36|Num Numer
Deut|Deuteronomy|34|Deut Deuter Deuteron
Josh|Joshua|24|Jos Josu
Judg|Judges|21|Judic
Ruth|Ruth|4|Ruth
1Sam|1 Samuel|31|1Sam
2Sam|2 Samuel|24|2Sam
1Kgs|1 Kings|22|1Reg
2Kgs|2 Kings|25|2Reg
1Chr|1 Chronicles|29|1Chron 1Par 1Paral
2Chr|2 Chronicles|36|2Chron 2Par 2Paral
Ezra|Ezra|10|Esr Esdr
Neh|Nehemiah|13|Neh Nehem
Esth|Esther|10|Esth Esther
Job|Job|42|Job Iob
Ps|Psalms|150|Ps Psal Psalm
Prov|Proverbs|31|Prov Proverb
Eccl|Ecclesiastes|12|Eccl Eccles
Song|Song of Songs|8|Cant Cantic
Isa|Isaiah|66|Es Esa Esai Isai
Jer|Jeremiah|52|Jer Jerem Ier Ierem
Lam|Lamentations|5|Lam Thren
Ezek|Ezekiel|48|Ezech Ezek
Dan|Daniel|12|Dan Danie
Hos|Hosea|14|Hos Os
Joel|Joel|4|Joel Ioel
Amos|Amos|9|Am Amos
Jonah|Jonah|4|Jon Jonæ
Mic|Micah|7|Mich Mic
Nah|Nahum|3|Nah
Hab|Habakkuk|3|Hab Habac
Zeph|Zephaniah|3|Zeph Soph
Hag|Haggai|2|Hag Hagg
Zech|Zechariah|14|Zach Zech
Mal|Malachi|4|Mal Malach
Matt|Matthew|28|Matt Matth Math Matthae
Mark|Mark|16|Marc Mar
Luke|Luke|24|Luc Lucae
John|John|21|Joh Joan Johan Ioh
Acts|Acts|28|Act Actor
Rom|Romans|16|Rom Roman
1Cor|1 Corinthians|16|1Cor 1Corinth
2Cor|2 Corinthians|13|2Cor 2Corinth
Gal|Galatians|6|Gal Galat
Eph|Ephesians|6|Eph Ephes
Phil|Philippians|4|Phil Philipp
Col|Colossians|4|Col Coloss
1Thess|1 Thessalonians|5|1Thess 1Thes
2Thess|2 Thessalonians|3|2Thess 2Thes
1Tim|1 Timothy|6|1Tim 1Timoth
2Tim|2 Timothy|4|2Tim 2Timoth
Titus|Titus|3|Tit
Heb|Hebrews|13|Ebr Hebr Heb
Jas|James|5|Jac Jacobi Iac
1Pet|1 Peter|5|1Pet 1Petr
2Pet|2 Peter|3|2Pet 2Petr
1John|1 John|5|1Joh 1Ioh 1Johan
2John|2 John|1|2Joh 2Ioh
3John|3 John|1|3Joh 3Ioh
Jude|Jude|1|Jud
Rev|Revelation|22|Apoc Apocal
Wis|Wisdom of Solomon|19|Sap Sapient
Sir|Sirach|51|Sir Ecclus
"""

@lru_cache(maxsize=2048)
def _plain(ch):
    text = unicodedata.normalize('NFKD',ch.casefold()).replace('æ','ae').replace('œ','oe')
    return ''.join(c for c in text if not unicodedata.combining(c))


def _projection(text):
    """Back-map folded ranges to both source code points and UTF-16 units."""
    pieces, origin, units = [], [], [0]
    for i,ch in enumerate(text):
        piece = _plain(ch)
        pieces.append(piece)
        origin.extend([i]*len(piece))
        units.append(units[-1]+(1 if ord(ch)<65536 else 2))
    origin.append(len(text))
    return ''.join(pieces), origin, units


def _romans():
    values = {}
    for n in range(1,151):
        left, chars = n,[]
        for number,symbol in ((100,'c'),(90,'xc'),(50,'l'),(40,'xl'),(10,'x'),(9,'ix'),
                              (5,'v'),(4,'iv'),(1,'i')):
            q,left=divmod(left,number)
            chars.append(q*symbol)
        values[''.join(chars)] = n
    return values


ROMAN = _romans()
ALIASES = {}
for row in BOOKS.strip().splitlines():
    symbol, label, maximum, variants = row.split('|')
    for variant in variants.split():
        ALIASES[variant.lower().replace('æ','ae')] = symbol,label,int(maximum)

ABBR = '|'.join((k[0]+r'\.?\s*'+k[1:] if k[0].isdigit() else k)
                for k in sorted(ALIASES,key=len,reverse=True))
# A chapter-only reference may be followed by a numbered book. Do not
# consume the "1" of "1.Joh." as the preceding chapter's verse.
NUMBERED = '|'.join(k[0]+r'\.'+k[1:] for k in sorted(ALIASES) if k[0].isdigit())
CITATION = re.compile(
    rf'(?<!\w)({ABBR})(?:[.:]\s*|\s+)([ivxlc]{{1,10}})[.,:]\s*(?:v\.\s*)?'
    rf'(?!(?:{NUMBERED})\.)'
    r'([1-9]\d{0,2})(?!\w)(?:\s*([-–,])\s*([1-9]\d{0,2})(?!\w))?')
FOLLOWS = re.compile(r'\.?\s*(?:seq\w*|sqq?|et\s+seqq?)\b')
YEAR = re.compile(r'\b(?:anno|ann\.|an\.)\s+([1-9]\d{2,3})(?!\w)')
PAGES = re.compile(r'\b(?:p|pag)\.\s*(\d{1,4}(?:\s*,\s*\d{1,4})*)(?!\w)')
PATTERNS = [(code,kind,label,pattern) for kind,entries in LEXICON.items()
            for code,label,pattern in entries]
LEX = re.compile(r'(?<!\w)(?:'+'|'.join(f'({p})' for *_,p in PATTERNS)+r')(?!\w)')


def _citations(text, bible_ids):
    for m in CITATION.finditer(text):
        abbr,ch,v,join,v2 = m.groups()
        book,title,maximum = ALIASES[re.sub(r'\W','',abbr)]
        chapter = ROMAN.get(ch,0)
        first,second = int(v),int(v2 or v)
        if not 1<=chapter<=maximum or not 1<=first<=176:
            continue
        # A list of non-adjacent verses is not an inclusive range. Resolve only
        # the explicit opening locus in such cases and in open-ended citations.
        pair = (join and first<second<=176 and (join!=',' or second==first+1)
                and not FOLLOWS.match(text,m.end()))
        last = second if pair else first
        end = m.end() if pair else m.end(3)
        label = f'{title} {chapter}:{first}' + (f'–{last}' if pair else '')
        key = (book,chapter,first,last)
        code = bible_ids.get(key,f'bib-{book.lower()}-{chapter}-{first}'+(f'-{last}' if pair else ''))
        meta = dict(scheme='pilot',book=book,chapter=chapter,first=first,last=last)
        yield m.start(),end,code,'Scripture',label,meta


def _headings(raw):
    """Collect Index III labels. Keep unresolved headings distinct from people."""
    lookup = defaultdict(list)
    if not raw:
        return lookup
    ns='{http://www.tei-c.org/ns/1.0}'
    text = ET.fromstring(raw).find(ns+'text')
    seq = 0
    for region in text.iter():
        if region.tag==ns+'pb':
            seq=int(region.get('n'))
        if not 1296<=seq<=1326 or region.tag not in (ns+'ab',ns+'p'):
            continue
        pending = ''
        for entry in region.iter(ns+'level-1-index-entry'):
            label = ' '.join(''.join(entry.itertext()).split())
            # Some export labels span two independently tagged lines. Form one
            # exact heading before locating it in the continuous reading.
            continued = entry.get('continued') == 'true'
            if pending and continued:
                label = pending+label
            pending = ''
            if label.endswith('¬'):
                if continued:
                    pending = label[:-1]
                continue
            if (len(label)<3
                    or (seq==1296 and label not in {'Aben Ezra','Abrabanaël','Jac. Acontius'})):
                continue
            lookup[region.get('facs','').lstrip('#')].append(label)
    return lookup


INFO = {
    'Concept':'Proposed group of Latin or Greek forms. Compare the surrounding argument before assigning a sense.',
    'Group':'A collective label in the source. Compare Calov’s usage before inferring identity, membership or agreement.',
    'Person':'Proposed name match. Verify the person and the attribution in the passage.',
    'Event':'Proposed event based on a printed phrase. Identification and dating require review.',
    'Place':'Proposed place name. Check whether the form identifies a location or an affiliation.',
    'Work':'Proposed title or designation. Verify which version of the work is in view.',
    'Date':'A printed year follows an explicit date marker. Its historical context requires review.',
    'Scripture':'Proposed reference in the numbering as printed. A nonconsecutive list or open range may show only its first explicit locus.',
    'Index heading':'A transcription of a heading in Index III. It may identify an author, a group, a council or a work. No identity is assumed.',
}


def _short(*args):
    return sha256('\0'.join(str(x) for x in args).encode()).hexdigest()[:16]


def enrich(passages,authorities,pages,raw=None, *, run=RUN, patterns=PATTERNS, lex=LEX):
    """Append provisional links, preserving all existing spans and review states."""
    known = {a['id']:a for a in authorities}
    bible_ids = {(d['book'],d['chapter'],d['first'],d['last']):a['id']
                 for a in authorities if (d:=a.get('bible'))}
    forms = defaultdict(dict)
    for a in authorities:
        for _,form,*_ in a.get('terms',[]):
            forms[a['id']][form]=True
    by_page = {}
    for b in passages:
        if b['role'] not in {'fw','prefix','note'} and b['text'].strip():
            by_page.setdefault(b['seq'], b['id'])
    numbers = defaultdict(list)
    for p in pages:
        n = str(p.get('printed') or '').rstrip('.')
        if n.isdigit() and p['seq'] in by_page and p['part'] not in {'front','index','errata'}:
            numbers[int(n)].append(by_page[p['seq']])
    headings = _headings(raw)
    count = Counter(mentions=0,topics=0,indexLinks=0,unresolvedLocators=0,newAuthorities=0,blocksScanned=0)
    kinds = Counter()
    touched = set()
    for b in passages:
        if b['role']=='fw' or b['part']=='furniture':
            continue
        text = b['text']
        counts_before = (len(b.get('mentions',[])),len(b.get('links',[])))
        count['blocksScanned'] += 1
        shadow, origin, units = _projection(text)
        slots = [(m['start'],m['end']) for m in b.get('mentions',[])+b.get('links',[])]
        # Running the same rules twice must never add a second control.
        def available(a,z):
            return a<z and not any(a<right and left<z for left,right in slots)

        def mention(i,j,code,kind,label,bible=None):
            start,end = units[i],units[j]
            if not available(start,end):
                return
            form = text[i:j]
            if code not in known:
                record = dict(id=code,kind=kind,label=label,info=INFO[kind],terms=[],
                              run=run,review='candidate')
                if bible:
                    record['bible']=bible
                known[code]=record
                authorities.append(record)
                count['newAuthorities'] += 1
            record=known[code]
            if record['kind']!=kind:
                raise ValueError('Authority kind mismatch for '+code)
            if form not in forms[code]:
                # The terms list is a concordance of distinct spellings. The
                # complete occurrence list lives in the passage records.
                record.setdefault('terms',[]).append([b['zone'],form])
                forms[code][form]=True
            m = dict(id='m-'+_short(b['id'],start,form,code),entity=code,form=form,
                     kind=kind.lower(),start=start,end=end,review='candidate',run=run)
            if kind=='Concept':
                m['concept']=code
            if bible:
                m.update(bible)
            b.setdefault('mentions',[]).append(m)
            slots.append((start,end))
            kinds[kind] += 1
            count['mentions'] += 1

        if b['part']=='index':
            for m in PAGES.finditer(shadow):
                for number in re.finditer(r'\d+',m[1]):
                    i = origin[m.start() if number.start()==0 else m.start(1)+number.start()]
                    j = origin[m.start(1)+number.end()]
                    start,end = units[i],units[j]
                    locators = numbers[int(number[0])]
                    if not available(start,end):
                        continue
                    if len(locators)!=1:
                        count['unresolvedLocators'] += 1
                        continue
                    b.setdefault('links',[]).append(dict(
                        id='p-'+_short(b['id'],start,text[i:j],locators[0]),kind='index',
                        quote=text[i:j],start=start,end=end,target=locators[0],
                        note='Proposed destination from the printed page number. Check the wording on the target page.',
                        review='candidate',run=run))
                    slots.append((start,end))
                    count['indexLinks'] += 1

        for i,j,*args in _citations(shadow,bible_ids):
            mention(origin[i],origin[j],*args)
        for m in YEAR.finditer(shadow):
            if int(m[1])<=1655:
                mention(origin[m.start()],origin[m.end()],m[1],'Date',m[1])
        for m in lex.finditer(shadow):
            code,kind,label,_ = patterns[m.lastindex-1]
            mention(origin[m.start()],origin[m.end()],code,kind,label)
        start_at=0
        for label in headings.get(b['zone'],()):
            i=text.find(label,start_at)
            if i==-1:
                count['unlocatedHeadings'] += 1
                continue
            start_at=i+len(label)
            mention(i,start_at,'index-iii-'+_short(b['zone'],i,label),'Index heading',label)

        # A heading framing a question with a single named concept may support
        # a topic assignment for that heading. Never project it onto the answer.
        if (b['part']=='body' and 'heading' in b['role'] and
                re.search(r'\b(?:quaestio|quaest\.|utrum|an |num )',shadow)):
            concepts = {m['concept'] for m in b.get('mentions',[]) if m.get('concept')}
            if len(concepts)==1:
                code=next(iter(concepts))
                if not any(t['concept']==code for t in b.get('topics',[])):
                    b.setdefault('topics',[]).append(dict(id='t-'+_short(b['id'],code),
                        concept=code,role='main-treatment',review='candidate',run=run))
                    count['topics'] += 1
        if counts_before!=(len(b.get('mentions',[])),len(b.get('links',[]))):
            touched.add(b['seq'])
    return dict(run=dict(id=run,agent='AI-curated lexicon and deterministic citation rules',
                         method='Candidate matching on a folded projection with exact source offsets'),
                pagesWithNewLinks=len(touched),mentionsByKind=dict(sorted(kinds.items())),**count)

