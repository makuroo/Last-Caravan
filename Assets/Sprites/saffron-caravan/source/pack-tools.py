#!/usr/bin/env python3
"""Pillow APNG encoding and reproducible ZIP packaging for SVG asset exports."""
import json
import sys
import zipfile
import struct
import zlib
from pathlib import Path

from PIL import Image


def export_apng(root):
    manifest = json.loads((root / "pack.json").read_text())
    count = 0
    for asset in manifest["assets"]:
        for clip in asset["clips"]:
            destination = root / clip["apng"]
            # Write full-frame APNG chunks directly. Pillow coalesces identical
            # hold frames, changing the documented frame indices and timing.
            # Reusing PNG IDAT bytes preserves the exact original RGBA values.
            def chunk(kind, data):
                return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
            sequence = 0
            with destination.open("wb") as output:
                output.write(b"\x89PNG\r\n\x1a\n")
                for index in range(clip["frames"]):
                    raw = (root / clip["frameDirectory"] / f"{index:03d}.png").read_bytes()
                    chunks = []
                    offset = 8
                    while offset < len(raw):
                        length = struct.unpack(">I", raw[offset:offset + 4])[0]
                        kind = raw[offset + 4:offset + 8]
                        data = raw[offset + 8:offset + 8 + length]
                        chunks.append((kind, data))
                        offset += 12 + length
                    if index == 0:
                        output.write(chunk(b"IHDR", next(data for kind, data in chunks if kind == b"IHDR")))
                        output.write(chunk(b"acTL", struct.pack(">II", clip["frames"], 0 if clip["loop"] else 1)))
                    control = struct.pack(">IIIIIHHBB", sequence, asset["width"], asset["height"], 0, 0, clip["frameDurationsMs"][index], 1000, 0, 0)
                    output.write(chunk(b"fcTL", control))
                    sequence += 1
                    for kind, data in chunks:
                        if kind != b"IDAT":
                            continue
                        if index == 0:
                            output.write(chunk(b"IDAT", data))
                        else:
                            output.write(chunk(b"fdAT", struct.pack(">I", sequence) + data))
                            sequence += 1
                output.write(chunk(b"IEND", b""))
            with Image.open(destination) as animation:
                if animation.n_frames != clip["frames"]:
                    raise ValueError(f"{destination}: APNG frame count changed during encoding")
                if animation.size != (asset["width"], asset["height"]):
                    raise ValueError(f"{destination}: APNG dimensions changed during encoding")
            count += 1
    print(f"Encoded {count} APNG clips")


def package_zip(root):
    manifest = json.loads((root / "pack.json").read_text())
    pack_id = manifest["pack"]["id"]
    destination = root.parent / f"{pack_id}.zip"
    ignored_directories = {"node_modules", "__pycache__", "venv"}
    files = sorted(
        p for p in root.rglob("*")
        if p.is_file() and p.suffix != ".zip"
        and not any(part.startswith(".") or part in ignored_directories for part in p.relative_to(root).parts)
    )
    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for filename in files:
            archive_path = Path(pack_id) / filename.relative_to(root)
            info = zipfile.ZipInfo(archive_path.as_posix(), date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, filename.read_bytes(), compresslevel=9)
    with zipfile.ZipFile(destination) as archive:
        error = archive.testzip()
        if error:
            raise ValueError(f"ZIP CRC verification failed: {error}")
    print(f"Packaged {len(files)} files: {destination} ({destination.stat().st_size:,} bytes)")


def verify_apng(root):
    manifest = json.loads((root / "pack.json").read_text())
    for asset in manifest["assets"]:
        for clip in asset["clips"]:
            name = clip["apng"]
            with Image.open(root / name) as animation:
                assert animation.n_frames == clip["frames"], f"{name}: frame count"
                assert animation.size == (asset["width"], asset["height"]), f"{name}: dimensions"
                assert animation.info.get("loop") == (0 if clip["loop"] else 1), f"{name}: loop metadata"
                for index in range(animation.n_frames):
                    animation.seek(index)
                    expected_duration = clip["frameDurationsMs"][index]
                    assert abs(animation.info.get("duration", 0) - expected_duration) < 0.01, f"{name}: timing"
                    with Image.open(root / clip["frameDirectory"] / f"{index:03d}.png") as frame:
                        assert animation.convert("RGBA").tobytes() == frame.convert("RGBA").tobytes(), f"{name}: pixel mismatch"
    print("APNG frame count, timing, looping and RGBA pixels verified")


if __name__ == "__main__":
    commands = {"apng": export_apng, "zip": package_zip, "verify-apng": verify_apng}
    if len(sys.argv) != 3 or sys.argv[1] not in commands:
        raise SystemExit("Usage: python3 scripts/asset-packs/pack-tools.py <apng|zip|verify-apng> <pack-directory>")
    directory = Path(sys.argv[2]).resolve()
    commands[sys.argv[1]](directory)
