"""Compare the curated pilot with the exact source TEI, without a network connection.

Run python3 tests/check_tei.py from a checkout. This tests textual and positional
invariants of this excerpt. RELAX NG validation and checking images by eye are
separate tasks. New readings require documented changes to this baseline.
"""
import argparse
import hashlib
from pathlib import Path
import xml.etree.ElementTree as XML

ROOT = Path(__file__).resolve().parents[1]
BOOK = "Systema-Locorum-Theologicorum-Vol-1-De-N"
EXPORT = ROOT / "sources" / f"{BOOK}_3926004" / f"{BOOK}.xml"
MASTER = ROOT / "editions/calov-systema/v01/source.xml"
PAGES = {10: None, 50: "1", 51: "2", 198: "149", 199: "150", 275: "226",
         276: "227", 929: None, 1296: None, 1340: None}
T = "{http://www.tei-c.org/ns/1.0}"
ID = "{http://www.w3.org/XML/1998/namespace}id"


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def region_lines(block):
    """Keep each line with its own zone. Read the abbreviation only."""
    rows = []

    def walk(node):
        if node.tag == T + "expan":
            return
        if node.tag == T + "lb":
            rows.append((node.attrib["facs"], node.get("n"), []))
        if node.text and rows:
            rows[-1][2].append(node.text)
        for child in node:
            walk(child)
            if child.tail and rows:
                rows[-1][2].append(child.tail)

    walk(block)
    return [(ref, n, "".join(text).strip()) for ref, n, text in rows]


def read(node):
    if node.tag in (T + "fw", T + "note", T + "expan"):
        return ""
    return (node.text or "") + "".join(read(c) + (c.tail or "") for c in node)


def check(export, master):
    edition = XML.parse(master)
    text = edition.find(T + "text")
    require(text is not None, "No TEI text")
    ids = {}
    for el in edition.iter():
        require(el.tag.startswith(T), f"Unexpected namespace on {el.tag}")
        if el.get(ID):
            require(el.get(ID) not in ids, f"Duplicate ID {el.get(ID)}")
            ids[el.get(ID)] = el
    for el in edition.iter():
        for attr in ("facs", "target", "who"):
            for ref in el.get(attr, "").split():
                require(ref.startswith("#") and ref[1:] in ids, f"Broken {attr} {ref}")
    require(edition.find(".//" + T + "graphic") is None, "Unexpected graphic")
    with export.open("rb") as original:
        digest = hashlib.file_digest(original, "sha256").hexdigest()
    recorded = edition.findtext(f'.//{T}idno[@type="sha256"]')
    require(digest == recorded, "The original export differs from the recorded source")
    source = XML.parse(export)
    old = {s.get(ID): s for s in source.iter(T + "surface")}
    surfaces = list(edition.iter(T + "surface"))
    breaks = list(text.iter(T + "pb"))
    expected = []
    for (n, printed), s, pb in zip(PAGES.items(), surfaces, breaks, strict=True):
        require(s.get(ID) == f"cal-v1-s{n:04d}" and s.get("n") == str(n),
                f"Wrong sequence at surface {n}")
        require(pb.get(ID) == f"cal-v1-pb{n:04d}" and pb.get("n") == printed and
                pb.get("facs") == "#" + s.get(ID), f"Wrong page link at surface {n}")
        raw = old[f"facs_{n}"]
        for key in ("ulx", "uly", "lrx", "lry"):
            require(raw.get(key) == s.get(key), f"Changed {key} on surface {n}")
        for z1, z2 in zip(raw.iter(T + "zone"), s.iter(T + "zone"), strict=True):
            require(z1.get(ID) == z2.get(ID) and z1.get("points") == z2.get("points"),
                    f"Changed zone {z1.get(ID)}")
        expected += ["#" + z.get(ID) for z in s.findall(T + "zone")]

    def regions(t):
        return [x for x in t.iter() if x.get("facs") and x.tag not in (T + "lb", T + "pb")]

    wanted = set(expected)
    original = [el for el in regions(source.find(T + "text")) if el.get("facs") in wanted]
    edited = regions(text)
    require(len(original) == len(wanted) == len(edited) == 61, "Missing source regions")
    moved = []
    for el in text.iter():
        if el.tag == T + "pb":
            page = ids[el.get("facs")[1:]].get("n")
        elif el.get("facs"):
            require(el.get("facs").startswith(f"#facs_{page}_"),
                    f"Wrong surface for {el.get('facs')}")
        if el.tag == T + "lb" and (el.get("break") == "no" or el.get("rend") == "hyphen"):
            moved.append(el.get("facs"))

    lines = 0
    for a, b in zip(original, edited, strict=True):
        key = a.get("facs")
        require(b.get(ID) and key == b.get("facs"), f"Incorrect region order or ID at {key}")
        before, after = region_lines(a), region_lines(b)
        for i, ((zone, n, raw), (ref, label, value)) in enumerate(zip(before, after, strict=True)):
            require(ref == zone and n == label, f"Line target changed at {zone}")
            if i + 1 < len(after) and after[i + 1][0] in moved:
                value += "¬"
            elif zone == "#facs_198_tr_1_tl_40":
                require("#facs_199_tr_1_tl_3" in moved, "Missing continuation to page 150")
                value += "¬"
            require(raw == value, f"Text difference at {zone}: {raw!r} vs {value!r}")
            lines += 1
    require(lines == len(list(text.iter(T + "lb"))) == 367, "Incorrect line total")
    require("Habitus Practicus cognitionis" in read(ids["cal-v1-p000001"]), "Definition")
    require(ids["cal-v1-n000001"].get("target") == "#cal-v1-p000001", "Definition note")
    # The first paragraph joins across words. The second joins within a word.
    require("concretum θεόλογος" in read(ids["cal-v1-p000002"]), "Greek catchword")
    require("De Messia exponitur" in read(ids["cal-v1-p000003"]), "Latin catchword")
    scripture = text.find(f'.//{T}ref[@n="Matt.16.16-17"]')
    require(scripture is not None and scripture.get("type") == "scripture"
            and read(scripture) == "Matth. XVI.16,17.", "Matthew range")
    require(text.find(f'.//{T}ref[@target="#cal-v1-b000029"]') is not None, "Author index")
    print(f"Verified {len(surfaces)} surfaces, {len(edited)} regions and {lines} source lines.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export", type=Path, default=EXPORT)
    parser.add_argument("--master", type=Path, default=MASTER)
    args = parser.parse_args()
    check(args.export, args.master)
