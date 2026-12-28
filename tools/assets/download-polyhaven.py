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
MAX_TOTAL_BYTES = 420 * 1024 * 1024
ALLOWED_HOSTS = {"api.polyhaven.com", "cdn.polyhaven.com", "dl.polyhaven.org"}


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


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
    metadata = {
        "id": asset.get("id"),
        "sourceId": source_id,
        "name": asset.get("name"),
        "author": asset.get("author"),
        "license": "CC0-1.0",
        "sourcePage": asset.get("sourcePage"),
        "format": "gltf",
        "quality": "1k",
        "units": "millimeters",
        "runtimeScale": 0.001,
        "dimensionsMm": asset.get("dimensionsMm"),
        "triangles": asset.get("polycount"),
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
        asset["downloadedBytes"] = size
        asset["filesSha256"] = {str(file["path"]): str(file["sha256"]) for file in metadata["files"]}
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
