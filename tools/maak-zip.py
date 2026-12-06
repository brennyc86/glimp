"""Maakt de downloads (versie uit extensie/manifest.json):

  download/glimp-plugin-chrome-edge-brave-<versie>.zip  de browserplugin (inhoud van extensie/, bestanden in de root)
  download/glimp-app-web-<versie>.zip                   de web-app, om zelf op een webserver te zetten
                                                        (app/ plus de gedeelde bestanden uit extensie/, zelfde mappen)

Naamconventie voor later (zie AGENTS.md): glimp-<plugin|app>-<browser(s) of platform>-<versie>.<ext>, bv.
glimp-plugin-firefox-0.2.0.zip, glimp-plugin-safari-0.2.0.zip, glimp-app-android-0.1.0.apk.

Wie uitpakt krijgt een map met manifest.json erin; dezelfde zip kan ook naar de Chrome Web Store.
Het script ruimt oudere zips van deze soort op en zet de nieuwe naam en versie in index.html en README.md.
Gebruik: python3 tools/maak-zip.py
"""
import json
import pathlib
import re
import zipfile

SOORT = "glimp-plugin-chrome-edge-brave"

hier = pathlib.Path(__file__).resolve().parent
repo = hier.parent
bron = repo / "extensie"
downloads = repo / "download"
downloads.mkdir(exist_ok=True)

versie = json.loads((bron / "manifest.json").read_text(encoding="utf-8"))["version"]
naam = f"{SOORT}-{versie}.zip"
doel = downloads / naam
bestanden = sorted(p for p in bron.rglob("*") if p.is_file() and not p.name.startswith("."))

for oud in downloads.glob(f"{SOORT}-*.zip"):
    if oud.name != naam:
        oud.unlink()
        print(f"weg: download/{oud.name}")

with zipfile.ZipFile(doel, "w", zipfile.ZIP_DEFLATED) as z:
    for p in bestanden:
        info = zipfile.ZipInfo(p.relative_to(bron).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, p.read_bytes())

# Verwijzingen bijwerken: de bestandsnaam overal, en de zichtbare versie in <span class="versie">.
for pagina in ("index.html", "README.md"):
    pad = repo / pagina
    tekst = pad.read_text(encoding="utf-8")
    nieuw = re.sub(rf"{SOORT}-[0-9][0-9.]*?\.zip", naam, tekst)
    nieuw = re.sub(r'(<span class="versie">)[0-9.]+(</span>)', rf"\g<1>{versie}\g<2>", nieuw)
    if nieuw != tekst:
        pad.write_text(nieuw, encoding="utf-8")
        print(f"bijgewerkt: {pagina}")

print(f"download/{naam}: versie {versie}, {len(bestanden)} bestanden, {doel.stat().st_size} bytes")

# --- Web-app (zelf hosten) ---
APP_SOORT = "glimp-app-web"
app_naam = f"{APP_SOORT}-{versie}.zip"
app_doel = downloads / app_naam
GEDEELD = ["paneel.js", "diensten.js", "opmaak.js", "taal.js", "beeld.js", "zijpaneel.css", "iconen/zeppelin.svg"]
app_bestanden = [p for p in sorted((repo / "app").rglob("*")) if p.is_file() and not p.name.startswith(".")]
app_bestanden += [bron / g for g in GEDEELD]
app_bestanden += sorted((bron / "_locales").rglob("messages.json"))
app_bestanden += [repo / "logo.svg"]
for oud in downloads.glob(f"{APP_SOORT}-*.zip"):
    if oud.name != app_naam:
        oud.unlink()
        print(f"weg: download/{oud.name}")
leesmij = (
    "Glimp web-app " + versie + "\n\n"
    "Zet deze mappen zoals ze zijn op een webserver (https) en open /app/.\n"
    "app/ gebruikt ../extensie/ en ../logo.svg; de mappen moeten dus naast elkaar blijven staan.\n"
    "Openen als bestand (file://) werkt niet: browsers laden dan geen JavaScript-modules.\n"
    "Geen server-code nodig; alles draait in de browser. Bron: https://github.com/brennyc86/glimp\n"
)
with zipfile.ZipFile(app_doel, "w", zipfile.ZIP_DEFLATED) as z:
    info = zipfile.ZipInfo("LEESMIJ.txt", date_time=(2026, 1, 1, 0, 0, 0))
    info.external_attr = 0o644 << 16
    z.writestr(info, leesmij.encode("utf-8"), zipfile.ZIP_DEFLATED)
    for p in app_bestanden:
        info = zipfile.ZipInfo(p.relative_to(repo).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, p.read_bytes())
for pagina in ("README.md",):
    pad = repo / pagina
    tekst = pad.read_text(encoding="utf-8")
    nieuw = re.sub(rf"{APP_SOORT}-[0-9][0-9.]*?\.zip", app_naam, tekst)
    if nieuw != tekst:
        pad.write_text(nieuw, encoding="utf-8")
        print(f"bijgewerkt: {pagina}")
print(f"download/{app_naam}: {len(app_bestanden) + 1} bestanden, {app_doel.stat().st_size} bytes")
