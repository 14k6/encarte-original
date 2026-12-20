# Versão site: gera a pasta site/ para publicar no Cloudflare Pages.
# Uso: python3 src/build_web.py [pasta_saida]
# Variáveis de ambiente (opcionais; sem elas o site funciona só com salvamento no navegador):
#   SUPABASE_URL, SUPABASE_ANON_KEY  -> login e encartes na nuvem
#   IMG_BASE                         -> endereço público das fotos do catálogo no R2 (terminando em /)
import json, os, shutil, sys

D = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(D, '..')
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'site'))
A = os.path.join(R, 'assets', 'temas')

if os.path.exists(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)
shutil.copytree(os.path.join(D, 'fonts'), os.path.join(OUT, 'fonts'))
shutil.copytree(A, os.path.join(OUT, 'temas'), ignore=shutil.ignore_patterns('temas.json'))
for nome in os.listdir(os.path.join(R, 'web')):
    src = os.path.join(R, 'web', nome)
    (shutil.copytree if os.path.isdir(src) else shutil.copy)(src, os.path.join(OUT, nome))

temas = json.load(open(os.path.join(A, 'temas.json'), encoding='utf-8'))
themes = [dict(nome=t['nome'], cor=t['cor'], thumb='temas/miniaturas/' + t['miniatura'],
               formatos={k: 'temas/' + v for k, v in t['formatos'].items()}) for t in temas]

cat = os.path.join(R, 'catalogo', 'produtos.json')
catalogo = open(cat, encoding='utf-8').read() if os.path.exists(cat) else '{"produtos":[]}'
open(os.path.join(OUT, 'catalogo.js'), 'w', encoding='utf-8').write('const CATALOGO = ' + catalogo.strip() + ';\n')

config = {
    'supabaseUrl': os.environ.get('SUPABASE_URL', '').strip().rstrip('/'),
    'supabaseAnonKey': os.environ.get('SUPABASE_ANON_KEY', '').strip(),
    'imgBase': os.environ.get('IMG_BASE', '').strip(),
}
if config['imgBase'] and not config['imgBase'].endswith('/'): config['imgBase'] += '/'
open(os.path.join(OUT, 'config.js'), 'w', encoding='utf-8').write('window.ENCARTE_CONFIG = ' + json.dumps(config) + ';\n')

s = open(os.path.join(D, 'app.html'), encoding='utf-8').read()
s = s.replace('__ANTON__', 'fonts/anton-latin.woff2').replace('__ARCHIVO__', 'fonts/archivo-latin.woff2')
s = s.replace('__THEMES__', json.dumps(themes, ensure_ascii=False))
s = s.replace('<script>const CATALOGO = __CATALOGO__;</script>', '<script src="catalogo.js"></script>')
s = s.replace('<!--__SCRIPTS_ANTES__-->', '<link rel="stylesheet" href="cloud.css">\n<script src="config.js"></script>')
s = s.replace('<!--__SCRIPTS_DEPOIS__-->', '<script src="vendor/supabase.js"></script>\n<script src="cloud.js"></script>')
assert '__' not in s.replace('__S', '').replace('__api', ''), 'sobrou marcador sem trocar'
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(s)
print(OUT, 'nuvem:', 'ligada' if config['supabaseUrl'] else 'desligada', '| fotos:', config['imgBase'] or 'GitHub')
