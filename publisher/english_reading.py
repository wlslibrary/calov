"""Generate a script-free English reading copy alongside the complete alignment."""
from html import escape
import re
from pathlib import Path

from intake import require


THIRD = {
    6:'Title',8:'Dedication',38:'Preface',40:'I. The most holy Trinity',
    46:'Plurality of persons',100:'The Trinity',192:'II. God the Father',
    230:'Personal character of the Father',274:'III. The Son of God',391:'Deity of the Son',
    574:'Eternal generation',734:'IV. The Holy Spirit',797:'Deity of the Holy Spirit',
    842:'Procession and sending',921:'V. Creation',966:'The works of the six days',
    1166:'VI. Providence',1228:'Preservation and governance',1255:'VII. Enjoyment of God',
    1276:'Chapters, subjects and questions'
}


def linked_entry(txt,links):
    result=[]
    end=0
    for link in links:
        number=str(link['page'])
        match=re.search(r'(?<!\d)'+number+r'(?!\d)',txt[end:])
        require(match,'Check the translated page reference '+link['id'])
        start=end+match.start()
        result.extend((txt[end:start],'<a href="#'+link['target']+'" title="'+escape(link['note'])+'">'+number+'</a>'))
        end=start+len(number)
    return ''.join(result)+txt[end:]


def review_entry(text, block, destinations):
    """Render ranges in the original draft before HTML escaping changes lengths."""
    refs = {link['id']: link for link in block.get('links', [])}
    raw = text.encode('utf-16-le')
    result = []
    end = 0
    for anchor in block['englishLinks']:
        ref = refs[anchor['id']]
        start, stop = 2 * anchor['start'], 2 * anchor['end']
        require(end <= start < stop <= len(raw), 'Check English range ' + ref['id'])
        require(ref['target'] in destinations, 'Missing English destination ' + ref['id'])
        cue = escape(raw[start:stop].decode('utf-16-le'))
        result.append(escape(raw[end:start].decode('utf-16-le')))
        result.append('<a href="#' + escape(ref['target']) + '" title="' +
                      escape(ref['note']) + '">' + cue + '</a>')
        end = stop
    return ''.join(result) + escape(raw[end:].decode('utf-16-le'))


def review_targets(blocks, work):
    """Leave targeted margins open and include any explicitly linked furniture."""
    targets = {term['id'] for term in work['readingTerms']}
    for block in blocks.values():
        if block.get('englishLinks'):
            links = {r['id']: r for r in block['links']}
            targets.update(links[a['id']]['target'] for a in block['englishLinks'])
    ids = [key for page in work['pages'] for key in page['blocks']]
    require(len(ids) == len(set(ids)) and set(ids) == set(blocks), 'Check English page coverage')
    require(targets <= set(ids), 'Check English destinations')
    return targets


def editorial_notes(keys, blocks, visible):
    """Keep review evidence apart from the translated text, including hidden cues."""
    notes = []
    for key in keys:
        block = blocks[key]
        pairs = [('Word division', block.get('divisionReview')),
                 ('Printed reference', block.get('locatorReview'))]
        for c in block.get('scriptureChecks', []):
            pairs.append((c['form'], ' '.join(filter(None, [c['reason'], c.get('proposal')]))))
        for label, value in pairs:
            if not value:
                continue
            head = ('<a href="#' + escape(key) + '">' + escape(label) + '</a>'
                    if key in visible else escape(label))
            notes.append('<li><strong>' + head + '</strong> · ' + escape(value) + '</li>')
    if not notes:
        return ''
    count = str(len(notes)) + (' note' if len(notes) == 1 else ' notes')
    return ('<details><summary>Editorial review · ' + count + '</summary><ul>' +
            ''.join(notes) + '</ul><p>Check these proposals against the scan.</p></details>')


CONTENTS = {
    7: 'Preliminaries', 50: 'I. The nature of theology', 140: 'II. Religion',
    317: 'III. Divine revelation', 497: 'IV. Holy Scripture', 816: 'V. Articles of faith',
    930: 'The new syncretistic theology', 1270: 'I. Chapters and questions',
    1293: 'II. Scripture', 1296: 'III. Authors', 1327: 'IV. Subjects and words',
    1340: 'Errata',
}
SECOND = {
    6:'Title page', 8:'Dedication', 18:'Preface to the reader', 22:'The division of theology',
    46:'I. Natural knowledge of God', 128:'II. The existence and names of God',
    197:'III. The description of God', 242:'IV. The divine attributes in general',
    296:'V. Unity and simplicity', 329:'VI. Truth and immutability',
    350:'VII. Goodness and holiness', 398:'VIII. Immensity and eternity',
    452:'IX. Immortality, life, intellect, will and freedom',
    505:'X. Omnipotence and omniscience', 575:'XI. Grace, justice and veracity',
    631:'XII. Omnipresence', 670:'Conclusion on the attributes of God',
    674:'I. Chapters, subjects and questions', 684:'II. Scripture',
    688:'III. Authors', 706:'IV. Words and things', 720:'Errata',
}
STYLE = """
*{box-sizing:border-box}html{scroll-padding-top:1.25rem;background:#fdfbf6;color:#1d2c3d}
body{margin:0;font:1.2rem/1.61 Georgia,serif;overflow-wrap:anywhere}
header{background:#002140;color:#fdfbf6;border-bottom:4px solid #f5aa28}
header>div,.book{margin:auto;max-width:68rem;padding:2rem 3%}
header p,nav,.leaf,summary,.meta,footer{font:normal .91rem/1.45 system-ui,sans-serif}
header .imprint,.rubric{font-weight:650;font-size:.78rem;text-transform:uppercase;letter-spacing:.12em}
header .imprint{color:#ffc657}h1{font-size:clamp(2rem,5vw,3.2rem);font-weight:normal;line-height:1.08;margin:1.35rem 0 .8rem;max-width:19em}
header p{margin:.45rem 0;max-width:53rem}.book{display:grid;grid-template-columns:13rem minmax(0,37rem);gap:clamp(2rem,6vw,5rem)}
a{color:#005d65;text-underline-offset:.2em}a:hover,a:focus{color:#9a4000;text-decoration:underline}
nav{align-self:start;position:sticky;top:1rem;max-height:94vh;overflow:auto;padding:.4rem 0}
nav a{display:block;padding:.28rem 0;text-decoration:none}
.rubric{margin:.9rem 0 .25rem;color:#82511d}
.meta{border-bottom:1px solid #d6d2ca;padding:0 0 1rem;margin:0 0 2rem;color:#465567}
.leaf{margin:2.5rem 0 .75rem;display:flex;align-items:center;gap:.85rem;break-after:avoid}
.leaf:after{content:'';background:#dbd4c6;flex:1;height:1px}.leaf a{color:#625842;text-decoration:none}
p{margin:.65em 0}article p,article h2,article h3{white-space:pre-line}
article h2,article h3{font-size:1.36rem;line-height:1.36;color:#002140;margin:1.5em 0 .65em;break-after:avoid}
article h2{font-size:1.7rem;font-weight:normal}
details{margin:.5rem 0 1rem;padding:0 0 0 .9rem;border-left:2px solid #d69c46;color:#415367;font-size:1.05rem}
summary{cursor:pointer;color:#005961}.translator{border-color:#629593}
:target{background:#fff1c8}footer{margin:4em 0 1.5em;padding-top:1em;border-top:1px solid #d6d2ca}
@media(max-width:800px){.book{display:block;padding:1.25rem 6%}nav{position:static;max-height:none;margin-bottom:1.8rem}header>div{padding:1.8rem 6%}body{font-size:1.12rem}}
@media print{nav{display:none}.book{display:block;padding:0}body{font-size:11pt}html,header,header .imprint{background:white;color:#111}header{border-color:#777}.leaf{margin-top:.6rem}a{color:#222;text-decoration:none}}
"""


def write_copy(target: Path, work, blocks, english):
    pages=work['pages']
    second=work['volume']==2
    third=work['volume']==3
    review3=bool(work.get('review3'))
    targets=review_targets(blocks,work) if review3 else set()
    edition=' · Review 3' if review3 else ''
    imprint='Private &nbsp; · &nbsp; Review 3' if review3 else 'Private review'
    terms=bool(work.get('readingTerms')) if review3 else third
    label=escape(work['volumeLabel'])
    gap=('AI supplied the index on leaves 1276–1289 and a catchword on leaf 978. Check these against the scans. Printed index numbers remain visible even where a link leads to a different page.' if third else
         'AI transcribed leaves 678–720 directly from the scans. Check the transcription, English and links against the images. The errata are reported separately and have not been applied.' if second else
         'The 15 positions without transcribed text have no English passage here.')
    out=['<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">',
         '<meta name="viewport" content="width=device-width,initial-scale=1">',
         '<title>Calov · '+label+' · English draft'+edition+'</title><style>'+STYLE+'</style>',
         '<header id="top"><div><p class="imprint">Wisconsin Lutheran Seminary Library &nbsp; · &nbsp; '+imprint+'</p>',
         '<h1>A System of Theological Commonplaces</h1>',
         '<p>Abraham Calov &nbsp; · &nbsp; '+label+' &nbsp; · &nbsp; '+escape(str(work['year']))+'</p>',
         '<p>English draft &nbsp; · &nbsp; '+escape(work['english']['version'])+'</p></div></header>',
         '<div class="book"><nav aria-label="Contents"><div class="rubric">Contents</div>']
    for n,label in (THIRD if third else SECOND if second else CONTENTS).items():
        if n==(1276 if third else 674 if second else 1270):
            out.append('<div class="rubric">Indexes</div>')
        out.append('<a href="#'+escape(pages[n-1]['id'])+'">'+escape(label)+'</a>')
    if terms:
        out.append('<a href="#terms">Reading terms</a>')
    out.extend(['<a href="#top">Back to title ↑</a></nav><main>',
                '<div class="meta"><p>AI translated the Latin text. '
                'This draft awaits human review. Check the Latin before quoting.</p>'
                '<p>Use your browser’s Find command to search the volume. Page labels are from the transcription. '
                'Leaf numbers follow export order. Select a label to link to a leaf. '
                'Expand marginal notes and translator’s notes as needed. '
                'The parallel edition also contains running heads, catchwords and other page furniture. '
                +escape(gap)+'</p></div>'])
    if review3:
        out.append('<p class="meta">Linked numbers lead to proposed passages. '
                   'The printed number may differ from the destination. Use Back to return to the index. '
                   'Verify the readings and references against the scans before relying on them.</p>')
    if terms:
        out.append('<details id="terms"><summary>Reading terms · Latin and English</summary><dl>')
        for term in work['readingTerms']:
            out.append('<dt><a href="#'+escape(term['id'])+'"><i lang="la">'+escape(term['term'])+'</i></a> · '+
                       escape(term['english'])+'</dt><dd>'+escape(term['note'])+'</dd>')
        out.append('</dl></details>')
    visible=0
    for p in pages:
        ids=[k for k in p['blocks'] if blocks[k]['role']!='fw' or k in targets]
        if not ids:
            continue
        title=('Page '+str(p['printed'])+' · ' if p['printed'] else '')+'Leaf '+str(p['seq'])
        out.append('<article id="'+escape(p['id'])+'"><div class="leaf"><a href="#'+escape(p['id'])+'">'+escape(title)+'</a></div>')
        if p.get('aiTranscription'):
            out.append('<p class="meta">AI transcription from the scan · Human verification required</p>')
        if review3:
            notes=editorial_notes(p['blocks'],blocks,ids)
            if notes:
                out.append(notes)
        for k in ids:
            role=blocks[k]['role']
            t=english[k]
            txt=escape(t['text'])
            if review3 and blocks[k].get('englishLinks'):
                txt=review_entry(t['text'],blocks[k],targets)
            elif not review3 and third and p.get('aiTranscription'):
                txt=linked_entry(txt,blocks[k].get('links',[]))
            if role=='note':
                expanded=' open' if k in targets else ''
                node='<details id="'+escape(k)+'"'+expanded+'><summary>Marginal note</summary><p>'+txt+'</p></details>'
            else:
                tag='h2' if role in ('chapter','chapter-heading') else 'h3' if role in ('part-heading','section','section-heading') else 'p'
                node='<'+tag+' id="'+escape(k)+'">'+txt+'</'+tag+'>'
            out.append(node)
            visible+=1
            if t.get('note'):
                out.append('<details class="translator"><summary>Translator’s note · '+escape(k)+'</summary><p>'+
                           escape(t['note'])+'</p></details>')
        out.append('</article>')
    require(visible==sum(v['role']!='fw' or k in targets for k,v in blocks.items()),'Incomplete reading copy')
    out.append('<footer><a href="#top">Return to the title</a><p>WLS Library · '+escape(work['snapshot'])+
               ' · Private review<br>Edition fingerprint '+escape(work['revision'])+'</p></footer></main></div></html>')
    if review3:
        markup='\n'.join(out)
        ids=re.findall(r' id="([^"]+)"',markup)
        require(len(ids)==len(set(ids)) and set(re.findall(r' href="#([^"]+)"',markup)) <= set(ids),
                'Duplicate or broken HTML anchors in English copy')
    target.write_text('\n'.join(out),encoding='utf8')
