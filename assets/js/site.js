/* Baby Panda Treks: motion and 3D.
   The pages are complete without this file. Everything moves on one small spring engine
   (damping + response), so any motion can be caught, turned round or thrown at any moment. */
const doc = document.documentElement;
const reduce = doc.classList.contains('calm');
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixn = (a, b, k) => a + (b - a) * k;

/* ---------- springs ---------- */
class Spring {
  constructor(value = 0, { damping = 1, response = 0.4 } = {}) { this.value = this.target = value; this.velocity = 0; this.set(damping, response); }
  set(damping, response) { this.k = (2 * Math.PI / response) ** 2; this.c = 4 * Math.PI * damping / response; return this; }
  to(t) { this.target = t; wake(); return this; }
  jump(v) { this.value = this.target = v; this.velocity = 0; wake(); return this; }
  step(dt) { this.velocity += (-this.k * (this.value - this.target) - this.c * this.velocity) * dt; this.value += this.velocity * dt; }
  get settled() { return Math.abs(this.velocity) < 0.001 && Math.abs(this.value - this.target) < 0.0005; }
}
const springs = new Set(), renderers = new Set();
let running = false, last = 0;
const spring = (v, o) => { const s = new Spring(v, o); springs.add(s); return s; };
function wake() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }
function tick(now) {
  let dt = clamp((now - last) / 1000, 0.001, 0.064); last = now;
  const n = Math.ceil(dt / 0.008); dt /= n;
  let busy = false;
  for (const s of springs) {
    if (s.settled) { s.value = s.target; s.velocity = 0; continue; }
    for (let i = 0; i < n; i++) s.step(dt);
    busy = true;
  }
  running = false;
  for (const r of renderers) r();
  if (busy && !running) { running = true; requestAnimationFrame(tick); }
}
// run fn only on frames where one of these springs changed
const follow = (list, fn) => {
  let was = null;
  renderers.add(() => { const now = list.map((s) => s.value); if (was && now.every((v, i) => v === was[i])) return; was = now; fn(...now); });
  wake();
};
const engine = { spring, renderers, wake, reduce };

/* ---------- work tied to scrolling runs on the frame clock ---------- */
const jobs = new Set();
let queued = false;
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; for (const j of jobs) j(); }); } };
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);
const onScroll = (fn) => { jobs.add(fn); fn(); };
const near = (el, fn, rootMargin = '600px 0px') => { const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin }); io.observe(el); };
const pinned = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1); };
const frames = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });

/* ---------- 3D: loaded after the words are on screen ---------- */
let engine3d = null;
const relief = () => (engine3d ||= import('./relief.js' + new URL(import.meta.url).search));
const flat = () => {
  if (doc.classList.contains('no3d')) return;
  doc.classList.add('no3d');
  const s = $('.still[data-src]'); if (s) { s.src = s.dataset.src; s.classList.add('on'); }
  queue();
};
const turned = (canvas, box) => canvas.addEventListener('turned', () => box.classList.add('turned'), { once: true });
const narrow = () => innerWidth < 832;

/* ---------- nav ---------- */
const nav = $('[data-nav]');
if (nav) onScroll(() => nav.classList.toggle('scrolled', scrollY > 8));

/* ---------- hero: one mountain, one day, told by scrolling ---------- */
const hero = $('[data-hero]');
if (hero) {
  const beats = $$('[data-beat]', hero).map((el) => ({ el, at: el.dataset.beat.split(',').map(Number) }));
  const hint = $('.hero-hint', hero), canvas = $('[data-hero-canvas]', hero);
  const go = spring(0, { damping: 1, response: 0.38 });
  const still = () => reduce || doc.classList.contains('no3d');
  follow([go], (p) => {
    if (still()) p = 0;
    for (const { el, at: [a, b] } of beats) {
      const o = Math.min(a ? smooth(a, a + 0.05, p) : 1, 1 - smooth(b - 0.05, b, p));
      el.style.opacity = o.toFixed(3); el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      el.style.translate = `0 ${((p < (a + b) / 2 ? 1 - o : o - 1) * 28 * (a || p > 0.05 ? 1 : 0)).toFixed(1)}px`;
    }
    if (hint) hint.style.opacity = p > 0.04 ? 0 : '';
  });
  onScroll(() => { const p = still() ? 0 : pinned(hero); if (Math.abs(p - go.target) > 1e-4) go.to(p); });
  go.jump(go.target);

  (async () => {
    const base = 'assets/3d/', id = 'harishchandragad';
    const early = fetch(`${base}${id}-dawn.webp`); early.catch(() => {}); // starts while the 3D code is still arriving
    await frames(2);
    const { Relief, terrain } = await relief();
    const r = new Relief(canvas, engine);
    const land = await terrain(base, id, 'dawn', early);
    // where the camera stands at each point of the story; w = how closely it follows the walker
    const keys = [
      { p: 0, yaw: 0.62, pitch: 0.4, dist: 2.05, w: 0, ox: 0.4, oy: -0.02 },
      { p: 0.3, yaw: 2.4, pitch: 0.33, dist: 1.36, w: 1, ox: 0.3, oy: 0.12 },
      { p: 0.74, yaw: 3.0, pitch: 0.3, dist: 1.2, w: 1, ox: 0.3, oy: 0.14 },
      { p: 1, yaw: 3.9, pitch: 0.42, dist: 2.25, w: 0, ox: 0.16, oy: -0.36 },
    ];
    const km = $('[data-h-km]', hero), ele = $('[data-h-ele]', hero);
    let light = [land.img, land.img, land.img], anchor = go.value;
    r.show(land, { animate: false });
    const place = (p) => {
      let i = 0; while (i < keys.length - 2 && p > keys[i + 1].p) i++;
      const a = keys[i], b = keys[i + 1], k = smooth(a.p, b.p, p), v = (n) => mixn(a[n], b[n], k);
      const f = clamp((p - 0.34) / 0.42, 0, 1), here = r.pointAt(f), w = v('w'), small = narrow();
      r.pose = { yaw: v('yaw'), pitch: v('pitch'), dist: v('dist'), at: [here.x * w, mixn(0.03, here.y, w), here.z * w], ox: small ? 0 : v('ox'), oy: small ? mixn(-0.36, -0.22, w) : v('oy'), fit: small ? 0.86 : 1.15 };
      r.trail.jump(f);
      km.textContent = (here.m / 1000).toFixed(2); ele.textContent = Math.round(here.ele).toLocaleString('en-IN');
      if (!reduce) { if (p < 0.5) r.lights(light[0], light[1], smooth(0.02, 0.38, p)); else r.lights(light[1], light[2], smooth(0.52, 0.94, p)); }
      r.touch();
    };
    place(still() ? 0 : go.value); follow([go], (p) => place(still() ? 0 : p));
    addEventListener('resize', () => place(still() ? 0 : go.value));
    // your turn of the mountain eases back once the story moves on
    onScroll(() => { if (Math.abs(go.target - anchor) > 0.02) { anchor = go.target; if (r.turn.target || r.tip.target) { r.turn.to(0); r.tip.to(0); } } });
    turned(canvas, hero);
    canvas.classList.add('ready');
    if (!reduce && go.value < 0.1) { r.line.jump(1); r.rise.jump(0); setTimeout(() => { r.rise.to(1); r.line.to(0); }, 350); }
    if (!reduce) {
      const [day, dusk] = await Promise.all([terrain(base, id, 'day'), terrain(base, id, 'dusk')].map((t) => t.catch(() => land))); // no day or dusk: it stays dawn
      light = [land.img, day.img, dusk.img]; place(go.value);
    }
  })().catch(flat);

  // "We've walked to ...": every place we've been, one after another
  const rot = $('[data-rot]', hero);
  if (rot && !reduce) {
    const names = JSON.parse(rot.dataset.rot);
    let i = 0, paused = false;
    rot.parentElement.addEventListener('pointerenter', () => { paused = true; });
    rot.parentElement.addEventListener('pointerleave', () => { paused = false; });
    setInterval(() => {
      if (paused || document.hidden || go.value > 0.15) return;
      i = (i + 1) % names.length;
      const old = $('.rot-word:not(.out)', rot), nu = document.createElement('span');
      nu.className = 'rot-word in'; nu.textContent = names[i];
      old.classList.add('out'); rot.append(nu); void nu.offsetWidth; nu.classList.remove('in');
      setTimeout(() => old.remove(), 750);
    }, 2600);
  }
}

/* ---------- crew: a word slides behind the people ---------- */
const crew = $('[data-crew]');
if (crew && !reduce) {
  const photo = $('[data-crew-photo]', crew), go = spring(0, { damping: 1, response: 0.4 });
  follow([go], (p) => photo.style.setProperty('--p', p.toFixed(4)));
  onScroll(() => { const r = crew.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return; go.to(pinned(crew) * 0.82 + clamp(1 - r.top / innerHeight, 0, 1) * 0.18); });
  go.jump(go.target);
}

/* ---------- stage: spin the dial, hold the mountain ---------- */
const stage = $('[data-stage]');
if (stage) near(stage, () => (async () => {
  const items = JSON.parse(stage.dataset.stage), base = 'assets/3d/', canvas = $('[data-s-canvas]', stage);
  const list = $('[data-s-dial]', stage), buttons = $$('button', list), prev = $('[data-s-prev]', stage), next = $('[data-s-next]', stage);
  const { Relief, terrain } = await relief();
  const r = new Relief(canvas, engine);
  const frame = () => { const s = narrow(); r.pose = { yaw: 0.7, pitch: s ? 0.6 : 0.46, dist: s ? 2.3 : 2.36, at: [0, 0.03, 0], ox: s ? 0 : 0.12, oy: s ? 0.06 : 0.05, fit: s ? 0.9 : 1.35 }; r.touch(); };
  frame(); addEventListener('resize', frame);
  r.trail.set(1, 2.6);
  let current = -1, asked = 0, timer = 0, aim = null, drawing = false;
  renderers.add(() => { if (drawing && r.mix.value > 0.72 && r.rise.value > 0.72) { drawing = false; r.trail.to(1); } });
  const load = async (i, first) => {
    const ask = ++asked;
    try {
      const t = await terrain(base, items[i].id);
      if (ask !== asked) return;
      r.show(t, { animate: !first });
      if (reduce) r.trail.jump(1); else { r.trail.jump(0); drawing = true; }
      canvas.style.opacity = '';
      if (!navigator.connection?.saveData) for (const n of [i + 1, i - 1]) if (items[n]) terrain(base, items[n].id).catch(() => {});
    } catch { if (first) throw new Error('no terrain'); }
  };
  const select = (i, first) => {
    if (i === current) return;
    current = i;
    const it = items[i];
    buttons.forEach((b, n) => (n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    $('[data-s-name]', stage).textContent = it.name;
    $('[data-s-way]', stage).textContent = it.way || `${it.place}. Route not mapped yet`;
    $('[data-s-facts]', stage).hidden = !it.km;
    if (it.km) {
      $('[data-s-km]', stage).textContent = `${it.km} km`; $('[data-s-climb]', stage).textContent = it.climb ? `${it.climb.toLocaleString('en-IN')} m` : 'Downhill'; $('[data-s-hi]', stage).textContent = `${it.hi} m`;
    }
    const a = $('[data-s-link]', stage); a.href = it.url; a.setAttribute('aria-label', `Read the story of ${it.name}`);
    prev.disabled = !i; next.disabled = i === items.length - 1;
    clearTimeout(timer);
    if (!first) timer = setTimeout(() => load(i), aim === null ? 110 : 0);
  };
  const middle = (b) => b.offsetLeft - list.offsetLeft + b.offsetWidth / 2 - list.clientWidth / 2;
  const bring = (i) => { i = clamp(i, 0, items.length - 1); aim = i; select(i); list.scrollTo({ left: middle(buttons[i].parentElement), behavior: reduce ? 'auto' : 'smooth' }); };
  list.addEventListener('scroll', () => {
    if (aim !== null) return;
    const x = list.scrollLeft; let best = 0, gap = Infinity;
    buttons.forEach((b, i) => { const d = Math.abs(middle(b.parentElement) - x); if (d < gap) { gap = d; best = i; } });
    select(best);
  }, { passive: true });
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) list.addEventListener(ev, () => { aim = null; }, { passive: true }); // your hand wins
  list.addEventListener('scrollend', () => { aim = null; });
  buttons.forEach((b, i) => b.addEventListener('click', () => bring(i)));
  prev.addEventListener('click', () => bring(current - 1)); next.addEventListener('click', () => bring(current + 1));
  if (fine) { // a mouse can throw the dial too
    let id = null, x0 = 0, s0 = 0, moved = false, hist = [];
    list.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button) return; id = e.pointerId; x0 = e.clientX; s0 = list.scrollLeft; moved = false; hist = [[e.timeStamp, x0]]; });
    addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return; const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) < 6) return;
      moved = true; list.style.scrollSnapType = 'none'; list.scrollLeft = s0 - dx; hist.push([e.timeStamp, e.clientX]); if (hist.length > 6) hist.shift();
    });
    const up = (e) => {
      if (e.pointerId !== id) return; id = null; if (!moved) return;
      const [ta, xa] = hist[0], [tb, xb] = hist.at(-1), v = e.timeStamp - tb > 80 ? 0 : (xb - xa) / Math.max(1, tb - ta) * 1000;
      const land = list.scrollLeft - v / 1000 * 0.995 / 0.005; let best = 0, gap = Infinity;
      buttons.forEach((b, i) => { const d = Math.abs(middle(b.parentElement) - land); if (d < gap) { gap = d; best = i; } });
      bring(best); setTimeout(() => { list.style.scrollSnapType = ''; }, 700);
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    list.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  }
  turned(canvas, stage);
  select(0, true); list.scrollLeft = middle(buttons[0].parentElement);
  await load(0, true);
  if (!reduce) { r.rise.jump(0); r.line.jump(1); new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); r.rise.to(1); r.line.to(0); } }, { threshold: 0.45 }).observe(canvas); }
})().catch(flat), '1200px 0px');

/* ---------- a trail: the height profile is the handle, the mountain follows ---------- */
$$('[data-trail]').forEach((box) => {
  const d = JSON.parse(box.dataset.trail), pts = d.pts, total = pts.at(-1)[0];
  const range = $('[data-t-range]', box), clip = $('[data-t-clip]', box), scrub = $('.scrub', box), dot = $('.s-dot', box), cur = $('.s-cursor', box);
  const km = $('[data-t-km]', box), ele = $('[data-t-ele]', box), canvas = $('[data-t-canvas]', box);
  const f = spring(reduce ? 1 : 0, { damping: 1, response: 0.4 });
  let mine = false, rel = null;
  const eleAt = (m) => { let i = 1; while (i < pts.length - 1 && pts[i][0] < m) i++; const [a, b] = pts[i - 1], [c, e] = pts[i]; return b + (e - b) * clamp((m - a) / Math.max(1, c - a), 0, 1); };
  const draw = () => {
    const p = clamp(f.value, 0, 1), m = p * total, h = eleAt(m), w = scrub.clientWidth, H = scrub.clientHeight;
    clip.setAttribute('width', (p * 1000).toFixed(1));
    dot.style.transform = `translate(${(p * w).toFixed(1)}px,${((1 - (h - d.y0) / (d.y1 - d.y0)) * H).toFixed(1)}px)`; cur.style.transform = `translateX(${(p * w).toFixed(1)}px)`;
    km.textContent = (m / 1000).toFixed(2); ele.textContent = Math.round(h).toLocaleString('en-IN');
    if (!mine) range.value = Math.round(p * 1000);
    range.setAttribute('aria-valuetext', `${(m / 1000).toFixed(1)} kilometres, ${Math.round(h)} metres high`);
    if (rel) { rel.trail.jump(p); rel.pose.yaw = 0.35 + p * 0.7; rel.touch(); }
  };
  follow([f], draw); addEventListener('resize', draw);
  range.addEventListener('input', () => { mine = true; f.jump(range.value / 1000); }); // glued to the finger
  if (!reduce) onScroll(() => { if (mine) return; const r = box.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; f.to(clamp((innerHeight * 0.62 - r.top) / (r.height * 0.72), 0, 1)); });
  near(box, () => (async () => {
    const { Relief, terrain } = await relief();
    rel = new Relief(canvas, engine);
    const frame = () => { rel.pose = { ...rel.pose, pitch: narrow() ? 0.62 : 0.5, dist: narrow() ? 2.25 : 2.1, at: [0, 0.03, 0], fit: 1.1, oy: 0.04 }; };
    frame(); addEventListener('resize', frame);
    rel.show(await terrain(d.base, d.id), { animate: false }); draw(); turned(canvas, box); canvas.classList.add('ready');
    if (!reduce) { rel.rise.jump(0); near(canvas, () => rel.rise.to(1), '-20% 0px'); }
  })().catch(flat));
});

/* ---------- a mountain with no mapped route ---------- */
$$('[data-model]').forEach((box) => near(box, () => (async () => {
  const d = JSON.parse(box.dataset.model), canvas = $('canvas', box), { Relief, terrain } = await relief();
  const r = new Relief(canvas, engine);
  r.pose = { yaw: 0.6, pitch: 0.42, dist: 2.0, at: [0, 0.04, 0], ox: 0, oy: 0.02, fit: 1.15 };
  r.show(await terrain(d.base, d.id), { animate: false }); turned(canvas, box); await frames(2); box.classList.add('ready');
})().catch(flat)));

/* ---------- Thadam on a phone you can flick ---------- */
const phoneBox = $('[data-phone]');
if (phoneBox) near(phoneBox, () => (async () => {
  const canvas = $('canvas', phoneBox), tabs = $$('[data-p-tab]', phoneBox), { Phone } = await relief();
  const ph = new Phone(canvas, JSON.parse(phoneBox.dataset.phone), engine);
  const mark = (i) => tabs.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  const step = (dir) => { ph.go(ph.index + dir, dir); mark(ph.index); };
  ph.onPick = mark; ph.onTap = () => step(1); ph.onKey = step;
  tabs.forEach((b, i) => b.addEventListener('click', () => { ph.go(i, i < ph.index ? -1 : 1); mark(i); }));
  await ph.load(); await frames(2); phoneBox.classList.add('ready');
  if (!reduce && phoneBox.getBoundingClientRect().top > innerHeight) { ph.yaw.jump(ph.rest - 2.2); near(canvas, () => { ph.yaw.set(1, 1.1); ph.yaw.to(ph.rest); }, '-25% 0px'); }
})().catch(flat));

/* ---------- things arrive as you reach them (never anything already on screen) ---------- */
if (!reduce) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  let row = 0, was = null;
  $$('.card, .steps li, .faq details, .feats li, .map-wrap, .section-head').forEach((el) => {
    const top = Math.round(el.getBoundingClientRect().top);
    if (top <= innerHeight) return;
    row = top === was ? row + 1 : 0; was = top;
    el.style.setProperty('--stagger', `${Math.min(row, 4) * 70}ms`); el.classList.add('reveal'); io.observe(el);
  });
  const cio = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const s = spring(0, { damping: 1, response: 1.1 }); follow([s], (v) => { e.target.textContent = Math.round(v); }); s.to(+e.target.dataset.count);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach((el) => { if (el.getBoundingClientRect().top > innerHeight) { el.textContent = '0'; cio.observe(el); } });
}

/* ---------- cards lean towards the pointer; the photo sits deeper than its frame ---------- */
if (fine && !reduce) $$('.card > a').forEach((a) => {
  const rx = spring(0, { response: 0.45 }), ry = spring(0, { response: 0.45 }), art = $('.card-art', a);
  a.classList.add('tilt');
  follow([rx, ry], (x, y) => {
    a.style.transform = Math.abs(x) + Math.abs(y) < 0.002 ? '' : `rotateX(${x.toFixed(3)}deg) rotateY(${y.toFixed(3)}deg)`;
    art.style.setProperty('--mx', `${(-y * 1.5).toFixed(2)}px`); art.style.setProperty('--my', `${(x * 1.5).toFixed(2)}px`);
  });
  a.addEventListener('pointermove', (e) => { const r = art.getBoundingClientRect(); ry.to(clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 7); rx.to(clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5) * -6); });
  a.addEventListener('pointerleave', () => { rx.to(0); ry.to(0); });
});

/* ---------- filter: the pill is a spring, so quick taps redirect it mid-way ---------- */
const seg = $('[data-seg]'), grid = $('[data-grid]');
if (seg && grid) {
  const pill = $('.seg-pill', seg), buttons = $$('button', seg), limit = +grid.dataset.limit || Infinity;
  const sx = spring(0, { response: 0.35 }), sw = spring(0, { response: 0.35 });
  follow([sx, sw], (x, w) => { pill.style.width = `${w}px`; pill.style.transform = `translateX(${x}px)`; });
  const place = (b, now) => { if (now || reduce) { sx.jump(b.offsetLeft); sw.jump(b.offsetWidth); } else { sx.to(b.offsetLeft); sw.to(b.offsetWidth); } };
  const row = $('[data-more-row]'), more = row && $('[data-more]', row), label = row && $('[data-more-label]', row), open = {};
  let current = buttons.find((b) => b.dataset.filter === location.hash.slice(1)) || buttons[0];
  const mark = () => buttons.forEach((b) => { b.setAttribute('aria-selected', String(b === current)); b.tabIndex = b === current ? 0 : -1; });
  const apply = (animate) => {
    const f = current.dataset.filter; let match = 0, k = 0;
    $$('.card', grid).forEach((c) => {
      const mine = f === 'all' || c.dataset.range === f, show = mine && (open[f] || match < limit);
      if (mine) match++;
      if (show && c.hidden && animate && !reduce) { c.classList.remove('reveal', 'pop'); c.style.setProperty('--stagger', `${Math.min(k, 6) * 45}ms`); void c.offsetWidth; c.classList.add('pop'); }
      c.hidden = !show;
      if (show) { if (animate) c.classList.add('in'); k++; }
    });
    if (!row) return;
    const extra = match - limit; row.hidden = extra <= 0;
    if (extra > 0) {
      more.setAttribute('aria-expanded', String(!!open[f]));
      label.textContent = open[f] ? 'Show fewer' : f === 'all' ? `See ${extra} more treks` : `See ${extra} more in the ${current.firstChild.textContent.trim()}`;
    }
  };
  if (more) {
    more.setAttribute('role', 'button');
    more.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); more.click(); } });
    more.addEventListener('click', (e) => {
      e.preventDefault(); const f = current.dataset.filter; open[f] = !open[f]; apply(true); queue();
      if (!open[f]) row.scrollIntoView({ block: 'center', behavior: 'auto' });
    });
  }
  const select = (b, focus) => { if (b === current) return; current = b; mark(); place(b); if (focus) b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' }); apply(true); queue(); };
  mark(); apply(false);
  const hint = () => seg.classList.toggle('has-more', seg.scrollLeft + seg.clientWidth < seg.scrollWidth - 4);
  seg.addEventListener('scroll', hint, { passive: true }); addEventListener('resize', hint); hint();
  buttons.forEach((b) => { b.addEventListener('pointerdown', (e) => { if (!e.button && e.pointerType === 'mouse') select(b); }); b.addEventListener('click', () => select(b)); });
  seg.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); select(buttons[(buttons.indexOf(current) + d + buttons.length) % buttons.length], true); } });
  const init = () => place(current, true);
  init(); addEventListener('resize', init); document.fonts?.ready.then(init);
}

/* ---------- reading progress ---------- */
const bar = $('[data-progress]');
if (bar) { const art = $('article'); onScroll(() => { bar.style.transform = `scaleX(${pinned(art).toFixed(4)})`; }); }

/* ---------- map: MapLibre + OpenFreeMap, fetched only when you get near it ---------- */
const mapEl = $('[data-map]');
if (mapEl) {
  const VER = '4.7.1', load = () => new Promise((ok, no) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `https://unpkg.com/maplibre-gl@${VER}/dist/maplibre-gl.css` });
    document.head.prepend(css);
    document.head.append(Object.assign(document.createElement('script'), { src: `https://unpkg.com/maplibre-gl@${VER}/dist/maplibre-gl.js`, onload: ok, onerror: no }));
  });
  // the stock dark style is nearly black on black, so repaint land, sea and names in the site's own colours
  const style = () => fetch('https://tiles.openfreemap.org/styles/dark').then((r) => { if (!r.ok) throw r; return r.json(); }).then((st) => {
    st.layers.forEach((l) => {
      const p = l.paint ||= {}, id = l.id;
      if (id === 'background') p['background-color'] = '#211e1a';
      else if (id === 'water') p['fill-color'] = '#0b1214';
      else if (id === 'waterway') p['line-color'] = '#13262b';
      else if (/wood|park/.test(id)) p['fill-color'] = '#25301c';
      else if (/^boundary_state/.test(id)) p['line-color'] = '#575046';
      else if (/^boundary/.test(id)) p['line-color'] = '#7a7164';
      else if (/^highway_(motorway|major)/.test(id)) p['line-color'] = '#3a352e';
      else if (/^place/.test(id)) { p['text-color'] = '#b3aa9d'; p['text-halo-color'] = '#14110e'; delete l.layout['icon-image']; }
    });
    return st;
  });
  const draw = (st) => {
    const pts = JSON.parse(mapEl.dataset.points), pins = {};
    const map = new maplibregl.Map({ container: mapEl, style: st, bounds: [[72.6, 9.6], [80.6, 21.6]], fitBoundsOptions: { padding: 40 }, cooperativeGestures: true, attributionControl: { compact: true } });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    pts.forEach((p, i) => {
      const el = Object.assign(document.createElement('button'), { type: 'button', className: 'map-pin' }), dot = document.createElement('span');
      el.setAttribute('aria-label', p.name); dot.style.setProperty('--d', `${i * 60}ms`); el.append(dot); pins[p.name] = el;
      const a = Object.assign(document.createElement('a'), { href: p.url, textContent: p.name });
      new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).setPopup(new maplibregl.Popup({ offset: 14, closeButton: false }).setDOMContent(a)).addTo(map);
    });
    $$('.map-list li').forEach((li) => { const n = $('a', li).textContent; li.addEventListener('pointerenter', () => pins[n]?.classList.add('hot')); li.addEventListener('pointerleave', () => pins[n]?.classList.remove('hot')); });
  };
  near(mapEl, () => Promise.all([style(), load()]).then(([st]) => draw(st)).catch(() => { mapEl.innerHTML = '<p class="map-fallback">The map couldn\'t load. The list has every trek.</p>'; }), '400px 0px');
  const list = $('.map-list'), edge = () => list.classList.toggle('at-end', list.scrollTop + list.clientHeight >= list.scrollHeight - 4);
  list.addEventListener('scroll', edge, { passive: true }); addEventListener('resize', edge); edge();
}

/* ---------- the cub: looks where you point, turns when you drag, smiles when you say hello ---------- */
const cub = $('[data-cub]');
if (cub) near(cub, async () => {
  const sheet = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  let open, smile;
  try { [open, smile] = await Promise.all([sheet('assets/img/cub-turn.webp'), sheet('assets/img/cub-smile.webp')]); } catch { return; } // the still picture stays
  const S = 480, COLS = 7, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = canvas.height = S; cub.append(canvas);
  const turn = spring(0, { damping: 1, response: 0.55 }), press = spring(1, { damping: 0.8, response: 0.3 });
  let happy = false, shown = '', timer = 0, drag = null, dragged = false;
  // 41 pictures, left to right, with open eyes; every second one also smiling
  const draw = () => {
    const f = Math.round((clamp(turn.value, -1, 1) + 1) * 20), n = happy ? Math.round(f / 2) : f, key = `${happy}${n}`;
    if (key === shown) return; shown = key;
    ctx.clearRect(0, 0, S, S); ctx.drawImage(happy ? smile : open, (n % COLS) * S, Math.floor(n / COLS) * S, S, S, 0, 0, S, S);
  };
  follow([turn], draw); follow([press], (s) => { cub.style.transform = `scale(${s.toFixed(4)})`; });
  draw(); cub.classList.add('live');
  const face = (on) => { happy = on; draw(); };
  const hello = () => { clearTimeout(timer); face(true); }, bye = () => { clearTimeout(timer); timer = setTimeout(face, 1100, false); };
  const middle = () => { const r = cub.getBoundingClientRect(); return r.left + r.width / 2; };
  cub.addEventListener('pointerdown', (e) => { if (e.button) return; drag = { id: e.pointerId, x: e.clientX, from: turn.value }; dragged = false; cub.setPointerCapture(e.pointerId); if (!reduce) press.to(0.96); hello(); });
  cub.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId || reduce) return; const d = e.clientX - drag.x; if (Math.abs(d) > 8) dragged = true; if (dragged) turn.jump(clamp(drag.from - d / cub.clientWidth * 2, -1, 1)); });
  const up = (e) => { if (drag?.id !== e.pointerId) return; drag = null; press.to(1); bye(); };
  cub.addEventListener('pointerup', up); cub.addEventListener('pointercancel', up);
  cub.addEventListener('click', (e) => { if (!e.detail) { hello(); bye(); } }); // from the keyboard
  if (reduce) return;
  if (fine) addEventListener('pointermove', (e) => { if (!drag) turn.to(clamp((middle() - e.clientX) / (innerWidth * 0.55), -1, 1)); }, { passive: true });
  else onScroll(() => { if (drag) return; const r = cub.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) turn.to(clamp(((r.top + r.height / 2) / innerHeight - 0.5) * 1.8, -0.9, 0.9)); });
}, '900px 0px');

/* ---------- between pages: the photo you tap grows into the page you open ---------- */
if (!reduce && 'onpageswap' in window) {
  const page = (u) => u && new URL(u).pathname.replace(/\.html$/, '');
  const shot = $('.shot-in');
  const pic = (url) => { const a = $$('.card > a, .pn a').find((x) => page(x.href) === page(url)); const el = a && $('.card-art, .pn-img', a); if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight ? el : null; };
  const name = (el) => { if (!el) return; if (shot) shot.style.viewTransitionName = 'none'; el.style.viewTransitionName = 'trek'; };
  const clear = () => { $$('.card-art, .pn-img').forEach((e) => { e.style.viewTransitionName = ''; }); if (shot) shot.style.viewTransitionName = ''; };
  addEventListener('pageswap', (e) => { if (e.viewTransition) name(pic(e.activation?.entry?.url)); });
  addEventListener('pagereveal', (e) => { clear(); if (e.viewTransition && !shot) { name(pic(window.navigation?.activation?.from?.url)); e.viewTransition.finished.finally(clear); } });
}
queue();
