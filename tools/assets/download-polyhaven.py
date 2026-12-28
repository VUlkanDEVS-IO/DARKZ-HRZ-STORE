#!/usr/bin/env python3
"""Fetch reviewed 1K glTF assets from Poly Haven into the DARKZBLOX repo.

Poly Haven's public API requires a unique, descriptive User-Agent. This script
runs in GitHub Actions (not in the browser) and stores each model with all of
its external buffers and textures so Web and R36S can load the same files offline.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[2]
CATALOG = ROOT / "darkzblox/assets/catalog.json"
OUTPUT = ROOT / "darkzblox/assets/polyhaven"
USER_AGENT = (
    "DARKZBLOX/0.3 (+https://github.com/VUlkanDEVS-IO/DARKZ-HRZ-STORE; "
    "maintained CC0 asset cache; contact: github repository issues)"
)
MAX_FILE_BYTES = 48 * 1024 * 1024
MAX_ASSET_BYTES = 96 * 1024 * 1024
MAX_TOTAL_BYTES = 128 * 1024 * 1024
ALLOWED_HOSTS = {"api.polyhaven.com", "cdn.polyhaven.com", "dl.polyhaven.org"}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()

def image_max_dimension(data: bytes, filename: str) -> int:
    """Read common image dimensions without pulling a heavyweight imaging stack."""
    suffix = Path(filename).suffix.lower()
    if suffix == ".png" and len(data) >= 24 and data[:8] == b"\x89PNG\r\n\x1a\n":
        return max(int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big"))
    if suffix in {".jpg", ".jpeg"} and data[:2] == b"\xff\xd8":
        index = 2
        while index + 9 < len(data):
            if data[index] != 0xFF:
                index += 1
                continue
            marker = data[index + 1]
            index += 2
            if marker in {0xD8, 0xD9} or 0xD0 <= marker <= 0xD7:
                continue
            if index + 2 > len(data):
                break
            length = int.from_bytes(data[index:index + 2], "big")
            if length < 2 or index + length > len(data):
                break
            if marker in {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF} and length >= 7:
                height = int.from_bytes(data[index + 3:index + 5], "big")
                width = int.from_bytes(data[index + 5:index + 7], "big")
                return max(width, height)
            index += length
    if suffix == ".webp" and len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        chunk = data[12:16]
        if chunk == b"VP8X":
            width = 1 + int.from_bytes(data[24:27], "little")
            height = 1 + int.from_bytes(data[27:30], "little")
            return max(width, height)
    # Unknown or unparsed map format: fail closed against the conservative 1K budget.
    return 1024


def safe_relative_path(value: str) -> Path:
    normalized = str(value).replace("\\", "/")
    while normalized.startswith("./"):
        normalized = normalized[2:]
    parsed = PurePosixPath(urllib.parse.unquote(normalized))
    if parsed.is_absolute() or not parsed.parts or any(part in ("", ".", "..") for part in parsed.parts):
        raise ValueError(f"Unsafe asset path: {value!r}")
    if any(not re.fullmatch(r"[A-Za-z0-9_. @()+-]{1,160}", part) for part in parsed.parts):
        raise ValueError(f"Unsupported characters in asset path: {value!r}")
    return Path(*parsed.parts)


def fetch(url: str, *, retries: int = 3) -> bytes:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
        raise ValueError(f"Refusing unexpected Poly Haven URL: {url}")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,*/*"})
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                final = urllib.parse.urlparse(response.geturl())
                if final.scheme != "https" or final.hostname not in ALLOWED_HOSTS:
                    raise ValueError(f"Unexpected redirect target: {response.geturl()}")
                data = response.read(MAX_FILE_BYTES + 1)
                if len(data) > MAX_FILE_BYTES:
                    raise ValueError(f"File too large (> {MAX_FILE_BYTES} bytes): {url}")
                return data
        except Exception as exc:  # retry transient API/CDN errors only
            last_error = exc
            if attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))
    assert last_error is not None
    raise last_error


def resolve_include(uri: str, includes: dict[str, object]) -> str:
    if uri in includes:
        return uri
    basename = PurePosixPath(uri).name
    matches = [key for key in includes if PurePosixPath(key).name == basename]
    if len(matches) == 1:
        return matches[0]
    raise ValueError(f"Could not resolve glTF external resource {uri!r}")


def import_asset(asset: dict[str, object]) -> tuple[dict[str, object], int]:
    source_id = str(asset.get("sourceId", ""))
    if not re.fullmatch(r"[A-Za-z0-9_+-]{1,80}", source_id):
        raise ValueError(f"Invalid Poly Haven sourceId: {source_id!r}")
    api_url = f"https://api.polyhaven.com/files/{urllib.parse.quote(source_id, safe='')}"
    manifest = json.loads(fetch(api_url).decode("utf-8"))
    variants = manifest.get("gltf") or {}
    variant = variants.get("1k") or variants.get("2k")
    if not isinstance(variant, dict) or not isinstance(variant.get("gltf"), dict):
        raise ValueError(f"No glTF package found for {source_id}")
    gltf_entry = variant["gltf"]
    model_url = str(gltf_entry.get("url", ""))
    includes = gltf_entry.get("include") or {}
    if not isinstance(includes, dict):
        raise ValueError(f"Invalid glTF includes for {source_id}")

    destination = OUTPUT / source_id
    if destination.exists():
        shutil.rmtree(destination)
    destination.mkdir(parents=True, exist_ok=True)

    model_data = fetch(model_url)
    document = json.loads(model_data.decode("utf-8"))
    downloaded: list[dict[str, object]] = []
    model_hash = sha256(model_data)
    texture_max_dimension = 1
    asset_bytes = len(model_data)

    # Download the include list as declared by the Poly Haven manifest.
    for relative_uri, entry in includes.items():
        relative = safe_relative_path(str(relative_uri))
        url = entry.get("url") if isinstance(entry, dict) else entry
        if not isinstance(url, str) or not url:
            raise ValueError(f"Missing include URL for {source_id}:{relative_uri}")
        data = fetch(url)
        asset_bytes += len(data)
        if asset_bytes > MAX_ASSET_BYTES:
            raise ValueError(f"Asset {source_id} exceeds {MAX_ASSET_BYTES} byte budget")
        output_file = destination / relative
        output_file.parent.mkdir(parents=True, exist_ok=True)
        output_file.write_bytes(data)
        downloaded.append({"path": relative.as_posix(), "bytes": len(data), "sha256": sha256(data)})
        if relative.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
            texture_max_dimension = max(texture_max_dimension, image_max_dimension(data, relative.name))

    # Normalize URI references to the relative paths we actually materialized.
    for collection in (document.get("buffers") or [], document.get("images") or []):
        for item in collection:
            uri = item.get("uri")
            if uri:
                item["uri"] = resolve_include(str(uri), includes)

    # Reject external/data references in the final glTF document.
    for collection in (document.get("buffers") or [], document.get("images") or []):
        for item in collection:
            uri = item.get("uri")
            if uri and (str(uri).startswith(("http:", "https:", "file:")) or ".." in PurePosixPath(urllib.parse.unquote(str(uri))).parts):
                raise ValueError(f"Non-local resource reference remained in {source_id}: {uri}")

    model_path = destination / "model.gltf"
    model_payload = (json.dumps(document, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    model_path.write_bytes(model_payload)
    downloaded.insert(0, {"path": "model.gltf", "bytes": len(model_payload), "sha256": sha256(model_payload)})
    dimensions_mm = asset.get("dimensionsMm") or [0, 0, 0]
    dimensions_m = [round(float(value) / 1000.0, 6) for value in dimensions_mm]
    model_hash = next(item["sha256"] for item in downloaded if item["path"] == "model.gltf")
    metadata = {
        "id": asset.get("id"),
        "sourceId": source_id,
        "name": asset.get("name"),
        "author": asset.get("author"),
        "license": "CC0-1.0",
        "sourceUrl": asset.get("sourcePage"),
        "sourcePage": asset.get("sourcePage"),
        "format": "gltf",
        "quality": "1k",
        "units": "meters",
        "sourceUnits": "millimeters",
        "runtimeScale": 0.001,
        "dimensions": dimensions_m,
        "dimensionsMm": dimensions_mm,
        "triangles": int(asset.get("polycount") or 0),
        "textureMaxDimension": texture_max_dimension,
        "sha256": model_hash,
        "attribution": "",
        "reviewStatus": "approved",
        "files": downloaded,
        "totalBytes": sum(int(item["bytes"]) for item in downloaded),
    }
    (destination / "asset.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = int(metadata["totalBytes"])
    if total > MAX_ASSET_BYTES:
        raise ValueError(f"Final asset {source_id} exceeds size budget")
    return metadata, total


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    assets = [item for item in data.get("assets", []) if item.get("sourceId") and str(item.get("license", "CC0-1.0")).startswith("CC0")]
    if not assets:
        raise SystemExit("No reviewed CC0 Poly Haven assets were found in the catalog.")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    total = 0
    imported: list[dict[str, object]] = []
    for asset in assets:
        metadata, size = import_asset(asset)
        total += size
        if total > MAX_TOTAL_BYTES:
            raise SystemExit(f"Combined Poly Haven package exceeds {MAX_TOTAL_BYTES} bytes")
        asset["assetPath"] = f"assets/polyhaven/{metadata['sourceId']}/model.gltf"
        asset["license"] = "CC0-1.0"
        asset["runtimeScale"] = 0.001
        asset["units"] = "meters"
        asset["dimensions"] = metadata["dimensions"]
        asset["triangles"] = metadata["triangles"]
        asset["textureMaxDimension"] = metadata["textureMaxDimension"]
        asset["sha256"] = metadata["sha256"]
        asset["reviewStatus"] = "approved"
        asset["downloadedBytes"] = size
        asset["filesSha256"] = {str(file["path"]): str(file["sha256"]) for file in metadata["files"]}
        asset["sha256"] = str(metadata["sha256"])
        asset["textureMaxDimension"] = int(metadata["textureMaxDimension"])
        imported.append(metadata)
    data["assetCache"] = {
        "generatedBy": "tools/assets/download-polyhaven.py",
        "userAgent": USER_AGENT,
        "totalBytes": total,
        "assets": imported,
    }
    CATALOG.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {len(imported)} CC0 glTF assets ({total:,} bytes).")


if __name__ == "__main__":
    main()
