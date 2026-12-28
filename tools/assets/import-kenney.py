#!/usr/bin/env python3
"""Download and safely unpack the official Kenney Blocky Characters CC0 pack."""
from __future__ import annotations
import hashlib
import json
import shutil
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "tools/assets/kenney-source.json"
WEB_OUT = ROOT / "darkzblox/assets/kenney-blocky-characters"
TEMP = ROOT / ".cache/kenney-blocky-characters.zip"
ALLOWED = {".glb", ".gltf", ".bin", ".png", ".jpg", ".jpeg", ".webp", ".obj", ".fbx"}
MAX_ARCHIVE = 32 * 1024 * 1024
MAX_EXTRACTED = 64 * 1024 * 1024
ZIP_SIGNATURES = (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")


def download_official_pack(source: dict[str, object]) -> tuple[bytes, str]:
    urls = [str(source["downloadUrl"]), *[str(url) for url in source.get("fallbackDownloadUrls", [])]]
    failures: list[str] = []
    for url in urls:
        if not url.startswith("https://kenney.nl/"):
            failures.append(f"blocked non-official URL: {url}")
            continue
        request = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 DARKZBLOX-CC0-import/1.0",
            "Referer": str(source["sourcePage"]),
            "Origin": "https://kenney.nl",
            "Accept": "application/zip,application/octet-stream,application/x-zip-compressed,*/*;q=0.8",
        })
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                payload = response.read(MAX_ARCHIVE + 1)
                content_type = response.headers.get("Content-Type", "unknown")
                final_host = urlparse(response.geturl()).hostname
        except Exception as exc:
            failures.append(f"{url}: {type(exc).__name__}: {exc}")
            continue
        if final_host not in {"kenney.nl", "www.kenney.nl"}:
            failures.append(f"{url}: unexpected redirect host {final_host!r}")
            continue
        if len(payload) > MAX_ARCHIVE:
            failures.append(f"{url}: archive exceeds {MAX_ARCHIVE} bytes")
            continue
        if payload.startswith(ZIP_SIGNATURES):
            return payload, url
        sample = payload[:160].decode("utf-8", errors="replace").replace("\n", " ").replace("\r", " ")
        failures.append(f"{url}: expected ZIP, received Content-Type={content_type}; body starts {sample!r}")
    raise SystemExit("Official Kenney download did not return a ZIP archive. " + " | ".join(failures))


def main() -> None:
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    archive, source_download = download_official_pack(source)
    TEMP.parent.mkdir(parents=True, exist_ok=True)
    TEMP.write_bytes(archive)
    archive_hash = hashlib.sha256(archive).hexdigest()
    for output in (WEB_OUT,):
        if output.exists(): shutil.rmtree(output)
        output.mkdir(parents=True, exist_ok=True)

    total = 0
    files: list[dict[str, object]] = []
    with zipfile.ZipFile(TEMP) as zipped:
        for item in zipped.infolist():
            normalized_name = item.filename.replace("\\", "/")
            path = PurePosixPath(normalized_name)
            drive_prefix = bool(path.parts and len(path.parts[0]) >= 2 and path.parts[0][1] == ":")
            if path.is_absolute() or drive_prefix or any(":" in part for part in path.parts) or any(part in ("", ".", "..") for part in path.parts):
                raise SystemExit(f"Unsafe ZIP member: {item.filename}")
            if item.is_dir():
                continue
            suffix = Path(item.filename).suffix.lower()
            if suffix not in ALLOWED:
                continue
            # ZIP symlink entries are not regular files; reject rather than follow.
            if (item.external_attr >> 16) & 0o170000 == 0o120000:
                raise SystemExit(f"Refusing symlink in Kenney ZIP: {item.filename}")
            total += item.file_size
            if total > MAX_EXTRACTED:
                raise SystemExit("Kenney extracted assets exceed 64 MiB budget")
            payload = zipped.read(item)
            for output in (WEB_OUT,):
                target = output.joinpath(*path.parts)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)
            files.append({
                "path": path.as_posix(), "format": suffix[1:], "bytes": len(payload),
                "sha256": hashlib.sha256(payload).hexdigest(),
            })

    models = [file for file in files if file["format"] in {"glb", "gltf"}]
    if not models:
        raise SystemExit("Kenney package contains no GLB/glTF models usable by the avatar pipeline")
    license_text = """# Kenney Blocky Characters — CC0 1.0\n\nAuthor: Kenney\nOfficial source: https://kenney.nl/assets/blocky-characters\nLicense: CC0 1.0 Universal — https://creativecommons.org/publicdomain/zero/1.0/\n\nThis pack was downloaded through the free official download path. The pack's CC0 declaration permits reuse; keep this provenance record with the assets.\n"""
    manifest = {
        "name": "Kenney Blocky Characters", "version": source.get("version", "2.0"),
        "author": "Kenney", "license": "CC0-1.0", "licenseUrl": source["licenseUrl"],
        "sourcePage": source["sourcePage"], "sourceDownload": source_download,
        "archiveSha256": archive_hash, "archiveBytes": len(archive),
        "extractedBytes": total, "fileCount": len(files), "modelCount": len(models),
        "models": models, "files": files,
    }
    for output in (WEB_OUT,):
        (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (output / "LICENSE.md").write_text(license_text, encoding="utf-8")
    TEMP.unlink(missing_ok=True)
    print(f"Imported {len(models)} GLB/glTF models and {len(files)} CC0 files ({total:,} bytes). SHA256={archive_hash}")


if __name__ == "__main__":
    main()
