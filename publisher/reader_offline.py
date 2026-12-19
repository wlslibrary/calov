"""Package local reading copies after reader_release.py. Run python publisher/reader_offline.py."""
import argparse
import base64
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

from build import ROOT, PROJECT, digest
from intake import require
from r3_inventory import DOC, image_dir
import volume


def verified_edition(release, records):
    edition = json.loads((release / 'internal/edition.json').read_bytes())
    require(edition['bases'] == {str(r['volume']): r['revision'] for r in records},
            'Compiled corrections belong to a different reading release')
    # Recompile in memory with the same code used on the private site. Do not
    # edit the released files or silently substitute newer local decisions.
    verify = """
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
require('./reader/corrections.js');
const compile=require('./hosting/readings.js');
const read=p=>JSON.parse(fs.readFileSync(path.join(process.argv[1],p),'utf8'));
const edition=read('internal/edition.json'),catalog=read('internal/catalog.json');
const volumes=read('release.json').volumes.map(v=>{
  const {base,chunkSize}=catalog.find(row=>row.volume===v.volume);
  return {...v,base,chunkSize};
});
compile(edition.source,volumes,p=>{
  const v=volumes.find(v=>p.startsWith(v.base));
  return read('v'+String(v.volume).padStart(2,'0')+'/site/'+p.slice(v.base.indexOf('data/')));
}).then(result=>assert.deepStrictEqual(result,edition));
"""
    subprocess.run(['node', '-e', verify, str(release.resolve())], cwd=ROOT, check=True)
    return edition


def pictures(work):
    n = work['volume']
    src = image_dir(n)
    intake = json.loads((PROJECT / f'v{n:02}/intake.json').read_bytes())
    samples = {p['sequence'] for p in intake['pages']}
    if n == 3:
        samples = {1, 6, 8, 38, 40, 46, 100, 192, 274, 391, 574, 734, 842, 921, 978, 1166, 1255}
    elif len(samples) > 50:
        samples = {work['opening'], 1}
    samples.add(work['sourceNotice']['sequence'])
    samples.update(p['seq'] for p in work['pages'] if p.get('aiTranscription'))
    pins = {}
    for line in (DOC / f'volume-{n:02}.sha256').read_text(encoding='utf-8').splitlines():
        sha, filename = line.split('  ', 1)
        pins[filename] = sha
    images = {}
    for seq in sorted(samples):
        name = work['pages'][seq - 1]['filename']
        require(Path(name).name == name and name.endswith('.jpg'), 'Invalid scan name')
        path = src / name
        if not path.exists():
            continue
        raw = path.read_bytes()
        require(not path.is_symlink() and digest(raw) == pins[src.name + '/' + name],
                f'Changed scan in Volume {n}, leaf {seq}')
        images[seq] = 'data:image/jpeg;base64,' + base64.b64encode(raw).decode('ascii')
    return images


def standalone(release, record, edition, folder):
    n = record['volume']
    site = release / f'v{n:02}/site'
    manifest = json.loads((site / 'manifest.json').read_bytes())
    revision = record['revision']
    require(revision == manifest['revision'], 'Reader manifest revision differs')

    def checked(path):
        raw = (site / path).read_bytes()
        require(digest(raw) == manifest['sha256'][path], 'Reader asset changed ' + path)
        return raw

    match = re.search(rb'<script type="application/json" id="records">(.*?)</script>',
                      checked('index.html'), re.S)
    require(match, 'Missing reader data')
    data = json.loads(match[1])
    w = data['work']
    require(w['audience'] == 'reader' and w['volume'] == n and w['revision'] == revision
            and w['base'] == 'data/' + revision[:20] + '/', 'Expected a matching reader release')

    def part(name):
        packet = json.loads(checked(w['base'] + name + '.json'))
        require(packet['revision'] == revision, 'Mismatched reader section ' + name)
        return packet

    source = checked(w['base'] + 'source.xml')
    english = checked(w['base'] + 'translation.en.xml')
    require(digest(source) == record['sourceTEI'] and digest(english) == record['englishTEI'],
            'Different base TEI')
    data['authorities'] = part('authorities')['items']
    blocks, translations = [], []
    for start in range(0, len(w['pages']), w['chunkSize']):
        packet = part('part-' + str(start // w['chunkSize']))
        blocks.extend(packet['items'])
        translations.extend(packet['translations'])
    expected = [k for p in w['pages'] for k in p['blocks']]
    require(len(expected) == len(set(expected)) == record['blocks'] and
            len(w['pages']) == record['leaves'] and len(data['authorities']) == w['counts']['authorities']
            and [b['id'] for b in blocks] == expected == [t['ids'][0] for t in translations],
            'Incomplete reading data')
    changes = {row['block']['id']: row for row in edition['compiled'] if row['block']['volume'] == n}
    if changes:
        w['correctionVersion'] = edition['version'][:12]
    for i, b in enumerate(blocks):
        row = changes.pop(b['id'], None)
        if row:
            require(b['text'] == row['baseLatin'] and translations[i]['text'] == row['baseEnglish']
                    and row['block']['seq'] == b['seq'] and row['translation']['ids'] == [b['id']],
                    'Correction is no longer aligned at ' + b['id'])
            blocks[i], translations[i] = row['block'], row['translation']
    require(not changes, 'A reading correction has no destination')
    data['passages'] = blocks
    w.update(offline=True, translations=translations)
    images = pictures(w)
    filename = f"Calov-Volume-{w['volumeRoman']}-Reading-Edition.html"
    (folder / filename).write_bytes(volume.shell(data, source, english, images, offline=True))
    print(filename, len(blocks), 'aligned passages,', len(images), 'scans', flush=True)
    return f"Volume {w['volumeRoman']} · {len(images)} of {len(w['pages']):,} scans included"


def package(release, out):
    records = json.loads((release / 'release.json').read_bytes())['volumes']
    edition = verified_edition(release, records)
    require(not out.exists(), 'Choose a new output directory')
    out.parent.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=out.parent) as tmp:
        folder = Path(tmp) / 'reading'
        folder.mkdir()
        counts = [standalone(release, r, edition, folder) for r in records]
        readme = """Abraham Calov · Systema locorum theologicorum
Private reading edition · Wisconsin Lutheran Seminary Library

Keep these copies private. Extract the ZIP, then open a volume’s HTML file in
a current desktop browser with JavaScript enabled. Each file includes the Latin,
the English draft, search, the index and both base TEI files. Later online
changes do not update a saved copy. Links to external sources need internet access.

Only sample images are included. To see all scans, open View, choose a layout
with the facsimile, then select Scans and choose the folder containing that
volume’s original JPEGs. Keep their original filenames. The images stay on
your device. Reconnect the folder when you reopen the file.

""" + '\n'.join(counts) + '\n'
        (folder / 'README.txt').write_text(readme, encoding='utf-8')
        archive = folder / 'Calov-Reading-Edition.zip'
        files = sorted(folder.iterdir())
        with ZipFile(archive, 'w', compression=ZIP_DEFLATED) as z:
            for f in files:
                z.write(f, f.name)
        with ZipFile(archive) as z:
            require(z.testzip() is None and len(z.namelist()) == len(records) + 1, 'Incomplete ZIP')
        folder.replace(out)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--release', type=Path, default=ROOT / 'build-private/reading')
    parser.add_argument('--out', type=Path, default=ROOT / 'build-private/reading-offline')
    args = parser.parse_args()
    target = args.out.resolve()
    require(target.is_relative_to((ROOT / 'build-private').resolve()), 'Use a private output folder')
    package(args.release, target)
