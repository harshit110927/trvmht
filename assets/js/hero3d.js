/*
  Hero portrait in 3D.

  A cut-out photo (transparent PNG) is drawn with WebGL. A depth map pushes
  near parts (face, folded hands) towards the cursor so the figure seems to
  turn and follow it; the same depth gives surface normals for a light that
  tracks the pointer and a saffron rim light. A trail of cursor points forms a
  liquid "lens" that shows the figure as a topographic map.

  Sources (data attributes on the [data-hero3d] figure):
    data-src    cut-out photo with a transparent background (WebP or PNG)
    data-depth  optional depth map for it (white = near). Without one,
                depth is estimated from the photo's outline.
*/
(() => {
  const fig = document.querySelector('[data-hero3d]');
  if (!fig) return;
  const canvas = fig.querySelector('canvas');
  const hero = fig.closest('.hero') || document.body;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');

  const load = src => new Promise((res, rej) => {
    if (!src) return rej(new Error('no src'));
    const i = new Image();
    i.decoding = 'async';
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('load ' + src));
    i.src = src;
  });

  async function sources() {
    const img = await load(fig.dataset.src);
    const depth = fig.dataset.depth ? await load(fig.dataset.depth).catch(() => null) : null;
    return { img, depth };
  }

  // Padding around the figure so displaced pixels have room to move.
  const PAD_X = 0.07, PAD_T = 0.05;

  function padded(img, maxSide) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    let W = iw * (1 + 2 * PAD_X), H = ih * (1 + PAD_T);
    const k = Math.min(1, maxSide / Math.max(W, H));
    W = Math.round(W * k); H = Math.round(H * k);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const dw = iw * k, dh = ih * k;
    x.drawImage(img, (W - dw) / 2, H - dh, dw, dh);
    return c;
  }

  // Estimate depth from the outline: distance to the edge, rounded like a cushion.
  function depthFromAlpha(src) {
    const w = 220, h = Math.round(220 * src.height / src.width);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, w, h);
    const px = x.getImageData(0, 0, w, h);
    const a = px.data, n = w * h, d = new Float32Array(n);
    const INF = 1e6;
    for (let i = 0; i < n; i++) d[i] = a[i * 4 + 3] > 110 ? INF : 0;
    const D = 1.4142;
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
      const i = y * w + X; if (!d[i]) continue;
      let v = d[i];
      if (X > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) {
        v = Math.min(v, d[i - w] + 1);
        if (X > 0) v = Math.min(v, d[i - w - 1] + D);
        if (X < w - 1) v = Math.min(v, d[i - w + 1] + D);
      } else if (y === 0) v = Math.min(v, 1e6);
      d[i] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let X = w - 1; X >= 0; X--) {
      const i = y * w + X; if (!d[i]) continue;
      let v = d[i];
      if (X < w - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + 1);
        if (X < w - 1) v = Math.min(v, d[i + w + 1] + D);
        if (X > 0) v = Math.min(v, d[i + w - 1] + D);
      }
      d[i] = v;
    }
    let max = 1;
    for (let i = 0; i < n; i++) if (d[i] < INF && d[i] > max) max = d[i];
    const R = max * 0.7;
    for (let i = 0; i < n; i++) {
      const v = d[i] >= INF ? 0 : d[i];
      const y = Math.floor(i / w) / h;
      const g = v > 0 ? 0.28 + 0.58 * Math.sqrt(Math.min(v / R, 1)) + 0.06 * (1 - y) : 0;
      a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = Math.round(g * 255);
      a[i * 4 + 3] = 255;
    }
    x.putImageData(px, 0, 0);
    x.filter = 'blur(3px)';
    x.drawImage(c, 0, 0);
    return c;
  }

  function fitDepth(depthImg, W, H) {
    // Place the depth map into the same padded frame as the photo.
    const c = document.createElement('canvas');
    c.width = Math.round(W / 2); c.height = Math.round(H / 2);
    const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    const iw = c.width / (1 + 2 * PAD_X), ih = c.height / (1 + PAD_T);
    x.drawImage(depthImg, (c.width - iw) / 2, c.height - ih, iw, ih);
    x.filter = 'blur(1.5px)';
    x.drawImage(c, 0, 0);
    return c;
  }

  const VS = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const FS = `precision highp float;
varying vec2 v;
uniform sampler2D uImg,uDep;
uniform vec2 uM,uTex;
uniform float uT,uReveal,uLight,uLens,uAspect;
uniform vec3 uTrail[12];
uniform vec3 uRim,uInk,uSaf,uSand;
float D(vec2 q){return texture2D(uDep,q).r;}
void main(){
  vec2 base=v;
  base.y-=(1.-uReveal)*.06;
  base=(base-vec2(.5,0.))*(1.-.006*sin(uT*1.1))+vec2(.5,0.);
  vec2 off=uM*vec2(.03,.022);
  float pv=.42;
  float d=D(base);
  for(int i=0;i<6;i++){d=D(base-off*(d-pv));}
  vec2 uv=base-off*(d-pv);
  vec4 c=texture2D(uImg,uv);
  float edge=uReveal*1.2-.1;
  float vis=1.-smoothstep(edge-.1,edge,v.y);
  float band=exp(-pow((v.y-edge)/.025,2.))*(1.-smoothstep(.85,1.,uReveal));
  if(c.a<.002&&band<.01){gl_FragColor=vec4(0.);return;}
  vec2 e=uTex*1.6;
  float dx=D(uv+vec2(e.x,0.))-D(uv-vec2(e.x,0.));
  float dy=D(uv+vec2(0.,e.y))-D(uv-vec2(0.,e.y));
  vec3 n=normalize(vec3(-dx*7.,-dy*7.,1.));
  vec3 L=normalize(vec3(uM.x*.95,uM.y*.75+.25,.75));
  float diff=max(dot(n,L),0.);
  float spec=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),20.);
  float rim=pow(1.-clamp(n.z,0.,1.),1.6);
  float back=clamp(.55-.45*dot(normalize(n.xy+1e-4),normalize(uM+vec2(1e-4,0.))),0.,1.);
  vec3 col=c.rgb;
  col*=mix(1.,.68+.55*diff,uLight);
  col+=uLight*spec*.14;
  col+=uRim*rim*back*(.45+.5*uLight);
  float f=0.;
  for(int i=0;i<12;i++){vec2 q=(v-uTrail[i].xy)*vec2(uAspect,1.);f+=uTrail[i].z*.0032/(dot(q,q)+.0006);}
  float lens=smoothstep(.8,1.2,f)*uLens;
  float lum=dot(c.rgb,vec3(.299,.587,.114));
  float lines=abs(fract(d*26.-uT*.12)-.5);
  float line=1.-smoothstep(.04,.11,lines);
  vec3 topo=mix(uInk,uSaf*.55,smoothstep(.1,.95,lum));
  topo=mix(topo,uSand,line*.95);
  col=mix(col,topo,lens);
  float a=c.a*vis;
  vec3 outc=col*a+uSaf*band*(.6+.4*c.a)*vis;
  gl_FragColor=vec4(outc,max(a,band*.5*vis));
}`;

  function hex(h) {
    const n = parseInt(h.replace('#', ''), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  function makeGL() {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    const sh = (t, s) => {
      const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    ['uImg', 'uDep', 'uM', 'uTex', 'uT', 'uReveal', 'uLight', 'uLens', 'uAspect', 'uTrail', 'uRim', 'uInk', 'uSaf', 'uSand']
      .forEach(k => { U[k] = gl.getUniformLocation(pr, k); });
    return { gl, U };
  }

  function texture(gl, unit, src) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  async function init() {
    const s = await sources();
    const photo = padded(s.img, 1800);
    fig.style.setProperty('--ar', (photo.width / photo.height).toFixed(4));
    let ctx;
    try { ctx = makeGL(); } catch (e) { console.warn(e); ctx = null; }
    if (!ctx) { fig.classList.add('no-gl'); fig.classList.add('ready'); return; }
    const { gl, U } = ctx;
    const depthCanvas = s.depth ? fitDepth(s.depth, photo.width, photo.height) : depthFromAlpha(photo);
    texture(gl, 0, photo);
    texture(gl, 1, depthCanvas);
    gl.uniform1i(U.uImg, 0);
    gl.uniform1i(U.uDep, 1);
    gl.uniform2f(U.uTex, 1 / depthCanvas.width, 1 / depthCanvas.height);
    const css = getComputedStyle(document.documentElement);
    const col = (name, fb) => hex((css.getPropertyValue(name) || fb).trim() || fb);
    gl.uniform3fv(U.uRim, col('--saffron', '#ff6b1a'));
    gl.uniform3fv(U.uSaf, col('--saffron', '#ff6b1a'));
    gl.uniform3fv(U.uInk, col('--ink', '#15100c'));
    gl.uniform3fv(U.uSand, col('--marigold', '#ffb627'));
    // Relighting strength: subtle, so the photo still looks like a photo.
    gl.uniform1f(U.uLight, 0.42);

    const st = {
      m: [0, 0], target: [0, 0], t0: performance.now(), reveal: reduce.matches ? 1 : 0,
      lens: 0, lensOn: false, trail: new Float32Array(36), ti: 0, last: null, visible: true, raf: 0
    };

    function size() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform1f(U.uAspect, r.width / Math.max(1, r.height));
    }

    function pushTrail(u, vv, strength) {
      const i = st.ti % 12;
      st.trail[i * 3] = u; st.trail[i * 3 + 1] = vv; st.trail[i * 3 + 2] = strength;
      st.ti++;
    }

    hero.addEventListener('pointermove', e => {
      const hr = hero.getBoundingClientRect();
      st.target[0] = ((e.clientX - hr.left) / hr.width) * 2 - 1;
      st.target[1] = -(((e.clientY - hr.top) / hr.height) * 2 - 1);
      if (e.pointerType !== 'mouse' || !fine.matches || reduce.matches) return;
      const r = canvas.getBoundingClientRect();
      const u = (e.clientX - r.left) / r.width, vv = 1 - (e.clientY - r.top) / r.height;
      st.lensOn = u > -0.05 && u < 1.05 && vv > -0.05 && vv < 1.05;
      if (st.last) {
        const dx = (u - st.last[0]), dy = (vv - st.last[1]);
        const steps = Math.min(3, Math.ceil(Math.hypot(dx, dy) / 0.02));
        for (let k = 1; k <= steps; k++) pushTrail(st.last[0] + dx * k / steps, st.last[1] + dy * k / steps, 1);
      } else pushTrail(u, vv, 1);
      st.last = [u, vv];
      wake();
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { st.target = [0, 0]; st.lensOn = false; st.last = null; wake(); });

    function frame(now) {
      st.raf = 0;
      const t = (now - st.t0) / 1000;
      const rm = reduce.matches;
      if (!rm && !fine.matches) {
        // Touch screens: a slow idle sway so the depth still reads.
        st.target[0] = Math.sin(t * 0.45) * 0.45;
        st.target[1] = Math.cos(t * 0.33) * 0.22;
      }
      const k = rm ? 1 : 0.06;
      st.m[0] += ((rm ? 0 : st.target[0]) - st.m[0]) * k;
      st.m[1] += ((rm ? 0 : st.target[1]) - st.m[1]) * k;
      if (!rm && st.reveal < 1) st.reveal = Math.min(1, st.reveal + 0.012);
      st.lens += ((st.lensOn ? 1 : 0) - st.lens) * 0.08;
      for (let i = 0; i < 12; i++) st.trail[i * 3 + 2] *= 0.94;
      gl.uniform2f(U.uM, st.m[0], st.m[1]);
      gl.uniform1f(U.uT, rm ? 0 : t);
      gl.uniform1f(U.uReveal, easeOut(st.reveal));
      gl.uniform1f(U.uLens, st.lens);
      gl.uniform3fv(U.uTrail, st.trail);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const settled = rm || (st.reveal >= 1 && Math.abs(st.target[0] - st.m[0]) < 0.001 && Math.abs(st.target[1] - st.m[1]) < 0.001 && st.lens < 0.002 && fine.matches);
      if (st.visible && !settled) wake();
    }
    const easeOut = x => 1 - Math.pow(1 - x, 3);
    function wake() { if (!st.raf && st.visible) st.raf = requestAnimationFrame(frame); }

    new IntersectionObserver(es => {
      st.visible = es.some(e => e.isIntersecting);
      wake();
    }).observe(canvas);
    let rt;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); wake(); }, 80); });
    reduce.addEventListener?.('change', () => { st.reveal = 1; wake(); });
    size();
    // Start the reveal once the intro curtain has lifted.
    const go = () => { fig.classList.add('ready'); wake(); };
    if (document.documentElement.classList.contains('intro-done') || reduce.matches) go();
    else addEventListener('tm:intro-done', go, { once: true });
    setTimeout(go, 2600);
  }

  init().catch(e => { console.warn(e); fig.classList.add('no-gl', 'ready'); });
})();
