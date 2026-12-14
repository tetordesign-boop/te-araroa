"""Phone-like photos for the bench: 4000 x 3000 JPEGs (a few MB, like an iPhone's) with the date and the GPS
position in their EXIF, as the Carnet reads them to place each photo on the trail. Usage: photos.py OUT_DIR"""
import os, sys, random, datetime
from PIL import Image, ImageDraw, ImageFilter
import piexif

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
random.seed(7)
# along the Queen Charlotte Track (lng, lat)
spots = [(174.106, -41.142), (174.083, -41.163), (174.051, -41.187), (174.012, -41.212), (173.98, -41.24)]
now = datetime.datetime.now()

def deg(v):
    v = abs(v); d = int(v); m = int((v - d) * 60); s = round(((v - d) * 60 - m) * 60 * 100)
    return ((d, 1), (m, 1), (s, 100))

for i, (lng, lat) in enumerate(spots):
    w, h = (4032, 3024) if i % 2 == 0 else (3024, 4032)
    im = Image.new("RGB", (w // 8, h // 8))
    d = ImageDraw.Draw(im)
    top = (random.randint(60, 140), random.randint(120, 190), random.randint(200, 250))
    for y in range(h // 8):
        t = y / (h // 8)
        d.line([(0, y), (w // 8, y)], fill=tuple(int(top[k] * (1 - t) + (40, 90, 50)[k] * t) for k in range(3)))
    for _ in range(40):
        x, y, r = random.randint(0, w // 8), random.randint(h // 16, h // 8), random.randint(5, 60)
        d.ellipse([x - r, y - r, x + r, y + r], fill=(random.randint(20, 80), random.randint(70, 140), random.randint(30, 80)))
    d.text((20, 20), f"Bench photo {i + 1}", fill=(255, 255, 255))
    im = im.resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1))
    # grain, so the file weighs what a real photo does
    noise = Image.effect_noise((w, h), 28).convert("RGB")
    im = Image.blend(im, noise, 0.12)
    when = (now - datetime.timedelta(hours=5 - i)).strftime("%Y:%m:%d %H:%M:%S").encode()
    exif = {
        "0th": {piexif.ImageIFD.Make: b"Apple", piexif.ImageIFD.Model: b"iPhone 16 Pro"},
        "Exif": {piexif.ExifIFD.DateTimeOriginal: when},
        "GPS": {piexif.GPSIFD.GPSLatitudeRef: b"S" if lat < 0 else b"N", piexif.GPSIFD.GPSLatitude: deg(lat),
                piexif.GPSIFD.GPSLongitudeRef: b"E" if lng > 0 else b"W", piexif.GPSIFD.GPSLongitude: deg(lng)},
    }
    p = os.path.join(out, f"photo-{i + 1}.jpg")
    im.save(p, "JPEG", quality=92, exif=piexif.dump(exif))
    print(p, os.path.getsize(p) // 1024, "kB")
