// ============================================================
// Encarte Studio — algoritmos centrais (referência para portar)
// Extraído do protótipo HTML. JS puro, sem dependências.
// ============================================================

// ------------------------------------------------------------
// 1. DETECÇÃO DO QUADRANTE BRANCO (área útil de produtos)
// Entrada: HTMLImageElement da arte do tema (qualquer W×H).
// Saída: { t, b, l, r } em FRAÇÕES do tamanho da arte (já com
// margem de segurança), ou null se não houver área clara.
// ------------------------------------------------------------
function detectWhiteQuadrant(img) {
  const W = 160; // downscale p/ análise rápida
  const H = Math.max(30, Math.round(img.height * W / img.width));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;

  // pixel "branco": claro e dessaturado
  const isBg = i => {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    return Math.min(r, g, b) > 205 && (Math.max(r, g, b) - Math.min(r, g, b)) < 28;
  };

  // fração de pixels brancos por linha
  const rowFrac = [];
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0; x < W; x++) if (isBg((y * W + x) * 4)) n++;
    rowFrac.push(n / W);
  }

  // maior faixa vertical contínua com >=72% de branco
  let best = [0, 0], st = -1;
  for (let y = 0; y <= H; y++) {
    const ok = y < H && rowFrac[y] >= 0.72;
    if (ok && st < 0) st = y;
    if (!ok && st >= 0) { if (y - st > best[1] - best[0]) best = [st, y]; st = -1; }
  }
  if (best[1] - best[0] < H * 0.15) return null; // faixa pequena demais

  // limites horizontais dentro da faixa (colunas >=80% brancas)
  const [y0, y1] = best;
  const colFrac = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = y0; y < y1; y++) if (isBg((y * W + x) * 4)) n++;
    colFrac.push(n / (y1 - y0));
  }
  let x0 = 0; while (x0 < W && colFrac[x0] < 0.8) x0++;
  let x1 = W - 1; while (x1 >= 0 && colFrac[x1] < 0.8) x1--;
  if (x1 - x0 < W * 0.35) return null;

  // + margem de segurança (offset): 1.2% vertical, 1.5% horizontal
  return {
    t: y0 / H + 0.012,
    b: (H - y1) / H + 0.012,
    l: x0 / W + 0.015,
    r: (W - 1 - x1) / W + 0.015
  };
}

// Fallback quando não há área clara detectável:
// { t: .20, b: .12, l: .06, r: .06 }

// ------------------------------------------------------------
// 2. CÁLCULO DA GRADE (colunas × linhas legíveis)
// CW/CH = tamanho real da arte em px; safe = frações acima;
// rowsChoice = null (auto) ou 2/3/4 travado pelo usuário.
// ------------------------------------------------------------
function computeGrid(CW, CH, safe, rowsChoice) {
  const px = {
    top: Math.round(safe.t * CH), bottom: Math.round(safe.b * CH),
    left: Math.round(safe.l * CW), right: Math.round(safe.r * CW)
  };
  const innerW = CW - px.left - px.right;
  const unit = Math.min(innerW, 1400);
  const gap = Math.round(unit * 0.02);    // respiro entre blocos
  const pad = Math.round(unit * 0.022);   // respiro até a borda da área útil
  const areaW = innerW - pad * 2;
  const areaH = CH - px.top - px.bottom - pad * 2;
  const aspect = areaH / areaW;

  let rows, cols;
  if (aspect < 0.45) {
    // banner largo: 1 linha, colunas pela proporção
    rows = 1;
    cols = Math.max(2, Math.min(6, Math.round(areaW / (areaH * 0.82))));
  } else if (CH / CW >= 1.5 || aspect >= 1.15) {
    // formato alto (story): 3×4 = 12 itens legíveis
    cols = 3; rows = 4;
  } else {
    // feed e intermediários: 3 colunas, linhas pela proporção do bloco
    cols = 3;
    const colW0 = (areaW - gap * (cols - 1)) / cols;
    rows = Math.max(1, Math.min(4, Math.round(areaH / (colW0 * 1.32))));
  }
  if (aspect >= 0.45 && rowsChoice) rows = Math.max(1, Math.min(5, rowsChoice));

  const cap = rows * cols; // capacidade da página
  const rowH = Math.floor((areaH - gap * (rows - 1)) / rows);
  const colW = Math.floor((areaW - gap * (cols - 1)) / cols);
  return { px, gap, pad, rows, cols, cap, rowH, colW };
}

// ------------------------------------------------------------
// 3. PAGINAÇÃO AUTOMÁTICA (carrossel)
// ------------------------------------------------------------
function paginate(products, cap) {
  const pages = [];
  for (let i = 0; i < products.length; i += cap) pages.push(products.slice(i, i + cap));
  return pages.length ? pages : [[]];
}

// ------------------------------------------------------------
// 4. ESCALA TIPOGRÁFICA E ENCAIXE DE TEXTO (por cartão)
// Regras de layout que nunca quebram o design:
//  - nome: máx. 2 linhas (line-clamp), altura FIXA de 2 linhas
//  - unidade e "DE": 1 linha, nowrap + ellipsis, slot de altura fixa
//  - preço: nowrap; nunca quebra
// ------------------------------------------------------------
function typeScale(colW, rowH, nome, precoInt) {
  const k = Math.max(0.7, Math.min(1, rowH / (colW * 1.15)));
  const nameBase = Math.round(colW * 0.072 * k);
  const nameSize = nome.length > 30 ? Math.round(nameBase * 0.78)
                 : nome.length > 22 ? Math.round(nameBase * 0.88)
                 : nameBase;
  let priceSize = Math.round(colW * 0.185 * k);
  if (precoInt.replace(/\D/g, '').length >= 3) priceSize = Math.round(priceSize * 0.8);
  return {
    nameSize,
    nameH: Math.round(nameBase * 1.12 * 2) + 2, // altura fixa (2 linhas)
    priceSize,
    centsSize: Math.round(priceSize * 0.52),
    unidSize: Math.round(colW * 0.052 * k),
    deSize: Math.round(colW * 0.055 * k),
    porTagSize: Math.round(colW * 0.05 * k)
  };
}

// ------------------------------------------------------------
// 5. PREÇO (parse tolerante "13,49" / "13.49" / "R$ 13,49")
// ------------------------------------------------------------
function parsePrice(s) {
  const t = (s || '').replace(/[^0-9,\.]/g, '').replace('.', ',');
  const parts = t.split(',');
  return { int: parts[0] || '0', cents: (parts[1] || '00').padEnd(2, '0').slice(0, 2) };
}
