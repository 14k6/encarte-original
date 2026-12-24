// Leitor de PSD do Encarte Studio Pro: PhotoCraft (https://github.com/storytold/photocraft, MIT ou Apache-2.0)
// compilado para WebAssembly. Roda num worker, para a tela não travar.
window.LeitorPSD = (() => {
  const GLUE = () => {
/*__GLUE__*/
    return wasm_bindgen;
  };
  const corpo = () => {
    let W, X;
    const mem = () => new Uint8Array(X.memory.buffer), out = n => mem().slice(X.pc_out(), X.pc_out() + n);
    const put = b => { const p = X.pc_alloc(b.length); mem().set(b, p); return p; };
    const falha = () => { const s = new TextDecoder().decode(out(20000)).split('\0')[0]; return Error(s.slice(0, 400) || 'falha ao ler o PSD'); };
    const nova = () => { X = GLUE().initSync({ module: W }); };
    async function desenhar({ ids, only, r, w, h, type, q }) {
      const c = new OffscreenCanvas(w, h), g = c.getContext('2d'), F = 1024, [x, y, rw, rh] = r, k = h / rh; g.imageSmoothingQuality = 'high';
      const cheio = w === rw && h === rh, big = cheio ? null : new OffscreenCanvas(rw, Math.min(F, rh));
      for (let t = 0; t < rh; t += F) {
        const fh = Math.min(F, rh - t), n = new TextEncoder().encode(JSON.stringify({ ids, only, r: [x, y + t, rw, fh] })), len = X.pc_render(put(n), n.length);
        if (len !== rw * fh * 4) throw Error('memory');
        const im = new ImageData(new Uint8ClampedArray(X.memory.buffer, X.pc_out(), len).slice(), rw, fh);
        if (cheio) g.putImageData(im, 0, t); else { big.getContext('2d').putImageData(im, 0, 0); g.drawImage(big, 0, 0, rw, fh, 0, t * k, w, fh * k); }
      }
      return c.convertToBlob({ type, quality: q });
    }
    self.onmessage = async e => {
      const { n, op, a } = e.data;
      try {
        let v;
        if (op === 'wasm') { W = await WebAssembly.compile(a); }
        else if (op === 'abrir') { nova(); const len = X.pc_open(put(new Uint8Array(a)), a.byteLength); v = JSON.parse(new TextDecoder().decode(out(len))); if (v.error) throw Error(v.error); }
        else v = await desenhar(a);
        self.postMessage({ n, v });
      } catch (err) { let m = String(err && err.message || err); if (err instanceof WebAssembly.RuntimeError) { try { m += ' ' + falha().message; } catch {} } self.postMessage({ n, erro: m }); }
    };
  };
  let w, n = 0; const espera = new Map();
  const falar = (op, a, tr) => new Promise((ok, no) => { espera.set(++n, [ok, no]); w.postMessage({ n, op, a }, tr || []); });
  function ligar() {
    if (w) return pronto;
    const url = URL.createObjectURL(new Blob([`const GLUE=${GLUE};(${corpo})()`], { type: 'application/javascript' }));
    w = new Worker(url); w.onmessage = e => { const p = espera.get(e.data.n); espera.delete(e.data.n); if (p) e.data.erro !== undefined ? p[1](Error(e.data.erro)) : p[0](e.data.v); };
    w.onerror = e => { espera.forEach(p => p[1](Error(e.message || 'worker'))); espera.clear(); };
    return pronto = (async () => {
      const s = atob(BASE), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      const z = new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))); const a = await z.arrayBuffer(); await falar('wasm', a, [a]);
    })();
  }
  let pronto; const BASE = '__WASM__';
  return { abrir: async b => { await ligar(); return falar('abrir', b, [b]); }, desenhar: async a => { await ligar(); return falar('desenhar', a); } };
})();
