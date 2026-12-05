"""Maakt glimp.zip van de map extensie/ (bestanden in de root van de zip).

Zo krijgt wie uitpakt een map met manifest.json erin, en is dezelfde zip te uploaden in de Chrome Web Store.
Gebruik: python3 tools/maak-zip.py
"""
import json
import pathlib
import zipfile

hier = pathlib.Path(__file__).resolve().parent
bron = hier.parent / "extensie"
doel = hier.parent / "glimp.zip"

versie = json.loads((bron / "manifest.json").read_text(encoding="utf-8"))["version"]
bestanden = sorted(p for p in bron.rglob("*") if p.is_file() and not p.name.startswith("."))

with zipfile.ZipFile(doel, "w", zipfile.ZIP_DEFLATED) as z:
    for p in bestanden:
        info = zipfile.ZipInfo(str(p.relative_to(bron)), date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, p.read_bytes())

print(f"{doel.name}: versie {versie}, {len(bestanden)} bestanden, {doel.stat().st_size} bytes")
