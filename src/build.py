import base64, json, io, sys
from PIL import Image
import os; D=os.path.dirname(os.path.abspath(__file__)); F=D+'/fonts/'; A=os.path.join(D,'..','assets','temas')+'/'
def b64(p): return base64.b64encode(open(p,'rb').read()).decode()
def uri(p): return 'data:image/jpeg;base64,'+b64(p)
def thumb(p):
    im=Image.open(p).convert('RGB'); im.thumbnail((90,90)); b=io.BytesIO(); im.save(b,'JPEG',quality=70); return 'data:image/jpeg;base64,'+base64.b64encode(b.getvalue()).decode()
themes=[
 dict(nome='Copa de Ofertas',cor='#C1121F',thumb=thumb(A+'copa-feed.jpg'),formatos={'Feed':uri(A+'copa-feed.jpg'),'Story':uri(A+'copa-story.jpg'),'Banner mobile':uri(A+'copa-banner-mobile.jpg'),'Banner site':uri(A+'copa-banner-site.jpg')}),
 dict(nome='Verdemar',cor='#1D4ED8',thumb=thumb(A+'verdemar-feed.jpg'),formatos={'Feed':uri(A+'verdemar-feed.jpg')}),
 dict(nome='Saudáveis',cor='#0B7A3B',thumb=thumb(A+'saudaveis-feed.jpg'),formatos={'Feed':uri(A+'saudaveis-feed.jpg')}),
 dict(nome='72H Bombásticas',cor='#E85D04',thumb=thumb(A+'72h-story.jpg'),formatos={'Story':uri(A+'72h-story.jpg')}),
]
s=open(D+'/app.html',encoding='utf-8').read()
s=s.replace('__ANTON__',b64(F+'anton-latin.woff2')).replace('__ARCHIVO__',b64(F+'archivo-latin.woff2'))
s=s.replace('__ARIMO400__',b64(F+'arimo-latin-400-normal.woff2')).replace('__ARIMO700__',b64(F+'arimo-latin-700-normal.woff2'))
s=s.replace('/*__MODELOS__*/',open(D+'/modelos.js',encoding='utf-8').read())
s=s.replace('__THEMES__',json.dumps(themes,ensure_ascii=False))
cat=os.path.join(D,'..','catalogo','produtos.json')
s=s.replace('__CATALOGO__',open(cat,encoding='utf-8').read() if os.path.exists(cat) else '{"produtos":[]}')
extra=os.path.join(D,'..','catalogo','produtos-extra.json')
s=s.replace('__CATALOGO_EXTRA__',open(extra,encoding='utf-8').read() if os.path.exists(extra) else '{}')
ia=os.path.join(D,'vendor','recorte-ia.js')
s=s.replace('/*__RECORTE_IA__*/',open(ia,encoding='utf-8').read() if os.path.exists(ia) else '')
out=sys.argv[1] if len(sys.argv)>1 else os.path.join(D,'..','dist','encarte-studio-pro.html')
open(out,'w',encoding='utf-8').write(s); print(out,len(s))
