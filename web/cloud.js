// Encarte Studio: login e encartes na nuvem (Supabase).
// Só liga quando config.js traz supabaseUrl e supabaseAnonKey. Sem isso, o editor segue salvando só no navegador.
(() => {
  const C = window.ENCARTE_CONFIG || {};
  const slot = document.getElementById('cloudSlot');
  if (!C.supabaseUrl || !C.supabaseAnonKey || !window.supabase || !slot || !window.__api) return;

  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey);
  const api = window.__api;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const KEY = 'encarte-nuvem-atual';
  const BUCKET = 'arquivos';

  let user = null, loja = null;
  let atual = localStorage.getItem(KEY) || null;
  let timer = 0, salvando = false, pendente = false;
  const enviados = new Map(); // data URL -> endereço público (para não reenviar a mesma imagem)

  function status(txt, warn) { const el = $('saveState'); if (!el) return; el.textContent = txt; el.className = warn ? 'warn' : ''; }
  function setAtual(id) { atual = id; if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); }

  // ---------- botões no topo ----------
  function desenharSlot() {
    slot.innerHTML = user
      ? `<button class="hbtn" id="nvLista" title="${esc(user.email || '')}">Meus encartes</button>`
      : `<button class="hbtn" id="nvEntrar">Entrar</button>`;
    if (user) $('nvLista').onclick = abrirLista; else $('nvEntrar').onclick = abrirLogin;
  }

  // ---------- janelas ----------
  function janela(id, html) {
    let d = $(id);
    if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'nv'; document.body.appendChild(d); }
    d.innerHTML = html;
    if (!d.open) d.showModal();
    d.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => d.close());
    return d;
  }

  function abrirLogin() {
    const d = janela('nvJanelaLogin', `
      <form method="dialog" class="nv-form" id="nvForm">
        <h2>Entrar no Encarte Studio</h2>
        <p>Com a conta, seus encartes ficam salvos na nuvem e abrem em qualquer computador.</p>
        <label>E-mail<input type="email" id="nvEmail" required autocomplete="email"></label>
        <label>Senha<input type="password" id="nvSenha" minlength="6" autocomplete="current-password"></label>
        <div class="nv-msg" id="nvMsg" role="status"></div>
        <div class="nv-acoes">
          <button class="btn pri" id="nvBtnEntrar" value="entrar">Entrar</button>
          <button class="btn" id="nvBtnCriar" value="criar">Criar conta</button>
          <button class="btn" id="nvBtnLink" value="link" formnovalidate>Receber link por e-mail</button>
        </div>
        <button type="button" class="nv-x" data-fechar aria-label="Fechar">×</button>
      </form>`);
    const msg = (t, ok) => { $('nvMsg').textContent = t; $('nvMsg').className = 'nv-msg' + (ok ? ' ok' : ''); };
    $('nvForm').onsubmit = async e => {
      e.preventDefault();
      const acao = e.submitter && e.submitter.value, email = $('nvEmail').value.trim(), senha = $('nvSenha').value;
      if (!email) return msg('Digite seu e-mail.');
      const botoes = d.querySelectorAll('.nv-acoes button'); botoes.forEach(b => b.disabled = true);
      try {
        if (acao === 'link') {
          const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
          if (error) throw error;
          msg('Pronto. Abra o link que enviamos para ' + email + '.', true);
        } else {
          if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
          if (acao === 'criar') {
            const { data, error } = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: location.origin + location.pathname } });
            if (error) throw error;
            if (!data.session) { msg('Conta criada. Confirme pelo link que enviamos para ' + email + '.', true); return; }
          } else {
            const { error } = await sb.auth.signInWithPassword({ email, password: senha });
            if (error) throw error;
          }
          d.close();
        }
      } catch (err) {
        msg(traduzir(err));
      } finally { botoes.forEach(b => b.disabled = false); }
    };
  }

  function traduzir(err) {
    const m = (err && err.message) || String(err);
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos.';
    if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Use Entrar.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor.';
    return m;
  }

  async function abrirLista() {
    const d = janela('nvJanelaLista', `
      <div class="nv-form">
        <h2>Meus encartes</h2>
        <p class="nv-sub">${esc(loja ? loja.nome : '')} · ${esc(user.email || '')}</p>
        <div class="nv-lista" id="nvItens"><p>Carregando…</p></div>
        <div class="nv-acoes">
          <button class="btn pri" id="nvNovo">Salvar o atual como novo</button>
          <button class="btn" id="nvSair">Sair da conta</button>
        </div>
        <button type="button" class="nv-x" data-fechar aria-label="Fechar">×</button>
      </div>`);
    $('nvNovo').onclick = async () => { setAtual(null); await salvarAgora(); listar(); };
    $('nvSair').onclick = async () => { await sb.auth.signOut(); d.close(); };
    listar();
  }

  async function listar() {
    const box = $('nvItens'); if (!box || !loja) return;
    const { data, error } = await sb.from('encartes').select('id,nome,atualizado_em').eq('loja_id', loja.id).order('atualizado_em', { ascending: false }).limit(200);
    if (error) { box.innerHTML = `<p class="nv-msg">${esc(traduzir(error))}</p>`; return; }
    if (!data.length) { box.innerHTML = '<p>Nenhum encarte ainda. O que você editar agora é salvo sozinho.</p>'; return; }
    box.innerHTML = data.map(e => `
      <div class="nv-item${e.id === atual ? ' on' : ''}" data-id="${e.id}">
        <div class="nv-nome"><b>${esc(e.nome)}</b><span>${new Date(e.atualizado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}${e.id === atual ? ' · aberto agora' : ''}</span></div>
        <button class="btn" data-a="abrir">Abrir</button>
        <button class="btn" data-a="renomear">Renomear</button>
        <button class="btn" data-a="apagar">Apagar</button>
      </div>`).join('');
    box.querySelectorAll('.nv-item').forEach(item => {
      const id = item.dataset.id;
      item.querySelector('[data-a=abrir]').onclick = () => abrir(id);
      item.querySelector('[data-a=renomear]').onclick = () => renomear(item, id);
      const bApagar = item.querySelector('[data-a=apagar]');
      bApagar.onclick = async () => {
        if (bApagar.dataset.confirma !== '1') { bApagar.dataset.confirma = '1'; bApagar.textContent = 'Confirmar'; bApagar.classList.add('perigo'); return; }
        const { error } = await sb.from('encartes').delete().eq('id', id);
        if (error) return status(traduzir(error), true);
        if (id === atual) setAtual(null);
        listar();
      };
    });
  }

  function renomear(item, id) {
    const nome = item.querySelector('.nv-nome');
    const antigo = nome.querySelector('b').textContent;
    nome.innerHTML = `<input type="text" maxlength="120" value="${esc(antigo)}" aria-label="Novo nome">`;
    const inp = nome.querySelector('input'); inp.focus(); inp.select();
    const ok = async () => {
      const novo = inp.value.trim();
      if (novo && novo !== antigo) { const { error } = await sb.from('encartes').update({ nome: novo }).eq('id', id); if (error) status(traduzir(error), true); }
      listar();
    };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); listar(); } };
    inp.onblur = ok;
  }

  async function abrir(id) {
    status('Abrindo…');
    const { data, error } = await sb.from('encartes').select('dados').eq('id', id).single();
    if (error) return status(traduzir(error), true);
    try {
      await api.restore(data.dados);
      setAtual(id);
      const d = $('nvJanelaLista'); if (d && d.open) d.close();
      status('Salvo na nuvem');
    } catch { status('Não foi possível abrir esse encarte.', true); }
  }

  // ---------- salvar ----------
  async function enviarImagem(dataUrl) {
    if (enviados.has(dataUrl)) return enviados.get(dataUrl);
    const blob = await (await fetch(dataUrl)).blob();
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const caminho = `${loja.id}/${hash}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(caminho, blob, { upsert: true, contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    const url = sb.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
    enviados.set(dataUrl, url);
    return url;
  }
  // troca toda imagem embutida (data:image/...) por um endereço no armazenamento
  async function trocarImagens(v) {
    if (typeof v === 'string') return /^data:image\//.test(v) ? enviarImagem(v) : v;
    if (Array.isArray(v)) { const out = []; for (const x of v) out.push(await trocarImagens(x)); return out; }
    if (v && typeof v === 'object') { const out = {}; for (const k of Object.keys(v)) out[k] = await trocarImagens(v[k]); return out; }
    return v;
  }

  function nomePadrao(snap) {
    const t = (snap.store && (snap.store.headline || snap.store.name)) || 'Encarte';
    return `${t} · ${new Date().toLocaleDateString('pt-BR')}`.slice(0, 120);
  }

  async function salvarAgora() {
    if (!user || !loja) return;
    if (salvando) { pendente = true; return; }
    salvando = true; pendente = false;
    try {
      status('Salvando na nuvem…');
      const snap = api.snapshot();
      const dados = await trocarImagens(snap);
      let ok = false;
      if (atual) {
        const { data, error } = await sb.from('encartes').update({ dados }).eq('id', atual).select('id');
        if (error) throw error;
        ok = data.length > 0;
      }
      if (!ok) {
        const { data, error } = await sb.from('encartes').insert({ loja_id: loja.id, nome: nomePadrao(snap), dados }).select('id').single();
        if (error) throw error;
        setAtual(data.id);
      }
      status('Salvo na nuvem');
    } catch (err) {
      status('Não salvou na nuvem: ' + traduzir(err), true);
    } finally {
      salvando = false;
      if (pendente) agendar();
    }
  }
  function agendar() { clearTimeout(timer); timer = setTimeout(salvarAgora, 1500); }

  // ---------- conta e loja ----------
  async function carregarLoja() {
    const { data, error } = await sb.from('membros').select('loja_id, lojas(id, nome)').eq('user_id', user.id).order('criado_em').limit(1);
    if (error) throw error;
    if (data.length && data[0].lojas) return data[0].lojas;
    const nome = (window.__S && window.__S.store && window.__S.store.name) || 'Minha loja';
    const { data: id, error: e2 } = await sb.rpc('criar_loja', { nome });
    if (e2) throw e2;
    return { id, nome };
  }

  async function entrou(session) {
    const novo = session ? session.user : null;
    if ((novo && novo.id) === (user && user.id)) return;
    user = novo; loja = null;
    if (!user) { setAtual(null); desenharSlot(); status('Salvo no navegador'); return; }
    desenharSlot();
    try {
      loja = await carregarLoja();
      // se o encarte aberto pertence a outra conta, começa um novo
      if (atual) {
        const { data } = await sb.from('encartes').select('id').eq('id', atual).maybeSingle();
        if (!data) setAtual(null);
      }
      agendar();
    } catch (err) {
      status('Conta sem acesso à loja: ' + traduzir(err), true);
    }
  }

  window.EncarteCloud = { changed() { if (user && loja) agendar(); }, salvarAgora, client: sb };
  desenharSlot();
  sb.auth.onAuthStateChange((_ev, session) => { setTimeout(() => entrou(session), 0); });
})();
