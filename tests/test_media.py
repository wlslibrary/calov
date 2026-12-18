"""Local checks only. Verify source order, derivatives and the R2 transport contract."""
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from hosting import media


class FakeBucket:
    class exceptions:
        class ClientError(Exception):
            def __init__(self,status):
                self.response = {"ResponseMetadata":{"HTTPStatusCode":status}}

    def __init__(self):
        self.data = {}

    def put_object(self,Bucket,Key,Body,IfNoneMatch,ContentType,Metadata):
        assert IfNoneMatch == "*" and ContentType == "image/jpeg"
        assert media.describe(Body)["sha256"] == Metadata["sha256"]
        if Key in self.data:
            raise self.exceptions.ClientError(412)
        self.data[Key] = Body

    def get_object(self,Bucket,Key):
        return {"Body":io.BytesIO(self.data[Key])}


class Media(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        src = media.ROOT/json.loads(media.WORK.read_text(encoding="utf8"))["directory"]
        cls.jobs = media.originals(src,True)

    def test_pilot(self):
        self.assertEqual({n for n,_,_ in self.jobs},media.PILOT)
        for job in self.jobs:
            self.assertEqual(media.checked_jpeg(job),job[1].read_bytes())
        n,path,_ = self.jobs[0]
        with self.assertRaises(ValueError):
            media.checked_jpeg((n,path,"0"*32))

    @unittest.skipUnless(shutil.which("magick"),"Requires ImageMagick 7")
    def test_prepare(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp).resolve()
            job = next(job for job in self.jobs if job[0]==50)
            media.prepare([job],out,1)
            index = json.loads((out/"manifest.json").read_bytes())
            self.assertEqual(len(index),3)
            for key,info in index.items():
                path = out/key
                self.assertEqual(media.describe(path.read_bytes()),info)
                if key.endswith("full.jpg"):
                    self.assertEqual(path.read_bytes(),job[1].read_bytes())
                else:
                    width = subprocess.check_output(["magick","identify","-format","%w",str(path)])
                    self.assertEqual(int(width),media.WEBP[path.name][0])
            with self.assertRaisesRegex(ValueError,"complete set"):
                media.validate([job],out)

    def test_resumable(self):
        client, bucket, key = FakeBucket(),"fixture","calov/release/v01/0001/full.jpg"
        data = b"fixture"
        for _ in range(2):
            media.send(client,bucket,key,data,media.describe(data))
        with self.assertRaisesRegex(ValueError,"readback"):
            media.send(client,bucket,key,b"other",media.describe(b"other"))
        self.assertEqual(client.data[key],data)
        with self.assertRaisesRegex(ValueError,"Staged"):
            media.send(client,bucket,key,b"changed",media.describe(data))


if __name__ == "__main__":
    unittest.main()
