"""Prepare Volume I scans offline and optionally upload a complete immutable set to R2."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import md5, sha256
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from urllib.parse import unquote
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "editions/calov-systema/work.json"
METS_SHA256 = "7d6a0abd9f2ed757cc5d97236ee2c4cb6647f519e5c37b3073e5d18e65da5e44"
PILOT = {1,10,50,51,198,199,275,276,929,1296,1340}
TYPES = {"full.jpg":"image/jpeg","reading.webp":"image/webp","thumb.webp":"image/webp"}
WEBP = {"reading.webp":(960,84),"thumb.webp":(180,76)}


def originals(folder, pilot=False):
    data = (folder / "mets.xml").read_bytes()
    if sha256(data).hexdigest() != METS_SHA256:
        raise ValueError("METS differs from the pinned Volume I source")
    files = {e.get("ID"):e for e in ET.fromstring(data).iterfind(".//{*}file")}
    jobs = []
    for n in range(1,1347):
        if pilot and n not in PILOT:
            continue
        image = files[f"IMG_{n}"]
        name = unquote(image.find("{*}FLocat").attrib["{http://www.w3.org/1999/xlink}href"])
        path = folder / name
        if (image.get("SEQ") != str(n) or image.get("CHECKSUMTYPE") != "MD5" or
            not name.startswith(f"{n:04d}_") or path.resolve().parent != folder.resolve() or
            path.is_symlink() or not path.is_file()):
            raise ValueError(f"Missing or invalid source JPEG {n:04d}. Check your complete checkout.")
        jobs.append((n,path,image.attrib["CHECKSUM"].lower()))
    return jobs


def checked_jpeg(job):
    n,path,expected = job
    data = path.read_bytes()
    if (not data.startswith(b"\xff\xd8\xff") or
        md5(data,usedforsecurity=False).hexdigest() != expected):
        raise ValueError(f"JPEG differs from METS at {n:04d}")
    return data


def describe(data):
    return {"bytes":len(data),"sha256":sha256(data).hexdigest()}


def prepare_one(job, output):
    jpeg = checked_jpeg(job)
    page = f"v01/{job[0]:04d}"
    directory = output / page
    directory.mkdir(parents=True,exist_ok=True)
    if directory.resolve() != directory:
        raise ValueError("Unexpected link in staging tree")
    items = {}
    for name in TYPES:
        if name in WEBP:
            width, quality = WEBP[name]
            data = subprocess.run(["magick","-limit","thread","1","jpeg:-","-resize",
                                   f"{width}x>","-strip","-quality",str(quality),"webp:-"],
                                  input=jpeg,stdout=subprocess.PIPE,check=True,timeout=90).stdout
            if data[8:12] != b"WEBP":
                raise ValueError("WebP encoder unavailable")
        else:
            data = jpeg
        (directory / name).write_bytes(data)
        items[f"{page}/{name}"] = describe(data)
    return items


def prepare(jobs, output, workers):
    if not shutil.which("magick"):
        raise ValueError("Install ImageMagick 7 with WebP support")
    output.mkdir(parents=True, exist_ok=True)
    if output.resolve() != output:
        raise ValueError("Refusing a symlinked staging area")
    index = output / "manifest.json"
    index.unlink(missing_ok=True)
    entries = {}
    with ThreadPoolExecutor(workers) as pool:
        for i, items in enumerate(pool.map(lambda job:prepare_one(job,output),jobs),1):
            entries.update(items)
            if i % 50 == 0:
                print(f"Prepared {i}/{len(jobs)}",flush=True)
    raw = (json.dumps(entries,sort_keys=True,indent=2)+"\n").encode()
    index.write_bytes(raw)
    print(f"{len(entries)} objects, {sum(i['bytes'] for i in entries.values()):,} bytes")
    print("MEDIA_RELEASE", sha256(raw).hexdigest())


def validate(jobs, output):
    raw = (output / "manifest.json").read_bytes()
    entries = json.loads(raw)
    expected = {f"v01/{n:04d}/{name}" for n in range(1,1347) for name in TYPES}
    if set(entries) != expected or {job[0] for job in jobs} != set(range(1,1347)):
        raise ValueError("Only a complete set of 1,346 scans may be uploaded")
    for job in jobs:
        if entries[f"v01/{job[0]:04d}/full.jpg"] != describe(checked_jpeg(job)):
            raise ValueError("Staged source differs from its JPEG")
    for key, expected_info in entries.items():
        path = output / key
        if path.resolve() != path or describe(path.read_bytes()) != expected_info:
            raise ValueError("Staging checksum mismatch for "+key)
    return sha256(raw).hexdigest(),entries


def send(client, bucket, key, data, info):
    # Conditional writes let an interrupted upload resume without overwrites.
    if describe(data) != info:
        raise ValueError("Staged object changed during upload")
    try:
        client.put_object(Bucket=bucket,Key=key,Body=data,IfNoneMatch="*",
                          ContentType=TYPES[Path(key).name],Metadata={"sha256":info["sha256"]})
    except client.exceptions.ClientError as exc:
        if exc.response["ResponseMetadata"]["HTTPStatusCode"] != 412:
            raise
    body = client.get_object(Bucket=bucket,Key=key)["Body"]
    try:
        if describe(body.read()) != info:
            raise ValueError("R2 readback checksum mismatch for "+key)
    finally:
        body.close()


def upload(jobs, output, bucket, workers):
    release,entries = validate(jobs,output)
    import boto3
    from botocore.config import Config
    account = os.environ["R2_ACCOUNT_ID"]
    if not re.fullmatch("[a-f0-9]{32}",account) or not re.fullmatch("[a-z0-9][a-z0-9-]{1,61}[a-z0-9]",bucket):
        raise ValueError("Check the R2 account and bucket identifiers")
    client = boto3.client("s3",region_name="auto",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        config=Config(request_checksum_calculation="when_required",
                      retries={"mode":"standard","total_max_attempts":5}))

    def transfer(key):
        send(client,bucket,f"calov/{release}/{key}",(output/key).read_bytes(),entries[key])

    with ThreadPoolExecutor(workers) as pool:
        for i,_ in enumerate(pool.map(transfer,entries),1):
            if i % 100 == 0:
                print(f"Verified {i}/{len(entries)}",flush=True)
    print(f"Verified {len(entries)} R2 objects in {bucket}. MEDIA_RELEASE {release}")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="action",required=True)
    stage = commands.add_parser("prepare")
    stage.add_argument("--pilot",action="store_true",help="Only test the 10 pilot pages plus the notice")
    push = commands.add_parser("upload")
    push.add_argument("--bucket",required=True,help="Private R2 bucket in the default jurisdiction")
    for cmd in (stage,push):
        cmd.add_argument("--jobs",type=int,choices=range(1,9),default=3)
    args = cli.parse_args()
    pilot = getattr(args,"pilot",False)
    out = ROOT / "build-private" / ("media-pilot" if pilot else "media")
    try:
        jobs = originals(ROOT / json.loads(WORK.read_text(encoding="utf8"))["directory"],pilot)
        if args.action == "prepare":
            prepare(jobs,out,args.jobs)
        else:
            upload(jobs,out,args.bucket,args.jobs)
    except (ValueError,OSError,KeyError,ImportError,subprocess.SubprocessError) as error:
        cli.error(str(error))
