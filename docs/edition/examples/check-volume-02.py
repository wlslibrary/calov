"""Verify the December 2026 Calov II deposit. Python 3.11+ and Pillow.

Exit 0 means agreement with the inventoried snapshot, including its known
PAGE checksum exceptions. Any new discrepancy exits nonzero. No writes.
"""
import argparse
from collections import Counter
from hashlib import md5, sha256
from io import BytesIO
from pathlib import Path
from runpy import run_path
from urllib.parse import unquote
import xml.etree.ElementTree as ET

from PIL import Image

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[2] / 'sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004'
PACKAGE = BASE / 'Systema-Locorum-Theologicorum-Vol-2-De-C_3978183'
INVENTORY = HERE.parent / 'volume-02.sha256'
T = "{http://www.tei-c.org/ns/1.0}"
XML_ID = "{http://www.w3.org/XML/1998/namespace}id"
HREF = "{http://www.w3.org/1999/xlink}href"
readings = run_path(str(HERE / 'check-package.py'))['readings']


def require(ok, where):
    if not ok:
        raise ValueError(f"Check failed at {where}")


def box(element):
    xy = [tuple(map(int, point.split(','))) for point in element.attrib['points'].split()]
    x, y = zip(*xy, strict=True)
    return min(x), min(y), max(x), max(y)


def inspect(package):
    digests = {}
    totals = Counter()
    package = package.resolve()

    def read(path):
        rel = path.resolve().relative_to(package).as_posix()
        require(rel not in digests, f'duplicate reference {rel}')
        data = path.read_bytes()
        digests[rel] = sha256(data).hexdigest()
        totals[path.suffix + ' bytes'] += len(data)
        return data

    tei_path, = package.glob('*.xml')
    mets_path, = package.glob('*/mets.xml')
    folder = mets_path.parent
    tei = ET.fromstring(read(tei_path))
    mets = ET.fromstring(read(mets_path))
    info = ET.fromstring(read(folder / 'metadata.xml'))
    require(info.findtext('docId') == mets.get('OBJID') ==
            tei.findtext('.//' + T + 'idno[@type="Transkribus"]') == '3978183', 'document ID')
    pages = mets.findall('.//{*}div[@TYPE="SINGLE_PAGE"]')
    records = mets.findall('.//{*}file')
    files = {f.attrib['ID']: f for f in records}
    require(len(pages) == int(info.findtext('nrOfPages')) == 726 and
            len(files) == len(records) == 1452, 'METS counts')
    ids = [x.attrib[XML_ID] for x in tei.iter() if XML_ID in x.attrib]
    refs = [x.get('facs') for x in tei.iter() if 'facs' in x.attrib]
    require(len(ids) == len(set(ids)) and len(set(refs)) == len(refs) == 29788 and
            set(refs) == {'#'+z.attrib[XML_ID] for z in tei.find(T + 'facsimile').iter()
                          if XML_ID in z.attrib}, 'internal facsimile references')

    breaks, lines = [], []
    for item in readings(tei.find(T + 'text')):
        if isinstance(item, str):
            if lines and lines[-1]:
                lines[-1][-1][1].append(item)
            else:
                require(not item.strip(), f'text before first line {len(lines)}')
        elif item.tag == T + 'pb':
            breaks.append(item)
            lines.append([])
        else:
            lines[-1].append((item.attrib['facs'], []))
    require([n for n, group in enumerate(lines, 1) if not group] ==
            [1, 2, 3, 4, 5, 7, *range(678, 727)], 'untranscribed leaves')

    surfaces = tei.findall('.//' + T + 'surface')
    for n, (page, surface, pb, group) in enumerate(zip(pages, surfaces, breaks, lines, strict=True), 1):
        fid = f'facs_{n}'
        keys = [f'IMG_{n}', f'PAGEXML_{n}']
        require(page.get('ORDER') == pb.get('n') == str(n) and
                surface.get(XML_ID) == fid and pb.get('facs') == '#' + fid and
                [r.get('FILEID') for r in page.findall('.//{*}area')] == keys, f'sequence {n}')
        width, height = int(surface.attrib['lrx']), int(surface.attrib['lry'])
        graphic = surface.find(T+'graphic')
        image = unquote(graphic.attrib['url'])
        require(graphic.get('width') == f'{width}px' and graphic.get('height') == f'{height}px'
                and Path(image).name == image and image.endswith('.jpg'), f'graphic {n}')
        for key, expected in zip(keys, (image, 'page/' + image[:-4] + '.xml'), strict=True):
            record = files[key]
            require(record.get('SEQ') == str(n) and
                    unquote(record.find('{*}FLocat').attrib[HREF]) == expected, key)
            data = read(folder / expected)
            require(record.get('CHECKSUMTYPE') == 'MD5' and len(record.attrib['CHECKSUM']) == 32, key)
            matched = md5(data, usedforsecurity=False).hexdigest() == record.attrib['CHECKSUM'].lower()
            if key == keys[0]:
                require(matched, f'METS JPEG checksum {n}')
                with Image.open(BytesIO(data)) as jpg:
                    require(jpg.format == 'JPEG' and jpg.size == (width, height), f'JPEG dimensions {n}')
                    jpg.load()
                totals['JPEGs'] += 1
            else:
                if not matched:
                    totals['PAGE checksum exceptions'] += 1
                xml = ET.fromstring(data)
        meta = xml.find('.//{*}TranskribusMetadata')
        source = xml.find('{*}Page')
        require(meta.get('pageNr') == str(n) and meta.get('docId') == '3978183' and
                meta.get('status') == ('GT' if n < 678 else 'NEW') and
                source.get('imageFilename') == image and source.get('imageWidth') == str(width) and
                source.get('imageHeight') == str(height), f'PAGE metadata {n}')
        regions = source.findall('{*}TextRegion')
        require([(r.get('index'), r.get('regionRef')) for r in source.findall('.//{*}RegionRefIndexed')]
                == [(str(i), r.get('id')) for i, r in enumerate(regions)], f'region order {n}')
        expected = []
        for region in regions:
            for i, line in enumerate(region.findall('{*}TextLine')):
                require(f'readingOrder {{index:{i};}}' in line.get('custom', ''), f'line order {n}')
                u, = line.findall('{*}TextEquiv/{*}Unicode')
                expected.append((f'#{fid}_' + line.attrib['id'], u.text.split()))
        require(expected == [(ref, ''.join(parts).split()) for ref, parts in group], f'lines {n}')
        totals['lines'] += len(group)
        totals['regions'] += len(regions)
        nodes = [x for x in source.iter() if x.tag.split('}')[-1] in ('TextLine', 'TextRegion')]
        for z, p in zip(surface.iter(T + 'zone'), nodes, strict=True):
            key = fid + '_' + p.attrib['id']
            x, y, right, bottom = box(z)
            require(z.get(XML_ID) == key and box(p.find('{*}Coords')) == (x, y, right, bottom)
                    and 0 <= x <= right <= width and 0 <= y <= bottom <= height, key)

    local = {p.relative_to(package).as_posix() for p in package.rglob('*')
             if p.is_file() and p.name != '.DS_Store'}
    require(local == set(digests) and len(local) == 1455, 'package inventory')
    require(totals['PAGE checksum exceptions'] == 726, 'changed PAGE checksum exception count')
    return totals, ''.join(f'{digests[p]}  {p}\n' for p in sorted(digests))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('package', nargs='?', type=Path, default=PACKAGE)
    cli.add_argument('--print-inventory', action='store_true', help='Write SHA-256 inventory to stdout')
    args = cli.parse_args()
    totals, inventory = inspect(args.package)
    if args.print_inventory:
        print(inventory, end='')
    else:
        require(inventory == INVENTORY.read_text(encoding='utf-8'), 'SHA-256 inventory')
        print('Matched 1,455 deposited files.', dict(totals))
        print('Known PAGE checksum discrepancies remain open. See volume-02.md.')
