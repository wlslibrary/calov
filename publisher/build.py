"""Build the headless Calov pilot. The optional local edition stays off the web."""
import argparse
import base64
import hashlib
from html import escape
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET
from urllib.parse import quote
from intake import audit
from enrich import attach
import english

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / 'editions/calov-systema'
VOLUME = PROJECT / 'v01'
NS = '{http://www.tei-c.org/ns/1.0}'
XML = '{http://www.w3.org/XML/1998/namespace}'
ID = XML + 'id'


def read(path):
    return path.read_text(encoding='utf-8')


def dumps(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')


def tag(el):
    return el.tag.removeprefix(NS)


def text_record(el, page, boxes, config):
    """Project a reading and its source runs. Keep all offsets on that reading."""
    parts = []
    spans = []
    lines = []
    pending = False
    offset = 0

    def append(text, attrs):
        nonlocal pending, offset
        if not text:
            return
        s = re.sub(r'\s+', ' ', text)
        if s.strip():
            if offset and (pending or s.startswith(' ')):
                parts.append(' ')
                offset += 1
            start = offset
            parts.append(s.strip())
            offset += len(s.strip())
            if attrs:
                spans.append([start, offset, *attrs])
        pending = s.endswith(' ')

    def walk(e, flags):
        nonlocal pending
        name = tag(e)
        if name == 'choice':
            walk(e.find(NS+'abbr'), flags)
            return
        if name == 'lb':
            if e.get('break') == 'no':
                pending = False
            elif offset:
                pending = True
            target = e.attrib['facs'][1:]
            lines.append([offset, target, boxes[target], e.get('break') == 'no'])
            return
        if name == 'hi':
            flags += ('italic',)
        lang = e.get(XML+'lang')
        if lang:
            flags += ('lang:'+lang,)
        append(e.text, flags)
        for child in e:
            walk(child, flags)
            append(child.tail, flags)

    # Tuple concatenation keeps a child's italic/language flags out of its siblings.
    walk(el, ())
    text = ''.join(parts)
    if not text or not lines:
        raise ValueError('Empty or unanchored block '+el.attrib[ID])
    # This projection uses BMP text only. Guard JS string offsets on later ingests.
    if any(ord(c) > 65535 for c in text):
        raise ValueError('Supply a UTF-16 offset map for supplementary-plane characters')
    reg = el.attrib['facs'][1:]
    typ = el.get('type', tag(el))
    display = config['display']
    role = 'note' if tag(el) == 'note' else 'fw' if tag(el) == 'fw' else typ
    if reg == display['primaryHeading']:
        role = 'chapter'
    elif reg == display['subheading']:
        role = 'section'
    elif el.attrib[ID] == config['openingPassage']:
        role = 'definition'
    elif reg in display['preface']:
        role = 'prefix'
    record = dict(id=el.attrib[ID], volume=config['volume'], seq=page['seq'],
                  text=text, zone=reg, lines=lines, styles=spans,
                  role=role, target=el.get('target','').lstrip('#'),
                  part='margin' if role=='note' else 'furniture' if role=='fw' else page['part'],
                  mentions=[], topics=[])
    return record


def project(cfg, xml):
    doc = ET.fromstring(xml)
    elements = [e for e in doc.iter() if e.get(ID)]
    by_id = {e.attrib[ID]:e for e in elements}
    if len(elements) != len(by_id):
        raise ValueError('Duplicate XML ID')
    boxes = {}
    for z in doc.iter(NS+'zone'):
        xy = [list(map(int,s.split(','))) for s in z.attrib['points'].split()]
        xs, ys = zip(*xy)
        boxes[z.attrib[ID]] = [min(xs),min(ys),max(xs),max(ys)]
    pages = iter(cfg['pages'])
    records = []
    page = None
    for el in doc.find(NS+'text').iter():
        if tag(el) == 'pb':
            page = next(pages)
            n = page['seq']
            surf = by_id[el.attrib['facs'][1:]]
            if el.get('n') != page['printed'] or not el.get(ID).endswith(f'{n:04}'):
                raise ValueError('Page map disagreement at sequence '+str(n))
            page.update(id=el.attrib[ID], surface=surf.attrib[ID],
                        width=int(surf.attrib['lrx']),height=int(surf.attrib['lry']))
            page['href'] = cfg['source']+'?tify='+quote(dumps({'pages':[page['scan']]}))
        elif el.get('facs') and tag(el) != 'lb':
            records.append(text_record(el,page,boxes,cfg))
    if next(pages,None):
        raise ValueError('Incomplete source')
    zones = {b['zone']:b for b in records}
    if len(zones) != len(records):
        raise ValueError('Ambiguous region')
    # For the page-ending split, show and index the complete word at its start.
    # The separate field retains the second page's original line and image target.
    first, second = [zones[z] for z in cfg['display']['join']]
    if not second['lines'][0][3]:
        raise ValueError('Expected a verified non-breaking continuation')
    suffix, separator, rest = second['text'].partition(' ')
    left, right = cfg['display']['joinParts']
    if not separator or not rest or not first['text'].endswith(left) or suffix != right:
        raise ValueError('Recheck the Latin cross-page join before publishing')
    first['originalText'] = first['text']
    second['originalText'] = second['text']
    second['preceding'] = first['seq']
    first['continuation'] = [second['seq'], suffix, second['lines'][0][2]]
    second['startOfWord'] = suffix
    first['text'] += suffix
    second['text'] = rest
    shift = len(suffix)+1
    second['styles'] = [[max(a-shift,0), b-shift, *flags]
                        for a,b,*flags in second['styles'] if b>shift]
    for line in second['lines']:
        line[0] = max(0,line[0]-shift)
    for b in records:
        if b['target'] and b['target'] not in by_id:
            raise ValueError('Missing note anchor')
    return dict(work=cfg,passages=records)


def fallback(data):
    chunks = []
    work = data['work']
    for p in data['work']['pages']:
        chunks.append(f'<h2 id="{p["id"]}">{escape(p["label"])} · {p["seq"]:04}</h2>')
        chunks.append(f'<a href="{escape(p["href"])}">{escape(work["provider"])} scan {p["scan"]}</a>')
        if p.get("description"):
            chunks.append(f'<p>{escape(p["description"])}</p>')
        for b in data['passages']:
            if b['seq'] == p['seq'] and b['role'] != 'fw':
                label = 'Margin · ' if b['role']=='note' else ''
                chunks.append(f'<p lang="{escape(work["language"])}" id="{b["id"]}">{label}{escape(b["text"])}</p>')
        translations = [t for t in work['translations'] if t['seq']==p['seq']]
        if translations:
            en = work['english']
            chunks.append(f'<details><summary>English translation · {escape(en["version"])} · {escape(en["agent"])}</summary>')
            for t in translations:
                chunks.append(f'<p id="{t["id"]}">{escape(t["text"])}</p><small>{escape(t["status"])}</small>')
                if t['note']:
                    chunks.append('<aside>Translator’s note · '+escape(t['note'])+'</aside>')
            chunks.append('</details>')
    return ''.join(chunks)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def render(data, xml, translation, images, output):
    script = '\n'.join(read(ROOT/'reader'/f) for f in ('search.js','render.js','app.js'))
    template = read(ROOT/'reader/index.html')
    values = dict(style=read(ROOT/'reader/style.css'), script=script, data=dumps(data),
                  title=escape(data['work']['title']), fallback=fallback(data),
                  translation=base64.b64encode(translation).decode('ascii'),
                  source=base64.b64encode(xml).decode('ascii'), images=dumps(images))
    for key in ('author','year','imprint','provider','volumeLabel','language','languageName'):
        values[key.lower()] = escape(str(data['work'][key]))
    values['count'] = str(len(data['work']['pages']))
    html = re.sub(r'<!--([a-z]+)-->',lambda m:values[m[1]],template)
    output.write_bytes(html.encode('utf-8'))


def build(out, offline=False, audit_files=False, reviewed_only=False):
    out.mkdir(exist_ok=True,parents=True)
    cfg = json.loads(read(PROJECT/'work.json'))
    annotations = json.loads(read(VOLUME/'annotations.json'))
    xml = (VOLUME/'source.xml').read_bytes()
    result = project(cfg, xml)
    decisions = json.loads(read(VOLUME/'decisions.json'))
    translation = (VOLUME/'translation.en.xml').read_bytes()
    reviews = json.loads(read(VOLUME/'translation-decisions.json'))
    english.attach(result,xml,translation,reviews,reviewed_only)
    attach(result,xml,annotations,decisions,reviewed_only)
    # Never embed rejected, deferred or unreviewed units in a filtered build.
    if reviewed_only or len(cfg['translations']) != len(result['passages']):
        translation = b''
    seqs = [p['seq'] for p in cfg['pages']]
    images = {}
    if audit_files or offline:
        report = audit(ROOT,seqs)
        if report != json.loads(read(VOLUME/'intake.json')):
            raise ValueError('Source files or audit results changed. Compare the intake report before rebuilding.')
        print('Source comparison:',*report['warnings'],sep='\n')
        if offline:
            folder = ROOT/cfg['directory']
            expected = {p['sequence']:p['jpeg']['sha256'] for p in report['pages']}
            expected[cfg['sourceNotice']['sequence']] = cfg['sourceNotice']['sha256']
            for n, sha in expected.items():
                (path,) = folder.glob(f'{n:04}_*.jpg')
                raw = path.read_bytes()
                if digest(raw) != sha:
                    raise ValueError('Source image changed at sequence '+str(n))
                images[n] = 'data:image/jpeg;base64,'+base64.b64encode(raw).decode('ascii')
    # Keep the site and the private review copy in separate directories.
    (out/'passages.json').write_bytes(dumps(result).encode())
    (out/'source.xml').write_bytes(xml)
    render(result,xml,translation,{},out/'index.html')
    files = ['source.xml','passages.json','index.html']
    en = out/'translation.en.xml'
    if translation:
        en.write_bytes(translation)
        files.append(en.name)
    else:
        en.unlink(missing_ok=True)
    manifest = {k:cfg[k] for k in ('snapshot','sourceCommit','edition','reader')}
    manifest['english'] = dict(version=cfg.get('english',{}).get('version'),blocks=len(cfg['translations']),
                               accepted=cfg.get('english',{}).get('accepted',0))
    manifest['reviewedOnly'] = reviewed_only
    manifest['annotationRun'] = result['annotationRun']['id']
    manifest['sha256'] = {f:digest((out/f).read_bytes()) for f in files}
    manifest['inputs'] = {str(f.relative_to(ROOT)):digest(f.read_bytes())
                          for f in (PROJECT/'work.json',VOLUME/'translation.en.xml',
                                    VOLUME/'translation-decisions.json',english.GLOSSARY,english.TASK,
                                    ROOT/'publisher/english.py',VOLUME/'annotations.json',VOLUME/'intake.json',
                                    ROOT/'publisher/intake.py',VOLUME/'decisions.json',
                                    ROOT/'publisher/annotation-task.md',ROOT/'publisher/enrich.py',
                                    ROOT/'publisher/build.py',ROOT/'reader/index.html',
                                    ROOT/'reader/style.css',ROOT/'reader/search.js',
                                    ROOT/'reader/render.js',ROOT/'reader/app.js')}
    (out/'manifest.json').write_bytes((json.dumps(manifest,indent=2)+'\n').encode())
    if offline:
        private = ROOT/'build-private'
        private.mkdir(exist_ok=True)
        path = private/'Calov-Volume-1.html'
        render(result,xml,translation,images,path)
        print(f'Local image review only: {path}')
    print(f'Text reader: {out/"index.html"}')
    return result


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline',action='store_true',help='Also build private local image comparison HTML.')
    parser.add_argument('--audit',action='store_true',help='Check the original package alongside the pilot master.')
    parser.add_argument('--reviewed-only',action='store_true',help='Omit AI proposals and translations without human acceptance.')
    args=parser.parse_args()
    build(ROOT/'dist',args.offline,args.audit,args.reviewed_only)
