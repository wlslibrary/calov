"""Generate a private, pinned scan importer. No network calls or account access."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import unquote
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "sources/Systema-Locorum-Theologicorum-Vol-1-De-N_3926004/Systema-Locorum-Theologicorum-Vol-1-De-N"
METS = "7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44"
# Canonical filename -> byte size map from the source commit's Git tree.
SIZES = "369e43c2791ac987a14a56e715469a6ef0efcf0c70e8e2d71265061298668266"


def generate(inventory=None):
    raw = (SOURCE / 'mets.xml').read_bytes()
    if sha256(raw).hexdigest() != METS:
        raise ValueError('Unexpected METS snapshot')
    if inventory:
        entries = json.loads(inventory.read_bytes())['images']
        sizes = {entry['path']:entry['size'] for entry in entries}
    else:
        sizes = {p.name:p.stat().st_size for p in SOURCE.glob('*.jpg') if not p.is_symlink()}
    canonical = json.dumps(sizes, sort_keys=True, separators=(',',':')).encode()
    if sha256(canonical).hexdigest() != SIZES:
        raise ValueError('JPEG lengths differ from the pinned source inventory')
    images = {e.get('ID'):e for e in ET.fromstring(raw).iterfind('.//{*}file')}
    rows = []
    for n in range(1,1347):
        image = images[f'IMG_{n}']
        name = unquote(image.find('{*}FLocat').attrib['{http://www.w3.org/1999/xlink}href'])
        md5 = image.attrib['CHECKSUM'].lower()
        if not (image.get('SEQ') == str(n) and image.get('CHECKSUMTYPE') == 'MD5'
                and image.get('MIMETYPE') == 'image/jpeg'
                and re.fullmatch('[a-f0-9]{32}',md5)
                and re.fullmatch(f'{n:04d}_[A-Za-z_0-9 ]+\\.jpg',name)):
            raise ValueError(f'Unexpected JPEG record at {n}')
        rows.append([name,md5,sizes[name]])
    template = (HERE / 'import-scans.mjs').read_text(encoding='utf8')
    marker = '/* PINNED_SCAN_INVENTORY */[]'
    if template.count(marker) != 1 or METS not in template:
        raise ValueError('Unexpected scan importer template')
    return template.replace(marker,json.dumps(rows,separators=(',',':')))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--inventory', type=Path, help='Git tree JSON containing images with path and size, if not using a complete checkout')
    cli.add_argument('--output', type=Path, required=True, help='Private module path outside the static directory')
    args = cli.parse_args()
    if args.output.resolve().is_relative_to(HERE.parent) or args.output.is_symlink():
        cli.error('Write the generated importer outside the checkout')
    args.output.write_text(generate(args.inventory), encoding='utf8')
    args.output.chmod(0o600)
