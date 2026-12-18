"""Read-only checks for the volume I Transkribus snapshot. Requires Python 3.11+.

Validate the complete TEI/METS structure and the selected PAGE/JPEG pairs.
Fatal findings raise ValueError. Known legacy PAGE checksum differences appear
in the JSON report. Never access Transkribus URLs or alter source files.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import unquote
import xml.etree.ElementTree as ET

PILOT = [10, 50, 51, 198, 199, 275, 276, 929, 1296, 1340]
STEM = "Systema-Locorum-Theologicorum-Vol-1-De-N"
T = "{http://www.tei-c.org/ns/1.0}"
XML_ID = "{http://www.w3.org/XML/1998/namespace}id"
HREF = "{http://www.w3.org/1999/xlink}href"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def local(directory, name):
    path = (directory / unquote(name)).resolve()
    require(path.is_relative_to(directory), "File reference outside export")
    return path


def md5(data):
    # Historical METS comparison only. SHA-256 identifies the observed bytes.
    return hashlib.md5(data, usedforsecurity=False).hexdigest()


def inventory(data, record):
    expected = record.attrib["CHECKSUM"].lower()
    require(record.get("CHECKSUMTYPE") == "MD5", "Unexpected checksum algorithm")
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "md5_matches_mets": md5(data) == expected}


def events(node):
    """Traverse mixed content once, choosing only the printed branch."""
    if node.tag == T + "choice":
        yield from events(node.find(T + "abbr"))
        return
    if node.tag in (T + "pb", T + "lb"):
        yield node
    if node.text:
        yield node.text
    for child in node:
        yield from events(child)
        if child.tail:
            yield child.tail


def extract(tei, surfaces, selected):
    """Verify line references against each surface and keep only requested text."""
    lines = {n: [] for n in selected}
    n = total = 0
    zones = set()
    parts = None
    for item in events(tei.find(T + "text")):
        if isinstance(item, str):
            if parts is not None:
                parts.append(item)
            elif n in lines:
                require(not item.strip(), f"Text before first line on {n}")
        elif item.tag == T + "pb":
            require(not zones, f"Unlinked line zone on {n}")
            n += 1
            require(n <= len(surfaces), "Unexpected page break")
            surface = surfaces[n - 1]
            require(item.get("n") == str(n) and item.get("facs") == "#" + surface.attrib[XML_ID],
                    f"TEI page link mismatch on {n}")
            zones = {"#" + z.attrib[XML_ID] for z in surface.iter(T + "zone")
                     if z.get("rendition") == "Line"}
            parts = None
        else:
            ref = item.attrib["facs"]
            require(ref in zones, f"Duplicate or missing line zone on {n}")
            zones.remove(ref)
            total += 1
            if n in lines:
                parts = []
                lines[n].append((ref, parts))
    require(n == len(surfaces) and not zones, "Incomplete page or line map")
    return lines, total


def compare_page(n, raw, name, surface, lines):
    require(b"<!DOCTYPE" not in raw, f"Unexpected DOCTYPE on {n}")
    page = ET.fromstring(raw).find("{*}Page")
    require(page is not None and page.get("imageFilename") == name,
            f"PAGE image mismatch on {n}")
    require((page.get("imageWidth"), page.get("imageHeight")) ==
            (surface.get("lrx"), surface.get("lry")), f"Dimensions differ on {n}")
    regions = page.findall("{*}TextRegion")
    order = sorted((int(e.attrib["index"]), e.attrib["regionRef"])
                   for e in page.iterfind(".//{*}RegionRefIndexed"))
    require(order == [(j, e.attrib["id"]) for j, e in enumerate(regions)],
            f"Check region order on {n}")
    expected = []
    for region in regions:
        for j, line in enumerate(region.findall("{*}TextLine")):
            require(f"readingOrder {{index:{j};}}" in line.get("custom", ""),
                    f"Check line order on {n}")
            ref = f"#facs_{n}_" + line.attrib["id"]
            text = line.findtext("{*}TextEquiv/{*}Unicode") or ""
            expected.append((ref, text.split()))
    require(len(lines) == len(expected) == len(page.findall(".//{*}TextLine")),
            f"Line count differs on {n}")
    for j, ((ref, parts), pair) in enumerate(zip(lines, expected), 1):
        require((ref, "".join(parts).split()) == pair, f"ID or text differs on {n}, line {j}")


def audit(root: Path, sequences: list[int]) -> dict:
    base = local(root.resolve(), f"sources/{STEM}_3926004")
    folder = local(base, STEM)
    result = {"warnings": [], "pages": []}

    def snapshot(path, key, expected):
        raw = path.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        require(digest == expected, f"Unexpected {key} snapshot. Review source changes.")
        result[key + "_sha256"] = digest
        return ET.fromstring(raw)

    mets = snapshot(local(folder, "mets.xml"), "mets",
                    "7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44")
    tei = snapshot(local(base, STEM + ".xml"), "tei",
                   "823f0a3852fedcbc2497850e50b4a7fb53b87eb4eda58fb238b8257bfb373368")
    surfaces = tei.findall(".//" + T + "surface")
    pages = mets.findall('.//{*}div[@TYPE="SINGLE_PAGE"]')
    files = {e.attrib["ID"]: e for e in mets.iterfind(".//{*}file")}
    require(len(pages) == len(surfaces) == 1346 and len(files) == 2692, "Inventory mismatch")
    require(sequences and len(sequences) == len(set(sequences))
            and all(1 <= n <= len(pages) for n in sequences), "Invalid sequence selection")
    lines, total = extract(tei, surfaces, sequences)
    result.update(surfaces=len(surfaces), line_zones=total, compared_lines=0)
    for n, (page, surface) in enumerate(zip(pages, surfaces), 1):
        refs = [e.get("FILEID") for e in page.iterfind(".//{*}area")]
        require(page.get("ORDER") == str(n) and refs == [f"IMG_{n}", f"PAGEXML_{n}"],
                f"METS order mismatch on {n}")
        image, source = (files[ref] for ref in refs)
        names = [unquote(e.find("{*}FLocat").attrib[HREF]) for e in (image, source)]
        require(all(e.get("SEQ") == str(n) for e in (image, source))
                and names[0] == unquote(surface.find(T + "graphic").attrib["url"])
                and names[1] == "page/" + names[0].removesuffix(".jpg") + ".xml",
                f"METS/TEI filename mismatch on {n}")
        if n not in lines:
            continue
        jpeg, raw = (local(folder, path).read_bytes() for path in names)
        info = {"sequence": n, "lines": len(lines[n]), "jpeg": inventory(jpeg, image),
                "page_xml": inventory(raw, source)}
        require(info["jpeg"]["md5_matches_mets"], f"JPEG checksum differs on {n}")
        compare_page(n, raw, names[0], surface, lines[n])
        if not info["page_xml"]["md5_matches_mets"]:
            # Diagnostic experiment on a copy only. This is not byte verification.
            variant = re.sub(rb"        <TranskribusMetadata\b.*?(?:/>\n    </Metadata>|</TranskribusMetadata>\n    </Metadata>)",
                             b"    </Metadata>", raw, count=1, flags=re.S)
            variant = variant.replace(f'imageFilename="{n:04d}_'.encode(), b'imageFilename="', 1)
            reproduced = md5(variant) == source.attrib["CHECKSUM"].lower()
            info["page_xml"]["matches_without_export_metadata_and_prefix"] = reproduced
            result["warnings"].append(f"PAGE {n:04d} differs from METS MD5.")
        result["pages"].append(info)
        result["compared_lines"] += len(lines[n])
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    cli.add_argument("sequences", type=int, nargs="*", default=PILOT)
    args = cli.parse_args()
    try:
        print(json.dumps(audit(args.root, args.sequences), indent=2))
    except (OSError, ValueError, KeyError, AttributeError, ET.ParseError) as exc:
        cli.error(str(exc))
