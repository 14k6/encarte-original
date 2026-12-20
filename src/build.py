# Versão offline: um único HTML com artes, fontes e catálogo embutidos.
# Uso: python3 src/build.py [saida.html]
import base64, json, os, sys
D = os.path.dirname(os.path.abspath(__file__)); F = D + '/fonts/'; A = os.path.join(D, '..', 'assets', 'temas') + '/'
def b64(p): return base64.b64encode(open(p, 'rb').read()).decode()
def uri(p): return 'data:image/jpeg;base64,' + b64(p)
temas = json.load(open(A + 'temas.json', encoding='utf-8'))
themes = [dict(nome=t['nome'], cor=t['cor'], thumb=uri(A + 'miniaturas/' + t['miniatura']),
               formatos={k: uri(A + v) for k, v in t['formatos'].items()}) for t in temas]
s = open(D + '/app.html', encoding='utf-8').read()
s = s.replace('__ANTON__', 'data:font/woff2;base64,' + b64(F + 'anton-latin.woff2')).replace('__ARCHIVO__', 'data:font/woff2;base64,' + b64(F + 'archivo-latin.woff2'))
s = s.replace('__THEMES__', json.dumps(themes, ensure_ascii=False))
cat = os.path.join(D, '..', 'catalogo', 'produtos.json')
s = s.replace('__CATALOGO__', open(cat, encoding='utf-8').read() if os.path.exists(cat) else '{"produtos":[]}')
s = s.replace('<!--__SCRIPTS_ANTES__-->', '').replace('<!--__SCRIPTS_DEPOIS__-->', '')
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(D, '..', 'dist', 'encarte-studio-pro.html')
open(out, 'w', encoding='utf-8').write(s); print(out, len(s))
