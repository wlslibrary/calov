"""Read-only check of the Calov I Transkribus export, Python 3.11+.

Pass the outer package directory. Checks file references, legacy MD5 values
and first PAGE Unicode readings in XML document order against TEI lines.
Does not verify printed readings, coordinate accuracy or TEI conformance.
Exit 0 for agreement, 1 for findings to review, 2 for unusable input.
"""
import argparse
from collections import Counter
import hashlib
from pathlib import Path
from urllib.parse import unquote
import xml.etree.ElementTree as ET

XML_ID = "{http://www.w3.org/XML/1998/namespace}id"
HREF = "{http://www.w3.org/1999/xlink}href"
T = "{http://www.tei-c.org/ns/1.0}"


def normalized(text):
    return " ".join(text.split())


def readings(node):
    """Yield milestones and text, taking only the printed abbreviation."""
    if node.tag in (T + "pb", T + "lb"):
        yield node
    if node.tag == T + "choice":
        abbr = node.find(T + "abbr")
        if abbr is None:
            raise ValueError("Unexpected choice without abbr")
        yield from readings(abbr)
        return
    yield node.text or ""
    for child in node:
        yield from readings(child)
        yield child.tail or ""


def check(package):
    (tei_path,) = package.glob("*.xml")
    (mets_path,) = package.glob("*/mets.xml")
    root = mets_path.parent.resolve()
    if not root.is_relative_to(package.resolve()):
        raise ValueError("METS directory outside package")
    mets = ET.parse(mets_path)
    tei = ET.parse(tei_path)
    files = {f.attrib["ID"]: f for f in mets.iterfind(".//{*}file")}
    pages = mets.findall('.//{*}div[@TYPE="SINGLE_PAGE"]')
    surfaces = tei.findall(".//" + T + "surface")
    counts = Counter()

    def flag(issue, detail):
        counts[issue] += 1
        if counts[issue] <= 5:
            print(issue, detail)

    def local(path):
        result = (root / unquote(path)).resolve()
        if not result.is_relative_to(root):
            raise ValueError("Path outside export")
        return result

    # Preserve order and duplicate IDs. An empty page has no line records.
    breaks, lines = [], []
    for item in readings(tei.find(T + "text")):
        if isinstance(item, str):
            if lines and lines[-1]:
                lines[-1][-1][1].append(item)
            elif item.strip():
                flag("text before first line", len(lines))
        elif item.tag == T + "pb":
            breaks.append(item)
            lines.append([])
        else:
            lines[-1].append((item.attrib["facs"], []))

    print("METS pages, TEI surfaces, TEI breaks, TEI lines",
          len(pages), len(surfaces), len(breaks), sum(map(len, lines)))
    if not pages or len(files) != 2 * len(pages):
        flag("unexpected METS inventory", len(files))
    md5 = {"JPG": Counter(), "PAGE": Counter()}
    seen = set()
    for n, (page, surface, pb) in enumerate(zip(pages, surfaces, breaks, strict=True), 1):
        ids = [f"IMG_{n}", f"PAGEXML_{n}"]
        refs = [a.get("FILEID") for a in page.iterfind(".//{*}area")]
        if page.get("ORDER") != str(n) or refs != ids:
            flag("METS sequence", n)
        if pb.get("n") != str(n) or pb.get("facs") != "#" + surface.attrib[XML_ID]:
            flag("TEI page link", n)
        image = local(surface.find(T + "graphic").attrib["url"])
        for kind, key in zip(("JPG", "PAGE"), ids):
            f = files[key]
            path = local(f.find("{*}FLocat").attrib[HREF])
            if path in seen or f.get("SEQ") != str(n):
                flag("duplicate path or incorrect sequence", key)
            seen.add(path)
            if kind == "JPG" and path != image:
                flag("image path", n)
            if not path.is_file():
                flag("missing file", key)
                continue
            data = path.read_bytes()
            digest = hashlib.md5(data, usedforsecurity=False).hexdigest()
            if f.get("CHECKSUMTYPE") != "MD5" or not f.get("CHECKSUM"):
                md5[kind]["unchecked"] += 1
            else:
                md5[kind]["match" if digest == f.get("CHECKSUM").lower() else "differ"] += 1
            if kind == "PAGE":
                source = ET.fromstring(data).find("{*}Page")
                if local(source.attrib["imageFilename"]) != image:
                    flag("PAGE image", n)
                expected = [(f"#facs_{n}_" + line.attrib["id"],
                             normalized(line.findtext("{*}TextEquiv/{*}Unicode") or ""))
                            for line in source.iterfind(".//{*}TextLine")]
                observed = [(ref, normalized("".join(parts))) for ref, parts in lines[n - 1]]
                if expected != observed:
                    flag("page with line ID, order or text difference", n)

    for path in (*root.glob("*.jpg"), *root.glob("page/*.xml")):
        if path.resolve() not in seen:
            flag("unlisted file", path.name)
    print("Structural or text findings", dict(counts))
    for kind, totals in md5.items():
        print(kind, "METS MD5", *(f"{k}={totals[k]}" for k in ("match", "differ", "unchecked")))
    investigate = any(c["differ"] or c["unchecked"] for c in md5.values())
    if investigate:
        print("Check byte differences against the original ZIP and export history.")
    return int(bool(counts) or investigate)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    try:
        raise SystemExit(check(parser.parse_args().package))
    except (OSError, ET.ParseError, ValueError, KeyError, AttributeError, IndexError) as exc:
        parser.error(f"Cannot complete check of this export layout ({exc})")
