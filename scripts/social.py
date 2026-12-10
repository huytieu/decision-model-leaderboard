"""Record the social assets for the daily X battle series. Local tool, not part of the site build.

Needs: a built site (python3 scripts/build.py), Playwright with Chromium, and ffmpeg.
Writes to social/ (git-ignored):
  <name>-1200x675.gif / .mp4 and <name>-1080x1350.gif / .mp4 for duel-sentiment, duel-nli, duel-safety,
  duel-preference, duel-ordinal, survival and calibration (5 s, the page's own card renderer, chiptune SFX)
  battle-<scene>-1200x675 / -1080x1350 .gif and .mp4: one real round per scene archetype (banner, gate, scale,
  pedestal, stars, conveyor), cropped from the live page
  launch-1920x1080.mp4 and launch-1080x1350.mp4: the office funnel in one take, about 20 s
Run: python3 scripts/social.py [--only launch|cards|battles] [--chrome /path/to/chrome]
"""
import argparse
import base64
import functools
import glob
import http.server
import math
import os
import struct
import subprocess
import threading
import time
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.environ.get('SITE_DIR', os.path.join(ROOT, 'site'))
OUT = os.path.join(ROOT, 'social')
RATE = 22050


def chip(events, secs, path):
    """events: (start_s, [freqs], step_s, kind). Square-wave bleeps, like the site's ZzFX sounds."""
    n = int(secs * RATE)
    buf = [0.0] * n
    for t0, freqs, step, kind in events:
        for j, f in enumerate(freqs):
            a, b = int((t0 + j * step) * RATE), int((t0 + (j + 1) * step) * RATE)
            for i in range(max(0, a), min(n, b)):
                ph = (i - a) / RATE
                env = max(0.0, 1 - ph / step) ** 1.5
                v = (1 if math.sin(2 * math.pi * f * ph) >= 0 else -1) if kind == 'sq' else math.sin(2 * math.pi * f * ph)
                buf[i] += 0.16 * env * v
    with wave.open(path, 'w') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32000)) for x in buf))


def card_sfx(path):
    ev = [(0.5 + k * 0.19, [330 + k * 40], 0.05, 'sq') for k in range(12)]  # bars fill in 12 steps
    ev += [(3.0, [784, 392], 0.08, 'sq'), (3.6, [523, 659, 784, 1047], 0.09, 'sq'), (4.1, [1047, 1319], 0.12, 'sine')]
    chip(ev, 6.6, path)


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE)
    h.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://127.0.0.1:{s.server_address[1]}/'


def ff(*args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], check=True)


def cards(pg, base):
    pg.goto(base)
    pg.wait_for_function('window.dmlCard && dmlCard.specs().length > 0', timeout=30000)
    specs = pg.evaluate('dmlCard.specs()')
    sfx = os.path.join(OUT, '.card-sfx.wav')
    card_sfx(sfx)
    for sp in specs:
        for W, H in ((1200, 675), (1080, 1350)):
            name = f"{sp['name']}-{W}x{H}"
            b64 = pg.evaluate("""async ([sp, W, H]) => { const bl = await dmlCard.gif(sp, W, H, 5, 12); const u = new Uint8Array(await bl.arrayBuffer());
                let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }""", [sp, W, H])
            gif = os.path.join(OUT, name + '.gif')
            open(gif, 'wb').write(base64.b64decode(b64))
            ff('-i', gif, '-i', sfx, '-r', '30', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=neighbor', '-pix_fmt', 'yuv420p',
               '-c:v', 'libx264', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', os.path.join(OUT, name + '.mp4'))
            print('card', name)
    os.remove(sfx)


CURSOR = """(() => { const c = document.createElement('div'); c.id = 'fakecursor';
  c.style.cssText = 'position:fixed;left:0;top:0;width:32px;height:32px;z-index:99999;pointer-events:none;image-rendering:pixelated;background:url(assets/vendor/kenney-input-prompts-pixel/keys.png) -192px 0/224px 32px no-repeat;transform:translate(-6px,-4px) scaleX(-1)';
  document.body.append(c); addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true); })()"""
END = """(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99998;display:grid;place-content:center;gap:24px;text-align:center;background:#1d1b2e;color:#ffd23f;font:700 64px Silkscreen,monospace';
  d.innerHTML = '<div>DECISION.LAND</div><div style="font:400 26px Silkscreen,monospace;color:#c9cde0">what should your agent decide?</div>'; document.body.append(d); })()"""


BATTLES = [  # one recording per scene archetype: (name, page, JS that starts one real round)
    ('battle-banner', 'arena/sentiment/', "dmlBattleOf('sentiment')", '#abattle'),
    ('battle-gate', 'arena/safety/', "dmlBattleOf('safety', 'tox-83c1defc723f')", '#abattle'),
    ('battle-scale', 'arena/nli/', "dmlBattleOf('nli')", '#abattle'),
    ('battle-pedestal', 'arena/preference/', "dmlBattleOf('preference')", '#abattle'),
    ('battle-stars', 'arena/ordinal/', "dmlBattleOf('ordinal')", '#abattle'),
    ('battle-conveyor', 'office/floor-7-data-and-research/data-desk/', "dmlOffice.watchJob('document-type-routing-and-file-tagging')", '#obattle'),
]


def record(browser, base, url, js, sel, secs, out_base, sizes=((1200, 675), (1080, 1350))):
    """Video-record one element of the page for secs, then crop it and fit it to each social size (GIF and MP4)."""
    tmp = os.path.join(OUT, '.rec')
    os.makedirs(tmp, exist_ok=True)
    ctx = browser.new_context(viewport={'width': 900, 'height': 1000}, record_video_dir=tmp, record_video_size={'width': 900, 'height': 1000})
    pg = ctx.new_page()
    t0 = time.time()
    pg.goto(base + url + '?time=day')
    pg.wait_for_function('!!window.dmlBattleOf' if js.startswith('dmlBattleOf') else '!!(window.dmlOffice && document.getElementById("ogo"))', timeout=30000)
    pg.wait_for_timeout(1200)
    pg.evaluate(js)
    pg.wait_for_timeout(300)
    pg.locator(sel).scroll_into_view_if_needed()
    pg.evaluate(f"document.querySelector('{sel}').scrollIntoView({{block: 'start'}})")
    pg.wait_for_timeout(200)
    start = time.time() - t0
    bb = pg.locator(sel).bounding_box()
    pg.wait_for_timeout(int(secs * 1000))
    vid = pg.video.path()
    ctx.close()
    x, y, w, h = (int(round(v)) for v in (bb['x'], bb['y'], bb['width'], min(bb['height'], 1000 - bb['y'])))
    w, h = w - w % 2, h - h % 2
    for W, H in sizes:
        fit = f"crop={w}:{h}:{x}:{y},scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=neighbor,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x1d1b2e"
        mp4 = os.path.join(OUT, f'{out_base}-{W}x{H}.mp4')
        ff('-ss', f'{start:.2f}', '-i', vid, '-t', f'{secs:.2f}', '-r', '30', '-vf', fit, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-movflags', '+faststart', mp4)
        ff('-i', mp4, '-vf', f'fps=12,scale={W // 2}:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none', os.path.join(OUT, f'{out_base}-{W}x{H}.gif'))
        print('battle', out_base, W, H)


def battles(browser, base, only=None):
    for name, url, js, sel in BATTLES:
        if only and name != only:
            continue
        record(browser, base, url, js, sel, 4.6, name)


def launch(browser, base, W, H):
    """The office funnel in one take: pick a role, the pile flies in, the bots sort it, the pick card, the battle, the install tab."""
    tmp = os.path.join(OUT, '.rec')
    os.makedirs(tmp, exist_ok=True)
    ctx = browser.new_context(viewport={'width': W, 'height': H}, record_video_dir=tmp, record_video_size={'width': W, 'height': H})
    pg = ctx.new_page()
    t0 = time.time()
    ev = []
    mark = (lambda f, s=0.06, k='sq': ev.append((time.time() - t0, f, s, k)))

    def click(loc, steps=15):
        loc.scroll_into_view_if_needed()
        bb = loc.bounding_box()
        pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, steps=steps)
        pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
    pg.goto(base + '?time=day')
    pg.wait_for_function("document.getElementById('oload').hidden")
    pg.evaluate(CURSOR)
    pg.mouse.move(W * .5, H * .9)
    start = time.time() - t0
    pg.wait_for_timeout(900)
    click(pg.get_by_role('button', name='Support lead', exact=True), 25)
    mark([392, 523], 0.06)
    pg.wait_for_selector('#ogo')
    pg.wait_for_timeout(2600)
    for k in range(3):
        mark([220 + 60 * k], 0.04)
        pg.wait_for_timeout(250)
    click(pg.locator('#ogo'))
    mark([392, 523, 659], 0.06)
    pg.locator('#obox').scroll_into_view_if_needed()
    for k in range(8):  # the bots catch items in order of their real response time
        pg.wait_for_timeout(500)
        mark([523 + 60 * (k % 4)], 0.04)
    pg.wait_for_selector('#opick .pickc', timeout=20000)
    pg.wait_for_timeout(500)
    mark([523, 659, 784, 1047], 0.08)
    pg.locator('#opick').scroll_into_view_if_needed()
    pg.wait_for_timeout(1500)
    click(pg.locator('#ocard [data-watch]'))
    mark([392, 523], 0.06)
    pg.wait_for_timeout(300)
    pg.locator('#obattle').scroll_into_view_if_needed()
    for k in range(4):
        pg.wait_for_timeout(600)
        mark([220 + 110 * k], 0.05)
    pg.wait_for_timeout(1300)
    mark([523, 659, 784, 1047], 0.08)
    pg.wait_for_timeout(900)
    click(pg.locator('#opick [data-copy]'))
    mark([988, 1319], 0.05)
    pg.wait_for_timeout(1400)
    pg.evaluate(END)
    mark([1047, 1319, 1568], 0.12, 'sine')
    pg.wait_for_timeout(2000)
    end = time.time() - t0
    vid = pg.video.path()
    ctx.close()
    wav = os.path.join(tmp, 'sfx.wav')
    k = min(1.0, 20.0 / (end - start))  # a slow machine records slower than real time; play it back at 20 s at most
    chip([((t - start) * k, f, s, kd) for t, f, s, kd in ev], (end - start) * k + 0.5, wav)
    out = os.path.join(OUT, f'launch-{W}x{H}.mp4')
    ff('-ss', f'{start:.2f}', '-i', vid, '-i', wav, '-t', f'{(end - start) * k:.2f}', '-r', '30', '-vf', f'setpts={k:.4f}*PTS,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p',
       '-c:v', 'libx264', '-c:a', 'aac', '-movflags', '+faststart', out)
    print('launch', out, f'{(end - start) * k:.1f} s')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=['launch', 'cards', 'battles'])
    ap.add_argument('--chrome', default=(glob.glob(os.path.expanduser('~/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')) or [None])[0])
    a = ap.parse_args()
    from playwright.sync_api import sync_playwright
    os.makedirs(OUT, exist_ok=True)
    srv, base = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=a.chrome, args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        if a.only in (None, 'battles'):
            battles(b, base)
        if a.only in (None, 'cards'):
            cards(b.new_page(viewport={'width': 1280, 'height': 800}), base)
        if a.only in (None, 'launch'):
            for W, H in ((1920, 1080), (1080, 1350)):
                launch(b, base, W, H)
        b.close()
    srv.shutdown()


if __name__ == '__main__':
    main()
