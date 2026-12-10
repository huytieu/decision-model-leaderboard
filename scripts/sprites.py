"""Build the small sprite sheets the site uses from the vendored CC0 packs.

Inputs (kept in the repo with their licence files):
  web/assets/vendor/kenney-tiny-town/tiny-town.png        Kenney Tiny Town 1.1, CC0
  web/assets/vendor/kenney-tiny-dungeon/tiny-dungeon.png  Kenney Tiny Dungeon, CC0
  KEYS_SRC / UI_SRC (optional): the full Input Prompts Pixel 16x and UI Pack Pixel Adventure
  sheets; only the crops below are committed, so the script skips them when absent.

Output:
  web/assets/office.png    office building: model robots, desk, trays, pain items, workers, delivery van
  web/assets/sprites.png   16 px grid: water frames, bridges, sand, knights recoloured per model,
                           flag and smoke frames, lit window, crown, gem, mountain
Run: python3 scripts/sprites.py [path/to/input-prompts-sheet.png] [path/to/ui-pack-sheet.png]
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'web', 'assets')
V = os.path.join(A, 'vendor')
T = 16


def tile(sheet, i, cols):
    return sheet.crop(((i % cols) * T, (i // cols) * T, (i % cols) * T + T, (i // cols) * T + T))


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


def recolor(im, mapping):
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            p = px[x, y]
            if p[3] and p[:3] in mapping:
                px[x, y] = mapping[p[:3]]
    return out


def rows(spec, pal):
    im = Image.new('RGBA', (T, T), (0, 0, 0, 0))
    for y, r in enumerate(spec):
        for x, ch in enumerate(r):
            if ch != '.':
                im.putpixel((x, y), hexrgb(pal[ch]))
    return im


# Kenney's own colours, so the generated tiles sit in the same palette as the packs
K = {'K': '#3f2631', 'w': '#5ec8f2', 'U': '#3b8bd6', 'W': '#f4f8ff', 'S': '#f2d3a0', 'O': '#eaa56c', 'B': '#bd6c4a', 'b': '#763b36',
     'Y': '#ffd23f', 'L': '#c0cbdc', 'G': '#8b9bb4', 'P': '#ff4f7b', 'g': '#84c669'}
WATER = ['wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'wwWWwwwwwwwwwwww', 'wwwwWwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwUUwwww',
         'wwwwwwwwwwwwUwww', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwww', 'wwwwwwWWwwwwwwww', 'wwwwwwwwWwwwwwww',
         'wwwwwwwwwwwwwwww', 'wUUwwwwwwwwwwwWW', 'wwwUwwwwwwwwwwww', 'wwwwwwwwwwwwwwww']
BRIDGE = ['bbbbbbbbbbbbbbbb', 'KKKKKKKKKKKKKKKK', 'OOOOOOOOOOOOOOOO', 'OOOBOOOOOOOBOOOO', 'KKKKKKKKKKKKKKKK', 'OOOOOOOOOOOOOOOO',
          'OOOOOOOBOOOOOOOO', 'KKKKKKKKKKKKKKKK', 'OOOOOOOOOOOOOOOO', 'OOOBOOOOOOOOOBOO', 'KKKKKKKKKKKKKKKK', 'OOOOOOOOOOOOOOOO',
          'OOOOOOOOBOOOOOOO', 'KKKKKKKKKKKKKKKK', 'bbbbbbbbbbbbbbbb', 'wwwwwwwwwwwwwwww']
CROWN = ['................', '................', '................', '................', '................',
         '..K...KK...K....', '.KYK.KYYK.KYK...', '.KYYKYYYYKYYK...', '.KYYYYYYYYYYK...', '.KYYYYPPYYYYK...', '.KYYYYYYYYYYK...',
         '..KKKKKKKKKK....', '................', '................', '................', '................']
GEM = ['................', '................', '................', '................', '.......KK.......', '......KwwK......',
       '.....KwWwwK.....', '....KwWwwwwK....', '....KwwwwwUK....', '.....KwwwUK.....', '......KwUK......', '.......KK.......',
       '................', '................', '................', '................']
FLAG = [['.......KK.......', '.......KPPPP....', '.......KPPPPP...', '.......KPPP.....', '.......K........'],
        ['.......KK.......', '.......KPPP.....', '.......KPPPPP...', '.......KPPPP....', '.......K........']]
SMOKE = [['................', '.......LL.......', '......LLLL......', '.......LL.......'],
         ['........L.......', '......LLL.......', '.......LLL......', '................'],
         ['.......L........', '................', '.....L..L.......', '................']]
MOUNTAIN = ['.......KK.......', '......KWWK......', '.....KWWLLK.....', '....KWWLLGLK....', '....KLLLGGGK....', '...KLLLGGGGGK...',
            '...KLLGGGGGGK...', '..KLLLGGGGGGGK..', '..KLLGGGGGGGGK..', '.KLLGGGGGGGGGGK.', '.KLGGGGGGGGGGGK.', 'KLLGGGGGGGGGGGGK',
            'KKKKKKKKKKKKKKKK', '................', '................', '................']
WINDOW = ['................'] * 6 + ['......KKKK......', '......KYYK......', '......KYYK......', '......KKKK......'] + ['................'] * 6
KNIGHTS = {  # model -> light, mid, dark (site palette)
    'snap': ('#ff9db4', '#ff4f7b', '#a8235a'),
    'jev': ('#7fe3d6', '#14b8a6', '#0b6e64'),
    'gemini': ('#b5e8fb', '#5ec8f2', '#2f6fd6'),
    'luna': ('#c9b5fb', '#8b5cf6', '#5a2fb0'),
}


# office building art (drawn here, Kenney palette); model colours fill l, m, d
ROBOT = [
 '.......KK.......',
 '.......KYK......',
 '....KKKKKKKK....',
 '...KllllllllK...',
 '...KlNNNNNNlK...',
 '...KlNwNNwNlK...',
 '...KlNNNNNNlK...',
 '....KKKKKKKK....',
 '..KKmmmmmmmmKK..',
 '.KmKmmLLLLmmKmK.',
 '.KmKmmLYYLmmKmK.',
 '.KKKmmLLLLmmKKK.',
 '...KddddddddK...',
 '....KdK..KdK....',
 '....KKK..KKK....',
 '................']
ROBOT_UP = [
 '.......KK.......',
 '.KK....KYK....KK',
 '.KmK.KKKKKKK.KmK',
 '.KmKKllllllllKmK',
 '..KmKlNNNNNNlKm.',
 '..KmKlNwNNwNlKK.',
 '...KKlNNNNNNlK..',
 '....KKKKKKKKK...',
 '...KmmmmmmmmK...',
 '...KmmLLLLmmK...',
 '...KmmLYYLmmK...',
 '...KmmLLLLmmK...',
 '...KddddddddK...',
 '....KdK..KdK....',
 '....KKK..KKK....',
 '................']
DESK_L = [
 '................','................','................','................','................','................',
 '................','................',
 'KKKKKKKKKKKKKKKK',
 'OOOOOOOOOOOOOOOO',
 'BBBBBBBBBBBBBBBB',
 'KKKKKKKKKKKKKKKK',
 '.KbK........KbbK',
 '.KbK........KbbK',
 '.KbK........KbbK',
 '.KKK........KKKK']
DESK_R = [
 '...KKKKKKKKKK...',
 '...KNNNNNNNNK...',
 '...KNwwwwwwNK...',
 '...KNwUwwwwNK...',
 '...KNwwwwUwNK...',
 '...KNNNNNNNNK...',
 '...KKKKKKKKKK...',
 '.......KK.......',
 'KKKKKKKKKKKKKKKK',
 'OOOOOOOOOOOOOOOO',
 'BBBBBBBBBBBBBBBB',
 'KKKKKKKKKKKKKKKK',
 'KbbK........KbK.',
 'KbbK........KbK.',
 'KbbK........KbK.',
 'KKKK........KKK.']
PLANT = [
 '................','.....K..K.......','....KgK.KgK.....','...KgggKgggK....','....KgggggK.....','..KgKgggggKgK...',
 '..KggKgggKggK...','...KggKgKggK....','....KKgggKK.....','.....KKKKK......','.....KBBBK......','....KBBBBBK.....',
 '....KBBBBBK.....','....KbbbbbK.....','.....KKKKK......','................']
TRAY = [
 '................','................','................','................','................','................',
 '................','................','................',
 'KK..........KK..','KLK........KLK..','KLKKKKKKKKKKLK..','KLLLLLLLLLLLLK..','KGGGGGGGGGGGGK..','KKKKKKKKKKKKKK..','................']
PAPER = [
 '................','................','................','....KKKKKKK.....','....KWWWWWKK....','....KWKKKWWK....',
 '....KWWWWWWK....','....KWKKKKWK....','....KWWWWWWK....','....KWKKKWWK....','....KWWWWWWK....','....KKKKKKKK....',
 '................','................','................','................']
BUBBLE = [
 '................','................','................','...KKKKKKKKK....','..KWWWWWWWWWK...','..KWKKWKKKWWK...',
 '..KWWWWWWWWWK...','..KWKKKWKKWWK...','..KWWWWWWWWWK...','...KKWKKKKKK....','....KWK.........','....KK..........',
 '................','................','................','................']
MAIL = [
 '................','................','................','................','..KKKKKKKKKKK...','..KWLWWWWWLWK...',
 '..KWWLWWWLWWK...','..KWWWLWLWWWK...','..KWWWWLWWWWK...','..KWWWWWWWWWK...','..KKKKKKKKKKK...','................',
 '................','................','................','................']
RECEIPT = [
 '................','................','.....KKKKKK.....','.....KWWWWK.....','.....KWKKWK.....','.....KWWWWK.....',
 '.....KWKKWK.....','.....KWWWWK.....','.....KWKWWK.....','.....KWWWWK.....','.....KKWKWK.....','......K.K.K.....',
 '................','................','................','................']
PHOTO = [
 '................','................','................','...KKKKKKKKKK...','...KWWWWWWWWK...','...KWwwwwYwWK...',
 '...KWwwwwwwWK...','...KWwgwwwwWK...','...KWgggwgwWK...','...KWgggggggK...','...KWWWWWWWWK...','...KKKKKKKKKK...',
 '................','................','................','................']
STAR = [
 '................','................','.......KK.......','......KYYK......','......KYYK......','..KKKKKYYKKKKK..',
 '..KYYYYYYYYYYK..','...KYYYYYYYYK...','....KYYYYYYK....','....KYYKKYYK....','...KYYK..KYYK...','...KKK....KKK...',
 '................','................','................','................']
COIN = [
 '................','................','................','................','.....KKKKK......','....KYYYYYK.....',
 '...KYYOOOYYK....','...KYYOYYYYK....','...KYYOOOYYK....','...KYYYYOYYK....','...KYYOOOYYK....','....KYYYYYK.....',
 '.....KKKKK......','................','................','................']
WORKER = [  # seated office worker, shirt colours s/t recoloured per variant
 '................','.....KKKKK......','....KbbbbbK.....','....KbSSSbK.....','....KSKSKSK.....','....KSSSSSK.....',
 '.....KSSSK......','....KssssK......','...KsssssssK....','...KsKssssKsK...','...KSKsttsKSK...','....KKssssKK....',
 '....KNNNNNNK....','....KNK..KNK....','....KKK..KKK....','................']
WORKER2 = [
 '................','.....KKKKK......','....KbbbbbK.....','....KbSSSbK.....','....KSKSKSK.....','....KSSSSSK.....',
 '.....KSSSK......','...KKssssKK.....','..KSKssssssK....','...KKsssssKSK...','....KsttssKK....','....KKssssKK....',
 '....KNNNNNNK....','....KNK..KNK....','....KKK..KKK....','................']
VAN_L = [
 '................','................','................','..KKKKKKKKKKKKKK','..KWWWWWWWWWWWWW','..KWWWWWWWWWWWWW',
 '..KWWPPPPPPPPPPP','..KWWWWWWWWWWWWW','.KKWWWWWWWWWWWWW','.KWWWWWWWWWWWWWW','.KLWWWWWWWWWWWWW','.KKKKKKKKKKKKKKK',
 '...KKK......KKK.','..KNLNK....KNLNK','...KKK......KKK.','................']
VAN_R = [
 '................','................','................','KKKKKK..........','WWWWWKK.........','WWWWKwwK........',
 'PPPPKwwwK.......','WWWWKwwwwK......','WWWWKKKKKKK.....','WWWWWWWWWWYK....','WWWWWWWWWWWK....','KKKKKKKKKKKK....',
 '...KKK..........','..KNLNK.........','...KKK..........','................']

SHIRTS = [('#3b8bd6', '#ff4f7b'), ('#84c669', '#3f2631'), ('#ff9db4', '#3b8bd6')]
OK = dict(K, N='#3a4466', b='#763b36')


def office(dun):
    """web/assets/office.png: robots per model (idle, catching), desk, plant, tray, items, coin, workers, van, villagers."""
    sh = Image.new('RGBA', (16 * T, 2 * T), (0, 0, 0, 0))
    put = lambda im, i: sh.alpha_composite(im, ((i % 16) * T, (i // 16) * T))
    for k, (light, mid, dark) in enumerate(KNIGHTS.values()):
        pal = dict(OK, l=light, m=mid, d=dark)
        put(rows(ROBOT, pal), k)
        put(rows(ROBOT_UP, pal), 4 + k)
    put(tile(dun, 84, 12), 8)  # the senior: Tiny Dungeon wizard
    for i, a in ((9, DESK_L), (10, DESK_R), (11, PLANT), (12, TRAY), (13, PAPER), (14, BUBBLE), (15, MAIL), (16, RECEIPT), (17, PHOTO), (18, STAR), (19, COIN)):
        put(rows(a, OK), i)
    for v, (s1, t1) in enumerate(SHIRTS):
        pal = dict(OK, s=s1, t=t1)
        put(rows(WORKER, pal), 20 + v)
        put(rows(WORKER2, pal), 23 + v)
    put(rows(VAN_L, OK), 26)
    put(rows(VAN_R, OK), 27)
    for i, src in enumerate((85, 98, 99, 88)):
        put(tile(dun, src, 12), 28 + i)
    sh.save(os.path.join(A, 'office.png'), optimize=True)
    print('office.png', os.path.getsize(os.path.join(A, 'office.png')), 'bytes')


def pad(spec):
    return (spec + ['................'] * 16)[:16]


def main():
    town = Image.open(os.path.join(V, 'kenney-tiny-town', 'tiny-town.png')).convert('RGBA')
    dun = Image.open(os.path.join(V, 'kenney-tiny-dungeon', 'tiny-dungeon.png')).convert('RGBA')
    sheet = Image.new('RGBA', (16 * T, 4 * T), (0, 0, 0, 0))
    put = lambda im, i: sheet.alpha_composite(im, ((i % 16) * T, (i // 16) * T))
    # row 0: water frames 0-2, bridge h 3, bridge v 4, sand 5, flag 6-7, smoke 8-10, window 11, crown 12, gem 13
    for f in range(3):
        put(rows([r[16 - 2 * f:] + r[:16 - 2 * f] for r in WATER], K), f)
    br = rows(BRIDGE, K)
    put(br, 3)
    put(br.transpose(Image.Transpose.TRANSPOSE), 4)
    sand = tile(town, 25, 12)
    put(recolor(sand, {(234, 165, 108): hexrgb('#f2d3a0')}), 5)
    for i, f in enumerate(FLAG):
        put(rows(pad(f), K), 6 + i)
    for i, f in enumerate(SMOKE):
        put(rows(pad(f), K), 8 + i)
    put(rows(WINDOW, K), 11)
    put(rows(CROWN, K), 12)
    put(rows(GEM, K), 13)
    put(rows(MOUNTAIN, K), 14)
    # row 1: knights from Tiny Dungeon tile 96, armour recoloured per model; row 2: the same knights from tile 97
    for r, src in ((1, 96), (2, 97)):
        base = tile(dun, src, 12)
        for k, (light, mid, dark) in enumerate(KNIGHTS.values()):
            m = {(192, 203, 220): hexrgb(light), (139, 155, 180): hexrgb(mid), (82, 96, 124): hexrgb(dark)}
            put(recolor(base, m), r * 16 + k)
    sheet.save(os.path.join(A, 'sprites.png'), optimize=True)
    office(dun)
    print('sprites.png', os.path.getsize(os.path.join(A, 'sprites.png')), 'bytes')

    if len(sys.argv) > 1:  # key hints from Input Prompts Pixel 16x: W A S D, Enter (two tiles), pointer
        keys = Image.open(sys.argv[1]).convert('RGBA')
        ids = [86, 120, 121, 122, 134, 135, 583]
        out = Image.new('RGBA', (len(ids) * T, T))
        for n, i in enumerate(ids):
            out.alpha_composite(tile(keys, i, 34), (n * T, 0))
        out.save(os.path.join(V, 'kenney-input-prompts-pixel', 'keys.png'), optimize=True)
    if len(sys.argv) > 2:  # nine-slice pieces from UI Pack Pixel Adventure (thick outline)
        ui = Image.open(sys.argv[2]).convert('RGBA')
        d = os.path.join(V, 'kenney-ui-pack-pixel-adventure')
        for name, i in (('panel', 10), ('btn', 49), ('btn-red', 3), ('btn-grey', 26)):
            tile(ui, i, 23).save(os.path.join(d, name + '.png'), optimize=True)
        bar = Image.new('RGBA', (3 * T, T))
        for n, i in enumerate((129, 130, 131)):
            bar.alpha_composite(tile(ui, i, 23), (n * T, 0))
        bar.save(os.path.join(d, 'bar.png'), optimize=True)


if __name__ == '__main__':
    main()
