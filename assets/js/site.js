/* Traveler Mohit — shared behaviour for every page. */
(() => {
  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rmQ = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  let RM = rmQ.matches;
  const I18N = JSON.parse(($('#tm-i18n') || { textContent: '{}' }).textContent);
  const LANGS = ['en', 'hi', 'mr', 'bn', 'te', 'ta'];
  const LOCALE = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', bn: 'bn-IN', te: 'te-IN', ta: 'ta-IN' };
  let lang = html.dataset.lang || 'en';
  const t = (k, l = lang) => (I18N[k] && (I18N[k][l] || I18N[k].en)) || '';
  const fmt = n => new Intl.NumberFormat(LOCALE[lang], { useGrouping: false }).format(n);

  /* ---------- Language ---------- */
  function applyLang() {
    html.dataset.lang = lang;
    html.lang = lang;
    if (I18N.title) document.title = t('title');
    $$('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
    $$('[data-i18n-ph]').forEach(el => el.setAttribute('placeholder', t(el.dataset.i18nPh)));
    $$('#lang-list [data-set-lang]').forEach(b => b.setAttribute('aria-current', String(b.dataset.setLang === lang)));
    dispatchEvent(new CustomEvent('tm:lang', { detail: { lang } }));
  }
  function setLang(l) {
    if (!LANGS.includes(l) || l === lang) return;
    lang = l;
    try { localStorage.setItem('tm-lang', l); } catch {}
    try { const u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(null, '', u); } catch {}
    applyLang();
  }
  function langMenu() {
    const btn = $('#lang-btn'), list = $('#lang-list');
    if (!btn || !list) return;
    const close = focus => { list.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focus) btn.focus(); };
    const open = () => {
      list.hidden = false; btn.setAttribute('aria-expanded', 'true');
      list.classList.remove('opening'); void list.offsetWidth; list.classList.add('opening');
      ($(`[data-set-lang="${lang}"]`, list) || $('button', list)).focus();
    };
    btn.addEventListener('click', () => list.hidden ? open() : close(false));
    list.addEventListener('click', e => { const b = e.target.closest('[data-set-lang]'); if (b) { close(true); setLang(b.dataset.setLang); } });
    list.addEventListener('keydown', e => {
      const bs = $$('button', list), i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
    });
    document.addEventListener('click', e => { if (!list.hidden && !e.target.closest('#lang')) close(false); });
  }

  /* ---------- Loader: greetings, a counter that follows real loading, then a two-layer wipe ---------- */
  function loader() {
    const el = $('.loader');
    const done = () => {
      if (html.classList.contains('intro-done')) return;
      html.classList.add('intro-done');
      dispatchEvent(new Event('tm:intro-done'));
    };
    if (!el || RM || html.classList.contains('intro-skip')) { el && el.remove(); done(); return; }
    try { sessionStorage.setItem('tm-intro', '1'); } catch {}
    const num = $('.ld-n', el), words = $$('.ld-word span', el);
    // End on the visitor's own language.
    const order = words.filter(w => w.dataset.g !== lang).concat(words.filter(w => w.dataset.g === lang));
    // What the first screen needs: fonts, plus the hero photo and its depth map.
    const fig = $('[data-hero3d]');
    const srcs = fig ? [fig.dataset.src, fig.dataset.depth].filter(Boolean) : [];
    const jobs = [document.fonts ? document.fonts.ready : Promise.resolve()]
      .concat(srcs.map(src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; })));
    let loaded = 0;
    jobs.forEach(j => j.then(() => { loaded++; }));
    const t0 = performance.now(), MIN = 2300, MAX = 7000;
    let shown = 0, wi = -1, lastSwap = -1e9, finished = false;
    const show = k => {
      if (wi >= 0) { order[wi].classList.remove('on'); order[wi].classList.add('off'); }
      wi = k;
      order[wi].classList.remove('off');
      order[wi].classList.add('on');
    };
    const tick = now => {
      const elapsed = now - t0;
      // Never faster than MIN (so it reads as intentional), never stuck past MAX.
      const target = elapsed > MAX ? 1 : Math.min(loaded / jobs.length, elapsed / MIN, 1);
      shown = Math.min(target, shown + Math.max(0.006, (target - shown) * 0.08));
      num.textContent = Math.round(shown * 100);
      el.style.setProperty('--p', shown.toFixed(3));
      if (now - lastSwap > 330 && wi < order.length - 1) { lastSwap = now; show(wi + 1); }
      if (shown < 1) { requestAnimationFrame(tick); return; }
      if (finished) return;
      finished = true;
      if (wi < order.length - 1) show(order.length - 1);
      setTimeout(() => {
        el.classList.add('out');
        setTimeout(done, 650);
        setTimeout(() => el.classList.add('gone'), 1600);
      }, 380);
    };
    requestAnimationFrame(tick);
  }

  /* ---------- Page curtain between pages ---------- */
  function curtain() {
    const c = $('.curtain');
    if (!c) return;
    if (html.classList.contains('from-nav')) {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        c.classList.add('out');
        setTimeout(() => { html.classList.remove('from-nav'); c.classList.remove('out'); }, 900);
      }));
    }
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || RM || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
      let u; try { u = new URL(a.href, location.href); } catch { return; }
      if (u.origin !== location.origin || u.pathname === location.pathname || !/\.html?$|\/$/.test(u.pathname)) return;
      e.preventDefault();
      c.classList.add('in');
      try { sessionStorage.setItem('tm-nav', '1'); } catch {}
      setTimeout(() => { location.href = u.href; }, 560);
    });
    addEventListener('pageshow', e => { if (e.persisted) c.classList.remove('in'); });
  }

  /* ---------- Nav ---------- */
  function nav() {
    const n = $('#nav'), mb = $('#menu-btn'), menu = $('#menu');
    let lastY = scrollY;
    const onScroll = () => {
      const y = scrollY;
      n.classList.toggle('solid', y > 30);
      const menuOpen = menu && menu.classList.contains('open');
      n.classList.toggle('hide', !menuOpen && y > 500 && y > lastY + 4);
      if (y < lastY - 4 || y < 500) n.classList.remove('hide');
      lastY = y;
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    if (!mb || !menu) return;
    menu.inert = true;
    const set = open => {
      menu.classList.toggle('open', open);
      menu.inert = !open;
      mb.setAttribute('aria-expanded', String(open));
      mb.setAttribute('aria-label', t(open ? 'close' : 'menu'));
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) setTimeout(() => $('a', menu)?.focus(), 200);
    };
    mb.addEventListener('click', () => set(!menu.classList.contains('open')));
    menu.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('open')) { set(false); mb.focus(); } });
  }

  /* ---------- Reveal on scroll ---------- */
  function reveals() {
    $$('.grid .e-media, .portrait').forEach(m => m.classList.add('rv-img'));
    const els = $$('.rv, .rv-clip, .rv-img, .jcard, [data-split], .foot');
    if (RM || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    }), { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
    els.forEach(e => io.observe(e));
  }

  /* ---------- Word-by-word rise: each word of a [data-split] element gets its own mask ---------- */
  function splitWords() {
    $$('[data-split]').forEach(root => {
      let i = 0;
      const walk = node => Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          if (!n.textContent.trim()) return;
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(tok => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(tok)); return; }
            const m = document.createElement('span');
            m.className = 'sw';
            const w = document.createElement('span');
            w.textContent = tok;
            w.style.setProperty('--i', i++);
            m.appendChild(w);
            frag.appendChild(m);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains('sr-only')) {
          if (n.hasAttribute('data-l')) i = 0;   // each language starts its own stagger
          walk(n);
        }
      });
      walk(root);
    });
  }

  /* ---------- Custom cursor (mouse only) ---------- */
  function cursor() {
    if (!fine.matches || RM) return;
    const c = document.createElement('div');
    c.className = 'cursor';
    c.setAttribute('aria-hidden', 'true');
    c.innerHTML = '<span class="cur-ring"><b></b></span><span class="cur-dot"></span>';
    document.body.appendChild(c);
    const ring = c.firstChild, dot = c.lastChild, label = ring.firstChild;
    let x = -100, y = -100, rx = x, ry = y, seen = false;
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      if (!seen) { seen = true; rx = x; ry = y; html.classList.add('has-cursor'); requestAnimationFrame(move); }
      c.classList.remove('hide');
    }, { passive: true });
    document.addEventListener('mouseout', e => { if (!e.relatedTarget) c.classList.add('hide'); });
    document.addEventListener('pointerover', e => {
      const v = e.target.closest('[data-video], .jrow a');
      const a = e.target.closest('a, button, [role=button], label, summary');
      c.classList.toggle('label', !!v);
      label.textContent = v ? t(v.matches('[data-video]') ? 'play' : 'open') : '';
      c.classList.toggle('link', !v && !!a);
    });
    addEventListener('pointerdown', () => c.classList.add('down'));
    addEventListener('pointerup', () => c.classList.remove('down'));
    const move = () => {
      rx = lerp(rx, x, 0.2); ry = lerp(ry, y, 0.2);
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
      requestAnimationFrame(move);
    };
  }

  /* ---------- Smooth wheel scrolling (mouse wheel and trackpad; keys and touch stay native) ---------- */
  function smoothScroll() {
    if (!fine.matches || RM) return;
    let target = scrollY, cur = scrollY, running = false;
    const max = () => document.documentElement.scrollHeight - innerHeight;
    const step = () => {
      cur += (target - cur) * 0.11;
      if (Math.abs(target - cur) < 0.5) { cur = target; running = false; }
      window.scrollTo({ top: cur, behavior: 'instant' });
      if (running) requestAnimationFrame(step);
    };
    addEventListener('wheel', e => {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (document.body.style.overflow === 'hidden' || document.querySelector('dialog[open]')) return;
      if (e.target.closest('.lang-list, .chips, iframe')) return;
      e.preventDefault();
      const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      if (!running) { cur = target = scrollY; }
      target = clamp(target + d, 0, max());
      if (!running) { running = true; requestAnimationFrame(step); }
    }, { passive: false });
    addEventListener('scroll', () => { if (!running) cur = target = scrollY; }, { passive: true });
  }

  /* ---------- Hero (home) ---------- */
  function hero() {
    const h = $('.hero');
    if (!h) return;
    const giant = $('.hero-giant', h);
    const fit = () => {
      if (!giant) return;
      const set = $$('[data-l]', giant).find(s => getComputedStyle(s).display !== 'none') || giant;
      giant.style.setProperty('--giant-fs', '100px');
      const w = set.getBoundingClientRect().width || 1;
      const wide = innerWidth >= 960;
      const copy = $('.hero-copy', h);
      const maxW = wide ? copy.clientWidth * 0.98 : innerWidth - 2 * (parseFloat(getComputedStyle($('.hero-title', h)).paddingLeft) || 16);
      const maxH = innerHeight * (wide ? 0.3 : 0.17) * (lang === 'en' ? 1 : 0.78);
      const fs = Math.min(100 * maxW / w, maxH / 0.84);
      giant.style.setProperty('--giant-fs', fs.toFixed(1) + 'px');
    };
    fit();
    document.fonts && document.fonts.ready.then(fit);
    addEventListener('resize', fit);
    addEventListener('tm:lang', () => requestAnimationFrame(fit));
    const start = () => h.classList.add('on');
    if (html.classList.contains('intro-done')) start(); else addEventListener('tm:intro-done', start, { once: true });

    const layers = $$('[data-depth]', h).map(el => ({ el, d: parseFloat(el.dataset.depth) }));
    const topo = $('.hero-topo', h), fig = $('.hero-figure', h);
    const fade = $$('.hero-rest, .hero-chips, .scroll-cue, .hero-a, .hero-c', h);
    let mx = 0, my = 0, tx = 0, ty = 0;
    h.addEventListener('pointermove', e => {
      const r = h.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (topo) { topo.style.setProperty('--gx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); topo.style.setProperty('--gy', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%'); }
    }, { passive: true });
    h.addEventListener('pointerleave', () => { tx = ty = 0; });
    onFrame.push(() => {
      const r = h.getBoundingClientRect();
      if (r.bottom < 0) return;
      mx = lerp(mx, RM ? 0 : tx, 0.07); my = lerp(my, RM ? 0 : ty, 0.07);
      // Scroll-out effects only on wide screens; on phones the hero is a normal stacked block.
      const wide = innerWidth >= 960;
      const p = RM || !wide ? 0 : clamp(-r.top / r.height);
      layers.forEach(({ el, d }) => {
        el.style.transform = `translate3d(${(mx * d * 28).toFixed(2)}px, ${(my * d * 18 - p * d * 120).toFixed(2)}px, 0)`;
      });
      if (giant) giant.style.opacity = p > 0 ? (1 - p * 1.1).toFixed(3) : '';
      if (fig) fig.style.transform = p > 0 ? `translateY(${(p * 14).toFixed(2)}%) scale(${(1 - p * 0.05).toFixed(4)})` : '';
      if (html.classList.contains('intro-done') && h.classList.contains('on')) fade.forEach(el => { el.style.opacity = p > 0.02 ? (1 - p * 1.8).toFixed(3) : ''; });
    }, true);
  }

  /* ---------- Journey cards: 3D tilt ---------- */
  function tilt() {
    if (!fine.matches || RM) return;
    $$('.jcard a').forEach(a => {
      a.addEventListener('pointermove', e => {
        const r = a.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        a.style.setProperty('--ry', ((x - 0.5) * 10).toFixed(2) + 'deg');
        a.style.setProperty('--rx', ((0.5 - y) * 8).toFixed(2) + 'deg');
        a.style.setProperty('--px', (x * 100).toFixed(1) + '%');
        a.style.setProperty('--py', (y * 100).toFixed(1) + '%');
      });
      a.addEventListener('pointerleave', () => { a.style.setProperty('--rx', '0deg'); a.style.setProperty('--ry', '0deg'); });
    });
  }

  /* ---------- Journey list: the route map follows the cursor ---------- */
  function journeyList() {
    const list = $('.jlist');
    if (!list || !fine.matches) return;
    const f = document.createElement('div');
    f.className = 'jfloat';
    f.setAttribute('aria-hidden', 'true');
    list.appendChild(f);
    let x = 0, y = 0, fx = 0, fy = 0, on = false, raf = 0;
    const move = () => {
      fx = lerp(fx, x, RM ? 1 : 0.14); fy = lerp(fy, y, RM ? 1 : 0.14);
      const tilt = RM ? 0 : clamp((x - fx) / 40, -4, 4);
      f.style.transform = `translate3d(${fx.toFixed(1)}px, ${fy.toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      raf = on || Math.abs(x - fx) > 0.5 ? requestAnimationFrame(move) : 0;
    };
    list.querySelectorAll('.jrow a').forEach(a => {
      a.addEventListener('pointerenter', e => {
        f.innerHTML = a.querySelector('.jr-map').innerHTML;
        const r = list.getBoundingClientRect();
        x = Math.min(e.clientX - r.left + 28, r.width - f.offsetWidth);
        y = e.clientY - r.top - f.offsetHeight / 2;
        if (!on) { fx = x; fy = y; }
        on = true;
        f.classList.add('on');
        if (!raf) raf = requestAnimationFrame(move);
      });
      a.addEventListener('pointermove', e => {
        const r = list.getBoundingClientRect();
        x = Math.min(e.clientX - r.left + 28, r.width - f.offsetWidth);
        y = e.clientY - r.top - f.offsetHeight / 2;
      });
      a.addEventListener('pointerleave', () => { on = false; f.classList.remove('on'); });
    });
  }

  /* ---------- Magnetic buttons ---------- */
  function magnetic() {
    if (!fine.matches || RM) return;
    $$('[data-magnetic]').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1)}px, ${((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1)}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  /* ---------- Small parallax (about portrait) ---------- */
  function parallax() {
    $$('[data-parallax]').forEach(el => {
      const img = $('img', el);
      onFrame.push(() => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        const p = clamp((innerHeight - r.top) / (innerHeight + r.height));
        img.style.setProperty('--py', (RM ? -6 : -12 + p * 12).toFixed(2) + '%');
      });
    });
  }

  /* ---------- Footer: big words fit the width ---------- */
  function bookend() {
    const bk = $('.bk');
    if (!bk) return;
    const fit = () => {
      const set = $$('[data-l]', bk).find(s => getComputedStyle(s).display !== 'none');
      if (!set) return;
      bk.style.setProperty('--bk-fs', '100px');
      const w = set.getBoundingClientRect().width || 1;
      bk.style.setProperty('--bk-fs', Math.min(100 * (bk.clientWidth * 0.98) / w, innerHeight * 0.5).toFixed(1) + 'px');
    };
    fit();
    document.fonts && document.fonts.ready.then(fit);
    addEventListener('resize', fit);
    addEventListener('tm:lang', () => requestAnimationFrame(fit));
    $('.to-top')?.addEventListener('click', () => scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }));
  }

  /* ---------- Episodes: filter by subject + search ---------- */
  function episodes() {
    const grid = $('#grid');
    if (!grid) return;
    const chips = $$('.chip'), cards = $$('.ecard', grid), search = $('#q'), count = $('#eps-count'), empty = $('#eps-empty');
    let subject = 'all', query = '';
    const norm = s => s.toLocaleLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
    const text = c => norm(c.innerText || c.textContent);
    const apply = (animate = true) => {
      const before = new Map(cards.map(c => [c, c.hidden ? null : c.getBoundingClientRect()]));
      cards.forEach(c => {
        const okS = subject === 'all' || c.dataset.subject === subject;
        const okQ = !query || text(c).includes(query);
        c.hidden = !(okS && okQ);
      });
      const n = cards.filter(c => !c.hidden).length;
      if (count) count.textContent = t('epCount').replace('{n}', fmt(n));
      if (empty) empty.hidden = n > 0;
      if (!animate || RM || !Element.prototype.animate) return;
      cards.filter(c => !c.hidden).forEach((c, i) => {
        const a = before.get(c), b = c.getBoundingClientRect();
        if (a) { if (Math.abs(a.left - b.left) > 1 || Math.abs(a.top - b.top) > 1) c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.7,.1,1)' }); }
        else c.animate([{ opacity: 0, transform: 'translateY(16px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: Math.min(i, 8) * 35, easing: 'cubic-bezier(.2,.7,.1,1)', fill: 'backwards' });
      });
    };
    chips.forEach(ch => ch.addEventListener('click', () => {
      if (ch.dataset.subject === subject) return;
      subject = ch.dataset.subject;
      chips.forEach(c => c.setAttribute('aria-pressed', String(c === ch)));
      apply();
    }));
    let st;
    search?.addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => { query = norm(search.value.trim()); apply(); }, 120); });
    addEventListener('tm:lang', () => apply(false));
    apply(false);
  }

  /* ---------- Video player ---------- */
  function player() {
    const dlg = $('#player');
    if (!dlg) return;
    const frame = $('#pl-frame'), title = $('#pl-title'), meta = $('#pl-meta'), yt = $('#pl-yt');
    const close = () => { if (dlg.open) dlg.close(); };
    dlg.addEventListener('close', () => frame.replaceChildren());
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    $('#pl-close').addEventListener('click', close);
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-video]');
      if (!b) return;
      e.preventDefault();
      const art = b.closest('article'), id = b.dataset.video;
      title.textContent = art?.querySelector('.r-title, .e-title')?.innerText.trim() || '';
      meta.textContent = [art?.querySelector('.r-when, .e-when')?.innerText, art?.querySelector('.r-place, .e-place')?.innerText].filter(Boolean).join(' · ').replace(/\s+/g, ' ').trim();
      yt.href = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
      const f = document.createElement('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1&hl=${lang}`;
      f.title = `${title.textContent} (YouTube)`;
      f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.replaceChildren(f);
      dlg.showModal();
      if (!RM && dlg.animate) dlg.animate([{ opacity: 0, transform: 'translateY(20px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.1,1)' });
    });
  }

  /* ---------- Copy e-mail ---------- */
  function copyMail() {
    const b = $('#copy'), out = $('#copied');
    if (!b) return;
    let tm;
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.email); out.textContent = t('copied'); }
      catch { const r = document.createRange(); r.selectNodeContents($('#mail')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); out.textContent = t('copyFail'); }
      clearTimeout(tm); tm = setTimeout(() => { out.textContent = ''; }, 3500);
    });
  }

  /* ---------- One rAF loop for scroll-linked effects ---------- */
  const onFrame = [];
  let ticking = false;
  const always = new Set();
  const origPush = onFrame.push.bind(onFrame);
  onFrame.push = (fn, continuous) => { if (continuous) always.add(fn); return origPush(fn); };
  function loop() {
    onFrame.forEach(fn => fn());
    if (always.size && !document.hidden) requestAnimationFrame(loop); else ticking = false;
  }
  const kick = () => { if (!ticking) { ticking = true; requestAnimationFrame(loop); } };

  function init() {
    applyLang();
    langMenu();
    curtain();
    nav();
    hero();
    splitWords();
    loader();
    reveals();
    cursor();
    smoothScroll();
    tilt();
    journeyList();
    magnetic();
    parallax();
    bookend();
    episodes();
    player();
    copyMail();
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', kick);
    document.addEventListener('visibilitychange', kick);
    rmQ.addEventListener?.('change', () => { RM = rmQ.matches; html.classList.toggle('rm', RM); });
    kick();
    html.classList.add('ready');
    document.body.classList.add('ready');
    window.__tmReady = true;
  }
  init();
})();
