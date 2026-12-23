// =====================================================================
// MODELOS EDITÁVEIS: lê um SVG (Canva, Illustrator, PDF convertido), reconhece os campos
// (caixa, foto, nome, preço, validade) e devolve fundo limpo + campos + produtos.
// No SVG do Canva o texto vem como desenho: cada letra é comparada com as letras das fontes conhecidas.
// =====================================================================
const TPL_FONTS = [['Arimo', 700], ['Arimo', 400], ['Archivo', 800], ['Archivo', 600], ['Anton', 400]];
const tplFont = (f, s) => `${TPL_FONTS[f][1]} ${s}px ${TPL_FONTS[f][0]}, Arial, sans-serif`;
const loadTplFonts = () => Promise.all(TPL_FONTS.map((f, i) => document.fonts.load(tplFont(i, 40))));
const hashStr = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + t.length.toString(36); };

const SVGIMP = (() => {
  const XLINK = 'http://www.w3.org/1999/xlink', NS = 'http://www.w3.org/2000/svg';
  const hrefOf = e => e.getAttribute('href') || e.getAttributeNS(XLINK, 'href') || '';
  const HIDDEN = new Set(['defs', 'clipPath', 'mask', 'symbol', 'pattern', 'marker', 'linearGradient', 'radialGradient', 'filter', 'style', 'metadata', 'title', 'desc']);
  const SHAPES = new Set(['path', 'rect', 'polygon', 'polyline', 'circle', 'ellipse', 'line']);
  const box = (x, y, r, b) => ({ x, y, w: r - x, h: b - y });
  const union = bs => box(Math.min(...bs.map(b => b.x)), Math.min(...bs.map(b => b.y)), Math.max(...bs.map(b => b.x + b.w)), Math.max(...bs.map(b => b.y + b.h)));
  const cut = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return box(x, y, Math.max(x, Math.min(a.x + a.w, b.x + b.w)), Math.max(y, Math.min(a.y + a.h, b.y + b.h))); };
  const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  const holds = (b, o) => inside(b, o.x + o.w / 2, o.y + o.h / 2);

  // ---- abre o SVG sem deixar nada ativo dentro dele (script, link externo, animação)
  function parse(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), root = doc.documentElement;
    if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('SVG inválido');
    doc.querySelectorAll('script,foreignObject,iframe,audio,video,animate,animateTransform,animateMotion,set').forEach(e => e.remove());
    for (const e of [root, ...root.querySelectorAll('*')]) {
      for (const a of [...e.attributes]) {
        if (/^on/i.test(a.name)) e.removeAttribute(a.name);
        else if (a.localName === 'href' && !/^(#|data:image\/)/i.test(a.value.trim())) e.removeAttributeNode(a);
        else if (a.localName !== 'href' && /url\(\s*["']?(?!["']?#)/i.test(a.value)) e.removeAttribute(a.name);
      }
      if (e.localName === 'style' && /@import|url\(\s*["']?(?!["']?#)/i.test(e.textContent)) e.textContent = e.textContent.replace(/@import[^;]*;?/gi, '').replace(/url\(\s*["']?(?!["']?#)[^)]*\)/gi, 'none');
    }
    // letra repetida (<use>, comum em PDF convertido) vira cópia própria
    root.querySelectorAll('use').forEach(u => {
      const id = hrefOf(u).slice(1), t = id && doc.getElementById(id); if (!t || t.contains(u)) return;
      const g = doc.createElementNS(NS, 'g');
      for (const a of u.attributes) if (!['x', 'y', 'href', 'width', 'height'].includes(a.localName)) g.setAttribute(a.name, a.value);
      const m = doc.createElementNS(NS, 'g'); m.setAttribute('transform', `translate(${+u.getAttribute('x') || 0},${+u.getAttribute('y') || 0})`);
      (t.localName === 'symbol' ? [...t.childNodes] : [t]).forEach(n => { const c = n.cloneNode(true); if (c.removeAttribute) c.removeAttribute('id'); m.appendChild(c); });
      g.appendChild(m); u.replaceWith(g);
    });
    const num = k => { const v = root.getAttribute(k); return v && !/%/.test(v) ? parseFloat(v) : 0; };
    let vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || !(vb[2] > 0 && vb[3] > 0)) vb = [0, 0, num('width') || 1080, num('height') || 1350];
    let W = num('width') || vb[2], H = W * vb[3] / vb[2];
    const k = clamp(1080 / Math.min(W, H), .05, 60), k2 = Math.min(W, H) >= 1080 && Math.max(W, H) <= 4000 ? 1 : k;
    W = Math.round(W * k2); H = Math.round(H * k2);
    root.setAttribute('viewBox', vb.join(' ')); root.setAttribute('width', W); root.setAttribute('height', H); root.setAttribute('preserveAspectRatio', 'none');
    return { root, W, H, vb };
  }

  // ---- medidas em pixels da arte
  function pxBox(el, m) {
    const b = el.getBBox(); m = m || el.getCTM(); if (!m) return box(0, 0, 0, 0);
    const p = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
    return box(Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1])));
  }
  function visible(el, root, b) {
    for (let a = el; a && a !== root; a = a.parentNode) {
      const m = /url\(\s*["']?#([^"')]+)/.exec(a.getAttribute('clip-path') || a.style?.clipPath || ''); if (!m) continue;
      const cp = root.querySelector('#' + CSS.escape(m[1])); if (!cp || !cp.children.length || cp.getAttribute('clipPathUnits') === 'objectBoundingBox') continue;
      const ctm = a.getCTM(); b = cut(b, union([...cp.children].map(c => pxBox(c, c.transform?.baseVal.consolidate() ? ctm.multiply(c.transform.baseVal.consolidate().matrix) : ctm))));
    }
    return b;
  }
  const rgb = c => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c || ''); return m && m[4] !== '0' ? rgbToHex(+m[1], +m[2], +m[3]) : null; };
  function leaves(root, W, H) {
    const out = [];
    const walk = el => {
      for (const c of el.children) {
        const t = c.localName; if (HIDDEN.has(t)) continue;
        const cs = getComputedStyle(c); if (cs.display === 'none') continue;
        if (t === 'g' || t === 'svg' || t === 'a' || t === 'switch') {
          if (!c.children.length && el.localName === 'g') { const m = c.getCTM(); if (m) out.push({ k: 'esp', x: m.e, y: m.f }); }
          walk(c); continue;
        }
        if (t === 'image') { const b = visible(c, root, pxBox(c)); if (b.w > 2 && b.h > 2) out.push({ k: 'img', el: c, b }); continue; }
        if (t === 'text') { textLines(c).forEach(l => out.push(l)); continue; }
        if (!SHAPES.has(t)) continue;
        const fill = rgb(cs.fill), stroke = cs.stroke !== 'none' && rgb(cs.stroke), full = pxBox(c);
        if (t === 'path' && fill && !stroke && full.h < H * .2 && full.w < W * .4) { const g = glyph(c, full, fill); if (g) { out.push(g); continue; } }
        const b = cut(visible(c, root, full), box(0, 0, W, H));
        let boxy = false;
        if (fill) { const g = c.getBBox(); boxy = [[.08, .08], [.92, .08], [.08, .92], [.92, .92], [.5, .5]].every(([u, v]) => { const p = root.createSVGPoint(); p.x = g.x + g.width * u; p.y = g.y + g.height * v; return c.isPointInFill(p); }); }
        out.push({ k: boxy ? 'caixa' : 'forma', el: c, b, fill });
      }
    };
    walk(root); out.forEach((o, i) => { o.i = i; }); return out;
  }
  // letra desenhada: um caminho sozinho dentro de um grupo posicionado na linha de base
  function glyph(el, b, fill) {
    if (el.getAttribute('clip-path') || el.parentNode.getAttribute('clip-path')) return null; // forma recortada, não é letra
    let g = el.parentNode, n = 0; while (g && g.localName === 'g' && !g.getAttribute('transform') && g.children.length === 1 && n++ < 3) g = g.parentNode;
    if (!g || g.localName !== 'g' || g.children.length !== 1 || !g.getAttribute('transform')) return null;
    const m = el.getCTM(); if (Math.abs(m.b) > .02 * Math.abs(m.a) || m.a <= 0 || m.d <= 0) return null;
    const l = el.getBBox(), e = Math.max(l.height, l.width); if (!e || l.x < -e || l.x > e * 1.5 || l.y + l.height < -e * 9 || l.y > e) return null;
    return { k: 'letra', el, b, fill, x: m.e, y: m.f, sc: m.d, d: el.getAttribute('d'), l };
  }
  function textLines(el) {
    const m = el.getCTM(); if (Math.abs(m.b) > .02 * Math.abs(m.a)) return [];
    const parts = [...el.querySelectorAll('tspan')].filter(t => !t.querySelector('tspan')); const rows = [];
    for (const p of parts.length ? parts : [el]) {
      const t = p.textContent.replace(/\s+/g, ' '); if (!t.trim()) continue;
      const p0 = p.getStartPositionOfChar(0), cs = getComputedStyle(p), last = rows[rows.length - 1];
      const r = { t, x: m.a * p0.x + m.e, y: m.d * p0.y + m.f, w: p.getComputedTextLength() * m.a, s: parseFloat(cs.fontSize) * m.d, fill: rgb(cs.fill) || '#000000', f: /anton|impact|bebas|oswald/i.test(cs.fontFamily) ? 4 : +cs.fontWeight >= 600 || /bold|black/i.test(cs.fontFamily) ? 0 : 1 };
      if (last && Math.abs(last.y - r.y) < 2 && r.x - last.x - last.w < r.s * .6 && Math.abs(last.s - r.s) < 1) { last.t += t; last.w = r.x + r.w - last.x; } else rows.push(r);
    }
    return rows.map(r => ({ k: 'linha', el, els: [el], t: r.t.trim(), x: r.x, y: r.y, s: r.s, f: r.f, fill: r.fill, conf: 1, exact: false, b: { x: r.x, y: r.y - r.s * .74, w: r.w, h: r.s * .76 } }));
  }

  // ---- leitura das letras
  const CHARS = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÁÉÍÓÚÂÊÔÃÕÇÀÜáéíóúâêôãõçàü$%&,.:;!?()-+/"\'°ºª*@#=_|'];
  const GW = 20, GH = 28; let TPL = null; const SEEN = new Map();
  const pad = () => { const c = document.createElement('canvas'); c.width = GW; c.height = GH; return c.getContext('2d', { willReadFrequently: true }); };
  const alpha = x => { const d = x.getImageData(0, 0, GW, GH).data, o = new Uint8Array(GW * GH); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3]; return o; };
  function templates() {
    if (TPL) return TPL;
    const x = pad(), E = 200; TPL = [];
    TPL_FONTS.forEach((_, f) => CHARS.forEach(ch => {
      x.setTransform(1, 0, 0, 1, 0, 0); x.font = tplFont(f, E); const m = x.measureText(ch);
      const w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent; if (w < 1 || h < 1) return;
      x.clearRect(0, 0, GW, GH); x.setTransform(GW / w, 0, 0, GH / h, m.actualBoundingBoxLeft * GW / w, m.actualBoundingBoxAscent * GH / h); x.fillText(ch, 0, 0);
      TPL.push({ f, ch, a: alpha(x), r: Math.log(w / h), h: h / E, bot: m.actualBoundingBoxDescent / E });
    }));
    return TPL;
  }
  function shapes(g) {
    let c = SEEN.get(g.d); if (c) return c;
    const x = shapes.x || (shapes.x = pad()), l = g.l;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, GW, GH);
    x.setTransform(GW / Math.max(l.width, .01), 0, 0, GH / Math.max(l.height, .01), -l.x * GW / Math.max(l.width, .01), -l.y * GH / Math.max(l.height, .01)); x.fill(new Path2D(g.d));
    const a = alpha(x), r = Math.log(Math.max(l.width, .01) / Math.max(l.height, .01)); c = [];
    for (const t of templates()) {
      const dr = Math.abs(t.r - r); if (dr > .6) continue;
      let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - t.a[i]);
      const dist = s / a.length / 255 + dr * .4; if (dist < .24) c.push({ t, dist, em: l.height / t.h, bot: l.y + l.height });
    }
    c.sort((p, q) => p.dist - q.dist); SEEN.set(g.d, c); return c;
  }
  // o tamanho e a fonte da linha saem por votação; é isso que separa O de o, vírgula de apóstrofo, I de l
  function readLine(gs) {
    let best = null;
    TPL_FONTS.forEach((_, f) => {
      const cand = gs.map(g => shapes(g).filter(c => c.t.f === f).map(c => ({ ch: c.t.ch, dist: c.dist, s: c.em * g.sc, off: c.bot * g.sc, bot: c.t.bot })));
      const sizes = cand.flatMap(cs => cs.slice(0, 6).map(c => c.s));
      for (const s of new Set(sizes.map(v => Math.round(v * 4) / 4))) {
        const pick = cand.map(cs => { let b = null; for (const c of cs) { const e = c.dist + Math.abs(Math.log(c.s / s)) * 1.2 + Math.abs(c.off - c.bot * s) / s; if (!b || e < b.e) b = { ...c, e }; } return b; });
        const score = pick.reduce((a, p) => a + (p ? Math.max(0, 1 - p.e * 5) : 0), 0) / gs.length;
        if (!best || score > best.score + .002) best = { score, s, f, pick };
      }
    });
    return best;
  }
  function lines(ls, H) {
    const out = []; let cur = null, sp = false;
    const end = () => { if (cur) { out.push(cur); cur = null; } sp = false; };
    for (const o of ls) {
      if (o.k === 'esp') { sp = true; continue; }
      if (o.k === 'linha') { end(); out.push({ ...o, done: true }); continue; }
      if (o.k !== 'letra') continue;
      const p = cur && cur.gs[cur.gs.length - 1], hh = cur && Math.max(...cur.gs.map(g => g.b.h), 6);
      if (p && (Math.abs(o.y - p.y) > Math.max(1, hh * .06) || o.b.x < p.b.x - 1 || o.b.x - p.b.x - p.b.w > hh * 1.7 || o.fill !== p.fill)) end();
      if (!cur) { cur = { gs: [], sp: [], i: o.i }; sp = false; }
      cur.sp.push(sp); cur.gs.push(o); sp = false;
    }
    end();
    return out.map(l => {
      if (l.done) return l;
      const r = readLine(l.gs), b = union(l.gs.map(g => g.b)), base = { k: 'linha', i: l.i, els: l.gs.map(g => g.el), fill: l.gs[0].fill, x: l.gs[0].x, y: l.gs[0].y, b };
      if (!r) return { ...base, t: '', s: b.h / .72, f: 0, conf: 0, exact: false };
      let t = ''; l.gs.forEach((g, k) => { const p = l.gs[k - 1]; if (p && (l.sp[k] || g.b.x - p.b.x - p.b.w > r.s * .27)) t += ' '; t += r.pick[k] ? r.pick[k].ch : ''; });
      const good = r.pick.filter(p => p && p.e < .16).length / l.gs.length, avg = r.pick.reduce((a, p) => a + (p ? p.e : .5), 0) / l.gs.length;
      return { ...base, t, s: r.s, f: r.f, conf: good, exact: avg < .085 };
    });
  }

  // ---- campos
  const PRICE = /^(?:por:?)?(R\$)?(\d{1,4}(?:\.\d{3})?[.,]\d{2})(kg|un|und|cada)?$/i;
  function prices(ln) {
    const out = [], used = new Set();
    for (const l of ln) { const m = PRICE.exec(l.t.replace(/\s/g, '')); if (m) { used.add(l); out.push({ ls: [l], rs: !!m[1], v: m[2], un: m[3] || '', s: l.s, f: l.f, fill: l.fill, y: l.y, b: l.b, conf: l.conf, i: l.i, cents: 1 }); } }
    // preço montado em pedaços: "R$" + "8" + ",99" menor no alto
    for (const l of ln) {
      const m = /^(R\$)?(\d{1,4}),?$/i.exec(l.t.replace(/\s/g, '')); if (used.has(l) || !m) continue;
      const c = ln.find(o => !used.has(o) && o !== l && /^[.,]?\d{2}$/.test(o.t.trim()) && o.s <= l.s * 1.05 && o.b.x >= l.b.x + l.b.w - l.s * .1 && o.b.x - l.b.x - l.b.w < l.s * .4 && o.b.y < l.b.y + l.b.h && o.b.y + o.b.h > l.b.y - l.s * .1);
      if (!c || l.s < 14) continue;
      const r = ln.find(o => !used.has(o) && /^R\$$/i.test(o.t.trim()) && l.b.x - o.b.x - o.b.w < l.s * .6 && o.b.x < l.b.x && o.b.y < l.b.y + l.b.h && o.b.y + o.b.h > l.b.y);
      const ls = [l, c, r].filter(Boolean); ls.forEach(o => used.add(o));
      out.push({ ls, rs: !!(m[1] || r), v: m[2] + ',' + c.t.replace(/\D/g, ''), un: '', s: l.s, f: l.f, fill: l.fill, y: l.y, b: union(ls.map(o => o.b)), conf: Math.min(...ls.map(o => o.conf)), i: l.i, cents: clamp(c.s / l.s, .3, 1) });
    }
    return out;
  }
  const alignOf = (ls, ref) => {
    if (ls.length > 1) { const sd = f => { const v = ls.map(f), m = v.reduce((a, b) => a + b) / v.length; return Math.max(...v.map(q => Math.abs(q - m))); }; const l = sd(o => o.b.x), c = sd(o => o.b.x + o.b.w / 2); return l <= c ? 'left' : 'center'; }
    const l = ls[0].b; return Math.abs(l.x + l.w / 2 - ref.x - ref.w / 2) < Math.abs(l.x - ref.x) ? 'center' : 'left';
  };
  // divide uma caixa com vários preços: linhas, depois colunas
  function split(cell, ps) {
    if (ps.length === 1) { ps[0].reg = cell; return; }
    const byX = [...ps].sort((a, b) => a.t.x - b.t.x), apart = byX.every((p, i) => !i || p.t.x >= byX[i - 1].t.x + byX[i - 1].t.w); // lado a lado, mesmo em alturas diferentes
    ps.sort((a, b) => a.t.y - b.t.y); const rows = apart ? [byX] : [];
    if (!apart) for (const p of ps) { const r = rows[rows.length - 1]; if (r && p.t.y < Math.max(...r.map(q => q.t.y + q.t.h * .6))) r.push(p); else rows.push([p]); }
    const cuts = (gs, a, sz) => { // gs: [início, fim] de cada bloco de texto
      const o = [a], end = a + sz, lead = gs[0][0] - a, tail = end - gs[gs.length - 1][1];
      for (let i = 1; i < gs.length; i++) { const g0 = gs[i - 1][1], g1 = gs[i][0], gap = Math.max(0, g1 - g0), pd = Math.min(gap / 2, sz * .012); o.push(lead < gap * .35 ? g1 - pd : tail < gap * .35 ? g0 + pd : (g0 + g1) / 2); }
      return [...o, end];
    };
    const ys = cuts(rows.map(r => { const u = union(r.map(p => p.t)); return [u.y, u.y + u.h]; }), cell.y, cell.h);
    rows.forEach((r, j) => { r.sort((a, b) => a.t.x - b.t.x); const xs = cuts(r.map(p => [p.t.x, p.t.x + p.t.w]), cell.x, cell.w); r.forEach((p, i) => { p.reg = box(xs[i], ys[j], xs[i + 1], ys[j + 1]); }); });
  }
  // preço solto na arte: a região cresce até encostar nas outras caixas
  function freeRegion(p, cells, others, W, H) {
    const t = p.tagBox, r = { l: 0, t: 0, r: W, b: H };
    for (const c of cells) {
      if (c.y < t.y + t.h && c.y + c.h > t.y) { if (c.x >= t.x + t.w) r.r = Math.min(r.r, c.x); else if (c.x + c.w <= t.x) r.l = Math.max(r.l, c.x + c.w); }
      if (c.x < t.x + t.w && c.x + c.w > t.x) { if (c.y >= t.y + t.h) r.b = Math.min(r.b, c.y); else if (c.y + c.h <= t.y) r.t = Math.max(r.t, c.y + c.h); }
    }
    for (const o of others) { // divide com o preço solto vizinho
      const q = o.tagBox, dx = Math.abs(q.x + q.w / 2 - t.x - t.w / 2), dy = Math.abs(q.y + q.h / 2 - t.y - t.h / 2);
      if (dx > dy) { const m = (q.x + q.w / 2 + t.x + t.w / 2) / 2; if (q.x > t.x) r.r = Math.min(r.r, m); else r.l = Math.max(r.l, m); }
      else { const m = (q.y + q.h / 2 + t.y + t.h / 2) / 2; if (q.y > t.y) r.b = Math.min(r.b, m); else r.t = Math.max(r.t, m); }
    }
    return box(r.l, r.t, r.r, r.b);
  }
  function near(p, ln) { // linhas de texto grudadas no preço
    let cur = p.tagBox; const got = [], left = ln.slice();
    for (let again = true; again;) {
      again = false;
      for (const l of left) {
        if (got.includes(l) || l.conf < .5 || l.s > p.s * 1.4) continue;
        const gy = Math.max(cur.y - l.b.y - l.b.h, l.b.y - cur.y - cur.h), gx = Math.max(cur.x - l.b.x - l.b.w, l.b.x - cur.x - cur.w);
        if (gy < Math.max(l.s * 1.1, p.s * (got.length ? .55 : .95)) && gx < l.s * .8) { got.push(l); cur = union([cur, l.b]); again = true; }
      }
    }
    return got;
  }

  async function raster(root, vb, W, H, b, k) {
    // o recorte fica num <svg> de fora: mudar o viewBox do original mudaria a área padrão das máscaras
    const s = document.createElementNS(NS, 'svg'), full = root.cloneNode(true); full.setAttribute('x', vb[0]); full.setAttribute('y', vb[1]); full.setAttribute('width', vb[2]); full.setAttribute('height', vb[3]); s.setAttribute('viewBox', [vb[0] + b.x / W * vb[2], vb[1] + b.y / H * vb[3], b.w / W * vb[2], b.h / H * vb[3]].join(' '));
    const cw = Math.max(1, Math.round(b.w * k)), ch = Math.max(1, Math.round(b.h * k)); s.setAttribute('width', cw); s.setAttribute('height', ch);
    s.setAttribute('preserveAspectRatio', 'none'); s.appendChild(full);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' }));
    try { const im = await loadImg(url); const c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, cw, ch); return c; }
    finally { URL.revokeObjectURL(url); }
  }
  // só os elementos pedidos, com os recortes e máscaras de que eles dependem
  function subset(root, els, hrefs) {
    const out = root.cloneNode(false), defs = document.createElementNS(NS, 'defs'), ids = new Set(); out.appendChild(defs);
    const back = (a, b) => { const o = [a, ...a.querySelectorAll('*')], n = [b, ...b.querySelectorAll('*')]; o.forEach((e, i) => { const h = hrefs.get(e); if (h) n[i].setAttribute('href', h); }); };
    const refs = e => { for (const q of [e, ...e.querySelectorAll('*')]) for (const a of q.attributes) { const v = a.value; if (v.length > 300) continue; const m = a.localName === 'href' ? /^#(.+)/.exec(v) : /url\(\s*["']?#([^"')]+)/.exec(v); if (m && !ids.has(m[1])) { ids.add(m[1]); const d = root.querySelector('#' + CSS.escape(m[1])); if (d) { const c = d.cloneNode(true); back(d, c); defs.appendChild(c); refs(c); } } } };
    root.querySelectorAll('style').forEach(s => defs.appendChild(s.cloneNode(true)));
    for (const el of els) { let c = el.cloneNode(true); back(el, c); for (let a = el.parentNode; a && a !== root; a = a.parentNode) { const g = a.cloneNode(false); g.appendChild(c); c = g; } refs(c); out.appendChild(c); }
    return out;
  }
  function trim(c) {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 - x0 < 6 || y1 - y0 < 6) return null;
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return { c: o, x: x0, y: y0 };
  }

  async function read(text) {
    await loadTplFonts();
    const { root, W, H, vb } = parse(text);
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden';
    const live = document.importNode(root, true); host.attachShadow({ mode: 'closed' }).appendChild(live);
    // as fotos pesam: saem durante a medição e voltam só para quem for desenhado
    const hrefs = new Map(); live.querySelectorAll('image').forEach(e => { hrefs.set(e, hrefOf(e)); e.removeAttribute('href'); e.removeAttributeNS(XLINK, 'href'); });
    document.body.appendChild(host);
    try {
      const ls = leaves(live, W, H), ln = lines(ls, H), ps = prices(ln), rm = new Set(), A = W * H;
      const boxes = ls.filter(o => o.k === 'caixa' && o.b.w > 4 && o.b.h > 4), inPrice = new Set(ps.flatMap(p => p.ls)), free = ln.filter(l => !inPrice.has(l));
      for (const p of ps) {
        const near = boxes.filter(o => o.i < p.i && holds(o.b, p.b));
        p.tag = near.filter(o => o.b.h < p.s * 2.4 && o.b.w < p.b.w * 2.2 + p.s && o.b.w > p.b.w * .5).sort((a, b) => b.i - a.i)[0] || null;
        p.tagBox = p.tag ? union([p.tag.b, p.b]) : p.b;
        p.cell = near.filter(o => o.b.h >= p.s * 2.4 && o.b.w * o.b.h < A * .7).sort((a, b) => a.b.w * a.b.h - b.b.w * b.b.h)[0] || null;
      }
      const cells = [...new Set(ps.map(p => p.cell).filter(Boolean))], loose = ps.filter(p => !p.cell);
      const taken = new Set(), claim = (p, pool) => { p.nm = near(p, pool.filter(l => !taken.has(l))); p.nm.forEach(l => taken.add(l)); p.t = union([p.tagBox, ...p.nm.map(l => l.b)]); };
      for (const c of cells) { const mine = ps.filter(p => p.cell === c), pool = free.filter(l => holds(c.b, l.b)); mine.forEach(p => claim(p, pool)); split(c.b, mine); }
      for (const p of loose) p.reg = freeRegion(p, boxes.filter(o => o.b.w * o.b.h > A * .012 && o.b.w * o.b.h < A * .7 && !holds(o.b, p.b)).map(o => o.b), loose.filter(o => o !== p), W, H);
      for (const p of loose) claim(p, free.filter(l => holds(p.reg, l.b)));
      const items = ps.filter(p => p.reg.w > 20 && p.reg.h > 20);
      items.sort((a, b) => a.reg.y - b.reg.y); // ordem de leitura
      const rows = []; for (const p of items) { const r = rows[rows.length - 1]; if (r && p.reg.y < r[0].reg.y + r[0].reg.h * .5) r.push(p); else rows.push([p]); }
      const order = rows.flatMap(r => r.sort((a, b) => a.reg.x - b.reg.x));

      const pics = ls.filter(o => o.k === 'img' && o.b.w * o.b.h < A * .45 && o.b.w > W * .02 && o.b.h > H * .015);
      const outCells = [], prods = [];
      for (const p of order) {
        const R = p.reg, mine = pics.filter(o => !o.used && o.i > (p.cell ? p.cell.i : -1) && holds(R, o.b)); mine.forEach(o => { o.used = true; });
        const m = Math.min(R.w, R.h) * .035, T = p.t;
        let ph = null;
        if (mine.length) {
          const b = cut(union(mine.map(o => o.b)), box(0, 0, W, H)), k = Math.min(2, 900 / Math.max(b.w, b.h));
          if (b.w > 4 && b.h > 4) { const t = trim(await raster(subset(live, mine.map(o => o.el), hrefs), vb, W, H, b, k)); if (t) ph = { b: { x: b.x + t.x / k, y: b.y + t.y / k, w: t.c.width / k, h: t.c.height / k }, img: t.c.toDataURL('image/webp', .92) }; }
          mine.forEach(o => rm.add(o.el));
        }
        // lugar da foto: a maior sobra ao redor do texto (ou a sobra onde a foto original está)
        const r = R.x + R.w, bt = R.y + R.h, slots = [box(T.x + T.w + m, R.y + m, r - m, bt - m), box(R.x + m, R.y + m, T.x - m, bt - m), box(R.x + m, T.y + T.h + m, r - m, bt - m), box(R.x + m, R.y + m, r - m, T.y - m)].filter(s => s.w > 8 && s.h > 8);
        const size = s => Math.min(s.w / 3, s.h / 4), over = s => { const c = cut(s, ph.b); return c.w * c.h; };
        slots.sort((a, b) => (ph ? over(b) - over(a) : 0) || size(b) - size(a));
        const slot = slots[0] || { ...R }, right = slot.x >= T.x + T.w;
        // nome e unidade
        const tb = p.tagBox, un = p.nm.filter(l => l.b.x >= p.b.x + p.b.w - 2 && l.b.y + l.b.h > tb.y && l.b.y < tb.y + tb.h), nl = p.nm.filter(l => !un.includes(l)).sort((a, b) => a.y - b.y || a.x - b.x);
        const below = nl.length && nl[0].b.y > tb.y + tb.h * .6, s = nl.length ? nl.map(l => l.s).sort((a, b) => a - b)[nl.length >> 1] : Math.max(12, p.s * .42), al = nl.length ? alignOf(nl, tb) : p.tag ? 'center' : 'left';
        const nb = nl.length ? union(nl.map(l => l.b)) : { x: tb.x, y: tb.y - s * 1.4, w: tb.w, h: s };
        let nx, nw;
        if (al === 'center') { const c = nb.x + nb.w / 2, hw = Math.min(c - R.x, (right ? slot.x : r) - c) - m * .6; nw = Math.max(nb.w, hw * 2); nx = c - nw / 2; }
        else { nx = nb.x; nw = Math.max(nb.w, (right ? slot.x : r - m) - nx - 2); }
        const lh = nl.length > 1 ? clamp((nl[nl.length - 1].y - nl[0].y) / (nl.length - 1) / s, .95, 1.6) : 1.15;
        const name = below ? { y: nb.y - s * .05, h: Math.max(nb.h + s * .3, Math.min(bt - m, nb.y + s * lh * 3.2) - nb.y) } : (() => { const e = nl.length ? nl[nl.length - 1].y + s * .24 : tb.y - s * .3, top = Math.min(nb.y - s * .05, Math.max(R.y + m * .5, e - s * lh * 5)); return { y: top, h: e - top }; })();
        const pw = p.tag ? tb.w : Math.max(tb.w, right ? slot.x - tb.x - 2 : tb.w);
        const price = p.tag ? { ...p.tag.b, bg: p.tag.fill, r: 0 } : { x: tb.x, y: p.y - p.s * .78, w: pw, h: p.s * .86, bg: null };
        const cell = {
          box: { ...R }, photo: slot,
          name: { x: nx, w: nw, ...name, s, lh, al, f: nl[0] ? nl[0].f : 0, color: nl[0] ? nl[0].fill : '#1A1814', from: below ? 't' : 'b' },
          price: { ...price, k: p.s / price.h, al: p.tag ? 'center' : alignOf([{ b: p.b }], nb) === 'center' && al === 'center' ? 'center' : 'left', rs: p.rs, cents: p.cents, f: p.f, color: p.fill },
        };
        // dados do produto original, com a posição exata em relação ao campo (reproduz a arte sem mudar nada)
        const okName = nl.length && nl.reduce((a, l) => a + l.conf, 0) / nl.length >= .7, nome = okName ? nl.map(l => l.t).join(' ').replace(/\s+/g, ' ').trim() : '';
        const por = p.conf >= .99 ? p.v.replace('.', p.v.length > 6 ? '' : ',').replace(/(\d)[.](\d{2})$/, '$1,$2') : '';
        const pr = { nome, unid: [p.un, ...un.map(l => l.t)].filter(Boolean).join(' '), de: '', por: parsePrice(por)?.label || '', img: ph ? ph.img : null, dest: false };
        pr.box = { pg: 0, ci: outCells.length, n: pr.nome + '|' + pr.unid, por: pr.por, k: pr.img ? hashStr(pr.img) : '', ph: ph && { x: (ph.b.x - slot.x) / slot.w, y: (ph.b.y - slot.y) / slot.h, w: ph.b.w / slot.w, h: ph.b.h / slot.h },
          ln: okName ? nl.map(l => ({ t: l.t, x: l.x - nx, y: l.y - (below ? name.y : name.y + name.h), s: l.s / s, f: l.f })) : null,
          pr: p.cents === 1 ? { x: (p.ls[0].x - price.x) / price.h, y: (p.y - price.y) / price.h } : null };
        outCells.push(cell); prods.push(pr);
        [...p.ls, ...p.nm].forEach(l => l.els.forEach(e => rm.add(e))); if (p.tag) rm.add(p.tag.el);
        // sublinhado do corretor e risquinhos do texto
        ls.filter(o => (o.k === 'caixa' || o.k === 'forma') && o.b.h < Math.max(3, s * .16) && o.b.w < T.w * 1.1 && holds({ x: T.x - 4, y: T.y - 4, w: T.w + 8, h: T.h + 8 }, o.b)).forEach(o => rm.add(o.el));
      }
      // textos fixos da arte (validade, frases): só vira editável o que dá para redesenhar igual
      const texts = [];
      for (const l of free.filter(l => !taken.has(l) && l.exact && l.conf === 1 && l.t.replace(/\s/g, '').length > 2)) {
        const q = texts.find(t => t.f === l.f && t.color === l.fill && Math.abs(t.s - l.s) < 1 && l.y - t.last.y > 0 && l.y - t.last.y < l.s * 1.7 && (Math.abs(l.b.x - t.last.b.x) < l.s * .3 || Math.abs(l.b.x + l.b.w / 2 - t.last.b.x - t.last.b.w / 2) < l.s * .3));
        if (q) { q.ls.push(l); q.last = l; } else texts.push({ f: l.f, color: l.fill, s: l.s, ls: [l], last: l });
        l.els.forEach(e => rm.add(e));
      }
      const outTexts = texts.map(t => { const b = union(t.ls.map(l => l.b)), n = t.ls.length, al = n > 1 ? alignOf(t.ls, b) : 'left'; return { x: b.x, y: t.ls[0].y - t.s * .8, w: b.w + 2, h: t.ls[n - 1].y - t.ls[0].y + t.s * 1.05, s: t.s, lh: n > 1 ? (t.ls[n - 1].y - t.ls[0].y) / (n - 1) / t.s : 1.2, al, f: t.f, color: t.color, t: t.ls.map(l => l.t).join('\n') }; });
      rm.forEach(e => e.remove());
      hrefs.forEach((h, e) => { if (e.isConnected) e.setAttribute('href', h); });
      const bg = (await raster(live, vb, W, H, box(0, 0, W, H), 1));
      return { w: W, h: H, bg: bg.toDataURL('image/webp', .95), cells: outCells, texts: outTexts, prods, art: outCells.length ? null : bg.toDataURL('image/png') };
    } finally { host.remove(); }
  }
  return { read };
})();

// ---- desenho de uma página do modelo
function tplDates(t) { // a validade de "Minha loja" (ou da planilha) entra no texto da arte
  const { start, end } = S.store; if (!end || !/v[aá]lid|oferta/i.test(t)) return null;
  const D = '\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?', d = v => { const [y, m, q] = v.split('-'); return `${q}/${m}/${y.slice(2)}`; };
  const re = new RegExp(`(?:\\bde\\s+)?${D}\\s+(?:a|at[eé])\\s+${D}|(?:at[eé]\\s+)?(?:o\\s+dia\\s+)?${D}`, 'i');
  return re.test(t) ? t.replace(re, start && start !== end ? `de ${d(start)} até ${d(end)}` : `até ${d(end)}`).replace(/\s+/g, ' ') : null;
}
function tplFit(c, t, f, w, h, s, lh) { // quebra e diminui até caber
  let L; for (let z = s; ; z *= .95) { c.font = tplFont(f, z); L = wrap(c, t, w); if ((L.length * z * lh <= h + z * .3 && L.every(l => c.measureText(l).width <= w)) || z < s * .5) return { L, s: z }; }
}
function tplAlign(c, al, x, w) { c.textAlign = al; return al === 'center' ? x + w / 2 : al === 'right' ? x + w : x; }
function drawTplPhoto(c, cell, p, same) {
  const B = same && p.box, ph = cell.photo, im = prodImg(p);
  if (im) {
    if (B && B.ph && B.k === hashStr(p.img)) c.drawImage(im, ph.x + B.ph.x * ph.w, ph.y + B.ph.y * ph.h, B.ph.w * ph.w, B.ph.h * ph.h);
    else { const k = Math.min(ph.w / im.naturalWidth, ph.h / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; c.drawImage(im, ph.x + (ph.w - w) / 2, ph.y + (ph.h - h) / 2, w, h); }
  }
}
function drawTplText(c, cell, p, same) {
  const B = same && p.box, n = cell.name, su = saleUnit(p); c.save(); c.textBaseline = 'alphabetic'; c.fillStyle = n.color;
  if (B && B.ln && B.n === p.nome + '|' + p.unid) for (const l of B.ln) { c.font = tplFont(l.f, l.s * n.s); c.textAlign = 'left'; c.fillText(l.t, n.x + l.x, (n.from === 't' ? n.y : n.y + n.h) + l.y); }
  else {
    const t = [p.nome, p.marca && !norm(p.nome).includes(norm(p.marca)) ? p.marca : '', p.unid && !norm(p.nome).includes(norm(p.unid)) ? p.unid : ''].filter(Boolean).join(' ');
    if (t) { const r = tplFit(c, t, n.f, n.w, n.h, n.s, n.lh), x = tplAlign(c, n.al, n.x, n.w), y0 = n.from === 't' ? n.y + r.s * .8 : n.y + n.h - r.s * .24 - (r.L.length - 1) * r.s * n.lh; r.L.forEach((l, i) => c.fillText(l, x, y0 + i * r.s * n.lh)); }
  }
  const q = cell.price, v = parsePrice(p.por); if (q.bg) { c.fillStyle = q.bg; c.fillRect(q.x, q.y, q.w, q.h); }
  c.fillStyle = q.color; c.textAlign = 'left';
  const a = (q.rs ? 'R$' : '') + (v ? v.int : ''), b = v ? ',' + v.cents : 'Definir preço'; let s = q.h * q.k, w1, w2;
  if (!v) s *= .5;
  const m = () => { c.font = tplFont(q.f, s); w1 = c.measureText(a).width; c.font = tplFont(q.f, s * (v ? q.cents : 1)); w2 = c.measureText(b).width; return w1 + w2; };
  while (m() > q.w * (q.bg ? .98 : 1.03) && s > 6) s *= .97;
  const orig = B && B.pr && v && B.por === p.por, x = orig ? q.x + B.pr.x * q.h : q.al === 'center' ? q.x + (q.w - w1 - w2) / 2 : q.x, y = orig ? q.y + B.pr.y * q.h : q.bg ? q.y + q.h / 2 + s * .355 : q.y + q.h * .907;
  c.font = tplFont(q.f, s); c.fillText(a, x, y);
  c.font = tplFont(q.f, s * (v ? q.cents : 1)); c.fillText(b, x + w1, v ? y - s * .716 * (1 - q.cents) : y);
  if (su && v && !/\bkg\b|\bun\b/.test(norm(p.nome))) { c.font = tplFont(q.f, s * .32); c.fillText(su, Math.min(x + w1 + w2 + s * .06, q.x + q.w), y); }
  c.restore();
}
function drawTplPage(c, page, items) {
  const bg = prodImg({ img: page.bg }); c.clearRect(0, 0, page.w, page.h); if (bg) c.drawImage(bg, 0, 0, page.w, page.h);
  for (const fn of [drawTplPhoto, drawTplText]) items.forEach(it => { if (page.cells[it.ci]) fn(c, page.cells[it.ci], it.p, it.same); }); // fotos embaixo, textos em cima
  c.save(); c.textBaseline = 'alphabetic';
  for (const t of page.texts) {
    const nt = tplDates(t.t); c.fillStyle = t.color; let L = t.t.split('\n'), s = t.s;
    if (nt) ({ L, s } = tplFit(c, nt, t.f, t.w, t.h, t.s, t.lh)); c.font = tplFont(t.f, s);
    const x = tplAlign(c, t.al, t.x, t.w); L.forEach((l, i) => c.fillText(l, x, t.y + t.s * .8 + i * s * t.lh));
  }
  c.restore();
}

// ---- modelo aberto: os produtos entram nos campos, na ordem da lista
function tplPaginate() {
  BAND = null; AUTO_DEST = new Set();
  const T = S.tpl.pages, pages = []; let i = 0;
  while (i < S.products.length || !pages.length) {
    const tp = pages.length % T.length, n = T[tp].cells.length;
    if (!n && !T.some(p => p.cells.length)) { const pg = S.products.slice(); pg.tp = tp; pages.push(pg); break; }
    const pg = S.products.slice(i, i + n); pg.tp = tp; pages.push(pg); i += n;
  }
  const cur = pages[clamp(S.page, 0, pages.length - 1)];
  return { pages, g: null, capInfo: { total: T[cur.tp].cells.length } };
}
function tplItems(items) {
  const page = S.tpl.pages[items.tp || 0], out = [];
  items.forEach((p, ci) => { const c = page.cells[ci]; if (c) out.push({ p, ci, ...c.box, same: !!p.box && p.box.pg === (items.tp || 0) && p.box.ci === ci && p.box.m === S.tpl.id }); });
  out.tp = items.tp || 0; return out;
}
const tplPage = () => S.tpl.pages[LAYOUT?.pages[S.page]?.tp || 0];
const tplProds = t => t.pages.flatMap((pg, i) => (pg.prods || []).map(p => ({ ...p, box: { ...p.box, pg: i, m: t.id } })));
// a lista é do usuário (não mexer) quando tem algo digitado por ele
const ownList = () => !S.demo && S.products.some(p => !p.box || p.box.por !== p.por || p.box.n !== p.nome + '|' + p.unid || p.box.k !== (p.img ? hashStr(p.img) : ''));
function useTplProducts(t) { closeProduct(); S.products = tplProds(t).map(p => ({ ...p, id: S.nextId++ })); S.demo = false; S.page = 0; }
function applyTpl(t) {
  showStart(false); S.branded = false; S.custom = true; S.bgSrc = null; S.bgLabel = t.nome; BG_IMG = SAMPLE_CACHE = MASK = pickMode = null;
  HIST.length = 0; S.zones = []; S.showMask = false; S.showZones = false; S.tpl = t; S.bgW = t.pages[0].w; S.bgH = t.pages[0].h; S.page = 0; TSEL = null;
}
async function openTpl(t) {
  await loadTplFonts(); const own = ownList(); applyTpl(t);
  const n = t.pages.reduce((a, p) => a + (p.prods || []).length, 0);
  if (!own && n) useTplProducts(t);
  render(); showPanel(own ? 'art' : 'offers');
  toast(own ? 'Modelo aberto com a sua lista de ofertas' : `Modelo aberto com ${n} produtos. Clique em um produto para editar.`);
}

// ---- "Meus modelos": guardados no navegador, no mesmo banco do projeto
const LIB = {
  list: [],
  async load() { try { this.list = (await dbDo('readonly', st => st.get('modelos'))) || []; } catch { this.list = []; } renderLib(); },
  get: id => dbDo('readonly', st => st.get('modelo:' + id)),
  async put(t) {
    const th = document.createElement('canvas'); th.width = 180; th.height = Math.round(180 * t.pages[0].h / t.pages[0].w);
    const full = document.createElement('canvas'), pg = t.pages[0]; full.width = pg.w; full.height = pg.h;
    const ps = (pg.prods || []).filter(p => p.img); await Promise.all([pg.bg, ...ps.map(p => p.img)].map(src => { prodImg({ img: src }); return IMG_CACHE.get(src).decode().catch(() => 0); }));
    drawTplPage(full.getContext('2d'), pg, (pg.prods || []).map((p, ci) => ({ p, ci, same: true }))); const x = th.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(full, 0, 0, th.width, th.height);
    const e = { id: t.id, nome: t.nome, pgs: t.pages.length, n: t.pages.reduce((a, p) => a + p.cells.length, 0), thumb: th.toDataURL('image/jpeg', .75) };
    await dbDo('readwrite', st => st.put(t, 'modelo:' + t.id));
    const k = this.list.findIndex(o => o.id === t.id); if (k >= 0) this.list[k] = e; else this.list.push(e);
    await dbDo('readwrite', st => st.put(this.list, 'modelos')); renderLib();
  },
  async del(id) { this.list = this.list.filter(o => o.id !== id); await dbDo('readwrite', st => { st.delete('modelo:' + id); return st.put(this.list, 'modelos'); }); renderLib(); },
};
function renderLib() {
  const h = LIB.list.map(m => `<div class="theme mod ${S.tpl && S.tpl.id === m.id ? 'on' : ''}" data-id="${esc(m.id)}"><div class="th" style="background-image:url('${m.thumb}')"></div><div class="grow"><b>${esc(m.nome)}</b><span>${m.pgs > 1 ? m.pgs + ' páginas · ' : ''}${m.n} campos</span></div><div class="mb">${S.tpl && S.tpl.id !== m.id ? '<button data-a="mais" title="Juntar como página do modelo aberto">+</button>' : ''}<button data-a="del" title="Apagar modelo">×</button></div></div>`).join('');
  for (const id of ['libBox', 'startLib']) { $(id).innerHTML = h; $(id + 'T').hidden = !LIB.list.length; }
}
for (const id of ['libBox', 'startLib']) $(id).onclick = async e => {
  const el = e.target.closest('.mod'); if (!el) return; const mid = el.dataset.id, a = e.target.dataset.a, m = LIB.list.find(o => o.id === mid);
  if (a === 'del') { if (confirm('Apagar o modelo "' + m.nome + '"?')) await LIB.del(mid); return; }
  const t = await LIB.get(mid); if (!t) return toast('Este modelo não está mais salvo neste navegador.');
  if (a === 'mais') return addTplPages(t.pages); openTpl(t);
};
async function addTplPages(pages) {
  const b = S.tpl.pages[0], own = ownList(); let n = 0;
  for (const p0 of pages) {
    if (Math.abs(p0.w / p0.h - b.w / b.h) > .02) { toast('Esta página tem outro formato e não pode ser juntada.'); continue; }
    const p = structuredClone(p0), k = b.w / p.w, up = o => { for (const q of ['x', 'y', 'w', 'h', 's']) if (typeof o[q] === 'number') o[q] *= k; };
    if (k !== 1) { p.w = b.w; p.h = b.h; p.cells.forEach(c => ['box', 'photo', 'name', 'price'].forEach(q => up(c[q]))); p.texts.forEach(up); }
    p.prods = (p.prods || []).map(q => ({ ...q, box: { ...q.box, ln: k !== 1 ? null : q.box.ln } })); S.tpl.pages.push(p); n++;
  }
  if (!n) return; if (!own) useTplProducts(S.tpl);
  await LIB.put(S.tpl); LAYOUT = paginate(); S.page = Math.min(S.tpl.pages.length, LAYOUT.pages.length) - 1; render(); toast(`Agora o modelo tem ${S.tpl.pages.length} páginas`);
}

// ---- importar .svg (um ou vários) ou .zip com SVGs
const isSvg = f => /\.(svg|zip)$/i.test(f.name) || f.type === 'image/svg+xml';
async function importSvgs(files, append) {
  const src = []; $('app').inert = true; const made = []; let plain = null, bad = 0;
  try {
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) { const z = await XL.unzip(await f.arrayBuffer(), n => /\.svg$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n)); for (const [n, d] of z) src.push([n.split('/').pop(), () => new TextDecoder().decode(d)]); }
      else src.push([f.name, () => f.text()]);
    }
    if (!src.length) return toast('Não achei nenhum SVG nesse arquivo.');
    const seen = new Set();
    for (let i = 0; i < src.length; i++) {
      toast(`Lendo ${src.length > 1 ? (i + 1) + ' de ' + src.length + ': ' : ''}${src[i][0]}…`); await new Promise(r => setTimeout(r, 30));
      try {
        const nome = src[i][0].replace(/\.svg$/i, ''), r = await SVGIMP.read(await src[i][1]());
        const key = r.bg + JSON.stringify(r.prods); if (seen.has(key)) continue; seen.add(key);
        if (r.art) { plain = plain || [r.art, nome]; continue; } delete r.art;
        const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nome, pages: [r] }; made.push(t);
        if (!append) await LIB.put(t);
      } catch (e) { console.warn(src[i][0], e); bad++; }
    }
  } catch (e) { console.warn(e); bad++; } finally { $('app').inert = false; }
  if (append && made.length) return addTplPages(made.flatMap(t => t.pages));
  if (made.length) { await openTpl(made[0]); if (made.length > 1 || bad) toast(`${made.length} modelos salvos em Meus modelos${bad ? ` · ${bad} arquivo(s) não abriram` : ''}`); return; }
  if (plain && !append) { await setBackground(plain[0], plain[1], true); return toast('Não achei preços nesse SVG. Usei como arte de fundo.'); }
  toast(bad ? 'Não consegui abrir esse SVG.' : 'Não achei preços nesse SVG para montar os campos.');
}
// entrada única para qualquer arte: SVG vira modelo, imagem vira fundo
async function openArt(files) {
  const sv = files.filter(isSvg); if (sv.length) return importSvgs(sv);
  const f = files.find(f => f.type.startsWith('image/')); if (f) return setBackground(await readFile(f), f.name.replace(/\.[^.]+$/, ''), true);
  toast('Escolha uma imagem, um SVG ou um ZIP com SVGs.');
}

// ---- editar campos na tela
let TSEL = null, tdrag = null, tplT = 0; // TSEL: {c: índice do campo, k: 'photo'|'name'|'price'|'all'} ou {t: índice do texto}
const tplRect = s => { const p = tplPage(); return !s ? null : s.t !== undefined ? p.texts[s.t] : p.cells[s.c] && (s.k === 'all' ? p.cells[s.c].box : p.cells[s.c][s.k]); };
function tplTouched() { clearTimeout(tplT); const t = S.tpl; tplT = setTimeout(() => LIB.put(t).catch(() => toast('Não consegui salvar o modelo no navegador.')), 900); }
const tplHist = () => { HIST.push(JSON.stringify({ tp: S.tpl.pages.indexOf(tplPage()), cells: tplPage().cells, texts: tplPage().texts })); if (HIST.length > 40) HIST.shift(); };
function tplUndo() { const o = JSON.parse(HIST.pop()); Object.assign(S.tpl.pages[o.tp], { cells: o.cells, texts: o.texts }); TSEL = null; tplTouched(); render(); }
function drawTplOverlay() {
  ov.className = S.showZones ? 'fields' : 'pickp'; if (!S.showZones) { ov.innerHTML = ''; return; }
  const p = tplPage(), k = VIEW_K, NM = { photo: 'FOTO', name: 'NOME', price: 'PREÇO' };
  const div = (r, cls, d, lab) => { const on = TSEL && JSON.stringify(TSEL) === JSON.stringify(d); return `<div class="fld ${cls} ${on ? 'on' : ''}" data-f='${JSON.stringify(d)}' style="left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px">${lab ? `<i>${lab}</i>` : ''}${on && d.k !== 'all' ? ['nw', 'ne', 'sw', 'se'].map(h => `<div class="h ${h}" data-h="${h}"></div>`).join('') : ''}</div>`; };
  ov.innerHTML = p.cells.map((c, i) => div(c.box, 'all', { c: i, k: 'all' }, i + 1) + ['photo', 'name', 'price'].map(q => div(c[q], q, { c: i, k: q }, NM[q])).join('')).join('') + p.texts.map((t, i) => div(t, 'text', { t: i }, 'TEXTO')).join('');
}
function tplDown(e) {
  const r = ov.getBoundingClientRect(), x = (e.clientX - r.left) / VIEW_K, y = (e.clientY - r.top) / VIEW_K;
  if (!S.showZones) { const it = tplItems(LAYOUT.pages[S.page]).find(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h); if (it) { showPanel('offers'); openProduct(it.p); e.preventDefault(); } return; }
  document.activeElement?.blur(); // senão o Delete e o Ctrl+Z ficam presos na caixinha do painel
  const el = e.target.closest('.fld'); if (!el) { TSEL = null; render(); return; }
  TSEL = JSON.parse(el.dataset.f); tplHist();
  const c = TSEL.c !== undefined && tplPage().cells[TSEL.c];
  tdrag = { h: e.target.dataset.h || 'move', x, y, moved: false, o: TSEL.k === 'all' ? ['box', 'photo', 'name', 'price'].map(q => [c[q], { ...c[q] }]) : [[tplRect(TSEL), { ...tplRect(TSEL) }]] };
  ov.setPointerCapture(e.pointerId); e.preventDefault(); render();
}
function tplMove(e) {
  if (!tdrag) return; const r = ov.getBoundingClientRect(), dx = (e.clientX - r.left) / VIEW_K - tdrag.x, dy = (e.clientY - r.top) / VIEW_K - tdrag.y;
  if (!tdrag.moved && Math.hypot(dx, dy) * VIEW_K < 3) return; tdrag.moved = true;
  for (const [o, z] of tdrag.o) {
    if (tdrag.h === 'move') { o.x = z.x + dx; o.y = z.y + dy; continue; }
    let x1 = z.x, y1 = z.y, x2 = z.x + z.w, y2 = z.y + z.h; const h = tdrag.h;
    if (h.includes('w')) x1 = Math.min(x1 + dx, x2 - 16); else x2 = Math.max(x2 + dx, x1 + 16);
    if (h.includes('n')) y1 = Math.min(y1 + dy, y2 - 10); else y2 = Math.max(y2 + dy, y1 + 10);
    Object.assign(o, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
  }
  scheduleRender();
}
function tplUp() { if (!tdrag) return; if (tdrag.moved) tplTouched(); else HIST.pop(); tdrag = null; }
function tplDelSel() {
  if (!TSEL) return; tplHist(); const p = tplPage();
  if (TSEL.t !== undefined) p.texts.splice(TSEL.t, 1); else p.cells.splice(TSEL.c, 1);
  TSEL = null; tplTouched(); render(); toast('Campo excluído. Ctrl+Z desfaz.');
}
function renderTplSide() {
  const on = !!S.tpl; $('tplTools').hidden = !on; $('laySec').hidden = on; renderLib(); if (!on) return;
  $('areaTools').hidden = true; const p = tplPage(), n = S.tpl.pages.length;
  $('tplInfo').innerHTML = `Modelo editável ✓<small>${n} página${n > 1 ? 's' : ''} · ${S.tpl.pages.reduce((a, q) => a + q.cells.length, 0)} campos de produto · os produtos entram na ordem da lista</small>`;
  if (document.activeElement !== $('tplName')) $('tplName').value = S.tpl.nome;
  $('tplEdit').checked = S.showZones; $('tplPgDel').hidden = n < 2; $('tplOrig').hidden = !S.tpl.pages.some(q => (q.prods || []).length);
  const s = S.showZones && TSEL && tplRect(TSEL), prop = s && TSEL.k !== 'photo' && TSEL.k !== 'all'; $('tplSel').hidden = !s; $('tplHint').hidden = !!s || !S.showZones; if (!s) return;
  $('tplSelT').textContent = TSEL.t !== undefined ? 'TEXTO DA ARTE' : { photo: 'FOTO', name: 'NOME', price: 'PREÇO', all: 'CAMPO INTEIRO' }[TSEL.k] + ' · CAMPO ' + (TSEL.c + 1);
  $('tplProps').hidden = !prop; $('tplBgRow').hidden = TSEL.k !== 'price'; $('tplText').hidden = TSEL.t === undefined; if (!prop) return;
  const px = TSEL.k === 'price' ? s.h * s.k : s.s; $('tplSize').value = px; $('oTplSize').textContent = Math.round(px); $('tplColor').value = s.color; $('tplBg').value = s.bg || '#ffffff'; $('tplBgOn').checked = !!s.bg;
  chips($('tplAl'), [['left', 'Esquerda'], ['center', 'Centro']], s.al, k => { tplHist(); s.al = k; tplTouched(); render(); });
  if (TSEL.t !== undefined && document.activeElement !== $('tplText')) $('tplText').value = s.t;
}
$('tplEdit').onchange = e => { S.showZones = e.target.checked; TSEL = null; render(); };
$('tplName').onchange = e => { S.tpl.nome = S.bgLabel = e.target.value.trim() || 'Modelo'; tplTouched(); render(); };
$('tplSize').oninput = e => { const s = tplRect(TSEL), v = +e.target.value; if (TSEL.k === 'price') s.k = v / s.h; else s.s = v; tplTouched(); scheduleRender(); };
$('tplColor').oninput = e => { tplRect(TSEL).color = e.target.value; tplTouched(); scheduleRender(); };
$('tplBg').oninput = e => { tplRect(TSEL).bg = e.target.value; tplTouched(); scheduleRender(); };
$('tplBgOn').onchange = e => { tplRect(TSEL).bg = e.target.checked ? $('tplBg').value : null; tplTouched(); render(); };
$('tplText').oninput = e => { tplRect(TSEL).t = e.target.value; tplTouched(); scheduleRender(); };
$('tplDel').onclick = tplDelSel;
$('tplOrig').onclick = async () => { if (ownList() && !confirm('Trocar a sua lista pelos produtos que vieram no arquivo?')) return; useTplProducts(S.tpl); render(); toast('Produtos do arquivo carregados'); };
$('tplAdd').onclick = () => {
  tplHist(); const p = tplPage(), l = p.cells[p.cells.length - 1], w = p.w * .3, h = p.h * .16, x = (p.w - w) / 2, y = (p.h - h) / 2, s = l ? l.name.s : p.w * .018;
  p.cells.push({ box: { x, y, w, h }, photo: { x: x + w * .5, y: y + h * .06, w: w * .46, h: h * .88 }, name: { ...(l ? l.name : { lh: 1.15, f: 0, color: '#1A1814' }), x: x + w * .04, y: y + h * .12, w: w * .44, h: h * .36, s, al: 'left', from: 'b' },
    price: { ...(l ? l.price : { bg: '#F8E400', rs: true, cents: 1, f: 0, color: '#000000' }), x: x + w * .04, y: y + h * .54, w: w * .44, h: h * .18, k: .72 } });
  S.showZones = true; TSEL = { c: p.cells.length - 1, k: 'all' }; tplTouched(); render(); toast('Arraste o campo pelo número para o lugar certo');
};
$('tplPgAdd').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importSvgs(f, true); };
$('tplPgDel').onclick = () => { const own = ownList(), tp = S.tpl.pages.indexOf(tplPage()); if (!confirm('Remover esta página do modelo?')) return; S.tpl.pages.splice(tp, 1); HIST.length = 0; TSEL = null; if (!own) useTplProducts(S.tpl); S.page = 0; tplTouched(); render(); };
document.addEventListener('keydown', e => { if (S.tpl && S.showZones && TSEL && (e.key === 'Delete' || e.key === 'Backspace') && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); tplDelSel(); } });
