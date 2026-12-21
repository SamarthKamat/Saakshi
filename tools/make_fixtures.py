"""Generate the synthetic demo photos used by Saakshi's demo, tests and evaluation.

Everything here is drawn from scratch (no real consumer data, no scraped images):
meter nameplates with Code128 barcodes, seven-segment LCD displays, a seal, a meter
board, a consumer acknowledgement slip, roof photos and an electricity bill with a QR code.
Stress variants (blur, glare, darkness) are derived from the clean images.

Run:  python tools/make_fixtures.py   (writes web/public/fixtures/*.jpg and manifest.json)
"""
import io
import json
import math
import os
import random

import barcode
import numpy as np
import qrcode
from barcode.writer import ImageWriter
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(__file__), '..', 'web', 'public', 'fixtures')
os.makedirs(OUT, exist_ok=True)
W, H = 960, 720
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONT_B = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
rng = random.Random(7)
np_rng = np.random.default_rng(7)


def font(size, bold=False, mono=False):
    return ImageFont.truetype(MONO if mono else (FONT_B if bold else FONT), size)


def noise(img, sigma=4.0):
    a = np.asarray(img).astype(np.float32)
    a += np_rng.normal(0, sigma, a.shape)
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def vignette(img, strength=0.18):
    a = np.asarray(img).astype(np.float32)
    h, w = a.shape[:2]
    y, x = np.ogrid[:h, :w]
    d = np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2) / math.sqrt(2)
    a *= (1 - strength * d ** 2)[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def gradient_bg(c1, c2):
    a = np.zeros((H, W, 3), np.float32)
    for i in range(3):
        a[..., i] = np.linspace(c1[i], c2[i], H)[:, None]
    return Image.fromarray(a.astype(np.uint8))


def code128(text, module=4, height=100, paper=(236, 234, 226)):
    """Code128 at a whole number of pixels per module, printed on label paper (not pure white)."""
    buf = io.BytesIO()
    barcode.get('code128', text, writer=ImageWriter()).write(buf, {'module_width': module * 0.1, 'module_height': height / 10, 'quiet_zone': 3, 'write_text': False, 'dpi': 254})
    buf.seek(0)
    a = np.asarray(Image.open(buf).convert('L')).astype(np.float32) / 255.0
    rgb = np.stack([a * c for c in paper], axis=-1)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))


# ---- seven-segment LCD -------------------------------------------------------
SEG = {'0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', ' ': ''}


def seg_polys(x, y, w, h, t):
    g = max(2, t // 4)
    hw, hh = w, h / 2
    def hbar(cx0, cy):
        return [(cx0 + g + t / 2, cy), (cx0 + g + t, cy - t / 2), (cx0 + hw - g - t, cy - t / 2), (cx0 + hw - g - t / 2, cy), (cx0 + hw - g - t, cy + t / 2), (cx0 + g + t, cy + t / 2)]
    def vbar(cx, cy0, cy1):
        return [(cx, cy0 + g + t / 2), (cx + t / 2, cy0 + g + t), (cx + t / 2, cy1 - g - t), (cx, cy1 - g - t / 2), (cx - t / 2, cy1 - g - t), (cx - t / 2, cy0 + g + t)]
    return {
        'a': hbar(x, y + t / 2), 'g': hbar(x, y + hh), 'd': hbar(x, y + h - t / 2),
        'f': vbar(x + t / 2, y, y + hh), 'b': vbar(x + hw - t / 2, y, y + hh),
        'e': vbar(x + t / 2, y + hh, y + h), 'c': vbar(x + hw - t / 2, y + hh, y + h),
    }


def draw_lcd(d, box, text, digit_h=120, on=(38, 44, 40), ghost=(168, 178, 160), bg=(186, 197, 176), label='kWh'):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, radius=10, fill=bg, outline=(70, 74, 70), width=6)
    dw, t, pitch = int(digit_h * 0.52), max(8, digit_h // 9), int(digit_h * 0.72)
    chars = [c for c in text if c != '.']
    dots = []
    k = 0
    for c in text:
        if c == '.':
            dots.append(k - 1)
        else:
            k += 1
    total = pitch * len(chars)
    sx = x0 + (x1 - x0 - total) // 2 + (pitch - dw) // 2
    sy = y0 + (y1 - y0 - digit_h) // 2 + 10
    for i, c in enumerate(chars):
        polys = seg_polys(sx + i * pitch, sy, dw, digit_h, t)
        for s, p in polys.items():
            d.polygon(p, fill=on if s in SEG[c] else ghost)
        if i in dots:
            r = t * 0.6
            cx, cy = sx + i * pitch + dw + (pitch - dw) / 2, sy + digit_h - r
            d.rectangle([cx - r, cy - r, cx + r, cy + r], fill=on)
    if label:
        d.text((x1 - 90, y0 + 16), label, fill=on, font=font(26, bold=True))


def meter_body(color=(214, 214, 206)):
    img = gradient_bg((96, 104, 100), (62, 68, 66))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([110, 30, 850, 700], radius=40, fill=color, outline=(150, 150, 142), width=4)
    return img, d


def save(img, name, q=88):
    img.save(os.path.join(OUT, name), quality=q)


manifest = {}


def add(name, req, truth, note):
    manifest[name] = {'req': req, 'truth': truth, 'note': note}


# 1. old meter nameplate ------------------------------------------------------
def nameplate(serial, name, year='2016'):
    img, d = meter_body((222, 220, 210))
    d.rectangle([170, 110, 790, 610], fill=(236, 234, 226), outline=(120, 120, 112), width=3)
    d.text((200, 135), 'SINGLE PHASE STATIC ENERGY METER', fill=(30, 30, 30), font=font(26, bold=True))
    d.text((200, 185), '240 V   5-30 A   50 Hz   Class 1.0', fill=(40, 40, 40), font=font(24))
    d.text((200, 230), '3200 imp/kWh      IS 13779', fill=(40, 40, 40), font=font(24))
    d.text((200, 290), 'Sr. No.', fill=(40, 40, 40), font=font(28))
    d.text((330, 280), serial, fill=(10, 10, 10), font=font(46, bold=True, mono=True))
    bc = code128(serial, module=4, height=110)
    img.paste(bc, (200 + (560 - bc.width) // 2, 360))
    d.text((200, 520), f'Mfg. {year}   Property of DISCOM (demo)', fill=(60, 60, 60), font=font(22))
    img = vignette(noise(img, 3.5))
    save(img, name)


nameplate('EM418762', 'sm_old_label.jpg')
add('sm_old_label.jpg', 'old_meter_label', {'old_meter_serial': 'EM418762'}, 'Old meter nameplate (Code128 barcode)')
nameplate('EM901355', 'sm_wrong_label.jpg', '2018')
add('sm_wrong_label.jpg', 'old_meter_label', {'old_meter_serial': 'EM901355'}, 'Nameplate of a different meter (wrong address)')


# 2. old meter display --------------------------------------------------------
def display(text, name, digit_h=130, glare=False, blur=0, dark=False):
    img, d = meter_body()
    d.text((200, 70), 'ENERGY METER  1P 2W', fill=(50, 50, 50), font=font(28, bold=True))
    draw_lcd(d, (190, 210, 770, 470), text, digit_h=digit_h)
    d.ellipse([440, 540, 520, 620], fill=(180, 30, 30))  # pulse LED
    d.text((540, 560), 'CAL', fill=(60, 60, 60), font=font(22))
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    if glare:
        g = Image.new('L', (W, H), 0)
        ImageDraw.Draw(g).ellipse([300, 180, 720, 420], fill=255)
        g = g.filter(ImageFilter.GaussianBlur(28))
        white = Image.new('RGB', (W, H), (255, 255, 255))
        img = Image.composite(white, img, g.point(lambda v: min(255, int(v * 1.6))))
    if dark:
        img = Image.fromarray((np.asarray(img).astype(np.float32) * 0.17).astype(np.uint8))
    img = vignette(noise(img, 2.0 if blur else 3.0))
    save(img, name)


display('04527', 'sm_old_display.jpg')
add('sm_old_display.jpg', 'old_meter_display', {'old_reading': 4527}, 'Old meter LCD showing 04527 kWh')
display('04527', 'sm_old_display_blur.jpg', blur=7)
add('sm_old_display_blur.jpg', 'old_meter_display', {'old_reading': 4527}, 'Same display, motion-blurred (stress)')
display('04527', 'sm_old_display_glare.jpg', glare=True)
add('sm_old_display_glare.jpg', 'old_meter_display', {'old_reading': 4527}, 'Same display with glare (stress)')
display('04527', 'sm_old_display_dark.jpg', dark=True)
add('sm_old_display_dark.jpg', 'old_meter_display', {'old_reading': 4527}, 'Same display in a dark meter room (stress)')
display('03861', 'sm_low_display.jpg')
add('sm_low_display.jpg', 'old_meter_display', {'old_reading': 3861}, 'A reading below the last bill (unseen test)')


# 3. meter board --------------------------------------------------------------
def board(name, damaged=False, earth=True):
    img = gradient_bg((150, 140, 120), (120, 110, 92))
    d = ImageDraw.Draw(img)
    for i in range(0, W, 48):  # brick wall
        for j in range(0, H, 32):
            off = 24 if (j // 32) % 2 else 0
            d.rectangle([i + off, j, i + off + 44, j + 28], outline=(110, 92, 74), width=2)
    d.rectangle([250, 120, 710, 640], fill=(70, 70, 66), outline=(40, 40, 38), width=6)  # board
    d.rounded_rectangle([360, 190, 600, 470], radius=18, fill=(214, 214, 206), outline=(140, 140, 132), width=3)  # meter
    d.rectangle([400, 240, 560, 320], fill=(186, 197, 176), outline=(70, 74, 70), width=3)
    d.line([(0, 80), (200, 110), (330, 170), (420, 470), (430, 560)], fill=(18, 18, 18), width=22)  # service cable
    if damaged:
        d.line([(170, 100), (230, 120)], fill=(200, 120, 50), width=10)
        d.ellipse([150, 80, 250, 140], outline=(30, 25, 20), width=6)
        d.text((60, 140), 'burnt', fill=(30, 20, 10), font=font(20))
    d.line([(530, 470), (540, 560)], fill=(20, 20, 20), width=14)  # outgoing
    if earth:
        d.line([(600, 420), (680, 420), (680, 700)], fill=(40, 140, 60), width=10)
        d.ellipse([588, 408, 612, 432], fill=(200, 180, 80))
    img = vignette(noise(img, 3.5))
    save(img, name)


board('sm_meter_board.jpg')
add('sm_meter_board.jpg', 'meter_board', {}, 'Meter board with service cable and earth wire')


# 4. new smart meter ----------------------------------------------------------
def smart_meter(serial, reading, name):
    img, d = meter_body((232, 232, 228))
    d.text((180, 60), 'SMART METER  1P  NB-IoT', fill=(20, 60, 110), font=font(28, bold=True))
    draw_lcd(d, (190, 120, 770, 350), reading, digit_h=110)
    d.text((200, 395), 'S/N', fill=(40, 40, 40), font=font(26))
    d.text((270, 385), serial, fill=(10, 10, 10), font=font(42, bold=True, mono=True))
    bc = code128(serial, module=4, height=100, paper=(232, 232, 228))
    img.paste(bc, (190 + (580 - bc.width) // 2, 455))
    d.text((200, 600), 'IS 16444   240 V  10-60 A', fill=(60, 60, 60), font=font(22))
    img = vignette(noise(img, 3.0))
    save(img, name)


smart_meter('SM24A019233', '0000.2', 'sm_new_meter.jpg')
add('sm_new_meter.jpg', 'new_meter_photo', {'new_meter_serial': 'SM24A019233', 'initial_reading': 0.2}, 'Installed smart meter: barcode and LCD 0000.2')
smart_meter('SM24A019871', '0000.0', 'sm_new_meter_other.jpg')
add('sm_new_meter_other.jpg', 'new_meter_photo', {'new_meter_serial': 'SM24A019871', 'initial_reading': 0.0}, 'A smart meter not allocated to this job (unseen test)')


# 5. seal ---------------------------------------------------------------------
def seal(number, name):
    img = gradient_bg((200, 200, 194), (170, 170, 164))
    d = ImageDraw.Draw(img)
    d.rectangle([60, 60, 900, 660], fill=(225, 225, 218), outline=(150, 150, 142), width=4)  # terminal cover
    d.line([(120, 380), (300, 330), (480, 360)], fill=(60, 60, 60), width=6)  # seal wire
    d.rounded_rectangle([300, 150, 820, 560], radius=30, fill=(238, 196, 40), outline=(160, 120, 10), width=5)  # yellow polycarbonate seal
    d.text((340, 180), 'DISCOM SEAL', fill=(40, 30, 0), font=font(30, bold=True))
    d.text((340, 240), number, fill=(15, 10, 0), font=font(54, bold=True, mono=True))
    bc = code128(number, module=4, height=95, paper=(242, 236, 214))
    img.paste(bc, (330, 340))
    img = vignette(noise(img, 3.0))
    save(img, name)


seal('SL778201', 'sm_seal.jpg')
add('sm_seal.jpg', 'seal_photo', {'seal_number': 'SL778201'}, 'Seal with printed number and barcode')
seal('SL779455', 'sm_seal_wrong_series.jpg')
add('sm_seal_wrong_series.jpg', 'seal_photo', {'seal_number': 'SL779455'}, 'Seal from another installer series (unseen test)')


# 6. consumer acknowledgement ---------------------------------------------------
def slip(name):
    img = gradient_bg((120, 98, 74), (100, 80, 60))  # table
    d = ImageDraw.Draw(img)
    paper = [130, 40, 830, 690]
    d.rectangle(paper, fill=(234, 231, 222))
    d.text((170, 70), 'METER REPLACEMENT ACKNOWLEDGEMENT', fill=(25, 25, 25), font=font(26, bold=True))
    lines = ['Work order: WO-2026-118904', 'Consumer no: CA-4471029385', 'Old meter: EM418762   Final: 4527 kWh', 'New meter: SM24A019233   Initial: 0.2 kWh', 'Seal: SL778201', 'I confirm the old meter was removed and the', 'new meter installed in my presence.']
    for i, t in enumerate(lines):
        d.text((170, 140 + i * 48), t, fill=(35, 35, 35), font=font(24))
    pts = [(560, 560 + 20 * math.sin(i / 6)) for i in range(0, 200, 4)]
    pts = [(x + i * 2.2, y - i * 0.3) for i, (x, y) in enumerate(pts)]
    d.line(pts, fill=(20, 30, 120), width=4)
    d.text((170, 600), 'Consumer signature', fill=(60, 60, 60), font=font(22))
    img = vignette(noise(img, 3.0))
    save(img, name)


slip('sm_ack.jpg')
add('sm_ack.jpg', 'consumer_ack', {}, 'Signed acknowledgement slip')


# 7. rooftop solar --------------------------------------------------------------
def roof(name, tank=True):
    img = gradient_bg((150, 190, 225), (205, 220, 232))
    d = ImageDraw.Draw(img)
    d.polygon([(0, 330), (960, 300), (960, 720), (0, 720)], fill=(168, 166, 160))  # slab
    for i in range(0, 960, 60):
        d.line([(i, 330 - i * 0.03), (i - 200, 720)], fill=(150, 148, 142), width=2)
    d.rectangle([0, 300, 960, 330], fill=(190, 186, 178))  # parapet
    if tank:
        d.rectangle([700, 150, 840, 330], fill=(30, 60, 140))
        d.ellipse([700, 130, 840, 170], fill=(40, 80, 170))
        d.polygon([(700, 330), (840, 330), (960, 470), (820, 470)], fill=(120, 118, 114))  # tank shadow
    d.ellipse([60, 60, 140, 140], fill=(255, 246, 200))
    img = vignette(noise(img, 3.0))
    save(img, name)


roof('rs_roof_overview.jpg')
add('rs_roof_overview.jpg', 'roof_overview', {}, 'Flat RCC roof with water tank')


def concrete(name, crack=True):
    a = np_rng.normal(150, 14, (H, W)).astype(np.float32)
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert('RGB').filter(ImageFilter.GaussianBlur(1.2))
    d = ImageDraw.Draw(img)
    if crack:
        x, y = 120, 200
        for _ in range(60):
            nx, ny = x + rng.randint(6, 16), y + rng.randint(-6, 9)
            d.line([(x, y), (nx, ny)], fill=(60, 58, 55), width=3)
            x, y = nx, ny
    img = vignette(noise(img, 2.5))
    save(img, name)


concrete('rs_roof_condition.jpg')
add('rs_roof_condition.jpg', 'roof_condition', {}, 'Roof surface close-up with a hairline crack')


def bill(load, name):
    img = gradient_bg((90, 96, 104), (70, 76, 84))
    d = ImageDraw.Draw(img)
    d.rectangle([120, 30, 840, 700], fill=(236, 234, 228))
    d.rectangle([120, 30, 840, 110], fill=(40, 90, 150))
    d.text((150, 52), 'DEMO VIDYUT  ELECTRICITY BILL', fill=(245, 245, 245), font=font(30, bold=True))
    rows = [('Consumer no', 'GJ4471029'), ('Bill month', 'Nov 2026'), ('Tariff', 'LT-1 Residential'), ('Sanctioned load', f'{load} kW'), ('Units billed', '212'), ('Amount', 'Rs 1,486')]
    for i, (k, v) in enumerate(rows):
        d.text((160, 150 + i * 56), k, fill=(70, 70, 70), font=font(26))
        d.text((460, 150 + i * 56), v, fill=(15, 15, 15), font=font(28, bold=True))
    q = qrcode.QRCode(box_size=6, border=2)
    q.add_data(f'BILL|CA=GJ4471029|MONTH=2026-11|LOAD_KW={load}|UNITS=212')
    q.make()
    qi = q.make_image(fill_color='black', back_color=(236, 234, 228)).convert('RGB')
    img.paste(qi, (610, 440))
    img = vignette(noise(img, 3.0))
    save(img, name)


bill('3.0', 'rs_bill.jpg')
add('rs_bill.jpg', 'electricity_bill', {'sanctioned_load_bill': 3.0}, 'Electricity bill with QR code (load 3.0 kW)')
bill('2.0', 'rs_bill_2kw.jpg')
add('rs_bill_2kw.jpg', 'electricity_bill', {'sanctioned_load_bill': 2.0}, 'Bill showing 2.0 kW, different from the application (unseen test)')

# 8. a photo that was already submitted for another job (appended last so earlier fixtures keep their bytes)
smart_meter('SM24A018766', '0000.1', 'sm_new_meter_prev_job.jpg')
add('sm_new_meter_prev_job.jpg', 'new_meter_photo', {'new_meter_serial': 'SM24A018766', 'initial_reading': 0.1}, 'Installed-meter photo already submitted for job WO-2026-117355 (cross-job reuse test)')

for target in (os.path.join(OUT, 'manifest.json'), os.path.join(OUT, '..', '..', 'src', 'demo', 'fixtures.json')):
    with open(target, 'w') as f:
        json.dump(manifest, f, indent=1)
print('wrote', len(manifest), 'fixtures to', os.path.abspath(OUT))
