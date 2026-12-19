"""Generate a script-free English reading copy alongside the complete alignment."""
from html import escape
from pathlib import Path

from intake import require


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
    label=escape(work['volumeLabel'])
    gap=('AI transcribed leaves 678–720 directly from the scans. Check the transcription, English and links against the images. The errata are reported separately and have not been applied.' if second else
         'The 15 positions without transcribed text have no English passage here.')
    out=['<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">',
         '<meta name="viewport" content="width=device-width,initial-scale=1">',
         '<title>Calov · '+label+' · English draft</title><style>'+STYLE+'</style>',
         '<header id="top"><div><p class="imprint">Wisconsin Lutheran Seminary Library &nbsp; · &nbsp; Private review</p>',
         '<h1>A System of Theological Commonplaces</h1>',
         '<p>Abraham Calov &nbsp; · &nbsp; '+label+' &nbsp; · &nbsp; '+str(work['year'])+'</p>',
         '<p>English draft &nbsp; · &nbsp; '+escape(work['english']['version'])+'</p></div></header>',
         '<div class="book"><nav aria-label="Contents"><div class="rubric">Contents</div>']
    for n,label in (SECOND if second else CONTENTS).items():
        if n==(674 if second else 1270):
            out.append('<div class="rubric">Indexes</div>')
        out.append('<a href="#'+pages[n-1]['id']+'">'+escape(label)+'</a>')
    out.extend(['<a href="#top">Back to title ↑</a></nav><main>',
                '<div class="meta"><p>AI translated the Latin text. '
                'This draft awaits human review. Check the Latin before quoting.</p>'
                '<p>Use your browser’s Find command to search the volume. Page labels are from the transcription. '
                'Leaf numbers follow export order. Select a label to link to a leaf. '
                'Expand marginal notes and translator’s notes as needed. '
                'The parallel edition also contains running heads, catchwords and other page furniture. '
                +escape(gap)+'</p></div>'])
    visible=0
    for p in pages:
        ids=[k for k in p['blocks'] if blocks[k]['role']!='fw']
        if not ids:
            continue
        title=('Page '+str(p['printed'])+' · ' if p['printed'] else '')+'Leaf '+str(p['seq'])
        out.append('<article id="'+p['id']+'"><div class="leaf"><a href="#'+p['id']+'">'+escape(title)+'</a></div>')
        if p.get('aiTranscription'):
            out.append('<p class="meta">AI transcription from the scan · Human verification required</p>')
        for k in ids:
            role=blocks[k]['role']
            t=english[k]
            txt=escape(t['text'])
            if role=='note':
                node='<details id="'+k+'"><summary>Marginal note</summary><p>'+txt+'</p></details>'
            else:
                tag='h2' if role in ('chapter','chapter-heading') else 'h3' if role in ('part-heading','section','section-heading') else 'p'
                node='<'+tag+' id="'+k+'">'+txt+'</'+tag+'>'
            out.append(node)
            visible+=1
            if t.get('note'):
                out.append('<details class="translator"><summary>Translator’s note · '+escape(k)+'</summary><p>'+
                           escape(t['note'])+'</p></details>')
        out.append('</article>')
    require(visible==sum(v['role']!='fw' for v in blocks.values()),'Incomplete reading copy')
    out.append('<footer><a href="#top">Return to the title</a><p>WLS Library · '+escape(work['snapshot'])+
               ' · Private review<br>Edition fingerprint '+work['revision']+'</p></footer></main></div></html>')
    target.write_text('\n'.join(out),encoding='utf8')
