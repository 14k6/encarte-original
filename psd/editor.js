// ==== PSD: abre o arquivo do Photoshop, você marca a área e os itens da lista entram nela ====
// O leitor (PhotoCraft compilado para WebAssembly) fica em assets/leitor-psd.js e só carrega quando um PSD é aberto.
let PSD = null; // arte aberta: {id, nome, info, k, W, H, pg, pages, src, zones, man}
let psdLoading, psdRun = 0;
const psdLeitor = () => psdLoading ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'assets/leitor-psd.js';
  s.onload = () => ok(window.LeitorPSD);
  s.onerror = () => { s.remove(); psdLoading = null; no(Error('O leitor de PSD ainda não está ligado. Encerre o servidor do Encarte e dê dois cliques em ATUALIZAR-PROGRAMA.bat.')); };
  document.head.appendChild(s);
});
const isPsd = f => /\.(psd|psb)$/i.test(f.name);
const psdAtivo = () => !!PSD && !S.tpl && !S.branded && S.bgSrc === PSD.src;

// ---- leitura das camadas: o que é preço, nome, foto e enfeite de cada produto
const PSDIMP = (() => {
  const R = (x0, y0, x1, y1) => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  const uni = bs => R(Math.min(...bs.map(b => b.x)), Math.min(...bs.map(b => b.y)), Math.max(...bs.map(b => b.x + b.w)), Math.max(...bs.map(b => b.y + b.h)));
  const cut = (a, b) => { const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h); return R(x0, y0, Math.max(x0, x1), Math.max(y0, y1)); };
  const area = b => b.w * b.h, inside = (b, o) => area(b) ? area(cut(b, o)) / area(b) : 0;
  const cx = b => b.x + b.w / 2, cy = b => b.y + b.h / 2;
  const grow = (b, m) => R(b.x - m, b.y - m, b.x + b.w + m, b.y + b.h + m);
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const FOTO = /\b(fotos?|imagem|imagens|image|photo|picture|produtos?|packshots?)\b/i;
  const UN = /^(kg|un|und|unid|unidade|cada|lt|l|g|pct|cx|bdj|dz|peca|100g)\.?$/i;
  const clean = t => String(t || '').replace(/[\r\n\u0003\u2028]+/g, ' ').replace(/\s+/g, ' ').trim();

  // um texto pode ser o preço inteiro ou um pedaço dele ("R$", "12", ",99", "kg")
  function part(t) {
    const s = clean(t).toLowerCase().replace(/\s/g, ''); if (!s) return null;
    let m;
    if (/^(por:?)?r\$:?$/.test(s)) return { k: 'rs' };
    if ((m = /^(de|por)?:?(r\$)?(\d{1,3}(?:\.\d{3})+|\d{1,4})[.,](\d{2})(kg|un|und|cada|lt|pct)?\.?$/.exec(s))) return { k: 'full', de: m[1] === 'de', rs: !!m[2], i: m[3].replace(/\./g, ''), c: m[4], un: m[5] };
    if ((m = /^(r\$)?(\d{1,4}),?$/.exec(s))) return { k: 'int', rs: !!m[1], i: m[2], comma: s.endsWith(',') };
    if ((m = /^[,.](\d{2})(kg|un|und|cada)?$/.exec(s))) return { k: 'cent', c: m[1], un: m[2] };
    if (UN.test(s)) return { k: 'un', un: clean(t) };
    return null;
  }
  // tamanho da letra que aparece de verdade: alguns arquivos guardam no texto uma medida que não bate com o desenho
  const fix = (s, h, f) => { const e = h / f; return Math.abs(Math.log(e / s)) > .16 ? e : s; };
  const nlin = t => t.t.trim().split(/[\r\n\u0003]+/).length;
  const tsize = t => t.text.by == null || t.text.runs.length > 8 ? t.text.size : fix(t.text.size, t.h, .76 + (nlin(t.text) - 1) * 1.15);
  // junta os pedaços de preço
  function prices(texts) {
    const ps = texts.map(l => ({ l, p: part(l.text.t) })).filter(o => o.p), used = new Set(), out = [];
    const take = (a, ok) => { const c = ps.filter(o => !used.has(o) && ok(o)).sort((u, v) => Math.hypot(cx(u.l) - cx(a), cy(u.l) - cy(a)) - Math.hypot(cx(v.l) - cx(a), cy(v.l) - cy(a)))[0]; if (c) used.add(c); return c; };
    const add = (o, more, v) => out.push({ ls: [o.l, ...more.map(q => q.l)], b: uni([o.l, ...more.map(q => q.l)]), main: o.l, ...v });
    for (const o of ps.filter(o => o.p.k === 'full')) {
      used.add(o); const near = grow(o.l, o.l.h * .8);
      const s0 = o.l.h, rs = o.p.rs ? null : take(o.l, q => q.p.k === 'rs' && (inside(q.l, near) > .5 || cx(q.l) < cx(o.l) && o.l.x - q.l.x - q.l.w < s0 * 2 && Math.abs(cy(q.l) - cy(o.l)) < s0 * .8)), un = o.p.un ? null : take(o.l, q => q.p.k === 'un' && inside(q.l, near) > .5);
      // centavos menores dentro do mesmo texto
      const runs = o.l.text.runs, big = Math.max(...runs.map(r => /\d/.test(r.t) ? r.size : 0)) || o.l.text.size, sm = runs.filter(r => /\d\s*$/.test(r.t)).pop();
      const rr = runs.find(r => /r\$/i.test(r.t));
      const cents = sm ? Math.min(1, sm.size / big) : 1, s = o.p.de || o.l.text.by == null ? big : fix(big, o.l.h, cents < .95 ? .735 : .85);
      add(o, [rs, un].filter(Boolean), { v: o.p.i + ',' + o.p.c, de: o.p.de, rs: o.p.rs || !!rs, s, cents, rsk: rs ? Math.min(1, tsize(rs.l) / s) : rr ? Math.min(1, rr.size / big) : 1, rsl: rs?.l, unl: un?.l, un: o.p.un || un?.p.un || '' });
    }
    for (const o of ps.filter(o => o.p.k === 'int').sort((a, b) => b.l.text.size - a.l.text.size)) {
      if (used.has(o)) continue; const near = grow(o.l, o.l.h * .7);
      const c = take(o.l, q => (q.p.k === 'cent' || q.p.k === 'int' && q.p.i.length === 2 && q.l.text.size < o.l.text.size * .85) && cx(q.l) > cx(o.l) && inside(q.l, near) > .4);
      if (!c) continue; used.add(o); const s0 = o.l.text.size;
      const rs = o.p.rs ? null : take(o.l, q => q.p.k === 'rs' && (inside(q.l, near) > .4 || cx(q.l) < cx(o.l) && o.l.x - q.l.x - q.l.w < s0 * 3 && Math.abs(cy(q.l) - cy(o.l)) < s0 * .8)), un = take(o.l, q => q.p.k === 'un' && inside(q.l, grow(uni([o.l, c.l]), o.l.h * .6)) > .5);
      const s = o.l.text.size; add(o, [c, rs, un].filter(Boolean), { rsl: rs?.l, unl: un?.l, v: o.p.i + ',' + (c.p.c || c.p.i), de: false, rs: o.p.rs || !!rs, s, cents: Math.min(1, c.l.text.size / s), rsk: rs ? Math.min(1, rs.l.text.size / s) : 1, un: un?.p.un || '' });
    }
    return out;
  }

  // liga camadas soltas (fotos, nomes) ao preço: descobre a posição que se repete em todos os produtos
  function link(ls, ps, all) {
    const got = new Map(); if (!ls.length || !ps.length) return got;
    const near = (k, o, sz) => { const d = []; for (const a of all) for (const b of all) if (Math.abs(a.b[o] + a.b[o === 'x' ? 'w' : 'h'] / 2 - b.b[o] - b.b[o === 'x' ? 'w' : 'h'] / 2) < sz) { const v = k(b.b) - k(a.b); if (v > sz * .8) d.push(v); } return d.length ? Math.min(...d) : 0; };
    const H = med(ps.map(p => p.b.h)), big = ls.map(l => l.w).sort((a, b) => a - b)[ls.length >> 1], px = near(cx, 'y', H * 1.2) || Math.max(big * 1.6, H * 6), py = near(cy, 'x', H * 3) || px;
    const D = (l, p, v) => Math.hypot((cx(l) - cx(p.b) - v[0]) / px, (cy(l) - cy(p.b) - v[1]) / py); let best = null, bs = -1e9;
    for (const l0 of ls) for (const p0 of ps) {
      const v = [cx(l0) - cx(p0.b), cy(l0) - cy(p0.b)]; if (Math.abs(v[0]) > px * .7 || Math.abs(v[1]) > py * .98) continue;
      const sc = ps.reduce((t, p) => t + Math.max(0, .35 - Math.min(...ls.map(l => D(l, p, v)))) / .35, 0) - .1 * ps.length * (Math.abs(v[0]) / px + Math.abs(v[1]) / py);
      if (sc > bs) { bs = sc; best = v; }
    }
    if (!best) return got;
    const pairs = ls.flatMap(l => ps.map(p => ({ l, p, d: D(l, p, best) }))).filter(o => o.d < .4).sort((a, b) => a.d - b.d), has = new Set();
    for (const o of pairs) if (!got.has(o.l) && !has.has(o.p)) { got.set(o.l, o.p); has.add(o.p); }
    return got;
  }

  // o que existe dentro da área marcada
  function scan(layers, zones, man = {}) {
    // área marcada um pouco curta: vai até o fim dos quadros que já estão quase todos dentro
    zones = zones.map(z => { const lim = grow(z, Math.min(z.w, z.h) * .12), ls = layers.filter(l => l.kind !== 'Group' && l.visible && l.w > 1 && l.h > 1 && area(l) < area(z) * .3 && inside(l, z) > .6); return ls.length ? cut(uni([z, ...ls]), lim) : z; });
    const Z = uni(zones), inZ = l => zones.some(z => inside(l, z) > .6);
    const leaves = layers.filter(l => l.kind !== 'Group' && l.visible && l.w > 1 && l.h > 1);
    const dyn = leaves.filter(l => l.kind !== 'Adjustment' && l.kind !== 'Filter' && inZ(l) && area(l) < area(Z) * .7 && man[l.id] !== 'fica');
    const main = prices(dyn.filter(l => l.text)).filter(p => !p.de);
    // preço antigo ("de") perto do preço de verdade não conta como outro produto
    const real = main.filter(p => !main.some(q => q !== p && q.s > p.s * 1.3 && Math.abs(cx(p.b) - cx(q.b)) < q.b.w && Math.abs(cy(p.b) - cy(q.b)) < q.b.h * 1.8));
    const own = new Map(), give = (l, p) => { if (!own.has(l)) own.set(l, p); }, left = f => dyn.filter(l => !own.has(l) && f(l)), of = p => dyn.filter(l => own.get(l) === p);
    if (real.length) {
      real.forEach(p => p.ls.forEach(l => give(l, p)));
      // 1. pasta que só tem este produto
      for (const p of real) for (const g of p.main.path) {
        const ls = leaves.filter(l => l.path.includes(g)); if (real.some(q => q !== p && ls.includes(q.main)) || !ls.every(l => dyn.includes(l))) continue;
        if (real.length > 1 || area(uni(ls)) < area(Z) * .5) { ls.forEach(l => give(l, p)); break; }
      }
      const word = l => l.text && /[a-zà-ú]{3}/i.test(l.text.t) && !part(l.text.t), pic = l => !l.text && !many.has(l) && (l.kind === 'Pixel' || l.kind === 'Smart Object' || FOTO.test(l.name));
      // 2. quadro ou etiqueta em volta de um preço só, e o que estiver dentro do quadro
      const cnt = l => real.filter(p => inside(p.b, l) > .8).length;
      left(l => !l.text && cnt(l) === 1).forEach(l => give(l, real.find(p => inside(p.b, l) > .8)));
      const many = new Set(left(l => !l.text && cnt(l) > 1)); // painel de vários produtos fica na arte
      for (const p of real) { const card = of(p).filter(l => !l.text && inside(p.b, l) > .8 && l.h > p.b.h * 2.2 && (l.kind === 'Shape' || l.kind === 'Fill' || dyn.some(t => word(t) && inside(t, l) > .8) && (/fundo|card|quadro|box|\bbg\b|ret[aâ]ng|caixa|base/i.test(l.name) || dyn.some(t => t !== l && pic(t) && inside(t, l) > .8 && area(t) > area(p.b))))).sort((a, b) => area(b) - area(a))[0]; if (card) { p.card = card; left(l => !many.has(l) && inside(l, card) > .7).forEach(l => give(l, p)); } }
      // 3. nomes e fotos soltos
      const M = med(real.map(p => p.s));
      link(left(l => word(l) && tsize(l) < M * 1.5), real.filter(p => !of(p).some(word)), real).forEach((p, l) => give(l, p));
      const noPic = real.filter(p => !of(p).some(l => pic(l) && l !== p.card && inside(p.b, l) < .7 && area(l) > area(p.b)));
      link(left(l => pic(l) && area(l) > area(real[0].b) * .8 && area(l) < area(Z) / Math.max(1.6, real.length * .4)), noPic, real).forEach((p, l) => give(l, p));
      // 4. sobras encostadas no produto (selo, "de", outra linha do nome)
      for (const p of real) { const u = uni(of(p)); left(l => !many.has(l) && area(l) < area(u) * .5 && inside(l, u) > .75).forEach(l => give(l, p)); }
    }
    const cells = real.map(p => ({ p, ls: of(p) })).filter(c => c.p.ls.every(l => own.get(l) === c.p));
    for (const c of cells) { // até onde o produto pode crescer sem encostar no vizinho
      const u = c.u = uni(c.ls), e = c.p.card ? 0 : u.w * .25; let x0 = Math.max(Z.x, u.x - e), x1 = Math.min(Z.x + Z.w, u.x + u.w + e);
      for (const d of cells) if (d !== c) { const v = d.u || uni(d.ls); if (Math.min(u.y + u.h, v.y + v.h) - Math.max(u.y, v.y) < Math.min(u.h, v.h) * .3) continue; if (cx(v) > cx(u)) x1 = Math.min(x1, Math.max(u.x + u.w * .8, (u.x + u.w + v.x) / 2)); else x0 = Math.max(x0, Math.min(u.x + u.w * .2, (v.x + v.w + u.x) / 2)); }
      c.reg = R(Math.min(x0, u.x), u.y, Math.max(x1, u.x + u.w), u.y + u.h);
    }
    const out = new Set(cells.length ? cells.flatMap(c => c.ls.map(l => l.id)) : dyn.map(l => l.id));
    for (const l of leaves) if (man[l.id] === 'sai') out.add(l.id);
    // recorte preso a uma camada que sai também sai
    for (const l of leaves) if (l.clipped && out.has(l.base) && man[l.id] !== 'fica') out.add(l.id);
    return { Z, zones, dyn, out, cells };
  }

  const face = (t, f) => { const r = t.runs.find(r => /\S/.test(r.t)) || {}; const fam = (r.font || t.font || '').replace(/["\\;{}]/g, ''); const n = r.ps || '', w = /black|ultra|heavy|900/i.test(n) ? 900 : /extra-?bold|800/i.test(n) ? 800 : /semi|demi|600/i.test(n) ? 600 : /bold|700/i.test(n) ? 700 : 0; return fam ? { fam, ps: r.ps || null, w: Math.max(w, clamp(+r.weight || 400, 100, 900)), i: !!r.italic } : f; };
  function build(c, W, H) { // campos de um produto
    const { p } = c, rest = c.ls.filter(l => !p.ls.includes(l)), page = R(0, 0, W, H), all = cut(c.reg, page);
    const texts = rest.filter(l => l.text && /[a-zà-ú]{2}/i.test(l.text.t) && !/^\s*(de|por|r\$|oferta|promo\S*|apenas|s[oó]|leve|pague)\W*$/i.test(l.text.t) && !(/^\s*de\b/i.test(l.text.t) && /\d[.,]\d{2}/.test(l.text.t)));
    const score = l => Math.min(40, clean(l.text.t).length) * Math.sqrt(tsize(l)); texts.sort((a, b) => score(b) - score(a));
    const nm = texts[0] || null, same = nm ? texts.filter(l => l === nm || Math.abs(l.text.size - nm.text.size) < nm.text.size * .35 && Math.abs(cx(l) - cx(nm)) < Math.max(l.w, nm.w) * .6 && Math.min(Math.abs(l.y - nm.y - nm.h), Math.abs(nm.y - l.y - l.h)) < nm.text.size * 1.5).sort((a, b) => a.y - b.y) : [];
    const unit = texts.find(l => !same.includes(l) && clean(l.text.t).length < 16);
    const pics = rest.filter(l => !l.text && (l.kind === 'Pixel' || l.kind === 'Smart Object' || FOTO.test(l.name)) && !(l.w > all.w * .9 && l.h > all.h * .85 && inside(p.b, l) > .98 && !FOTO.test(l.name)) && !(inside(p.b, l) > .7 && !FOTO.test(l.name) && (l.h < p.b.h * 2.6 || l === p.card)));
    const named = pics.filter(l => FOTO.test(l.name) || l.path.some(g => FOTO.test(l.names?.[g] || ''))), pool = named.length ? named : pics.filter(l => area(l) > area(all) * .04);
    const main = pool.sort((a, b) => area(b) - area(a))[0], ph = main ? pool.filter(l => l === main || inside(l, grow(main, main.w * .15)) > .5) : [];
    const isPh = new Set(ph.map(l => l.id)), decor = rest.filter(l => !l.text && !isPh.has(l.id) && !isPh.has(l.base));
    const tag = decor.filter(l => inside(p.b, l) > .85 && l.h < p.b.h * 3 && l.w < Math.max(p.b.w * 3, p.s * 6)).sort((a, b) => area(a) - area(b))[0];
    const tb = tag ? cut(tag, page) : p.b, pf = p.main.text, T = same.length ? uni([p.b, ...same]) : { ...tb };
    let photo;
    if (ph.length) photo = cut(uni(ph), page);
    else { // sem foto no arquivo: a maior sobra do quadro
      const m = Math.min(all.w, all.h) * .04, r = all.x + all.w, bt = all.y + all.h, U = uni([T, tb]);
      photo = [R(U.x + U.w + m, all.y + m, r - m, bt - m), R(all.x + m, all.y + m, U.x - m, bt - m), R(all.x + m, U.y + U.h + m, r - m, bt - m), R(all.x + m, all.y + m, r - m, U.y - m), ...(same.length ? [R(all.x + m, Math.max(...same.map(l => l.y + l.h)) + m, r - m, tb.y - m)] : [])].filter(b => b.w > 8 && b.h > 8).sort((a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h))[0] || { ...all };
    }
    const box = cut(uni([all, photo]), page);
    const s = nm ? tsize(nm) : p.s * .4, al = nm ? nm.text.align : 'center', nb = same.length ? uni(same) : R(all.x, tb.y - s * 2.6, all.x + all.w, tb.y - s * .3), below = cy(nb) > cy(tb);
    // o nome pode crescer até a borda do quadro ou até a foto que estiver ao lado
    const side = photo.y < nb.y + nb.h && photo.y + photo.h > nb.y, mg = box.w * .03; let x0 = box.x + mg, x1 = box.x + box.w - mg;
    if (side && cx(photo) > cx(nb)) x1 = Math.max(nb.x + nb.w, Math.min(x1, photo.x)); if (side && cx(photo) < cx(nb)) x0 = Math.min(nb.x, Math.max(x0, photo.x + photo.w));
    if (tb.y < nb.y + nb.h - s * .3 && tb.y + tb.h > nb.y + s * .3) { if (tb.x > cx(nb)) x1 = Math.max(nb.x + nb.w, Math.min(x1, tb.x - s * .3)); else x0 = Math.min(nb.x, Math.max(x0, tb.x + tb.w + s * .3)); } // preço ao lado do nome
    if (al === 'left') x0 = nb.x; else if (al === 'right') x1 = nb.x + nb.w; else { const h = Math.max(nb.w / 2, Math.min(cx(nb) - x0, x1 - cx(nb))); x0 = cx(nb) - h; x1 = cx(nb) + h; }
    let top = false, y0 = nb.y - s * .1, y1 = nb.y + nb.h + s * .2; const need = s * 1.15 * (x1 - x0 < s * 9 ? 4 : 2.1);
    if (y1 - y0 < need) { // uma linha só: abre espaço para duas quando houver sobra
      const up = [box.y, ...[tb, photo].filter(b => b.y + b.h <= nb.y + s * .5).map(b => b.y + b.h)], dn = [box.y + box.h, ...[tb, photo].filter(b => b.y >= nb.y + nb.h - s * .5).map(b => b.y)];
      const ab = !below && Math.max(...up) > nb.y - s && cy(photo) > cy(nb); // nome no topo: cresce para baixo, tomando um pouco da foto
      if (ab) { y1 = Math.max(y1, Math.min(y0 + need, photo.y + photo.h * .1, tb.y - s * .2)); top = true; }
      else if (below) y1 = Math.max(y1, Math.min(y0 + need, Math.min(...dn))); else y0 = Math.min(y0, Math.max(y1 - need, Math.max(...up)));
    }
    let pw = tag ? grow(tb, -Math.min(tb.w, tb.h) * .04) : p.b; const pal = tag || pf.align === 'center' ? 'center' : pf.align === 'right' ? 'right' : 'left';
    if (!tag) { const a = all.x, z = all.x + all.w; if (pal === 'left') pw = R(p.b.x, p.b.y, Math.max(p.b.x + p.b.w, z), p.b.y + p.b.h); else if (pal === 'right') pw = R(Math.min(a, p.b.x), p.b.y, p.b.x + p.b.w, p.b.y + p.b.h); else { const h = Math.max(p.b.w / 2, Math.min(cx(p.b) - a, z - cx(p.b))); pw = R(cx(p.b) - h, p.b.y, cx(p.b) + h, p.b.y + p.b.h); } }
    const name = { ...cut(R(x0, y0, x1, y1), page), s, lh: 1.12, al, f: nm ? face(nm.text, 0) : 0, color: nm ? (nm.text.runs[0]?.color || nm.text.color) : '#1a1814', from: below || top ? 't' : 'b' };
    const price = { ...cut(pw, page), bg: null, al: pal, rs: p.rs, rsk: p.rsk, cents: p.cents, f: face(pf, 0), color: pf.runs.find(r => /\d/.test(r.t))?.color || pf.color };
    price.k = p.s / price.h;
    // "R$" e unidade no lugar, no tamanho e na cor que têm na arte
    const m = p.main, mb = m.y + m.h, col = l => l.text.runs.find(r => /\S/.test(r.t))?.color || l.text.color;
    if (p.rsl) { price.rsc = col(p.rsl); price.rsy = clamp((p.rsl.y + p.rsl.h * .93 - mb) / p.s, -.72, .1); }
    if (p.unl) price.un = { k: clamp(tsize(p.unl) / p.s, .06, .6), color: col(p.unl), under: cy(p.unl) > cy(m) && cx(p.unl) < m.x + m.w && p.unl.x > m.x + m.w * .2, y: clamp((p.unl.y + p.unl.h - mb) / p.s, -.6, .6) };
    if (price.un?.under) price.un.y = Math.max(price.un.y, -.716 * (1 - p.cents) + price.un.k * .74 + .02);
    if (!tag) price.by = (mb - price.y) / price.h;
    const por = parsePrice(p.v)?.label || '', t0 = clean(same.map(l => l.text.t).join(' ')), pn = clean(main?.name || ''), nome = (!t0 || /descri[cç]|nome d[oe]|seu produto|lorem/i.test(t0)) && /[a-zà-ú]{4}/i.test(pn) && !/^(foto|imagem|camada|layer|image|smart|shape)/i.test(pn) ? pn : t0; // texto de exemplo: vale o nome da camada da foto
    return { cell: { box, photo, name, price }, decor, ph, nome, unid: clean([unit?.text.t, p.un].filter(Boolean).join(' ')), por };
  }

  // completa a área com o mesmo padrão, nas posições que o arquivo não tinha
  function fill(cells, zones) {
    const base = cells.slice(), out = cells.slice(), W = med(base.map(c => c.box.w)), H = med(base.map(c => c.box.h));
    for (const z of zones) {
      const own = base.filter(c => inside(c.box, z) > .5); if (!own.length) continue;
      const step = (ax, wd, size, min) => { const v = [...new Set(own.map(c => Math.round(c.box[ax] + c.box[wd] / 2)))].sort((a, b) => a - b), d = v.slice(1).map((q, i) => q - v[i]).filter(q => q > size * .6); return d.length ? Math.min(...d) : size + min; };
      const g = Math.min(W, H) * .06, px = Math.max(step('x', 'w', W, g), W * .98), py = Math.max(step('y', 'h', H, g), H * .98);
      const o = own[0], ox = o.box.x + o.box.w / 2, oy = o.box.y + o.box.h / 2, tol = Math.min(W, H) * .04;
      const range = (c, p, half, a, b) => { const v = []; for (let i = -60; i <= 60; i++) { const q = c + i * p; if (q - half >= a - tol && q + half <= b + tol) v.push(q); } return v; };
      const xs = range(ox, px, W / 2, z.x, z.x + z.w), ys = range(oy, py, H / 2, z.y, z.y + z.h), dx = own.length === 1 ? z.x + z.w / 2 - (xs[0] + xs[xs.length - 1]) / 2 : 0, dy = own.length === 1 && ys.length ? Math.max(0, z.y - (ys[0] - H / 2)) : 0;
      if (!xs.length || !ys.length) continue;
      const mv = (c, x, y) => { const n = structuredClone(c), ex = x - (c.box.x + c.box.w / 2), ey = y - (c.box.y + c.box.h / 2); for (const k of ['box', 'photo', 'name', 'price', 'art']) if (n[k]) { n[k].x += ex; n[k].y += ey; } n.extra = true; return n; };
      if (own.length === 1 && Math.abs(dx) > 1 && xs.length > 1) { const m = mv(o, ox + dx, oy + dy); delete m.extra; m.moved = true; out[out.indexOf(o)] = m; }
      for (const y of ys) for (const x of xs) { const n = mv(o, x + (own.length === 1 && xs.length > 1 ? dx : 0), y + (own.length === 1 && xs.length > 1 ? dy : 0)); if (!out.some(c => inside(n.box, c.box) > .08 || inside(c.box, n.box) > .08)) out.push(n); }
    }
    // ordem de leitura
    const rows = []; for (const c of out.sort((a, b) => a.box.y + a.box.h / 2 - b.box.y - b.box.h / 2)) { const r = rows[rows.length - 1]; if (r && Math.abs(cy(c.box) - cy(r[0].box)) < H * .5) r.push(c); else rows.push([c]); }
    return rows.flatMap(r => r.sort((a, b) => a.box.x - b.box.x));
  }
  // acha sozinho a parte da arte onde estão os produtos com preço
  function find(layers, W, H) {
    const all = scan(layers, [R(0, 0, W, H)]).cells.filter(c => !/^\s*\d{1,2}[.,]\d{2}[.,]\d{2,4}/.test(c.p.main.text.t)); if (!all.length) return null;
    const m = med(all.map(c => c.p.s)), ok = all.filter(c => c.p.s > m * .4 && c.p.s < m * 2.6 && c.ls.length > c.p.ls.length); if (!ok.length) return null;
    return cut(uni(ok.map(c => c.u)), R(0, 0, W, H));
  }
  return { scan, build, fill, cut, uni, grow, clean, face, inside, tsize, find };
})();

// ---- abrir
async function importPsd(files) {
  const run = ++psdRun; $('app').inert = true;
  try {
    let nome, buf; const f = files[0];
    if (isPsd(f)) { nome = f.name; toast(`Abrindo ${f.name}…`); buf = await f.arrayBuffer(); }
    else { const z = await XL.unzip(await f.arrayBuffer(), n => /\.(psd|psb)$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n)), e = [...z][0]; if (!e) return false; nome = e[0].split('/').pop(); toast(`Abrindo ${nome}…`); buf = e[1].slice().buffer; }
    nome = nome.replace(/\.(psd|psb)$/i, '');
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const ok = await psdOpen(buf, { id, nome, run }), q = PSD;
    if (ok && buf.byteLength < 6e8) dbDo('readwrite', st => st.put(new Blob([buf]), 'psd:' + id)).then(() => { if (PSD?.id === id) PSD.saved = true; }).catch(e => console.warn('PSD não guardado', e));
    if (ok && PSD === q) await psdAuto();
    if (files.length > 1) toast('Abri o primeiro PSD. Abra os outros um de cada vez para marcar a área de cada um.');
  } catch (e) { console.warn(e); toast(psdErro(e)); } finally { $('app').inert = false; }
  return true;
}
const psdErro = e => { const m = String(e?.message || e); return /leitor de PSD/.test(m) ? m : /memory|limit|budget|alloc|unreachable/i.test(m) ? 'Este PSD é grande demais para abrir aqui. Salve uma cópia menor no Photoshop e tente de novo.' : 'Não consegui abrir este PSD. Salve uma cópia no Photoshop e tente de novo.'; };
async function psdOpen(buf, o) {
  await loadTplFonts(); const L = await psdLeitor(), info = await L.abrir(buf.slice(0));
  if (o.run !== undefined && o.run !== psdRun) return false;
  const names = {}; info.layers.forEach(l => { names[l.id] = l.name; });
  let base = {}; for (const l of info.layers) { const k = l.path.join('/'); if (l.clipped) l.base = base[k]; else base[k] = l.id; l.names = names; }
  const boards = info.layers.filter(l => l.artboard && l.visible && l.w > 40 && l.h > 40);
  const pages = boards.length ? boards.map(b => ({ id: b.id, nome: b.name, x: b.x, y: b.y, w: b.w, h: b.h })) : [{ nome: o.nome, x: 0, y: 0, w: info.w, h: info.h }];
  PSD = { ...o, info, pages, pg: Math.min(o.pg || 0, pages.length - 1), zones: o.zones || [], man: o.man || {}, src: null };
  await psdShow(); return true;
}
// mostra a arte inteira, do jeito que está no arquivo, esperando a marcação
async function psdShow() {
  const q = PSD, P = q.pages[q.pg], k = q.k = Math.min(1, 5000 / Math.max(P.w, P.h)); q.W = Math.round(P.w * k); q.H = Math.round(P.h * k);
  q.layers = q.info.layers.filter(l => !P.id || l.path.includes(P.id)).map(l => { const t = l.text; return { ...l, x: (l.x - P.x) * k, y: (l.y - P.y) * k, w: l.w * k, h: l.h * k, text: t && { ...t, size: t.size * q.info.dpi / 72 * k, runs: t.runs.map(r => ({ ...r, size: r.size * q.info.dpi / 72 * k })) } }; });
  if (q.semTela) return;
  const src = await psdDraw([], false, { x: 0, y: 0, w: q.W, h: q.H }, 'image/webp', .95);
  if (PSD !== q) return; q.src = src; await setBackground(src, q.nome, true);
  if (PSD !== q || S.bgSrc !== src) return;
  S.zones = structuredClone(q.zones); S.detInfo = 'manual'; S.showZones = true; pickMode = null; MASK = null; render(); showPanel('art');
  toast('Arraste sobre a arte para marcar a área onde os itens entram');
}
async function psdDraw(ids, only, r, type = 'image/webp', q = .92) {
  const P = PSD.pages[PSD.pg], k = PSD.k, L = await psdLeitor(), x = Math.floor(r.x / k), y = Math.floor(r.y / k);
  const blob = await L.desenhar({ ids, only, r: [x + P.x, y + P.y, Math.max(1, Math.ceil(r.w / k - 1e-6)), Math.max(1, Math.ceil(r.h / k - 1e-6))], w: Math.max(1, Math.round(r.w)), h: Math.max(1, Math.round(r.h)), type, q });
  return readFile(blob);
}

// se o arquivo já traz produtos com preço, monta tudo sem precisar marcar; marcar continua valendo para corrigir
async function psdAuto() {
  const z = PSDIMP.find(PSD.layers, PSD.W, PSD.H); if (!z) return false;
  PSD.zones = [z]; await psdMark(); return !!S.tpl;
}
// texto do arquivo desenhado pelo programa (validade e os que você trocar)
function psdTexto(l, page, novo) {
  const t = l.text, b = PSDIMP.cut(l, page), f = PSDIMP.face(t, 0), g = document.createElement('canvas').getContext('2d'); let s = PSDIMP.tsize(l); g.font = tplFont(f, s);
  const L = (novo ?? t.t).trim().split(/[\r\n\u0003]+/).flatMap(q => t.by == null ? wrap(g, q.trim(), b.w * 1.02) : [q]);
  s *= Math.min(1, b.w * 1.04 / Math.max(1, ...L.map(q => g.measureText(q).width))); // letra parecida mais larga não passa da largura da arte
  return { x: b.x, y: b.y - s * .08, w: Math.min(b.w * 1.04, page.w - b.x), h: b.h + s * .3, s, lh: L.length > 1 ? clamp((b.h - s * .75) / (L.length - 1) / s, .95, 1.8) : 1.2, al: t.align, f, color: t.runs[0]?.color || t.color, t: L.join('\n'), lid: l.id };
}
const psdTextos = () => PSD?.sc ? PSD.layers.filter(l => l.text && l.visible && l.w > 1 && l.h > 1 && l.w > l.h * .8 && !PSD.sc.out.has(l.id) && /[\p{L}\d]/u.test(l.text.t)) : [];
// troca um texto da arte (endereço, telefone, título); vazio tira o texto
async function psdTrocaTexto(id, v) {
  const t = S.tpl, q = PSD, l = q?.layers.find(o => o.id === id); if (!l || t?.psd?.id !== q.id) return; $('app').inert = true;
  try {
    const page = { x: 0, y: 0, w: q.W, h: q.H }, pg = t.pages[0], out = new Set(t.psd.out || []), txt = { ...t.psd.txt, [id]: v }, igual = PSDIMP.clean(v) === PSDIMP.clean(l.text.t) && !q.val.has(id);
    if (igual) { delete txt[id]; out.delete(id); } else out.add(id);
    const bg = await psdDraw([...out], false, page, 'image/webp', .95); if (S.tpl !== t || PSD !== q) return;
    const texts = pg.texts.filter(x => x.lid !== id); if (!igual && v.trim()) texts.push(psdTexto(l, page, v));
    pg.texts = texts; pg.bg = bg; t.psd = { ...t.psd, out: [...out], txt }; HIST.length = 0; TSEL = null; prodImg({ img: bg }); await IMG_CACHE.get(bg)?.decode?.().catch(() => 0);
    await LIB.put(t).catch(e => console.warn(e)); render();
  } catch (e) { console.warn(e); toast(psdErro(e)); } finally { $('app').inert = false; }
}
// modelo guardado: abre de novo o arquivo original para mexer nos textos
async function psdLer() {
  const ref = S.tpl?.psd; if (!ref || PSD?.id === ref.id && PSD.sc) return; $('app').inert = true;
  try {
    const b = await dbDo('readonly', st => st.get('psd:' + ref.id)); if (!b) return toast('O PSD original não está mais guardado neste navegador. Abra o arquivo de novo.');
    toast('Lendo os textos do PSD…'); await psdOpen(await b.arrayBuffer(), { ...structuredClone(ref), semTela: true });
    PSD.sc = PSDIMP.scan(PSD.layers, PSD.zones, PSD.man); PSD.val = new Set(PSD.layers.filter(psdValidade).map(l => l.id)); render();
  } catch (e) { console.warn(e); toast(psdErro(e)); } finally { $('app').inert = false; }
}
const psdValidade = l => l.text && l.visible && l.text.runs.length < 6 && /v[aá]lid|oferta/i.test(l.text.t) && /\b\d{1,2}(\/\d{1,2}|\.\d{1,2}\.\d{2,4})/.test(l.text.t);
// arte aberta antes com a marcação fora dos produtos: refaz com o reconhecimento
async function psdRefaz() {
  const ref = S.psdRef; if (!ref || ref.v || S.tpl || !S.custom || S.branded) return;
  try {
    const b = await dbDo('readonly', st => st.get('psd:' + ref.id)); if (!b || S.psdRef !== ref) return;
    $('app').inert = true; await psdOpen(await b.arrayBuffer(), { ...structuredClone(ref), zones: [], semTela: true });
    if (S.psdRef !== ref) return; if (!await psdAuto()) S.psdRef = { ...ref, v: 2 };
  } catch (e) { console.warn('PSD', e); } finally { $('app').inert = false; }
}

// ---- você marcou: separa os produtos do arquivo, limpa a área e monta os campos no mesmo padrão
async function psdMark(b) {
  const q = PSD, z = b && PSDIMP.cut(b, { x: 0, y: 0, w: q.W, h: q.H });
  if (z) q.zones = q.zones.filter(o => PSDIMP.inside(o, z) < .3 && PSDIMP.inside(z, o) < .3).concat(z);
  if (!q.zones.length) return; $('app').inert = true; toast('Montando os campos no padrão da arte…');
  try {
    let sc = PSDIMP.scan(q.layers, q.zones, q.man), fora = false;
    if (!sc.cells.length) { const f = PSDIMP.find(q.layers, q.W, q.H), alt = f && PSDIMP.scan(q.layers, [f], q.man); if (alt?.cells.length) { q.zones = [f]; sc = alt; fora = true; } } // marcou longe dos produtos: usa onde eles estão
    const hide = new Set(sc.out), page = { x: 0, y: 0, w: q.W, h: q.H }; q.sc = sc;
    // a validade escrita na arte vira texto editável, para acompanhar a data da planilha
    q.val = new Set(q.layers.filter(psdValidade).map(l => l.id)); q.txt ||= {};
    const texts = q.layers.filter(l => l.text && l.visible && !hide.has(l.id) && q.man[l.id] !== 'fica' && (q.val.has(l.id) || l.id in q.txt)).map(l => { hide.add(l.id); return q.txt[l.id] === '' ? null : psdTexto(l, page, q.txt[l.id]); }).filter(Boolean);
    const bg = await psdDraw([...hide], false, page, 'image/webp', .95), prods = []; let cells = [];
    for (const c of sc.cells) {
      const r = PSDIMP.build(c, q.W, q.H), ci = cells.length, cell = r.cell; cells.push(cell);
      if (r.decor.length) { const B = PSDIMP.cut(PSDIMP.uni(r.decor.map(l => ({ x: (l.fx[0] - q.pages[q.pg].x) * q.k, y: (l.fx[1] - q.pages[q.pg].y) * q.k, w: l.fx[2] * q.k, h: l.fx[3] * q.k }))), page), A = { x: Math.floor(B.x), y: Math.floor(B.y), w: Math.ceil(B.w), h: Math.ceil(B.h) }; if (A.w > 1 && A.h > 1) cell.art = { ...A, src: await psdDraw(r.decor.map(l => l.id), true, A) }; }
      const img = r.ph.some(l => l.kind === 'Pixel' || l.kind === 'Smart Object') ? await psdDraw(r.ph.map(l => l.id), true, cell.photo) : null, nome = r.nome;
      const pr = { nome, unid: r.unid, de: '', por: r.por, img, dest: false }; pr.box = { n: nome + '|' + pr.unid, por: pr.por, k: img ? hashStr(img) : '', ph: img && { x: 0, y: 0, w: 1, h: 1 }, ln: null, pr: null }; cell.pr = pr;
    }
    if (PSD !== q) return;
    for (const c of cells) { const f = c.photo, mw = [f.w, ...cells.map(d => d.photo.w)].sort((a, b) => a - b), mh = cells.map(d => d.photo.h).sort((a, b) => a - b), w = Math.max(f.w, Math.min(mw[mw.length >> 1], c.box.w * .94)), h = Math.max(f.h, Math.min(mh[mh.length >> 1], f.h * 1.35)); c.slot = PSDIMP.cut({ x: clamp(f.x + f.w / 2 - w / 2, c.box.x, Math.max(c.box.x, c.box.x + c.box.w - w)), y: f.y + (f.h - h) / 2, w, h }, page);
      const z = c.slot, y0 = z.y, y1 = z.y + z.h, hit = b => Math.min(b.x + b.w, z.x + z.w) - Math.max(b.x, z.x) > z.w * .15; let a = y0, e = y1; // foto nova não cobre o nome nem o preço
      for (const b of [c.name, c.price]) if (hit(b)) { if (b.y + b.h / 2 > y0 + z.h / 2) e = Math.min(e, b.y); else a = Math.max(a, b.y + b.h); }
      a = Math.min(a, y0 + z.h * .2); e = Math.max(e, y1 - z.h * .2); z.y = a; z.h = e - a; }
    cells.forEach(c => { const f = c.photo, z = c.slot; if (c.pr?.box.ph) c.pr.box.ph = { x: (f.x - z.x) / z.w, y: (f.y - z.y) / z.h, w: f.w / z.w, h: f.h / z.h }; c.photo = z; delete c.slot; });
    const found = cells.length; if (found) cells = PSDIMP.fill(cells, sc.zones);
    cells.forEach((c, i) => { for (const k of ['box', 'photo', 'name', 'price']) { const r = PSDIMP.cut(c[k], page), h0 = c[k].h; Object.assign(c[k], { x: r.x, y: r.y, w: Math.max(4, r.w), h: Math.max(4, r.h) }); if (k === 'price') c[k].k *= h0 / c[k].h; } if (!c.extra && c.pr) prods.push({ ...c.pr, box: { ...c.pr.box, pg: 0, ci: i } }); delete c.pr; delete c.extra; delete c.moved; });
    const t = { id: 'psd-' + q.id + '-' + q.pg, nome: q.nome + (q.pages.length > 1 ? ' · ' + q.pages[q.pg].nome : ''), psd: { id: q.id, nome: q.nome, pg: q.pg, zones: q.zones, man: q.man, txt: q.txt, out: [...hide], v: 2 }, pages: [{ w: q.W, h: q.H, bg, cells, texts, prods }] };
    const rep = [...duplicateRows(tplProds(t)).keys()].sort((a, b) => a - b); rep.slice(1).forEach((i, k) => { const x = prods[i]; x.nome = `${x.nome} ${k + 2}`.trim(); x.box.n = x.nome + '|' + x.unid; }); // exemplos repetidos no arquivo
    if (!found) t.arte = { zones: q.zones, lay: { ...S.lay } };
    try { await LIB.put(t); } catch (e) { console.warn(e); toast('A arte abriu, mas não coube em Meus modelos.'); }
    await openTpl(t); psdFontes(t);
    if (found) toast(found === 1 ? 'Reconheci 1 produto e repeti o padrão dele. Clique nele para trocar foto, nome e preço.' : `${fora ? 'Não havia produto nessa área, então usei onde eles estão. ' : ''}Reconheci ${found} produtos. Clique em um produto na arte para trocar foto, nome e preço.`);
  } catch (e) { console.warn(e); toast(psdErro(e)); } finally { $('app').inert = false; }
}
// avisa quando a letra da arte não existe neste computador
let psdSemFonte = null;
async function psdFontes(t) {
  const fs = t.pages.flatMap(p => [...p.cells.flatMap(q => [q.name.f, q.price.f]), ...p.texts.map(x => x.f)]).filter(f => f?.fam), miss = new Set();
  fs.forEach(f => tplFont(f, 40)); await Promise.all([...TPL_LOCAL.values()].map(r => r.pronto));
  const c = document.createElement('canvas').getContext('2d'), w = f => { c.font = f; return c.measureText('Mamão Wgj 1234,56').width; };
  for (const f of fs) if (!TPL_LOCAL.get(f.ps)?.ok && w(`80px "${f.fam}", monospace`) === w('80px monospace') && w(`80px "${f.fam}", serif`) === w('80px serif')) miss.add(f.fam);
  psdSemFonte = { id: t.id, l: [...miss] }; renderPsdSide();
}
// volta para a arte original, com a área que você já marcou
async function psdAgain(add) {
  const ref = S.tpl?.psd || S.psdRef; if (!ref) return; $('app').inert = true;
  try {
    if (PSD?.id !== ref.id) {
      const b = await dbDo('readonly', st => st.get('psd:' + ref.id)); if (!b) { toast('O PSD original não está mais guardado neste navegador. Abra o arquivo de novo.'); return; }
      toast('Abrindo o PSD…'); await psdOpen(await b.arrayBuffer(), { ...structuredClone(ref), zones: add ? ref.zones : [] });
    } else { PSD.semTela = false; PSD.pg = ref.pg; PSD.txt = { ...ref.txt }; PSD.man = { ...ref.man }; PSD.zones = add ? structuredClone(ref.zones) : []; await psdShow(); }
    if (add) toast('Arraste para marcar mais uma área');
  } catch (e) { console.warn(e); toast(psdErro(e)); } finally { $('app').inert = false; }
}
async function psdToggle(id, sai) { if (!PSD?.sc) return; PSD.man[id] = sai ? 'sai' : 'fica'; await psdMark(); }
function renderPsdSide() {
  const on = psdAtivo(), ref = S.tpl?.psd || (!S.tpl && S.custom && S.psdRef) || null, box = $('psdTools'); box.hidden = !on && !ref; if (box.hidden) return;
  if (on) { $('areaTools').hidden = true; $('laySec').hidden = true; }
  $('psdMark').hidden = $('psdMore').hidden = on; $('psdInfo').className = 'status ' + (on ? 'warn' : 'ok');
  const tx = S.tpl ? psdTextos() : [], pronto = !!S.tpl && PSD?.id === ref?.id && !!PSD.sc; $('psdTextos').hidden = !S.tpl || pronto && !tx.length; $('psdLer').hidden = pronto;
  if (pronto) setStableHTML($('psdTxt'), tx.map(l => { const v = S.tpl.psd.txt?.[l.id] ?? PSDIMP.clean(l.text.t); return `<textarea data-l="${l.id}" rows="${v.length > 60 ? 3 : 1}" aria-label="Texto da arte">${esc(v)}</textarea>`; }).join('')); else setStableHTML($('psdTxt'), '');
  const falta = S.tpl && psdSemFonte?.id === S.tpl.id && psdSemFonte.l.length ? `<small>A letra ${esc(psdSemFonte.l.slice(0, 2).join(' e '))} não está neste computador. Usei uma parecida: instale a fonte ou escolha outra na aba Marca.</small>` : '';
  $('psdInfo').innerHTML = on ? 'Marque a área dos itens<small>Arraste sobre a arte. O programa tira os produtos do arquivo dali e coloca os da sua lista, no mesmo padrão.</small>' : (S.tpl ? '<b>Pronta para editar ✓</b><small>Clique em um produto na arte para trocar foto, nome e preço. Para trocar todos de uma vez, importe a planilha na aba Ofertas.</small>' : 'Área marcada ✓<small>Sem produto com preço em texto no PSD: usei a diagramação automática. Guardada em Meus modelos.</small>') + falta;
  const P = PSD && PSD.pages.length > 1 && (on || PSD.id === ref?.id) ? PSD.pages : []; $('psdPgsT').hidden = $('psdPgs').hidden = !P.length;
  if (P.length) chips($('psdPgs'), P.map((p, i) => [i, esc(p.nome)]), PSD.pg, i => { PSD.pg = +i; PSD.zones = []; PSD.man = {}; PSD.txt = {}; PSD.semTela = false; $('app').inert = true; psdShow().catch(e => toast(psdErro(e))).finally(() => { $('app').inert = false; }); });
  const ls = !on && PSD?.sc && PSD.id === ref.id && PSD.pg === ref.pg ? PSD.layers.filter(l => l.kind !== 'Group' && l.visible && l.w > 1 && l.h > 1 && PSD.zones.some(z => PSDIMP.inside(l, z) > .3)).reverse() : []; $('psdLayers').hidden = !ls.length;
  setStableHTML($('psdList'), ls.slice(0, 300).map(l => `<label class="chk"><input type="checkbox" data-l="${l.id}" ${PSD.sc.out.has(l.id) ? 'checked' : ''}> ${esc(PSDIMP.clean(l.text?.t || l.name).slice(0, 40) || 'Camada')}</label>`).join(''));
}
$('psdMark').onclick = () => psdAgain(false); $('psdMore').onclick = () => psdAgain(true);
$('psdLer').onclick = psdLer; $('psdTxt').onchange = e => { const id = e.target.dataset.l; if (id) psdTrocaTexto(+id, e.target.value); };
$('psdList').onchange = e => { const id = e.target.dataset.l; if (id) psdToggle(+id, e.target.checked); };
// imagem comum: a arte e as áreas marcadas também podem ficar guardadas
$('bSaveArte').onclick = async () => {
  if (!S.bgSrc || !S.zones.length) return toast('Marque a área dos produtos primeiro.');
  const nome = (S.bgLabel || 'Arte').slice(0, 60), im = BG_IMG, c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0);
  const id = S.arteId || 'arte-' + Date.now().toString(36); S.arteId = id;
  try { await LIB.put({ id, nome, psd: S.psdRef || undefined, arte: { zones: structuredClone(S.zones), lay: { ...S.lay } }, pages: [{ w: S.bgW, h: S.bgH, bg: /^data:/.test(S.bgSrc) ? S.bgSrc : c.toDataURL('image/webp', .95), cells: [], texts: [], prods: [] }] }); toast('Arte e área guardadas em Meus modelos'); }
  catch (e) { console.warn(e); toast('Não consegui guardar neste navegador.'); }
};
