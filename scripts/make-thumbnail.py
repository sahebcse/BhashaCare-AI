"""YouTube thumbnail 1280x720 for the BhashaCare demo video."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

W, H = 1280, 720
bg = Image.open(
    "C:/Users/csc/Documents/workspace/BhashaCare-AI/pitch-deck/assets/trek.jpg"
).convert("RGB")
# cover-crop to 16:9
tw, th = bg.size
scale = max(W / tw, H / th)
bg = bg.resize((int(tw * scale) + 1, int(th * scale) + 1), Image.LANCZOS)
# right-aligned crop: open mountains, founder out of the text zone
x = bg.width - W
y = (bg.height - H) // 2
bg = bg.crop((x, y, x + W, y + H))
bg = bg.filter(ImageFilter.GaussianBlur(1.2))
bg = ImageEnhance.Brightness(bg).enhance(0.72)

# left dark gradient for text legibility
grad = Image.new("L", (W, 1))
for i in range(W):
    grad.putpixel((i, 0), int(150 * max(0, 1 - i / (W * 0.75))))
grad = grad.resize((W, H))
black = Image.new("RGB", (W, H), (5, 20, 20))
bg = Image.composite(black, bg, grad)

d = ImageDraw.Draw(bg)
FB = "C:/Windows/Fonts/calibrib.ttf"
FR = "C:/Windows/Fonts/calibri.ttf"

def text(xy, s, font, size, fill, stroke=3):
    d.text(xy, s, font=ImageFont.truetype(font, size), fill=fill,
           stroke_width=stroke, stroke_fill=(0, 0, 0))

# kicker pill
pill = (60, 84, 560, 148)
d.rounded_rectangle(pill, radius=30, fill=(245, 158, 11))
d.text((92, 96), "WISPR x SCALER HACKATHON", font=ImageFont.truetype(FB, 34), fill=(0, 0, 0))

text((60, 180), "BhashaCare", FB, 150, (255, 255, 255))
text((64, 340), "Bolkar Ilaaj", FB, 72, (245, 158, 11))
d.rectangle([64, 430, 220, 442], fill=(245, 158, 11))
text((60, 460), "Speak. Get treated.", FR, 56, (255, 255, 255))
text((60, 540), "Zero typing  •  Zero English  •  6 languages", FR, 40, (220, 235, 235))

# mic badge circle bottom-right
cx, cy, rr = 1120, 560, 95
d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(15, 118, 110), outline=(255, 255, 255), width=8)
d.text((cx - 52, cy - 72), "\U0001F399", font=ImageFont.truetype("C:/Windows/Fonts/seguiemj.ttf", 110), fill=(255, 255, 255))

bg.save("C:/Users/csc/Documents/workspace/BhashaCare-AI/videos/thumbnail.png")
print("wrote videos/thumbnail.png")
