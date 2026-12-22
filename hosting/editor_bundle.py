"""Assemble the private Worker code shared by full and editor-only releases.

Running this file writes a template for an editor-only update to stdout.
Retain the deployed volume descriptors and release ID in its two placeholders.
The full builder supplies both values and puts the editor assets in R2.
"""
from base64 import b64encode
import gzip
import sys

from dashboard import HERE, require
from series import encode

MODULES = ('github-app.mjs', 'connection.mjs', 'publishing.mjs', 'team.mjs', 'editor.mjs')
VIEWS = ('editor/text/index.html', 'editor/text/app.js', 'editor/text/style.css', 'editor/index.html',
         'editor/app.js', 'editor/style.css', 'editor/team/index.html', 'editor/team/app.js', 'editor/team/style.css')
VOLUMES = '/* VOLUMES */[]'
BUILD = "/* BUILD */''"


def bundle(volumes, release_id, inline=False):
    require((volumes is None) == (release_id is None), 'Supply both release values together')
    views = {}
    if inline:
        for name in VIEWS:
            path = HERE.parent / name
            require(not path.is_symlink() and path.resolve().is_relative_to(HERE.parent / 'editor'),
                    'Unexpected editor asset')
            data = gzip.compress(path.read_bytes(), compresslevel=7, mtime=0)
            views['/' + name] = b64encode(data).decode('ascii')
    src = '// BEGIN CALOV EDITOR BUNDLE\nconst inlineEditor=' + encode(views) + ';\n'
    src += '\n'.join((HERE / name).read_text(encoding='utf8') for name in MODULES)
    require(src.count(VOLUMES) == src.count(BUILD) == 1, 'Review editor template')
    if volumes is not None:
        src = src.replace(VOLUMES, encode(volumes)).replace(BUILD, encode(release_id))
    return src.rstrip('\n') + '\n'


if __name__ == '__main__':
    sys.stdout.write(bundle(None, None, inline=True))
