"""Generate the static pages for babypanda.top.

Run from the repo root:  python _src/build.py
Writes index.html, treks/index.html, treks/<slug>.html, credits/index.html and 404.html.
Jekyll (GitHub Pages) ignores this _src folder.

3D: assets/3d/<slug>.json + .bin (heights) + -gold.webp (colour, lit in Blender). See _src/3d/README.md.
"""
import hashlib
import html
import json
import os
import sys
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from treks import TREKS, IG  # noqa: E402

ROOT = os.path.dirname(HERE)
SITE = "https://babypanda.top"
THADAM = "https://thadam.babypanda.top"
PHONES = [("+91 99671 63083", "+919967163083")]
RANGES = ["Sahyadris", "Eastern Ghats", "Palani Hills"]
LINKS = "https://links.babypanda.top/"  # links page (repo Baby-Panda-India/links); replaced /join
SOCIAL = [("Instagram", IG), ("Twitter", "https://x.com/babypandatreks"), ("LinkedIn", "https://www.linkedin.com/company/babypandatreks/")]

e = html.escape


def load(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


PHOTOS = load("photos.json")   # what each photo really shows, who took it, licence, source
ROUTES = load("routes.json")   # one-way distance, climb and heights, from Thadam
BY_SLUG = {t["slug"]: t for t in TREKS}


def digest():
    h = hashlib.sha1()
    for p in ("assets/css/site.css", "assets/js/site.js", "assets/js/relief.js"):
        with open(os.path.join(ROOT, p), "rb") as f:
            h.update(f.read().replace(b"\r\n", b"\n"))  # the same on Windows and Mac
    return h.hexdigest()[:8]


V = digest()  # changes with the files, so browsers never mix old and new ones


def fmt_date(iso):
    if not iso:
        return ""
    d = date.fromisoformat(iso)
    return f"{d.day} {d.strftime('%B %Y')}"


def slug_range(r):
    return r.lower().replace(" ", "-")


def has_3d(slug):
    return os.path.exists(os.path.join(ROOT, "assets", "3d", slug + ".json"))


ARROW = '<svg class="go" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'


# ---------- shared chrome ----------
def head(title, desc, path, depth, image="share.jpg", preload=""):
    up = "../" * depth
    canonical = SITE + path
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{canonical}">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="dark">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Baby Panda Treks">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{SITE}/assets/img/{image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="{up}favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="{up}assets/img/apple-touch-icon.png">
<link rel="preload" href="{up}assets/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>
{preload}<link rel="stylesheet" href="{up}assets/css/site.css?v={V}">
<script>(d=>{{d.add('js');matchMedia('(prefers-reduced-motion: reduce)').matches&&d.add('calm')}})(document.documentElement.classList)</script>
<script type="module" src="{up}assets/js/site.js?v={V}" onerror="document.documentElement.classList.remove('js')"></script>
</head>
"""


def nav(depth, current=""):
    up = "../" * depth
    home = up or "./"

    def cur(name):
        return ' aria-current="page"' if current == name else ""

    return f"""<a class="skip" href="#main">Skip to content</a>
<header class="nav" data-nav>
  <div class="nav-inner">
    <a class="brand" href="{home}" aria-label="Baby Panda Treks, home">
      <img src="{up}assets/img/logo.svg" alt="" width="36" height="36">
      <span>Baby Panda <b>Treks</b></span>
    </a>
    <nav aria-label="Main">
      <a href="{up}treks/"{cur('treks')}>Treks</a>
      <a href="{home}#thadam">Thadam</a>
      <a class="nav-cta" href="{home}#join">Join a trek</a>
    </nav>
  </div>
</header>
"""


def footer(depth):
    up = "../" * depth
    home = up or "./"
    phones = "".join(f'<li><a href="tel:{t}">{d}</a></li>' for d, t in PHONES)
    social = "".join(f'<li><a href="{u}" rel="noopener">{n}</a></li>' for n, u in SOCIAL)
    return f"""<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <a class="brand" href="{home}"><img src="{up}assets/img/logo.svg" alt="" width="36" height="36"><span>Baby Panda <b>Treks</b></span></a>
      <p class="muted">Small-group treks to forts, falls and peaks across the Sahyadris, the Eastern Ghats and the Palani Hills.</p>
    </div>
    <div>
      <h2 class="foot-h">Explore</h2>
      <ul><li><a href="{up}treks/">Trek journal</a></li><li><a href="{home}#thadam">Thadam app</a></li><li><a href="{home}#join">Join a trek</a></li></ul>
    </div>
    <div>
      <h2 class="foot-h">Follow</h2>
      <ul>{social}</ul>
    </div>
    <div>
      <h2 class="foot-h">Contact</h2>
      <ul>{phones}<li><a href="{LINKS}">All our links</a></li></ul>
    </div>
  </div>
  <div class="wrap foot-base"><span>© {date.today().year} Baby Panda Treks</span><a href="{up}credits/">Photo and map credits</a><span>Trek safe. Leave no trace.</span><span class="made">Designed and Developed by <a href="https://mymatrix.design/" rel="noopener">mymatrix.design</a></span></div>
</footer>
</body>
</html>
"""


# ---------- pictures ----------
def credit(p):
    """Our own pictures are stills from our reels and carry no licence; the others name theirs."""
    if "licence" in p:
        return f'Photo by <a href="{p["source"]}" rel="noopener">{e(p["by"])}</a>, {p["licence"]}'
    return f'A still from <a href="{p["source"]}" rel="noopener">our reel</a>'


def picture(t, up, small=False, eager=False, cls="", model=False):
    """The trek's photo. No honest photo of a place? Its 3D model, or its number over the crew."""
    s = t["slug"]
    load_attr = 'fetchpriority="high"' if eager else 'loading="lazy" decoding="async"'
    if s in PHOTOS and not model:
        p = PHOTOS[s]
        sizes = "(min-width: 62rem) 24rem, (min-width: 40rem) 46vw, 92vw" if small else "(min-width: 78rem) 75rem, 100vw"
        return (f'<img class="{cls}" src="{up}assets/photos/{s}-640.webp" srcset="{up}assets/photos/{s}-640.webp 640w, {up}assets/photos/{s}.webp 1200w" '
                f'sizes="{sizes}" alt="{e(p["shows"])}" width="1200" height="676" {load_attr}>')
    if has_3d(s):
        return f'<img class="{cls}" src="{up}assets/img/{s}-3d.webp" alt="3D model of the hills at {e(t["name"])}" width="1200" height="676" {load_attr}>'
    return (f'<span class="numeral {cls}" aria-hidden="true"><img src="{up}assets/img/crew-{700 if small else 1920}.jpg" alt="" width="{700 if small else 1920}" height="{351 if small else 964}" {load_attr}><b>{t["num"]}</b></span>')


def card(t, depth):
    up = "../" * depth
    when = fmt_date(t["date"])
    state = t["place"].split(", ")[-1]
    spec = [e(t["kind"]), e(state)]
    other = PHOTOS.get(t["slug"], {}).get("pictured")  # a stand-in says so on the card
    tag = f'<span class="pictured">Pictured: {e(other)}</span>' if other else ""
    if when:
        spec.insert(0, f'<time datetime="{t["date"]}">{when}</time>')
    return f"""<li class="card" data-range="{slug_range(t['range'])}">
  <a href="{up}treks/{t['slug']}.html">
    <div class="card-art">{picture(t, up, small=True)}{tag}</div>
    <div class="card-body">
      <p class="spec">{" · ".join(spec)}</p>
      <h3>{e(t['name'])}</h3>
      <p class="card-sum">{e(t['summary'])}</p>
    </div>
  </a>
</li>"""


def journal(depth, heading_tag="h2", limit=None):
    counts = {r: sum(1 for t in TREKS if t["range"] == r) for r in RANGES}
    seg = f'<button type="button" role="tab" aria-selected="true" data-filter="all">All <span>{len(TREKS)}</span></button>'
    seg += "".join(
        f'<button type="button" role="tab" aria-selected="false" data-filter="{slug_range(r)}">{e(r)} <span>{counts[r]}</span></button>'
        for r in RANGES
    )
    cards = "\n".join(card(t, depth) for t in TREKS)
    more = (
        f'<div class="more-row" data-more-row><a class="btn btn-quiet more-btn" href="{"../" * depth}treks/" data-more>'
        f'<span data-more-label>See all {len(TREKS)} treks</span> <span class="more-chev" aria-hidden="true"></span></a></div>'
        if limit else ""
    )
    return f"""<section class="section" id="treks" aria-labelledby="treks-h">
  <div class="wrap">
    <div class="section-head">
      <{heading_tag} id="treks-h" class="h-section">The trek journal</{heading_tag}>
      <p class="lead">All {len(TREKS)} Baby Panda Treks so far, newest first, from our first monsoon trek in the Sahyadris to the shola forests of Kodaikanal.</p>
    </div>
    <div class="seg" role="tablist" aria-label="Filter treks by mountain range" data-seg>
      <span class="seg-pill" aria-hidden="true"></span>{seg}
    </div>
    <ul class="grid" data-grid{f' data-limit="{limit}"' if limit else ""}>
{cards}
    </ul>
    {more}
  </div>
</section>
"""


def map_section(depth):
    up = "../" * depth
    pts = []
    for t in TREKS:
        at = ROUTES[t["slug"]]["at"] if t["slug"] in ROUTES else t.get("at")
        if at:
            pts.append({"name": t["name"], "url": f"{up}treks/{t['slug']}.html", "lat": at[0], "lon": at[1]})
    legend = "".join(
        f'<li><a href="{up}treks/{t["slug"]}.html">{e(t["name"])}</a><span>{e(t["place"].split(", ")[-1])}</span></li>'
        for t in TREKS
    )
    return f"""<section class="section map-sec" id="map" aria-labelledby="map-h">
  <div class="wrap">
    <div class="section-head"><h2 id="map-h" class="h-section">Where we've walked</h2>
    <p class="lead">From the Sahyadri forts around Mumbai and Pune to the Andhra waterfalls near Chennai and the shola forests of Kodaikanal. Pins are approximate; a few treks aren't pinned yet.</p></div>
    <div class="map-wrap">
      <div class="map" data-map data-points='{e(json.dumps(pts))}' role="region" aria-label="Map of India with a pin at each trek location"></div>
      <ul class="map-list">{legend}</ul>
    </div>
  </div>
</section>
"""


# ---------- a trail in 3D, with its height profile as the scrubber ----------
def trail(slug, name, depth, eyebrow, level="h2"):
    up = "../" * depth
    r = ROUTES[slug]
    with open(os.path.join(ROOT, "assets", "3d", slug + ".json"), encoding="utf-8") as f:
        pts = [(p[3], p[2]) for p in json.load(f)["route"]]
    W, H = 1000, 200
    x1 = pts[-1][0]
    span = max(60, r["hi"] - r["lo"])
    y0, y1 = r["lo"] - span * .12, r["lo"] + span * 1.08
    line = "M" + " L".join(f"{a / x1 * W:.1f} {H - (b - y0) / (y1 - y0) * H:.1f}" for a, b in pts)
    area = f"{line} L{W} {H} L0 {H}Z"
    start, end = pts[0][1], pts[-1][1]
    if r["climb"]:
        going = f"{r['climb']:,} m of climbing one way"
    else:
        going = f"{start - end:,} m down one way"
    data = e(json.dumps({"id": slug, "base": f"{up}assets/3d/", "y0": round(y0, 1), "y1": round(y1, 1), "pts": pts}))
    cap = f"A mapped route, not a recording of our walk."
    if r["ex"] > 1.05:
        cap += f" Heights are drawn {r['ex']:.1f} times taller so the hills read clearly."
    return f"""<figure class="trail" data-trail="{data}">
  <figcaption class="trail-head">
    <div><p class="eyebrow">{e(eyebrow)}</p><{level} class="trail-title">{e(name)}</{level}><p class="trail-from">{e(r['from'][0].upper() + r['from'][1:])} to {e(r['to'])}</p></div>
    <p class="readout" aria-hidden="true"><span><b data-t-km>0.00</b> km</span><span><b data-t-ele>{start:,}</b> m</span></p>
  </figcaption>
  <div class="trail-view"><canvas data-t-canvas tabindex="0" role="img" aria-label="3D model of the hills around {e(name)} with the route drawn on it. Drag, or use the arrow keys, to turn it."></canvas><p class="hint" aria-hidden="true">Drag to turn</p></div>
  <div class="scrub">
    <svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path class="s-area" d="{area}"/><path class="s-line" d="{line}" vector-effect="non-scaling-stroke"/>
      <clipPath id="walked"><rect data-t-clip width="0" height="{H}"/></clipPath><g clip-path="url(#walked)"><path class="s-area on" d="{area}"/><path class="s-line on" d="{line}" vector-effect="non-scaling-stroke"/></g>
    </svg>
    <span class="s-cursor" aria-hidden="true"></span><span class="s-dot" aria-hidden="true"></span>
    <input type="range" min="0" max="1000" value="0" step="1" aria-label="Move along the trail to {e(r['to'])}" data-t-range>
  </div>
  <div class="trail-foot"><span>Start<b>{start:,} m</b></span><span>{r['km']} km<b>{going}</b></span><span>End<b>{end:,} m</b></span></div>
  <p class="fine">{cap} <a href="{up}credits/">Map credits</a></p>
</figure>"""


# ---------- home sections ----------
def hero_section():
    rot_names = {"katraj-to-sinhagad": "the K2S ridge"}
    places = [rot_names.get(t["slug"], t["name"]) for t in TREKS]
    h, r = BY_SLUG["harishchandragad"], ROUTES["harishchandragad"]
    return f"""<section class="hero" aria-labelledby="hero-h" data-hero>
  <div class="hero-stick">
    <div class="hero-3d">
      <img class="still" data-src="assets/img/hero-still.webp" alt="" width="1600" height="1000">
      <noscript><img class="still on" src="assets/img/hero-still.webp" alt="" width="1600" height="1000"></noscript>
      <canvas data-hero-canvas tabindex="0" role="img" aria-label="3D model of the hills at Harishchandragad, a fort in the Sahyadris. Drag, or use the arrow keys, to turn it."></canvas>
      <span class="hero-shade" aria-hidden="true"></span>
    </div>
    <div class="wrap beats">
      <div class="beat b0" data-beat="0,.2">
        <p class="eyebrow">Baby Panda Treks · {len(TREKS)} treks and counting</p>
        <h1 id="hero-h" class="display">Weekends, on&nbsp;foot.</h1>
        <p class="hero-rot">We've walked to <span class="rot" data-rot='{e(json.dumps(places))}'><span class="rot-word">{e(places[0])}</span></span></p>
        <p class="hero-sub">Small-group treks to forts, waterfalls and peaks across the Sahyadris, the Eastern Ghats and the Palani Hills.</p>
        <div class="actions">
          <a class="btn" href="#treks">Read the trek journal</a>
          <a class="btn btn-quiet" href="#join">Join the next trek</a>
        </div>
      </div>
      <div class="beat b1" data-beat=".24,.44">
        <p class="eyebrow">Trek {h['num']} of {len(TREKS)}</p>
        <h2 class="h-section">{e(h['name'])}</h2>
        <p class="lead">{e(h['summary'])}</p>
      </div>
      <div class="beat b2" data-beat=".5,.78">
        <p class="eyebrow">{e(r['from'])} to {e(r['to'])}</p>
        <p class="big-read" aria-hidden="true"><span><b data-h-km>0.00</b> km</span><span><b data-h-ele>{r['lo']}</b> m high</span></p>
        <p class="sr">{r['km']} km one way, from {r['lo']} m up to {r['hi']:,} m.</p>
      </div>
      <div class="beat b3" data-beat=".86,1.2">
        <h2 class="display">That's one weekend.</h2>
        <p class="lead">{r['km']} km and {r['climb']} m of climbing, one way. <a href="treks/{h['slug']}.html">Read about {e(h['name'])}</a></p>
      </div>
    </div>
    <p class="hint hero-hint" aria-hidden="true">Drag the mountain</p>
  </div>
</section>
"""


def crew_section():
    n = len(TREKS)
    return f"""<section class="crew" id="crew" aria-labelledby="crew-h" data-crew>
  <div class="crew-stick">
    <figure class="crew-photo" data-crew-photo>
      <img class="crew-img" src="assets/img/crew-1100.jpg" srcset="assets/img/crew-1100.jpg 1100w, assets/img/crew-1920.jpg 1920w" sizes="(max-width: 45rem) 170vw, 110vw" alt="The Baby Panda crew seen from behind in silhouette, arms raised, on a misty Sahyadri fort" width="1920" height="964" loading="lazy">
      <span class="crew-word" aria-hidden="true">THE CREW · THE CREW</span>
    </figure>
    <div class="crew-copy wrap">
      <p class="eyebrow">The crew</p>
      <h2 id="crew-h" class="h-section">{n} summits. Same arms in the air.</h2>
      <p class="lead">Wet shoes, misty forts, and a group that's grown with every trek. There's room for you on the next one.</p>
      <div class="actions"><a class="btn" href="#join">Join the next trek</a><a class="btn btn-quiet" href="#treks">See where we've been</a></div>
    </div>
  </div>
</section>
<section class="stats wrap" aria-label="At a glance">
  <div><b data-count="{n}">{n}</b><span>treks so far</span></div>
  <div><b data-count="3">3</b><span>states</span></div>
  <div><b data-count="3">3</b><span>mountain ranges</span></div>
  <div><b data-count="1">1</b><span>app of our own</span></div>
</section>
"""


def stage_section():
    items = []
    for t in TREKS:
        s = t["slug"]
        if not has_3d(s):
            continue
        r = ROUTES.get(s)
        item = {"id": s, "name": t["name"], "num": t["num"], "url": f"treks/{s}.html", "place": t["place"]}
        if r:
            item.update(way=f"{r['from'][0].upper() + r['from'][1:]} to {r['to']}", km=f"{r['km']:g}", climb=r["climb"], hi=f"{r['hi']:,}", ex=r["ex"])
        items.append(item)
    first = items[0]
    opts = "".join(f'<li><button type="button" data-i="{i}"{" aria-current=true" if not i else ""}><small>{t["num"]}</small>{e(t["name"])}</button></li>' for i, t in enumerate(items))
    return f"""<section class="stage" id="mountains" aria-labelledby="stage-h" data-stage='{e(json.dumps(items))}'>
  <div class="stage-in">
    <canvas data-s-canvas tabindex="0" role="img" aria-label="3D model of the selected trek. Drag, or use the arrow keys, to turn it."></canvas>
    <div class="wrap stage-top">
      <h2 id="stage-h" class="h-section">Hold the mountain.</h2>
      <p class="lead">{len(items)} of our treks, built from real height and satellite data. Pick one, then turn it.</p>
    </div>
    <div class="stage-low">
      <div class="wrap stage-info" aria-live="polite">
        <div><p class="eyebrow" data-s-way>{e(first['way'])}</p><h3 data-s-name>{e(first['name'])}</h3></div>
        <dl data-s-facts><div><dt>One way</dt><dd data-s-km>{first['km']} km</dd></div><div><dt>Climb</dt><dd data-s-climb>{first['climb']} m</dd></div><div><dt>Highest point</dt><dd data-s-hi>{first['hi']} m</dd></div></dl>
        <a class="btn btn-quiet" href="{first['url']}" data-s-link>Read the story</a>
      </div>
      <div class="dial">
        <button type="button" class="dial-arrow" data-s-prev aria-label="Newer trek"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>
        <ul data-s-dial>{opts}</ul>
        <button type="button" class="dial-arrow" data-s-next aria-label="Older trek"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
      </div>
      <p class="wrap fine">Mapped routes, not recordings of our walks. Heights are drawn up to 2.2 times taller. <a href="credits/">Map credits</a></p>
    </div>
  </div>
</section>
"""


def thadam_section(depth):
    up = "../" * depth
    feats = [
        ("Verified trail cards", "True distance, total climb, time by fitness level and the steepest stretch, computed from real route and elevation data."),
        ("Works with no signal", "Download a trail pack before you lose network. Map, route and your position keep working on the trail."),
        ("Off-route alerts", "If you stray more than 40 m from the path, your phone buzzes and shows the way back."),
        ("Check in, check out", "Tell the trail office you've started. If you're overdue, someone knows. Safety features are always free."),
    ]
    items = "".join(f'<li><h3>{e(a)}</h3><p>{e(b)}</p></li>' for a, b in feats)
    screens = [("shot-home", "Find a walk"), ("shot-longwood", "Check the trail"), ("shot-story", "Hear the story")]
    tabs = "".join(f'<button type="button" data-p-tab="{i}" aria-pressed="{"true" if not i else "false"}">{e(b)}</button>' for i, (_, b) in enumerate(screens))
    urls = e(json.dumps([f"{up}assets/img/{a}.jpg" for a, _ in screens]))
    return f"""<section class="section thadam" id="thadam" aria-labelledby="thadam-h">
  <div class="wrap thadam-grid">
    <div class="thadam-copy">
      <p class="app-tag"><img src="{up}assets/img/icon.svg" alt="" width="44" height="44"><span>Our app<b lang="ta">தடம்</b></span></p>
      <h2 id="thadam-h" class="h-section">Thadam: a trail companion for when the signal drops.</h2>
      <p class="lead">On our treks we kept running into two problems: trail information that was wrong or missing, and no help once the network disappeared. Thadam is our answer, starting with Tamil Nadu's forest and temple trails.</p>
      <div class="actions">
        <a class="btn" href="{THADAM}">Get the Android app</a>
        <a class="btn btn-quiet" href="{THADAM}/app/">Open it in the browser</a>
      </div>
      <p class="fine">Free · Preview build · Tamil, English and 11 more languages</p>
    </div>
    <div class="phone3d" data-phone='{urls}'>
      <img src="{up}assets/img/shot-home.jpg" alt="Thadam's home screen, with walks and treks near you" width="780" height="1688" loading="lazy">
      <canvas tabindex="0" role="img" aria-label="3D phone showing Thadam. Flick it to see the next screen."></canvas>
      <div class="tabs" role="group" aria-label="Thadam screens">{tabs}</div>
    </div>
    <ul class="feats">{items}</ul>
  </div>
  <div class="wrap">{trail("velliangiri", "Velliangiri Hills", depth, "Real Thadam data", "h3")}</div>
</section>
"""


def join_section():
    phones = " or ".join(f'<a href="tel:{t}">{d}</a>' for d, t in PHONES)
    return f"""<section class="section" id="join" aria-labelledby="join-h">
  <div class="wrap">
    <div class="join-head">
      <div class="section-head">
        <h2 id="join-h" class="h-section">Join the next trek</h2>
        <p class="lead">We announce every trip on Instagram first. Small groups, pickup points shared with each trip, and no experience needed for most trails.</p>
      </div>
      <button class="cub" type="button" aria-label="Say hello to the baby panda" data-cub><img src="assets/img/cub.webp" alt="" width="480" height="480" loading="lazy" decoding="async"></button>
    </div>
    <ol class="steps">
      <li><h3>Follow along</h3><p>New treks, dates and pickup points go up on <a href="{IG}" rel="noopener">@babypanda.top</a>.</p></li>
      <li><h3>Register</h3><p>Sign up on our <a href="{LINKS}">links page</a> and hop into the WhatsApp group. We'll confirm your spot and send the details.</p></li>
      <li><h3>Show up ready</h3><p>Good shoes, water, a rain layer. Each trek post here says what else to pack.</p></li>
    </ol>
    <div class="actions">
      <a class="btn" href="{LINKS}">Register for a trek</a>
      <a class="btn btn-quiet" href="{IG}" rel="noopener">Follow on Instagram</a>
    </div>
    <p class="fine">Questions? Call {phones}, or message us on Instagram.</p>
  </div>
</section>
"""


# ---------- pages ----------
def page_home():
    out = head(
        "Baby Panda Treks",
        f"{len(TREKS)} small-group treks so far to forts, waterfalls and peaks across Maharashtra, Tamil Nadu and Andhra Pradesh, plus Thadam, our offline trail companion.",
        "/", 0,
        preload='<link rel="modulepreload" href="assets/js/relief.js?v=' + V + '">\n',
    )
    out += '<body class="home">\n' + nav(0) + '<main id="main">\n'
    out += hero_section() + crew_section() + stage_section() + journal(0, limit=6) + map_section(0) + thadam_section(0) + join_section() + faq_section()
    return out + "</main>\n" + footer(0)


FAQS = [
    ("Do I need trekking experience?",
     "Not for most of our trails. Each trek post describes the terrain, so you can judge whether it suits you. If you're unsure, call or message us before registering."),
    ("How do I sign up?",
     "Every trip is announced on our Instagram, @babypanda.top, with the date, pickup points and a registration link in the bio. We confirm your spot after you register."),
    ("What should I carry?",
     "Shoes with good grip, at least two litres of water, a rain layer and a small snack. Waterfall and canyon treks need a change of clothes. Each trek post lists what else to pack."),
    ("What happens if it rains heavily?",
     "Streams and canyons can rise quickly. If a crossing or a stretch looks unsafe on the day, we turn back. No view is worth the risk."),
    ("Is Thadam free?",
     "Thadam is a free Android app, in preview, that you can download from thadam.babypanda.top. Its safety features — offline maps, off-route alerts and check-in — will always be free."),
]


def faq_section():
    items = "".join(
        f'<details><summary>{e(q)}<span class="chev" aria-hidden="true"></span></summary><p>{e(a)}</p></details>'
        for q, a in FAQS
    )
    return f"""<section class="section faq" id="faq" aria-labelledby="faq-h">
  <div class="wrap faq-grid">
    <div class="section-head"><h2 id="faq-h" class="h-section">First trek with us?</h2><p class="lead">The questions people ask most before signing up.</p></div>
    <div class="faq-list">{items}</div>
  </div>
</section>
"""


def page_treks():
    out = head(
        "Trek journal · Baby Panda Treks",
        "Every Baby Panda trek so far: Sahyadri forts and canyons, Andhra waterfalls and Kodaikanal forest trails.",
        "/treks/", 1,
    )
    return out + '<body class="list">\n' + nav(1, "treks") + '<main id="main" class="pad-top">' + journal(1, "h1") + "</main>\n" + footer(1)


def page_trek(i):
    t = TREKS[i]
    s = t["slug"]
    when = fmt_date(t["date"])
    prev_t = TREKS[i - 1] if i > 0 else None
    next_t = TREKS[i + 1] if i + 1 < len(TREKS) else None
    facts = "".join(f"<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in t["facts"])
    body = "".join(f"<p>{e(p)}</p>" for p in t["body"])
    links = "".join(
        f'<a class="btn{" btn-quiet" if j else ""}" href="{u}" rel="noopener">{e(label)}</a>'
        for j, (label, u) in enumerate(t["links"])
    )
    meta = [e(t["kind"]), e(t["range"])]
    if when:
        meta.insert(0, f'<time datetime="{t["date"]}">{when}</time>')
    words = sum(len(p.split()) for p in t["body"]) + len(t["summary"].split())
    meta.append(f"{max(1, round(words / 200))} min read")

    def pn_link(o, label, cls):
        if not o:
            return "<span></span>"
        return f'<a class="{cls}" href="{o["slug"]}.html"><span class="pn-img">{picture(o, "../", small=True)}</span><span><small>{label}</small>{e(o["name"])}</span></a>'

    pn = f'<nav class="pn wrap" aria-label="More treks">{pn_link(prev_t, "Newer", "pn-prev")}{pn_link(next_t, "Older", "pn-next")}</nav>'
    byg = [
        "Tell someone at home where you're going and when you expect to be back.",
        "Carry at least two litres of water and something salty to eat.",
        "Wear shoes with real grip; wet rock and laterite are slippery.",
        "Pack out everything you carry in. Leave no trace.",
    ]
    if t["kind"] in ("Waterfall", "Rock pool", "Canyon"):
        byg.insert(1, "Water levels change fast after rain. If a crossing looks wrong, turn back.")
    if t["range"] == "Sahyadris":
        byg.insert(1, "Monsoon trails are beautiful and slippery. Start early and finish before dark.")
    byg_html = "".join(f"<li>{e(x)}</li>" for x in byg)
    tn = "Tamil Nadu" in t["place"]
    plug = (
        f'<aside class="plug"><img src="../assets/img/icon.svg" alt="" width="56" height="56"><div><h2>Trekking in {"Tamil Nadu" if tn else "the hills"}?</h2>'
        f'<p>Thadam gives you honest trail data and keeps working with no signal.</p><a href="{THADAM}">Get the Android app</a></div></aside>'
    )
    def model(eager):  # a mountain, but no mapped route yet
        return f"""<figure class="shot wrap model" data-model='{e(json.dumps({"id": s, "base": "../assets/3d/"}))}'><div class="shot-in">{picture(t, "../", eager=eager, model=True)}<canvas tabindex="0" role="img" aria-label="3D model of the hills at {e(t['name'])}. Drag, or use the arrow keys, to turn it."></canvas><p class="hint" aria-hidden="true">Drag to turn</p></div><figcaption>The hills around {e(t['name'])}, from real height and satellite data. Heights are drawn 2.2 times taller. <a href="../credits/">Map credits</a></figcaption></figure>"""

    walk = ""
    if s in ROUTES:
        walk = f'<section class="wrap trail-sec" aria-label="The trail in 3D">{trail(s, t["name"], 1, "Walk it here first")}</section>'
    if s in PHOTOS:
        p = PHOTOS[s]
        lead_pic = f'<figure class="shot wrap" data-shot><div class="shot-in">{picture(t, "../", eager=True)}</div><figcaption>{e(p["shows"])}. {credit(p)}</figcaption></figure>'
        if has_3d(s) and not walk:
            walk = f'<section class="trail-sec" aria-label="The hills in 3D">{model(False)}</section>'
    elif has_3d(s):
        lead_pic = model(True)
    else:
        lead_pic = f'<figure class="shot wrap" data-shot><div class="shot-in">{picture(t, "../", eager=True)}</div></figure>'
    out = head(f"{t['name']} · Baby Panda Treks", t["summary"], f"/treks/{s}.html", 1)
    out += '<body class="post">\n<div class="progress" aria-hidden="true"><span data-progress></span></div>\n' + nav(1, "treks")
    out += f"""<main id="main">
<article>
  <header class="post-head wrap">
    <a class="back" href="./">All treks</a>
    <p class="eyebrow">Trek {t['num']} · {" · ".join(meta)}</p>
    <h1 class="display">{e(t['name'])}</h1>
    <p class="post-place">{e(t['place'])}</p>
  </header>
  {lead_pic}
  <div class="wrap post-grid">
    <div class="prose">
      <p class="lead">{e(t['summary'])}</p>
      {body}
      <div class="actions">{links}</div>
    </div>
    <aside class="facts" aria-label="Trek facts">
      <h2>At a glance</h2>
      <dl>{facts}</dl>
    </aside>
  </div>
  {walk}
  <div class="wrap byg-wrap">
    <section class="byg" aria-labelledby="byg-h"><h2 id="byg-h">Before you go</h2><ul>{byg_html}</ul></section>
    {plug}
  </div>
</article>
{pn}
</main>
"""
    return out + footer(1)


def page_credits():
    def line(p):
        if "licence" in p:
            return f'“{e(p["title"])}” by {e(p["by"])}, <a href="{p["licence_url"]}" rel="license noopener">{p["licence"]}</a>. <a href="{p["source"]}" rel="noopener">Original on Wikimedia Commons</a>'
        return f'{e(p["shows"])}. A still from <a href="{p["source"]}" rel="noopener">our reel</a>'

    rows = "".join(
        f'<li><img src="../assets/photos/{s}-640.webp" alt="" width="640" height="360" loading="lazy"><div><h3>{e(BY_SLUG[s]["name"])}</h3>'
        f'<p>{line(p)}</p></div></li>'
        for s, p in PHOTOS.items()
    )
    out = head("Photo and map credits · Baby Panda Treks", "Who took the photos on babypanda.top, and where the maps, heights and satellite pictures come from.", "/credits/", 1)
    return out + '<body class="credits">\n' + nav(1) + f"""<main id="main" class="pad-top">
<section class="section"><div class="wrap">
  <div class="section-head"><h1 class="h-section">Photo and map credits</h1><p class="lead">Some of these photos are our own. For the rest, these people shared their work so that we could use it. Thank you.</p></div>
  <h2 class="h-sub">Photos</h2>
  <p class="muted">Every photo is cropped, resized and lightly compressed. Some show a place near the trek rather than the trail itself; the title says what is in the picture. A changed version of a CC BY-SA photo keeps the same licence.</p>
  <ul class="credit-list">{rows}</ul>
  <h2 class="h-sub">Mountains, routes and maps</h2>
  <ul class="plain">
    <li><b>Colours of the land.</b> <a href="https://s2maps.eu" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), <a href="https://creativecommons.org/licenses/by/4.0/" rel="license noopener">CC BY 4.0</a>. We changed the colours and lit the hills in Blender.</li>
    <li><b>Shape of the land.</b> <a href="https://registry.opendata.aws/terrain-tiles/" rel="noopener">Terrain Tiles on AWS</a>, using SRTM data courtesy of the U.S. Geological Survey. We smoothed it and drew the heights taller where the page says so.</li>
    <li><b>Routes.</b> © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a>, under the ODbL. Heights along each route come from the Copernicus DEM through <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a>. The routes are mapped, not recorded on our walks, and a guide has not checked them yet. Don't navigate with them.</li>
    <li><b>Map of our treks.</b> <a href="https://openfreemap.org" rel="noopener">OpenFreeMap</a>, © OpenMapTiles, data from OpenStreetMap, drawn with MapLibre.</li>
  </ul>
</div></section>
</main>
""" + footer(1)


def absolute(s):
    """404.html is served for any address, so its links start at the root."""
    for a, b in (('href="./"', 'href="/"'), ('href="./#', 'href="/#'), ('href="treks/', 'href="/treks/'), ('href="credits/', 'href="/credits/'),
                 ('src="assets/', 'src="/assets/'), ('href="assets/', 'href="/assets/'), ('href="favicon.ico"', 'href="/favicon.ico"')):
        s = s.replace(a, b)
    return s


def page_404():
    out = head("Off trail · Baby Panda Treks", "This page doesn't exist.", "/404.html", 0) + '<body class="nf">\n' + nav(0)
    out += """<main id="main" class="nf-main wrap">
  <p class="eyebrow">404</p>
  <h1 class="display">You've wandered off the trail.</h1>
  <p class="lead">This page doesn't exist. Head back and pick a trek.</p>
  <div class="actions"><a class="btn" href="/treks/">See all treks</a><a class="btn btn-quiet" href="/">Home</a></div>
</main>
"""
    return absolute(out + footer(0))


def page_join():
    """/join moved to the links page. This only forwards old links and bookmarks."""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Baby Panda Treks: links</title>
<link rel="canonical" href="{LINKS}">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url={LINKS}">
</head>
<body><p>This page has moved to <a href="{LINKS}">links.babypanda.top</a>.</p></body>
</html>
"""


def write(rel, text):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    print("wrote", rel)


if __name__ == "__main__":
    write("index.html", page_home())
    write("treks/index.html", page_treks())
    for i in range(len(TREKS)):
        write(f"treks/{TREKS[i]['slug']}.html", page_trek(i))
    write("credits/index.html", page_credits())
    write("404.html", page_404())
    write("join/index.html", page_join())
