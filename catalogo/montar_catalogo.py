"""Monta o banco de produtos (catalogo/produtos.json + catalogo/imagens/<código>.webp).

Fonte: catálogo do Pão de Açúcar (fotos de estúdio, fundo transparente), coletado em
/tmp/pda/ (produtos.jsonl da busca, det/<id>.json com o EAN, img/<id>.webp com a foto em 600 px).
Uso: python3 montar_catalogo.py /tmp/pda
"""
import json, os, re, shutil, sys
D = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1]
IMG = os.path.join(D, 'imagens')
QTD = re.compile(r'(\d+(?:[.,]\d+)?\s?(?:kg|g|mg|ml|l|lt|litros?|un|unidades?|m)\b(?:\s?(?:com|c/)\s?\d+)?)', re.I)
rows, seen = [], set()
for line in open(os.path.join(src, 'produtos.jsonl'), encoding='utf-8'):
    p = json.loads(line)
    img = os.path.join(src, 'img', f"{p['id']}.webp")
    if not os.path.exists(img): continue
    try: det = json.load(open(os.path.join(src, 'det', f"{p['id']}.json")))
    except Exception: det = {}
    code = det.get('ean') or f"pa{p['id']}"
    if code in seen: continue
    seen.add(code)
    nome = re.sub(r'\s+', ' ', p['name']).strip()
    m = QTD.findall(nome)
    rows.append(dict(c=code, n=nome[:100], m=(p.get('brand') or '')[:40], q=re.sub(r'(\d)\s+(?=[a-zA-Z])', r'\1', m[-1]).lower() if m else '', _img=img))
os.makedirs(IMG, exist_ok=True)
keep = set()
for r in rows:
    dst = os.path.join(IMG, r['c'] + '.webp'); keep.add(os.path.basename(dst))
    if not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(r['_img']): shutil.copyfile(r['_img'], dst)
    del r['_img']
for f in os.listdir(IMG):
    if f not in keep: os.remove(os.path.join(IMG, f))
json.dump({'fonte': 'Catálogo Pão de Açúcar (fotos de estúdio)', 'produtos': rows},
          open(os.path.join(D, 'produtos.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'produtos')
