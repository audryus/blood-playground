#!/usr/bin/env -S python3 -I
"""Downloads one file, Godot's web template with extension support, out of the official 1.3 GB
archive: python3 -I templates.py OUT.zip"""
import hashlib
import io
import sys
import urllib.request
import zipfile

URL = "https://github.com/godotengine/godot-builds/releases/download/4.7.2-stable/Godot_v4.7.2-stable_export_templates.tpz"
NAME = "templates/web_dlink_nothreads_release.zip"
SHA256 = "555acaddcfde759a431f326a244cb7e20209ef534f7d221b3e2f10879821d8ee"


class Remote(io.RawIOBase):
    """A file on a web server, read in parts."""

    def __init__(self, url):
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD")) as answer:
            self.url, self.size, self.at = answer.url, int(answer.headers["Content-Length"]), 0

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = (0, self.at, self.size)[whence] + offset
        return self.at

    def readinto(self, buffer):
        if self.at >= self.size or not len(buffer):
            return 0
        last = min(self.size, self.at + len(buffer)) - 1
        with urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={self.at}-{last}"})) as answer:
            data = answer.read()
        buffer[: len(data)] = data
        self.at += len(data)
        return len(data)


with zipfile.ZipFile(io.BufferedReader(Remote(URL), 8 << 20)) as archive:
    data = archive.read(NAME)
if hashlib.sha256(data).hexdigest() != SHA256:
    sys.exit("templates.py: the template has the wrong hash")
with open(sys.argv[1], "wb") as file:
    file.write(data)
