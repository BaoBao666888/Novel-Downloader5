"""Prepare local QT dictionaries for a full release without tracking their data."""
import argparse
import json
from pathlib import Path
import struct
from tempfile import NamedTemporaryFile
import zlib

def rows(path):
    with path.open(encoding="utf-8-sig") as file:
        for line in file:
            source, sep, value = line.partition("=")
            if not sep:
                source, sep, value = line.partition("\t")
            if sep:
                yield source, value

def pack(output, rows):
    entries = {}
    for source, value in rows:
        source = source.lstrip("\ufeff").strip()
        value = value.strip()
        if source and not source.startswith("#") and len(source) <= 80 and len(value.encode()) <= 1024:
            entries[source] = value
    compressor = zlib.compressobj(6)
    with NamedTemporaryFile(dir=output.parent, delete=False) as file:
        temp = Path(file.name)
        try:
            file.write(b"QTD2\x01" + struct.pack("<I", len(entries)))
            data = bytearray()
            for source, value in sorted(entries.items()):
                source, value = source.encode(), value.encode()
                data.extend(struct.pack("<HH", len(source), len(value)))
                data.extend(source)
                data.extend(value)
                if len(data) >= 1024 * 1024:
                    file.write(compressor.compress(data))
                    data.clear()
            file.write(compressor.compress(data))
            file.write(compressor.flush())
            file.close()
            temp.replace(output)
        finally:
            temp.unlink(missing_ok=True)
    print(output.name, len(entries), output.stat().st_size)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("hanviet", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    from itertools import chain
    rule, = args.input.glob("*Rule-All-in-One*.txt")
    args.output.mkdir(parents=True, exist_ok=True)
    for name, data in [
        ("phrases", chain(rows(args.input/"VietPhrase-1.txt"), rows(args.input/"VP_trasua_Tu_dien_2.txt"))),
        ("names", rows(args.input/"Names.txt")), ("pronouns", rows(args.input/"Pronouns.txt")),
        ("rules", rows(rule)), ("hanviet", json.loads(args.hanviet.read_text(encoding="utf-8-sig")).items()),
    ]:
        pack(args.output/(name + ".qtd"), data)
