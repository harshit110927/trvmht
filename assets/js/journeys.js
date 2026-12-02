/* Journeys page: a line under the title becomes India, then each journey is
   drawn stop by stop as you scroll. Renderer ported from the first version. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (a, b, x) => clamp((x - a) / (b - a));
  const ioC = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  const r1 = x => (Math.round(x * 10) / 10).toString();
  const cumLen = pts => { const n = pts.length / 2, c = new Float64Array(n); for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]); return c; };

  const dataEl = $('#tm-data');
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent);
  const html = document.documentElement;
  const mqDesk = matchMedia('(min-width: 960px)');
  const mqRM = matchMedia('(prefers-reduced-motion: reduce)');
  let RM = mqRM.matches;
  let lang = html.dataset.lang || 'en';
  const LOC = Object.fromEntries(D.langs.map(l => [l.code, l.locale]));
  const fmt = n => new Intl.NumberFormat(LOC[lang], { useGrouping: false }).format(n);

  const FRAME = {
    india: { d: { x: .02, y: .02 }, m: { x: .02, y: .02 }, hud: 'tr' },
    east: { d: { x: .08, y: .1 }, m: { x: .04, y: .14 }, hud: 'bl', hudM: 'tl' },
    braj: { d: { x: .14, y: .14 }, m: { x: .08, y: .16 }, hud: 'tr' },
    guj: { d: { x: .1, y: .08, dx: -.05 }, m: { x: .06, y: .2, dy: .08 }, hud: 'tr' }
  };

  class MapRenderer {
    constructor(svg, hud, data) {
      this.svg = svg; this.hud = hud; this.D = data;
      const q = s => svg.querySelector(s);
      this.e = { indiaLine: q('#india-line'), indiaFill: q('#india-fill'), outlines: q('#outlines'), islands: q('#islands'), overview: q('#overview'), seas: q('#seas'), routes: q('#routes'), home: q('#home'), nodes: q('#nodes'), label: q('#label') };
      this.scrim = svg.parentNode.querySelector('#scrim');
      const g = data.geo;
      this.morph = g.morph;
      const [x0, , x1] = g.ibox;
      this.ux = new Float32Array(this.morph.length / 2);
      for (let i = 0; i < this.ux.length; i++) this.ux[i] = (this.morph[2 * i] - x0) / (x1 - x0);
      this.islandEls = g.islands.map(() => mk('path', {}, this.e.islands));
      this.outlines = {};
      for (const [k, ring] of Object.entries(data.outlines)) this.outlines[k] = { ring, cum: cumLen(ring), fill: mk('path', { class: 'o-fill' }, this.e.outlines), line: mk('path', { class: 'o-line' }, this.e.outlines) };
      this.routes = {};
      for (const [k, r] of Object.entries(data.routes)) {
        const g1 = mk('g', { 'data-route': k }, this.e.routes), g2 = mk('g', { 'data-route': k }, this.e.nodes);
        this.routes[k] = { g: g1, ng: g2, nodes: r.nodes, segs: r.segs.map(s => ({ pts: s.pts, cum: cumLen(s.pts), el: mk('path', {}, g1) })), dots: r.nodes.map(() => mk('circle', { r: 0 }, g2)) };
      }
      this.overviewEls = Object.values(data.places).map(p => ({ p, el: mk('circle', { r: 2.2 }, this.e.overview) }));
      this.seaEls = data.seas.map(s => ({ s, a: mk('text', { class: 's-1', 'text-anchor': 'middle' }, this.e.seas), b: mk('text', { 'text-anchor': 'middle' }, this.e.seas) }));
      this.homeDot = mk('circle', { r: 5 }, this.e.home);
      this.homeText = mk('text', {}, this.e.home);
      this.l1 = mk('text', { class: 'l-1' }, this.e.label);
      this.l2 = mk('text', { class: 'l-2' }, this.e.label);
      this.lang = 'en'; this.cache = {};
    }
    setLang(l) {
      this.lang = l;
      this.seaEls.forEach(({ s, a, b }) => { a.textContent = s.n[l]; b.textContent = l === 'en' ? '' : s.n.en; });
      this.homeText.textContent = `${this.D.home.n[l]} (${this.D.i18n.home[l]})`;
      this.secLang = l === 'en' ? 'hi' : 'en';
      this.cache = {};
    }
    layout(W, H, desk, navH, gut) {
      this.W = W; this.H = H; this.desktop = desk;
      this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const a = desk ? { x0: gut + Math.min(576, W * .4) + gut * .75, x1: W - gut * .75, y0: navH + 20, y1: H - 28 } : { x0: 14, x1: W - 14, y0: navH + 6, y1: H * .57 };
      this.rect = a;
      if (desk) { this.scrim.style.setProperty('--s0', `${Math.round(a.x0 - gut * .75 - 24)}px`); this.scrim.style.setProperty('--s1', `${Math.round(a.x0 + 8)}px`); }
      else { this.scrim.style.setProperty('--s0', `${Math.round(a.y1 - 4)}px`); this.scrim.style.setProperty('--s1', `${Math.round(a.y1 + 44)}px`); }
      const cam = (box, f) => {
        const w = (a.x1 - a.x0) * (1 - f.x), h = (a.y1 - a.y0) * (1 - f.y);
        return { k: Math.min(w / (box[2] - box[0]), h / (box[3] - box[1])), cx: (box[0] + box[2]) / 2, cy: (box[1] + box[3]) / 2, ox: (a.x0 + a.x1) / 2 + (f.dx || 0) * (a.x1 - a.x0), oy: (a.y0 + a.y1) / 2 + (f.dy || 0) * (a.y1 - a.y0) };
      };
      this.cams = {};
      for (const [k, box] of Object.entries(this.D.views)) this.cams[k] = cam(box, desk ? FRAME[k].d : FRAME[k].m);
      this.cache = {}; this.hudView = null;
    }
    placeHud(view) {
      if (this.hudView === view) return;
      this.hudView = view;
      const f = FRAME[view] || {}, a = this.rect, pos = (!this.desktop && f.hudM) || f.hud || 'tr', left = pos[1] === 'l';
      this.hud.classList.toggle('left', left);
      this.hud.style.setProperty('--hud-r', `${Math.round(this.W - a.x1 + 4)}px`);
      this.hud.style.setProperty('--hud-l', `${Math.round(a.x0 + 4)}px`);
      const hh = this.desktop ? 210 : 130;
      this.hud.style.setProperty('--hud-y', `${Math.round(pos[0] === 't' ? a.y0 + (this.desktop ? 10 : 4) : a.y1 - hh)}px`);
    }
    interp(A, B, t) {
      const zoomIn = B.k > A.k, cx = zoomIn ? B.cx : A.cx, cy = zoomIn ? B.cy : A.cy;
      const ax = (cx - A.cx) * A.k + A.ox, ay = (cy - A.cy) * A.k + A.oy, bx = (cx - B.cx) * B.k + B.ox, by = (cy - B.cy) * B.k + B.oy;
      const k = Math.exp(lerp(Math.log(A.k), Math.log(B.k), t)), ox = lerp(A.ox, B.ox, t), oy = lerp(A.oy, B.oy, t);
      return { k, cx: cx - (lerp(ax, bx, t) - ox) / k, cy: cy - (lerp(ay, by, t) - oy) / k, ox, oy };
    }
    camBetween(a, b, t) {
      const c = this.cams;
      if (a === b || t >= 1) return c[b];
      if (t <= 0) return c[a];
      if (a !== 'india' && b !== 'india') return t < .5 ? this.interp(c[a], c.india, t * 2) : this.interp(c.india, c[b], t * 2 - 1);
      return this.interp(c[a], c[b], t);
    }
    path(pts, cam, close, part = 1, cum = null) {
      let n = pts.length / 2, tail = null;
      if (part < 1 && cum) {
        if (part <= 0) return '';
        const L = cum[n - 1] * part;
        let lo = 0, hi = n - 1;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= L) lo = mid; else hi = mid - 1; }
        if (lo + 1 < n) { const seg = cum[lo + 1] - cum[lo], f = seg > 0 ? (L - cum[lo]) / seg : 0; tail = [lerp(pts[2 * lo], pts[2 * lo + 2], f), lerp(pts[2 * lo + 1], pts[2 * lo + 3], f)]; }
        n = lo + 1;
      }
      const { k, cx, cy, ox, oy } = cam;
      let d = '';
      for (let i = 0; i < n; i++) d += (i ? 'L' : 'M') + r1((pts[2 * i] - cx) * k + ox) + ' ' + r1((pts[2 * i + 1] - cy) * k + oy);
      if (tail) d += 'L' + r1((tail[0] - cx) * k + ox) + ' ' + r1((tail[1] - cy) * k + oy);
      if (close) d += 'Z';
      return d;
    }
    pt(x, y, c) { return [(x - c.cx) * c.k + c.ox, (y - c.cy) * c.k + c.oy]; }
    set(el, k, v) { if (el.__a?.[k] !== v) { (el.__a || (el.__a = {}))[k] = v; el.setAttribute(k, v); } }
    css(el, k, v) { if (el.__c?.[k] !== v) { (el.__c || (el.__c = {}))[k] = v; el.style.setProperty(k, v); } }
    detailD(cam, key) { if (this.cache.detailKey !== key) { this.cache.detailKey = key; this.cache.detailD = this.path(this.D.geo.detail, cam, true); } return this.cache.detailD; }
    render(s) {
      const cam = s.morph !== null && s.morph < 1 ? this.cams.india : this.camBetween(s.cam.a, s.cam.b, s.cam.t);
      const key = `${r1(cam.k * 1e3)}|${r1(cam.cx)}|${r1(cam.cy)}|${r1(cam.ox)}|${r1(cam.oy)}`;
      const e = this.e;
      this.css(this.scrim, 'opacity', clamp((cam.k / this.cams.india.k - 1) / .7).toFixed(3));
      const mKey = s.morph === null ? 'off' : s.morph < 1 ? `m${s.morph.toFixed(4)}|${r1(s.ly)}|${key}` : `d|${key}`;
      if (this.cache.india !== mKey) {
        this.cache.india = mKey;
        if (s.morph === null) this.set(e.indiaLine, 'd', '');
        else if (s.morph < 1) {
          const m = s.morph, P = this.morph, n = P.length / 2, W = this.W, c = this.cams.india, lag = .42;
          let d = '';
          for (let i = 0; i < n; i++) {
            const u = this.ux[i], k = ioC(clamp((m - lag * (1 - u)) / (1 - lag)));
            const x = (P[2 * i] - c.cx) * c.k + c.ox, y = (P[2 * i + 1] - c.cy) * c.k + c.oy;
            d += (i ? 'L' : 'M') + r1(lerp(u * W, x, k)) + ' ' + r1(lerp(s.ly, y, k));
          }
          this.set(e.indiaLine, 'd', d + 'Z');
        } else this.set(e.indiaLine, 'd', this.detailD(cam, key));
      }
      const sw = s.morph === null ? 0 : s.morph < 1 ? lerp(s.lw, 1.6, ioC(s.morph)) : 1.6;
      this.css(e.indiaLine, 'stroke-width', `${sw.toFixed(2)}px`);
      this.css(e.indiaLine, 'stroke', s.morph !== null && s.morph < 1 ? `color-mix(in srgb, var(--map-route) ${Math.round(100 - ioC(s.morph) * 100)}%, var(--map-line))` : s.dim > 0 ? `color-mix(in srgb, var(--map-line) ${Math.round(100 - s.dim * 65)}%, var(--cream))` : 'var(--map-line)');
      if (this.cache.fill !== key) {
        this.cache.fill = key;
        this.set(e.indiaFill, 'd', this.detailD(cam, key));
        this.islandEls.forEach((el, i) => this.set(el, 'd', this.path(this.D.geo.islands[i], cam, true)));
      }
      this.css(e.indiaFill, 'fill-opacity', (.2 * s.fillA * (1 - .5 * s.dim)).toFixed(3));
      this.css(e.islands, 'opacity', s.islandsA.toFixed(3));
      for (const [k, o] of Object.entries(this.outlines)) {
        const dr = s.outlineDraw[k] || 0, al = s.outlineAlpha[k] || 0, ok = `${key}|${dr.toFixed(4)}|${al > 0 ? 1 : 0}`;
        if (o.key !== ok) {
          o.key = ok;
          const vis = al > .001 && dr > 0;
          this.set(o.line, 'd', vis ? this.path(o.ring, cam, dr >= 1, dr, o.cum) : '');
          this.set(o.fill, 'd', vis ? this.path(o.ring, cam, true) : '');
        }
        this.css(o.line, 'opacity', al.toFixed(3));
        this.css(o.fill, 'fill-opacity', (.38 * al * clamp((dr - .6) / .4)).toFixed(3));
      }
      this.css(e.overview, 'opacity', (s.overviewA * .7).toFixed(3));
      if (this.cache.ov !== key && s.overviewA > 0) {
        this.cache.ov = key;
        this.overviewEls.forEach(({ p, el }) => { const [x, y] = this.pt(p.x, p.y, cam); this.set(el, 'cx', r1(x)); this.set(el, 'cy', r1(y)); });
      }
      this.seaEls.forEach(({ s: sea, a, b }) => {
        const al = s.seasA[sea.view] || 0;
        this.css(a, 'opacity', al.toFixed(3)); this.css(b, 'opacity', al.toFixed(3));
        if (al > 0) { const [x, y] = this.pt(sea.x, sea.y, cam); this.set(a, 'x', r1(x)); this.set(a, 'y', r1(y - 4)); this.set(b, 'x', r1(x)); this.set(b, 'y', r1(y + 14)); }
      });
      this.css(e.home, 'opacity', s.homeA.toFixed(3));
      if (s.homeA > 0) { const [x, y] = this.pt(this.D.home.x, this.D.home.y, cam); this.set(this.homeDot, 'cx', r1(x)); this.set(this.homeDot, 'cy', r1(y)); this.set(this.homeText, 'x', r1(x + 11)); this.set(this.homeText, 'y', r1(y + 5)); }
      const zoomR = clamp(.5 + .5 * (cam.k / this.cams.india.k - 1), .5, 1);
      for (const [k, r] of Object.entries(this.routes)) {
        const st = s.routes[k] || { segT: [], reached: [] }, al = (s.routeA?.[k] ?? 1).toFixed(3);
        this.css(r.g, 'opacity', al); this.css(r.ng, 'opacity', al);
        r.segs.forEach((sg, i) => { const tt = st.segT[i] || 0, sk = `${key}|${tt.toFixed(4)}`; if (sg.key !== sk) { sg.key = sk; this.set(sg.el, 'd', tt > 0 ? this.path(sg.pts, cam, false, tt, sg.cum) : ''); } });
        r.dots.forEach((dot, i) => {
          const reached = st.reached[i] || 0, act = s.active && s.active.route === k && s.active.node === i, n = r.nodes[i], [x, y] = this.pt(n.x, n.y, cam);
          this.set(dot, 'cx', r1(x)); this.set(dot, 'cy', r1(y));
          this.set(dot, 'r', r1((act ? 8 : 4.4 * zoomR) * Math.min(1, reached * 1.25)));
          this.set(dot, 'class', act ? 'ring' : '');
        });
      }
      const act = s.active;
      if (act && (s.routes[act.route]?.reached[act.node] || 0) > 0) {
        const n = this.routes[act.route].nodes[act.node], place = this.D.places[n.id], [x, y] = this.pt(n.x, n.y, cam);
        const lk = `${act.route}|${act.node}|${r1(x)}|${r1(y)}|${this.lang}`;
        if (this.cache.label !== lk) {
          this.cache.label = lk;
          this.l1.textContent = place.n[this.lang];
          const sec = place.n[this.secLang];
          this.l2.textContent = sec && sec !== place.n[this.lang] ? sec : '';
          const w = Math.max(this.l1.getComputedTextLength(), this.l2.textContent ? this.l2.getComputedTextLength() : 0);
          const minX = (this.desktop ? this.rect.x0 : 0) + 6, maxX = this.W - 6;
          let anchor = 'start', lx = x + 15, y1 = y - 2, y2 = y + 18;
          if (lx + w > maxX) {
            if (x - 15 - w >= minX) { anchor = 'end'; lx = x - 15; }
            else { lx = clamp(x - w / 2, minX, maxX - w); y1 = y - (this.l2.textContent ? 36 : 15); y2 = y - 16; }
          }
          [this.l1, this.l2].forEach(el => this.set(el, 'text-anchor', anchor));
          this.set(this.l1, 'x', r1(lx)); this.set(this.l1, 'y', r1(y1)); this.set(this.l2, 'x', r1(lx)); this.set(this.l2, 'y', r1(y2));
        }
        this.css(e.label, 'opacity', clamp((s.routes[act.route].reached[act.node] - .3) / .7).toFixed(3));
      } else this.css(e.label, 'opacity', '0');
    }
  }

  /* ---------- Scroll controller ---------- */
  const C = { nav: $('#nav'), stage: $('.stage'), svg: $('#map'), hud: $('#hud'), hudK: $('#hud-k'), hudN: $('#hud-n'), hudOf: $('#hud-of'), head: $('#jhead'), line: $('.jhead-line'), copy: $('.jhead-copy'), plan: $('.step.plan'), endCard: $('.step.end .card'), tabs: $('.jtabs') };
  const R = new MapRenderer(C.svg, C.hud, D);
  const YEAR = { east: 2023, braj: 2024, guj: 2026 };
  const steps = $$('.steps > .step').map(el => ({ el, view: el.dataset.view, journey: el.dataset.journey, intro: el.classList.contains('jintro'), card: $('.card', el) || el }));
  const cards = $$('.steps > .step .card');
  const rows = $$('.row').map(li => ({ li, card: $('.card', li), route: li.dataset.route, node: +li.dataset.node, seg: +li.dataset.seg, hk: li.dataset.hk, ha: li.dataset.ha === '' ? null : +li.dataset.ha, hb: li.dataset.hb === '' ? null : +li.dataset.hb }));
  const tabLinks = $$('.jtabs a');
  let H = innerHeight, W = innerWidth, DESK = mqDesk.matches, navH = 64, gut = 20, ly = 0, lastHud = null, lastActive = null;

  function measure() {
    H = C.stage.clientHeight || innerHeight; W = C.stage.clientWidth || innerWidth; DESK = mqDesk.matches;
    navH = C.nav.getBoundingClientRect().height;
    gut = parseFloat(getComputedStyle($('.jhead-pin')).paddingLeft) || 20;
    if (DESK || RM) cards.forEach(c => { c.style.opacity = ''; });
    // The line sits just under the intro text (offsets ignore the scroll-out transform).
    const lede = $('.lede', C.copy);
    const y = C.copy.offsetTop + lede.offsetTop + lede.offsetHeight + 22;
    C.line.style.top = y + 'px';
    ly = y + 1;
    R.layout(W, H, DESK, navH, gut);
  }

  const share = (j, cam, t) => j === cam.b ? t : j === cam.a ? 1 - t : 0;

  function frame() {
    const hr = C.head.getBoundingClientRect();
    const t = clamp(-hr.top / Math.max(1, hr.height - H));
    // Header copy drifts up and fades as the line starts to move.
    const fadeT = RM ? (t > .1 ? 1 : 0) : prog(.02, .25, t);
    C.copy.style.opacity = (1 - fadeT).toFixed(3);
    C.copy.style.transform = RM ? '' : `translateY(${(-fadeT * 40).toFixed(1)}px)`;
    C.copy.style.visibility = fadeT > .99 ? 'hidden' : '';
    const start = .12;
    let morph = null;
    if (t >= start) morph = RM ? 1 : prog(start, .78, t);
    C.line.style.opacity = t < start ? '1' : '0';

    const reach = s => {
      const top = (DESK ? s.el : s.card).getBoundingClientRect().top;
      return DESK ? prog(H * .95, H * .2, top) : prog(H * 1.15, H * .75, top);
    };
    let cam = { a: 'india', b: 'india', t: 1 }, prev = steps[0].view;
    const intro = {};
    for (let i = 1; i < steps.length; i++) {
      const s = steps[i];
      if (s.intro) intro[s.journey] = reach(s);
      if (s.view === prev) continue;
      const r = reach(s);
      if (r <= 0) break;
      cam = { a: prev, b: s.view, t: r };
      prev = s.view;
    }
    steps.forEach(s => { if (s.intro && intro[s.journey] === undefined) intro[s.journey] = 0; });
    const ct = RM ? (cam.t > .5 ? 1 : 0) : ioC(cam.t);
    const c2 = { a: cam.a, b: cam.b, t: ct };
    const dim = cam.b !== 'india' ? ct : cam.a !== 'india' ? 1 - ct : 0;
    const outlineDraw = {}, outlineAlpha = {};
    for (const [j, list] of Object.entries(D.journeyOutlines)) {
      const p = intro[j] || 0, dr = RM ? (p > .5 ? 1 : 0) : ioC(prog(.45, 1, p));
      list.forEach(k => { outlineDraw[k] = dr; outlineAlpha[k] = share(j, c2, ct); });
    }
    const seasA = { east: share('east', c2, ct), guj: share('guj', c2, ct) };
    const band = DESK ? [.85, .5] : [.95, .68];
    const actLine = H * (DESK ? .62 : .8);
    const routes = {}, routeA = {};
    const vis = (v, j) => v === 'india' || v === j ? 1 : .3;
    for (const k of Object.keys(D.routes)) { routes[k] = { segT: [], reached: [] }; routeA[k] = lerp(vis(cam.a, k), vis(cam.b, k), ct); }
    let active = null;
    rows.forEach(r => {
      const top = r.card.getBoundingClientRect().top;
      const p = RM ? (share(r.route, c2, ct) > .5 || top < H ? 1 : 0) : prog(H * band[0], H * band[1], top);
      const st = routes[r.route];
      if (r.seg >= 0) st.segT[r.seg] = p;
      st.reached[r.node] = r.seg >= 0 ? prog(.86, 1, p) : prog(.05, .35, p);
      if (top < actLine && r.route === cam.b && ct > .5) active = r;
    });
    const ended = C.endCard.getBoundingClientRect().top < H * .7;
    if (ended) active = null;
    if (active !== lastActive) { lastActive?.li.classList.remove('is-active'); lastActive = active; active?.li.classList.add('is-active'); }

    const view = cam.b, hudOn = view !== 'india' && ct > .85 && !ended;
    C.hud.classList.toggle('on', hudOn);
    if (hudOn) {
      R.placeHud(view);
      const r = active && active.route === view ? active : null;
      let k, n, of = '';
      if (r && r.hk !== 'year') { k = D.i18n.hudDay[lang]; of = D.i18n.hudOf[lang]; n = r.hk === 'day' ? fmt(r.ha) : r.hk === 'between' ? `${fmt(r.ha)}–${fmt(r.hb)}` : `${fmt(31)}+`; }
      else { k = D.i18n.hudYear[lang]; n = fmt(YEAR[view]); }
      const sig = `${lang}|${k}|${n}|${of}`;
      if (sig !== lastHud) {
        const changed = lastHud && lastHud.split('|')[2] !== n;
        lastHud = sig;
        C.hudK.textContent = k; C.hudOf.textContent = of;
        const b = document.createElement('b'); b.textContent = n; if (!RM && changed) b.className = 'in';
        C.hudN.replaceChildren(b);
      }
    }
    // Year tabs: visible once the map is drawn; highlight the journey in view.
    C.tabs.classList.toggle('on', t > .9 && !ended);
    const cur = ct > .5 ? cam.b : cam.a;
    tabLinks.forEach(a => a.setAttribute('aria-current', String(a.dataset.j === cur)));

    const planTop = $('.card', C.plan).getBoundingClientRect().top;
    R.render({
      morph, ly, lw: 2, cam: c2, dim,
      islandsA: RM ? prog(.1, .2, t) : prog(.8, .95, t),
      fillA: RM ? prog(.1, .2, t) : prog(.82, 1, t),
      overviewA: RM ? prog(.1, .2, t) : prog(.85, 1, t),
      homeA: prog(H * .92, H * .55, planTop),
      outlineDraw, outlineAlpha, seasA, routes, routeA,
      active: active ? { route: active.route, node: active.node } : null
    });
    if (!DESK && !RM) {
      const lim = navH + 190;
      cards.forEach(c => {
        const b = c.getBoundingClientRect().bottom;
        if (b < -40 || b > H + 40) return;
        const o = clamp((b - lim) / 130);
        c.style.opacity = o > .999 ? '' : o.toFixed(3);
      });
    }
  }

  let queued = false;
  const kick = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frame(); }); } };

  // Jump to a journey or a stop so its card sits where the map highlights it.
  function jumpTo(id, smooth) {
    const el = document.getElementById(id);
    if (!el) return;
    measure();
    const row = el.closest('.row'), step = el.closest('.step');
    let y;
    if (row) { const c = $('.card', row).getBoundingClientRect(); y = scrollY + (DESK ? c.top - H * .42 : c.bottom - H * .97); }
    else if (step) { const r = step.getBoundingClientRect(), c = $('.card', step).getBoundingClientRect(); y = scrollY + (DESK ? r.top : c.bottom - H * .97); }
    else return;
    scrollTo({ top: Math.max(0, y), behavior: smooth && !RM ? 'smooth' : 'auto' });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (!id || !document.getElementById(id) || !document.getElementById(id).closest('.steps')) return;
    e.preventDefault();
    history.replaceState(null, '', '#' + id);
    jumpTo(id, true);
  });

  function setLang(l) { lang = l; R.setLang(l); lastHud = null; R.cache = {}; kick(); }
  addEventListener('tm:lang', e => setLang(e.detail.lang));
  addEventListener('scroll', kick, { passive: true });
  let rt;
  const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { measure(); frame(); }, 120); };
  addEventListener('resize', onResize);
  mqDesk.addEventListener?.('change', onResize);
  mqRM.addEventListener?.('change', () => { RM = mqRM.matches; measure(); frame(); });
  R.setLang(lang);
  measure();
  frame();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    measure(); frame();
    if (location.hash.length > 1) setTimeout(() => jumpTo(decodeURIComponent(location.hash.slice(1)), false), 60);
  });
})();
