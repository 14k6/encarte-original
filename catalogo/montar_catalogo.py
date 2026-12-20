"""Monta o banco de produtos a partir do Open Food Facts (dados abertos, ODbL; fotos CC BY-SA).

Uso: python3 montar_catalogo.py br.csv  ->  produtos.json
O br.csv sai do dump oficial (en.openfoodfacts.org.products.csv.gz) filtrado para Brasil.
"""
import csv, json, re, sys, os
D = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(D, 'produtos.json')
PFX = 'https://images.openfoodfacts.org/images/products/'
rows = []
seen = set()
for r in csv.DictReader(open(src, encoding='utf-8')):
    code, nome, img = r['code'].strip(), re.sub(r'\s+', ' ', r['product_name']).strip(), r['image_url'].strip()
    if not code or not nome or not img.startswith(PFX) or code in seen: continue
    br = code.startswith(('789', '790'))
    if not br and 'en:brazil' not in r['countries_tags']: continue
    seen.add(code)
    marca = r['brands'].split(',')[0].strip()
    qtd = re.sub(r'\s+', ' ', r['quantity']).strip()[:20]
    cat = (r['main_category'] or '').split(':')[-1].replace('-', ' ')[:40]
    rows.append(dict(c=code, n=nome[:90], m=marca[:40], q=qtd, k=cat, i=img[len(PFX):], s=int(r['unique_scans_n'] or 0) + (1000 if br else 0)))
rows.sort(key=lambda x: -x['s'])
for x in rows: del x['s']
json.dump({'fonte': 'Open Food Facts (openfoodfacts.org) · dados ODbL · fotos CC BY-SA', 'img': PFX, 'produtos': rows},
          open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(out, len(rows), os.path.getsize(out))
