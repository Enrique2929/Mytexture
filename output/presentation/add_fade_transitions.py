from pathlib import Path
import os
import zipfile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "tmp" / "presentations" / "mytexture" / "candidate.pptx"
TARGET = Path(__file__).resolve().parent / "MyTexture_Presentacion_Proyecto.pptx"
TEMP = TARGET.with_name(TARGET.stem + ".tmp.pptx")
NEEDLE = b"</p:cSld></p:sld>"
REPLACEMENT = b'</p:cSld><p:transition spd="med" advClick="1"><p:fade/></p:transition></p:sld>'

if not SOURCE.is_file():
    raise SystemExit(f"No se encontró el PPTX fuente: {SOURCE}")

slide_names = []
with zipfile.ZipFile(SOURCE, "r") as src:
    with zipfile.ZipFile(TEMP, "w", compression=zipfile.ZIP_DEFLATED) as dst:
        for item in src.infolist():
            data = src.read(item.filename)
            if item.filename.startswith("ppt/slides/slide") and item.filename.endswith(".xml"):
                if NEEDLE not in data:
                    raise SystemExit(f"No se pudo localizar el cierre OOXML esperado en {item.filename}")
                data = data.replace(NEEDLE, REPLACEMENT, 1)
                slide_names.append(item.filename)
            dst.writestr(item, data)

if len(slide_names) != 18:
    TEMP.unlink(missing_ok=True)
    raise SystemExit(f"Se esperaban 18 diapositivas y se encontraron {len(slide_names)}")

with zipfile.ZipFile(TEMP, "r") as check:
    corrupt = check.testzip()
    if corrupt:
        TEMP.unlink(missing_ok=True)
        raise SystemExit(f"Archivo ZIP dañado: {corrupt}")
    for slide in slide_names:
        xml = check.read(slide)
        if b"<p:transition spd=\"med\" advClick=\"1\"><p:fade/></p:transition>" not in xml:
            TEMP.unlink(missing_ok=True)
            raise SystemExit(f"No se encontró la transición fade en {slide}")

os.replace(TEMP, TARGET)
print(f"Presentación guardada con fade en {TARGET} ({len(slide_names)} diapositivas)")
