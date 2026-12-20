# Envia catalogo/produtos.json para a tabela catalogo_produtos do Supabase (atualiza o que já existe).
# Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 scripts/carregar_catalogo.py
# A chave service_role é secreta: use só aqui ou nos segredos do GitHub, nunca no site.
import json, os, sys, time, urllib.request, urllib.error

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
URL = os.environ.get('SUPABASE_URL', '').rstrip('/')
KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
if not URL or not KEY: sys.exit('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.')

cat = json.load(open(os.path.join(R, 'catalogo', 'produtos.json'), encoding='utf-8'))
fotos = set(os.listdir(os.path.join(R, 'catalogo', 'imagens'))) if os.path.isdir(os.path.join(R, 'catalogo', 'imagens')) else set()
linhas, vistos = [], set()
for p in cat['produtos']:
    if not p.get('c') or p['c'] in vistos: continue
    vistos.add(p['c'])
    arq = p['c'] + '.jpg'
    foto = arq if arq in fotos else (cat['img'] + p['i'] if p.get('i') else '')
    linhas.append({'ean': p['c'], 'nome': p.get('n') or p['c'], 'marca': p.get('m') or '', 'peso': p.get('q') or '', 'categoria': p.get('k') or '', 'foto': foto})

def enviar(lote, tentativa=1):
    req = urllib.request.Request(URL + '/rest/v1/catalogo_produtos?on_conflict=ean', data=json.dumps(lote).encode(), method='POST', headers={
        'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'})
    try:
        urllib.request.urlopen(req, timeout=120).read()
    except urllib.error.HTTPError as e:
        if e.code >= 500 and tentativa < 4: time.sleep(2 * tentativa); return enviar(lote, tentativa + 1)
        sys.exit(f'Erro {e.code}: {e.read().decode()[:500]}')
    except urllib.error.URLError:
        if tentativa < 4: time.sleep(2 * tentativa); return enviar(lote, tentativa + 1)
        raise

T = 1000
for i in range(0, len(linhas), T):
    enviar(linhas[i:i + T]); print(f'{min(i + T, len(linhas))}/{len(linhas)}', flush=True)
print('Catálogo carregado.')
