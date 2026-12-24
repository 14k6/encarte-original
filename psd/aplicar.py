"""Coloca a leitura de PSD num encarte-studio-pro.html do computador. Uso: aplicar.py <entrada.html> <saida.html>
Para com erro se algum trecho esperado mudou."""
import sys,re
src,out=sys.argv[1],sys.argv[2]
raw=open(src,encoding='utf-8',newline='').read(); crlf='\r\n' in raw
s=raw.replace('\r\n','\n')
def r(a,b,n=1):
    global s
    c=s.count(a)
    if c!=n: sys.exit(f'trecho aparece {c}x, esperado {n}: {a[:90]}')
    s=s.replace(a,b)
r('accept="image/*,.svg,.zip"','accept="image/*,.svg,.zip,.psd,.psb"',s.count('accept="image/*,.svg,.zip"'))
r('<div class="hint">Imagem vira fundo. <b>SVG do Canva</b> (ou ZIP com vários) vira modelo editável, com foto, nome e preço reconhecidos.</div>',
  '<div class="hint">Imagem vira fundo. <b>SVG do Canva</b> (ou ZIP com vários) vira modelo editável. <b>PSD do Photoshop</b>: abra e clique nos produtos para trocar, ou importe a planilha e a lista entra no mesmo padrão.</div>')
r('<small>Imagem ou SVG do Canva. Também','<small>Imagem, SVG do Canva ou PSD do Photoshop. Também')
r('      <!-- MODELO EDITAVEL (SVG) -->','''      <!-- PSD: area marcada por voce -->
      <div class="sec" id="psdTools" hidden>
        <div class="st">Arte do Photoshop</div>
        <div class="status" id="psdInfo"></div>
        <div class="sub" id="psdPgsT" hidden>PRANCHETA</div>
        <div class="chips" id="psdPgs" hidden></div>
        <div class="btns">
          <button class="btn" id="psdMark">Marcar a área de novo</button>
          <button class="btn" id="psdMore">+ Outra área</button>
        </div>
        <details id="psdTextos" hidden open><summary>Textos da arte</summary>
          <div class="hint">Endereço, telefone e outros textos. Mude e clique fora para aplicar. Apague tudo para tirar o texto.</div>
          <button class="btn" id="psdLer">Mostrar os textos</button>
          <div id="psdTxt"></div>
        </details>
        <details id="psdLayers" hidden><summary>Camadas dentro da área</summary>
          <div class="hint">Marcadas saem da arte e dão lugar aos itens. Desmarque o que deve ficar.</div>
          <div id="psdList"></div>
        </details>
      </div>

      <!-- MODELO EDITAVEL (SVG) -->''')
r('          <button class="btn" id="bClearZones">Limpar áreas</button>\n','          <button class="btn" id="bClearZones">Limpar áreas</button>\n          <button class="btn" id="bSaveArte">Guardar em Meus modelos</button>\n')
# letras do PSD: além das embutidas, a família que está instalada no computador
r("const tplFont = (f, s) => `${TPL_FONTS[f][1]} ${s}px ${TPL_FONTS[f][0]}, Arial, sans-serif`;",
  """const TPL_LOCAL = new Map(); // letra do PSD: pega a fonte exata instalada no computador pelo nome interno
function tplLocal(f) {
  if (!f.ps) return ''; let r = TPL_LOCAL.get(f.ps);
  if (!r) { r = { a: 'psd-' + f.ps.replace(/[^\\w-]/g, ''), ok: null }; TPL_LOCAL.set(f.ps, r); const F = new FontFace(r.a, `local("${f.ps.replace(/["\\\\]/g, '')}")`, { weight: String(f.w), style: /ital|obliq/i.test(f.ps) ? 'italic' : 'normal' }); document.fonts.add(F); r.pronto = F.load().then(() => { r.ok = true; scheduleRender(); }, () => { r.ok = false; }); }
  return r.ok === false ? '' : `"${r.a}", `;
}
const tplFont = (f, s) => f?.fam ? `${f.i ? 'italic ' : ''}${f.w} ${s}px ${tplLocal(f)}"${f.fam}", Archivo, Arial, sans-serif` : `${TPL_FONTS[f][1]} ${s}px ${TPL_FONTS[f][0]}, Arial, sans-serif`;""")
r("const tplFonte = (papel, f, s) => fonteMarca(papel, TPL_FONTS[f][1], s, TPL_FONTS[f][0]) || tplFont(f, s);",
  "const tplFonte = (papel, f, s) => (f?.fam ? fonteMarca(papel, f.w, s, 'Archivo') : fonteMarca(papel, TPL_FONTS[f][1], s, TPL_FONTS[f][0])) || tplFont(f, s);")
r("  for (const fn of [drawTplPhoto, drawTplText])","  items.forEach(it => { const a = page.cells[it.ci]?.art, im = a && prodImg({ img: a.src }); if (im) c.drawImage(im, a.x, a.y, a.w, a.h); }); // enfeites de cada produto (PSD)\n  for (const fn of [drawTplPhoto, drawTplText])")
# R$ menor que o número, como na arte
r("  const a = (q.rs ? 'R$' : '') + (v ? v.int : ''), b =","  const rk = q.rs && v && q.rsk < .95 ? q.rsk : 0; let w0 = 0;\n  const a = (q.rs && !rk ? 'R$' : '') + (v ? v.int : ''), b =")
r("  const m = () => { c.font = tplFonte('preco', q.f, s); w1 = c.measureText(a).width;","  const m = () => { if (rk) { c.font = tplFonte('preco', q.f, s * rk); w0 = c.measureText('R$').width + s * .06; } c.font = tplFonte('preco', q.f, s); w1 = w0 + c.measureText(a).width;")
r("  c.font = tplFonte('preco', q.f, s); c.fillText(a, x, y);\n","  if (rk) { c.font = tplFonte('preco', q.f, s * rk); c.fillStyle = q.rsc && !etq ? q.rsc : letra; c.fillText('R$', x, y + (q.rsy === undefined ? -s * .716 * (1 - rk) : s * q.rsy)); c.fillStyle = letra; }\n  c.font = tplFonte('preco', q.f, s); c.fillText(a, x + w0, y);\n")
r("etq || q.al === 'center' ? q.x + (q.w-w1-w2-w3)/2 : q.x,","etq || q.al === 'center' ? q.x + (q.w-w1-w2-w3)/2 : q.al === 'right' ? q.x + q.w-w1-w2-w3 : q.x,")
# unidade embaixo dos centavos e altura da linha do preço, como na arte
r("c.font=tplFonte('apoio',q.f,s*.32);w3=showUnit?c.measureText(su).width+s*.1:0;","if(q.un&&!etq)w3=showUnit&&!q.un.under?(c.font=tplFonte('apoio',q.f,s*q.un.k),c.measureText(su).width+s*.1):0;else{c.font=tplFonte('apoio',q.f,s*.32);w3=showUnit?c.measureText(su).width+s*.1:0;}")
r("if(showUnit){c.font=tplFonte('apoio',q.f,s*.32);c.fillText(su,x+w1+w2+s*.06,y);}","if(showUnit&&q.un&&!etq){c.font=tplFonte('apoio',q.f,s*q.un.k);c.fillStyle=q.un.color;if(q.un.under){c.textAlign='center';c.fillText(su,x+w1+w2*.55,y+s*q.un.y);}else c.fillText(su,x+w1+w2+s*.06,y+s*q.un.y);}\n  else if(showUnit){c.font=tplFonte('apoio',q.f,s*.32);c.fillText(su,x+w1+w2+s*.06,y);}")
r("q.bg ? q.y + q.h / 2 + s * .355 : q.y + q.h * .907;","q.bg ? q.y + q.h / 2 + s * .355 : q.by ? q.y + q.h * q.by - s * .01 : q.y + q.h * .907;")
if 'function kitEstado(){' in s:
    r("  if(S.tpl)o.tpl=S.tpl;\n  return o;","  if(S.tpl)o.tpl=S.tpl;if(S.psdRef)o.psdRef=S.psdRef;\n  return o;")
    r("S.zones=structuredClone(e.zones);S.page=e.page||0;","S.zones=structuredClone(e.zones);S.page=e.page||0;S.psdRef=e.psdRef||null;")
    r("${m.pgs>1?m.pgs+' páginas · ':''}${m.n} campos</span>","${m.pgs>1?m.pgs+' páginas · ':''}${m.n?m.n+' campos':'área marcada'}</span>")
r("const D = '\\\\d{1,2}/\\\\d{1,2}(?:/\\\\d{2,4})?',","const D = '(?:\\\\d{1,2}/\\\\d{1,2}(?:/\\\\d{2,4})?|\\\\d{1,2}\\\\.\\\\d{1,2}\\\\.\\\\d{2,4})',")
r("  return re.test(t) ? t.replace(re, start","  const alta = t === t.toUpperCase(), v = re.test(t) ? t.replace(re, start")
r(".replace(/\\s+/g, ' ') : null;\n}\nfunction tplFit",".replace(/\\s+/g, ' ') : null;\n  return v && alta ? v.toUpperCase() : v;\n}\nfunction tplFit")
# modelo guardado que é só arte + área
r("async function openTpl(t) {\n","async function openTpl(t) {\n  if (t.arte) { await setBackground(t.pages[0].bg, t.nome, true); if (S.bgSrc !== t.pages[0].bg) return; S.psdRef = t.psd || null; S.arteId = t.id; S.lay = { ...S.lay, ...t.arte.lay }; S.zones = structuredClone(t.arte.zones); S.detInfo = 'manual'; S.showZones = false; S.page = 0; render(); showPanel(ownList() ? 'art' : 'offers'); toast('Arte aberta com a área que você marcou'); setTimeout(psdRefaz); return; }\n")
r("${m.pgs > 1 ? m.pgs + ' páginas · ' : ''}${m.n} campos</span>","${m.pgs > 1 ? m.pgs + ' páginas · ' : ''}${m.n ? m.n + ' campos' : 'área marcada'}</span>")
r("if (a === 'mais') return addTplPages(t.pages);","if (a === 'mais') return t.arte ? toast('Esta arte não tem campos para juntar.') : addTplPages(t.pages);")
r("await Promise.all([pg.bg, ...ps.map(p => p.img)].map(src","await Promise.all([pg.bg, ...pg.cells.filter(c => c.art).map(c => c.art.src), ...ps.map(p => p.img)].map(src")
r("(pg.prods || []).map((p, ci) => ({ p, ci, same: true }))","(pg.prods || []).map((p, i) => ({ p, ci: p.box?.ci ?? i, same: true }))")
r("!Array.isArray(pg.cells)||!Array.isArray(pg.texts)||","!Array.isArray(pg.cells)||!Array.isArray(pg.texts)||pg.cells.some(c=>c?.art&&(!safeImage(c.art.src)||!c.art.src||![c.art.x,c.art.y,c.art.w,c.art.h].every(Number.isFinite)))||")
r("this.list = this.list.filter(o => o.id !== id); await dbDo('readwrite', st => { st.delete('modelo:' + id);","const psd = (await this.get(id))?.psd?.id; this.list = this.list.filter(o => o.id !== id); await dbDo('readwrite', st => { st.delete('modelo:' + id); if (psd && !this.list.some(o => o.id.startsWith('psd-' + psd))) st.delete('psd:' + psd);")
r("for (const q of ['x', 'y', 'w', 'h', 's']) if (typeof o[q] === 'number') o[q] *= k; };","for (const q of ['x', 'y', 'w', 'h', 's']) if (o && typeof o[q] === 'number') o[q] *= k; };")
r("['box', 'photo', 'name', 'price'].forEach(q => up(c[q])))","['box', 'photo', 'name', 'price', 'art'].forEach(q => up(c[q])))")
# o enfeite anda junto quando o campo inteiro é movido
r("o: TSEL.k === 'all' ? ['box', 'photo', 'name', 'price'].map(q =>","o: TSEL.k === 'all' ? ['box', 'photo', 'name', 'price', 'art'].filter(q => c[q]).map(q =>")
r("async function openArt(files) {\n","async function openArt(files) {\n  const ps = files.filter(isPsd); if (ps.length) return importPsd(ps);\n  const zp = files.find(f => /\\.zip$/i.test(f.name)); if (zp && await importPsd([zp])) return;\n")
r("function addSelection(b) {\n","function addSelection(b) {\n  if (psdAtivo()) { psdMark(b); return; }\n")
r("showStart(false);S.tpl=null;S.branded=false;S.showZones=true;","showStart(false);S.tpl=null;S.psdRef=null;S.arteId=null;S.branded=false;S.showZones=true;")
r("`<div class=\"empty\">Arraste sobre a arte onde vão os produtos</div>`","`<div class=\"empty\">${psdAtivo()?'Arraste sobre a arte para marcar a área dos itens':'Arraste sobre a arte onde vão os produtos'}</div>`")
r("  renderTplSide();\n  renderMarca();","  renderTplSide();\n  renderPsdSide();\n  renderMarca();")
r("  if (S.tpl) o.tpl = S.tpl;","  if (S.tpl) o.tpl = S.tpl; if (S.psdRef) o.psdRef = S.psdRef;")
r("  S.lay=lay;if(Array.isArray(zones))S.zones=zones;restoreStudioView(o);","  S.lay=lay;S.psdRef=o.psdRef&&typeof o.psdRef.id==='string'?o.psdRef:null;if(Array.isArray(zones))S.zones=zones;restoreStudioView(o);")
r("if (S.tpl) photos.push(...S.tpl.pages.map(p => p.bg));","if (S.tpl) photos.push(...S.tpl.pages.flatMap(p => [p.bg, ...p.cells.filter(c => c.art).map(c => c.art.src)]));")
r("if(S.tpl)src.push(S.tpl.pages[0].bg);","if(S.tpl)src.push(S.tpl.pages[0].bg,...S.tpl.pages[0].cells.filter(c=>c.art).map(c=>c.art.src));")
psd=open(sys.path[0]+'/editor.js',encoding='utf-8').read()
r("// ---- importar .svg (um ou vários) ou .zip com SVGs\n",psd+"\n// ---- importar .svg (um ou vários) ou .zip com SVGs\n")
# arte aberta com a marcação antiga: refaz ao abrir o programa
r('Promise.all([INIT,FOTOS_START]).then(','INIT.then(psdRefaz);\nPromise.all([INIT,FOTOS_START]).then(')
if crlf: s=s.replace('\n','\r\n')
open(out,'w',encoding='utf-8',newline='').write(s)
