"""Draw independent synthetic publication thumbnails; no external imagery."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).parent

def cover(width, height):
    image = Image.new('RGB', (width, height))
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            a = (x / (width - 1) + y / (height - 1)) / 2
            pixels[x, y] = (int(20 + 120*a), int(35 + 45*a), int(75 + 105*a))
    draw = ImageDraw.Draw(image)
    draw.ellipse((width*.28, height*.14, width*.72, height*.58), fill=(250,190,120))
    draw.polygon([(0,height*.77),(width*.22,height*.42),(width*.48,height*.78),
                  (width*.65,height*.52),(width,height*.86),(width,height),(0,height)],fill=(34,55,91))
    draw.polygon([(0,height*.89),(width*.35,height*.68),(width*.65,height*.9),
                  (width,height*.7),(width,height),(0,height)],fill=(20,34,59))
    draw.rectangle((0,0,width-1,height-1),outline=(232,210,168),width=max(2,width//90))
    return image

cover(360,540).save(root/'cover.jpg',quality=88,optimize=True)
cover(384,384).save(root/'crop-thumbnail.jpg',quality=88,optimize=True)
icon=Image.new('RGB',(192,192),(23,40,69))
draw=ImageDraw.Draw(icon)
draw.ellipse((20,20,172,172),fill=(235,185,116))
draw.ellipse((53,53,139,139),fill=(50,76,120))
draw.ellipse((78,78,114,114),fill=(235,185,116))
icon.save(root/'source-icon.jpg',quality=90,optimize=True)
