from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

folder = Path(__file__).resolve().parent / "render-final-90"
pages = sorted(folder.glob("page-*.png"), key=lambda p: int(p.stem.split("-")[-1]))
tile_w, tile_h, label_h = 340, 440, 28
cols, rows = 3, 4
font = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 14)

for start in range(0, len(pages), cols * rows):
    batch = pages[start : start + cols * rows]
    sheet = Image.new("RGB", (cols * tile_w, rows * (tile_h + label_h)), "#E7EEEC")
    draw = ImageDraw.Draw(sheet)
    for offset, path in enumerate(batch):
        page_no = int(path.stem.split("-")[-1])
        img = Image.open(path).convert("RGB")
        img.thumbnail((tile_w - 18, tile_h - 10), Image.Resampling.LANCZOS)
        x = (offset % cols) * tile_w
        y = (offset // cols) * (tile_h + label_h)
        draw.text((x + 10, y + 6), f"PÁGINA {page_no:02d}", fill="#123F4B", font=font)
        sheet.paste(img, (x + (tile_w - img.width) // 2, y + label_h))
    name = f"contact-sheet-{start // (cols * rows) + 1:02d}.jpg"
    sheet.save(folder / name, quality=88, optimize=True)
    print(folder / name)

admin_pages = [p for p in pages if 43 <= int(p.stem.split("-")[-1]) <= 53]
admin_cols, admin_rows = 4, 3
admin_sheet = Image.new("RGB", (admin_cols * tile_w, admin_rows * (tile_h + label_h)), "#E7EEEC")
admin_draw = ImageDraw.Draw(admin_sheet)
for offset, path in enumerate(admin_pages):
    page_no = int(path.stem.split("-")[-1])
    img = Image.open(path).convert("RGB")
    img.thumbnail((tile_w - 18, tile_h - 10), Image.Resampling.LANCZOS)
    x = (offset % admin_cols) * tile_w
    y = (offset // admin_cols) * (tile_h + label_h)
    admin_draw.text((x + 10, y + 6), f"PÁGINA {page_no:02d}", fill="#123F4B", font=font)
    admin_sheet.paste(img, (x + (tile_w - img.width) // 2, y + label_h))
admin_path = folder / "administracion-11-capturas.jpg"
admin_sheet.save(admin_path, quality=90, optimize=True)
print(admin_path)
