"""Serve the existing reader while staging a text revision in the same private R2 bucket.

Both inputs must be generated locally from the same trusted templates,
with identical access checks, configuration, media release and scan inventory.
This helper does not deploy or make network requests.
"""
import argparse
import json
import os
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]


def checked(value, message):
    if not value:
        raise ValueError(message)


def extract(text, field):
    pattern=r'^const '+field+r' = ([^\n]+);$'
    match=re.findall(pattern,text,re.M)
    checked(len(match)==1,'Check '+field)
    return match[0]


def strip_inventory(text):
    return re.sub(r'^const (directory|packets) = [^\n]+;$',r'const \1 = null;',text,flags=re.M)


def combine(previous, current, incoming):
    """Retain the old read path and restrict the temporary form to the new hashes."""
    checked(strip_inventory(previous)==strip_inventory(current),
            'Worker, authorization or media changed. Review the migration separately.')
    checked('/stage' not in current and 'importScans(' not in current,'Expected a read-only Worker')
    pattern=r'// BEGIN LIMITED STAGING(.*?)// END LIMITED STAGING'
    checked(re.sub(pattern,'',incoming,flags=re.S)==current,'Unmatched staging and final versions')
    form,route=re.findall(pattern,incoming,re.S)
    rows=extract(current,'packets')
    expected=json.loads(rows)
    checked(0<len(expected)<=999 and all(re.fullmatch('[a-f0-9]{64}',h) and
              isinstance(n,int) and 0<n<=int(extract(current,'chunk')) for h,n in expected),
              'Check new hashes and lengths')
    checked(previous.count('export default {')==1 and
            previous.count("if(!['GET','HEAD'].includes(request.method))")==1,'Unexpected routing')
    config=('const incomingPackets = '+rows+';\n'
            "const incomingKey = id => 'calov/site/sha256/'+incomingPackets[id][0];\n")
    # Keep literal form text and ordinary request handlers intact.
    form=re.sub(r'\bpackets(?=\.length|\[)', 'incomingPackets',form)
    form=form.replace('objectKey(n)','incomingKey(n)')
    checked('incomingKey(n)' in form and 'incomingPackets[n]' in form and
            'objectKey(' not in form and 'packets[' not in form,'Check staging keys')
    hybrid=previous.replace('export default {',config+form+'\nexport default {')
    guard="if(!['GET','HEAD'].includes(request.method))"
    hybrid=hybrid.replace(guard,route.strip()+'\n      '+guard)
    checked(hybrid.index('if(!await allowed(request,env))')<hybrid.index("if(url.pathname==='/stage'||"),
            'Staging must use the same access checks as the reader')
    return hybrid


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--previous',required=True,type=Path,help='Previous trusted read-only.mjs')
    cli.add_argument('--release',required=True,type=Path,help='New private dashboard output folder')
    args=cli.parse_args()
    folder=args.release.resolve()
    checked(not folder.is_relative_to(ROOT),'Use private staging outside the checkout')
    os.umask(0o077)
    module=combine(*(p.read_text(encoding='utf-8') for p in
        (args.previous,folder/'read-only.mjs',folder/'worker.mjs')))
    with (folder/'stage-update.mjs').open('x',encoding='utf-8') as f:
        f.write(module)
    print('Prepared temporary update Worker. Deploy the new read-only.mjs after verifying all receipts.')
