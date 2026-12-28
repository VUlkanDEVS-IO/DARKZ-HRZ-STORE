#!/usr/bin/env python3
"""Copy curated Web model files into the native Godot project's res:// assets."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[2]
SOURCES = [
    (ROOT / "darkzblox/assets/polyhaven", ROOT / "r36s-client/assets/polyhaven"),
    (ROOT / "darkzblox/assets/kenney-blocky-characters", ROOT / "r36s-client/assets/kenney-blocky-characters"),
]
for source, destination in SOURCES:
    if not source.exists():
        raise SystemExit(f"Missing required asset cache: {source}")
    if destination.exists(): shutil.rmtree(destination)
    shutil.copytree(source, destination)
    print(f"Prepared {destination.relative_to(ROOT)}")
