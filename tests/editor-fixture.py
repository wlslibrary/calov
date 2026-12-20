"""Exercise both Worker packaging modes offline with three tiny reading volumes.

Run python3 tests/editor-fixture.py from the repository. The same tests also
run against real release packets via node tests/edition.mjs <packet-directory>.
The fixture never reads a private deployment, touches live R2, or needs secrets.
"""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "hosting"))

import edition
import editor_bundle
from series import encode


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(value if isinstance(value, str) else encode(value), encoding="utf-8")


def digest(text):
    return sha256(text.encode("utf-8")).hexdigest()


def fixture(root):
    volumes, catalog, bases, descriptors = [], [], {}, []
    for n in (1, 2, 3):
        revision = digest(f"Volume {n}")
        bases[n] = revision
        site = root / f"v{n:02}" / "site"
        data = f"data/{revision[:20]}/"
        base = ("/" if n == 1 else f"/v{n:02}/") + data
        block = dict(volume=n, seq=71, id=f"cal-v{n}-x0071-05",
                     text="Et verbum erat.", lines=[[0]])
        translation = dict(id="en-" + block["id"], seq=71, ids=[block["id"]],
                           text="And the Word was.")
        files = {
            "read/0071.html": (f'<p id="{block["id"]}" lang="la">{block["text"]}</p>'
                               f'<details><summary>English</summary><p>{translation["text"]}</p></details>'),
            "index.html": "<html>Sample reader</html>",
            data + "source.xml": "<TEI/>",
            data + "part-2.json": dict(items=[block], translations=[translation],
                                       revision=revision),
        }
        for name, content in files.items():
            write(site / name, content)
        hashes = {name: sha256((site / name).read_bytes()).hexdigest() for name in files}
        write(site / "manifest.json", dict(sha256=hashes))
        release = dict(volume=n, leaves=80, revision=revision)
        volumes.append(dict(**release, assets=len(files) + 1))
        catalog.append(dict(volume=n, chunkSize=32, base=base))
        descriptors.append(dict(**release, chunkSize=32, base=base))

    internal = root / "internal"
    check, fingerprint = "cal-v1-x0071-05", digest("evidence")
    source = dict(format=1, changes=[])
    write(root / "release.json", dict(cases=1, volumes=volumes))
    write(internal / "catalog.json", catalog)
    write(internal / "queue.json", [dict(id=check, fingerprint=fingerprint)])
    write(internal / "evidence.json", {check: fingerprint})
    write(internal / "edition.json", dict(source=source, bases=bases, compiled=[],
                                          version=digest(encode(source))))
    return descriptors


def main():
    with TemporaryDirectory(prefix="calov-test-") as tmp:
        root, out = Path(tmp) / "reading", Path(tmp) / "packets"
        descriptors = fixture(root)
        edition.generate(root, out)
        command = ["node", "tests/edition.mjs", str(out), str(root)]
        print("Checking packet-based editor assets", flush=True)
        subprocess.run(command, cwd=ROOT, check=True)

        # Exchange just the editor code in the temporary Worker. The reader
        # inventory, release identity, media handler and packets stay intact.
        path = out / "edition.fragment"
        script = path.read_text(encoding="utf-8")
        revision = digest(encode(descriptors))
        packaged = editor_bundle.bundle(descriptors, revision)
        if script.count(packaged) != 1:
            raise ValueError("Unexpected editor bundle or volume descriptors")
        inline = editor_bundle.bundle(descriptors, revision, inline=True)
        write(path, script.replace(packaged, inline))
        print("Checking embedded editor assets", flush=True)
        subprocess.run(command, cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
