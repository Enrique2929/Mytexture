from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / "assets"
OUT.mkdir(parents=True, exist_ok=True)
S = 220

def canvas():
    im = Image.new("RGBA", (S, S), (255, 255, 255, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 4, S-5, S-5), radius=36, fill=(255, 255, 255, 255))
    return im, d

def save(name, drawfn):
    im, d = canvas()
    drawfn(im, d)
    im.save(OUT / name)

def angular(im,d):
    red=(221,0,49,255)
    d.polygon([(110,20),(23,192),(71,192),(110,112),(150,192),(198,192)],fill=red)
    d.polygon([(110,94),(89,143),(132,143)],fill=(255,255,255,255))

def ionic(im,d):
    blue=(56,128,255,255)
    d.ellipse((30,30,190,190),outline=blue,width=18)
    d.ellipse((74,74,146,146),fill=blue)
    d.ellipse((151,36,183,68),fill=(255,255,255,255))
    d.ellipse((157,42,177,62),fill=blue)

def capacitor(im,d):
    navy=(28,53,94,255); blue=(0,161,255,255)
    d.arc((30,27,192,193),55,305,fill=navy,width=27)
    d.rounded_rectangle((121,47,193,78),radius=14,fill=navy)
    d.rounded_rectangle((121,142,193,173),radius=14,fill=navy)
    d.ellipse((76,77,144,145),fill=blue)

def supabase(im,d):
    green=(62,207,142,255)
    d.polygon([(125,22),(55,124),(104,124),(78,198),(173,82),(122,82)],fill=green)
    d.polygon([(125,22),(122,82),(173,82)],fill=(33,158,113,255))

def gemini(im,d):
    blue=(66,133,244,255); purple=(153,89,255,255)
    pts=[(110,18),(130,86),(198,110),(130,132),(110,202),(88,132),(21,110),(88,86)]
    d.polygon(pts,fill=blue)
    d.polygon([(110,18),(130,86),(198,110),(130,132)],fill=purple)

def huggingface(im,d):
    yellow=(255,196,61,255); dark=(74,57,43,255)
    d.ellipse((27,27,193,193),fill=yellow)
    d.ellipse((67,91,85,109),fill=dark); d.ellipse((135,91,153,109),fill=dark)
    d.arc((65,91,155,157),10,170,fill=dark,width=9)
    d.arc((24,81,72,145),170,280,fill=dark,width=8)
    d.arc((148,81,196,145),260,10,fill=dark,width=8)

def mediapipe(im,d):
    teal=(24,160,144,255); navy=(37,61,86,255)
    d.line([(54,73),(109,43),(165,78),(149,146),(83,171),(54,73)],fill=navy,width=12,joint="curve")
    for x,y,c,r in [(54,73,teal,23),(109,43,navy,25),(165,78,teal,23),(149,146,navy,23),(83,171,teal,22)]:
        d.ellipse((x-r,y-r,x+r,y+r),fill=c,outline=(255,255,255,255),width=5)

def stripe(im,d):
    blue=(99,91,255,255)
    d.polygon([(38,61),(170,30),(182,62),(72,88),(66,104),(170,80),(180,112),(73,139),(68,153),(171,127),(182,158),(45,191),(34,159),(139,133),(145,118),(45,143),(35,112),(142,86),(147,71),(48,96)],fill=blue)

def osm(im,d):
    d.rectangle((35,35,103,105),fill=(130,190,88,255))
    d.rectangle((111,35,186,92),fill=(156,214,229,255))
    d.rectangle((111,100,184,183),fill=(244,207,94,255))
    d.rectangle((35,113,103,183),fill=(223,114,86,255))
    d.line([(105,22),(105,197)],fill=(255,255,255,255),width=12)
    d.line([(24,108),(196,108)],fill=(255,255,255,255),width=12)

for name, fn in [
    ("angular.png", angular), ("ionic.png", ionic), ("capacitor.png", capacitor),
    ("supabase.png", supabase), ("gemini.png", gemini), ("huggingface.png", huggingface),
    ("mediapipe.png", mediapipe), ("stripe.png", stripe), ("openstreetmap.png", osm),
]:
    save(name, fn)
