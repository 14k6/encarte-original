# Envia as fotos de catalogo/imagens para o bucket do Cloudflare R2 e libera o acesso pelo site (CORS).
# Uso: pip install boto3
#      R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... R2_BUCKET=encarte-fotos python3 scripts/enviar_fotos_r2.py
# Pula as fotos que já estão lá com o mesmo tamanho, então pode rodar de novo sem custo.
import os, sys
from concurrent.futures import ThreadPoolExecutor
import boto3
from botocore.config import Config

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PASTA = os.path.join(R, 'catalogo', 'imagens')
conta, chave, segredo = (os.environ.get(k, '') for k in ('R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'))
BUCKET = os.environ.get('R2_BUCKET', 'encarte-fotos')
if not (conta and chave and segredo): sys.exit('Defina R2_ACCOUNT_ID, R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY.')

s3 = boto3.client('s3', endpoint_url=f'https://{conta}.r2.cloudflarestorage.com', aws_access_key_id=chave,
                  aws_secret_access_key=segredo, region_name='auto', config=Config(retries={'max_attempts': 8, 'mode': 'adaptive'}, max_pool_connections=32))

# o PNG exportado só funciona se o navegador puder ler a foto de outro endereço
s3.put_bucket_cors(Bucket=BUCKET, CORSConfiguration={'CORSRules': [{'AllowedOrigins': ['*'], 'AllowedMethods': ['GET', 'HEAD'], 'AllowedHeaders': ['*'], 'MaxAgeSeconds': 86400}]})

existentes = {}
for pagina in s3.get_paginator('list_objects_v2').paginate(Bucket=BUCKET):
    for o in pagina.get('Contents', []): existentes[o['Key']] = o['Size']

arquivos = sorted(f for f in os.listdir(PASTA) if f.endswith('.jpg'))
faltam = [f for f in arquivos if existentes.get(f) != os.path.getsize(os.path.join(PASTA, f))]
print(f'{len(arquivos)} fotos, {len(arquivos) - len(faltam)} já no R2, enviando {len(faltam)}.', flush=True)

def enviar(f):
    s3.upload_file(os.path.join(PASTA, f), BUCKET, f, ExtraArgs={'ContentType': 'image/jpeg', 'CacheControl': 'public, max-age=31536000, immutable'})

feitos = 0
with ThreadPoolExecutor(16) as ex:
    for _ in ex.map(enviar, faltam):
        feitos += 1
        if feitos % 1000 == 0: print(f'{feitos}/{len(faltam)}', flush=True)
print('Fotos no R2.')
