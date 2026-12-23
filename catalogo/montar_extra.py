"""Monta catalogo/produtos-extra.json: produtos do segundo banco de fotos do cliente
(pasta com data.db e products/<código>.jpg) que podem ser achados pelo nome.

Uso: python3 catalogo/montar_extra.py <caminho do data.db>
Entram só produtos com foto na pasta. Os que já existem em produtos.json não são repetidos:
os códigos deles vão em "tambem", para a ferramenta saber que a segunda pasta também tem a foto.
"""
import collections, json, os, re, sqlite3, sys, unicodedata
D = os.path.dirname(os.path.abspath(__file__))
QTD = re.compile(r'(\d+(?:[.,]\d+)?\s?(?:kg|g|mg|ml|l|lt|litros?|un|unidades?|m)\b(?:\s?(?:com|c/)\s?\d+)?)', re.I)
KILO = re.compile(r'\s*\(?\bpreço por (?:quilo|kg)\b.*$', re.I)


def plain(s):
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()
    return ' ' + re.sub(r'[^a-z0-9]+', ' ', s).strip() + ' '


def reliable_brands(produtos):
    """Marcas que, quando aparecem no nome, são quase sempre a marca do produto (evita 'Natural', 'Casa'...)."""
    total = collections.Counter(plain(p['m']) for p in produtos if p['m'])
    label = {plain(p['m']): p['m'] for p in produtos if p['m']}
    brands = {b for b, n in total.items() if n >= 3 and len(b) > 4}
    longest = max(len(b.split()) for b in brands)
    seen, right = collections.Counter(), collections.Counter()
    for p in produtos:
        for b in phrases(plain(p['n']), longest) & brands:
            seen[b] += 1
            right[b] += b == plain(p['m'])
    return {b: label[b] for b in brands if seen[b] >= 3 and right[b] / seen[b] >= .9}, longest


def phrases(text, longest):
    w = text.split()
    return {' ' + ' '.join(w[i:i + n]) + ' ' for n in range(1, longest + 1) for i in range(len(w) - n + 1)}


def main(db):
    base = json.load(open(os.path.join(D, 'produtos.json'), encoding='utf-8'))['produtos']
    codes = {p['c'].lstrip('0'): p['c'] for p in base}
    brands, longest = reliable_brands(base)
    con = sqlite3.connect(f'file:{db}?mode=ro&immutable=1', uri=True)
    rows, both, seen = [], [], set()
    # image_url fora de /products/ é foto ilustrativa genérica, não é a foto do produto
    for code, name in con.execute("select barcode, display_name from products where image_url like '/products/%' order by rowid"):
        key = code.lstrip('0')
        if key in seen: continue
        seen.add(key)
        if key in codes:
            both.append(codes[key]); continue
        name = re.sub(r'\s+', ' ', name).strip()
        kilo = KILO.search(name)
        name = re.sub(r'(?<!\d)\s+un$', '', KILO.sub('', name))
        m = QTD.findall(name)
        found = phrases(plain(name), longest) & brands.keys()
        q = re.sub(r'(\d)\s+(?=[a-zA-Z])', r'\1', m[-1]).lower() if m else 'kg' if kilo else ''
        rows.append(dict(c=code, n=name[:100], m=brands[max(found, key=len)] if found else '', q=q))
    json.dump({'fonte': 'Segundo banco de fotos do cliente', 'produtos': rows, 'tambem': both},
              open(os.path.join(D, 'produtos-extra.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(rows), 'produtos novos;', len(both), 'já estavam no banco;', sum(bool(r['m']) for r in rows), 'com marca')


if __name__ == '__main__':
    main(sys.argv[1])
