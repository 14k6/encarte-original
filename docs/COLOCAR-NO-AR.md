# Colocar o Encarte Studio no ar (Fase 1)

Leva uns 30 minutos. Tudo nos planos grátis. Você só copia e cola chaves; nada de programar.

## Como as peças se encaixam

| Peça | Serviço | Pasta no repositório |
|---|---|---|
| Site (o editor) | Cloudflare Pages | `src/app.html`, `web/`, montado por `src/build_web.py` |
| Fotos do catálogo (28 mil) | Cloudflare R2 | `catalogo/imagens/`, enviadas por `scripts/enviar_fotos_r2.py` |
| Login, banco e endpoints | Supabase | `supabase/migrations/0001_plataforma.sql` |
| Catálogo no banco | Supabase | `scripts/carregar_catalogo.py` |
| Publicação automática | GitHub Actions | `.github/workflows/` |

## 1. Supabase (login e banco)

1. Crie a conta em https://supabase.com e clique em **New project**. Nome: `encarte`. Região: **South America (São Paulo)**. Guarde a senha do banco.
2. No menu da esquerda, abra **SQL Editor**, clique em **New query**, cole todo o arquivo `supabase/migrations/0001_plataforma.sql` e clique em **Run**. Deve aparecer "Success".
3. Em **Authentication > URL Configuration**, coloque em **Site URL** o endereço do site (passo 3, algo como `https://encarte-studio.pages.dev`). Volte aqui depois se ainda não tiver.
4. Em **Project Settings > API** (ou **Data API / API Keys**), copie:
   - **Project URL** → vai virar `SUPABASE_URL`
   - **anon public** (ou "publishable") → `SUPABASE_ANON_KEY` (pode ficar público, as regras do banco protegem os dados)
   - **service_role** (ou "secret") → `SUPABASE_SERVICE_ROLE_KEY` (**secreta**, nunca cole em lugar público)

## 2. Cloudflare R2 (fotos)

1. Crie a conta em https://dash.cloudflare.com/sign-up.
2. Menu **R2 Object Storage** > ative o R2 (pede cartão, mas até 10 GB é grátis; as fotos ocupam menos de 1 GB).
3. **Create bucket** com o nome `encarte-fotos`.
4. Dentro do bucket, **Settings > Public access > R2.dev subdomain > Allow**. Copie o endereço `https://pub-....r2.dev` → `IMG_BASE`.
5. Na página do R2, **Manage R2 API Tokens > Create API token**, permissão **Object Read & Write**, só no bucket `encarte-fotos`. Copie **Access Key ID** → `R2_ACCESS_KEY_ID` e **Secret Access Key** → `R2_SECRET_ACCESS_KEY`.
6. O **Account ID** aparece na lateral direita da página inicial da Cloudflare → `R2_ACCOUNT_ID` e também `CLOUDFLARE_ACCOUNT_ID`.

## 3. Cloudflare Pages (site)

1. Em **My Profile > API Tokens > Create Token**, use o modelo **Edit Cloudflare Workers** (inclui Pages). Copie o token → `CLOUDFLARE_API_TOKEN`.
2. O site é criado sozinho na primeira publicação com o nome `encarte-studio` e fica em `https://encarte-studio.pages.dev`. Para outro nome, crie a variável `CF_PAGES_PROJECT`.

## 4. Colar as chaves no GitHub

No repositório, **Settings > Secrets and variables > Actions**.

Aba **Secrets** (ficam escondidos):
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Aba **Variables**:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `IMG_BASE`

## 5. Ligar

1. Aba **Actions** > **Carregar fotos e catálogo** > **Run workflow**. Demora uns 10 a 20 minutos na primeira vez.
2. Aba **Actions** > **Publicar site** > **Run workflow**. Depois disso, toda mudança na `main` publica sozinha.
3. Abra `https://encarte-studio.pages.dev`, clique em **Entrar > Criar conta**. Confirme o e-mail e pronto: o que você editar é salvo na nuvem. **Meus encartes** lista, abre, renomeia e apaga.

## Endpoints disponíveis

Todos em `SUPABASE_URL`, com o cabeçalho `apikey: <anon>` e, quando logado, `Authorization: Bearer <token do login>`. Cada loja só enxerga os próprios dados (regras no banco).

| O quê | Chamada |
|---|---|
| Buscar no catálogo | `POST /rest/v1/rpc/buscar_catalogo` com `{"q": "coca 2l", "limite": 20}` |
| Criar loja (primeiro login) | `POST /rest/v1/rpc/criar_loja` com `{"nome": "Mercado Central"}` |
| Listar encartes | `GET /rest/v1/encartes?select=id,nome,atualizado_em&order=atualizado_em.desc` |
| Abrir / salvar / apagar encarte | `GET`, `POST`, `PATCH`, `DELETE` em `/rest/v1/encartes` |
| Campanhas, produtos da loja, artes | `/rest/v1/campanhas`, `/rest/v1/produtos_loja`, `/rest/v1/artes` |
| Enviar imagem da loja | `POST /storage/v1/object/arquivos/<id da loja>/<nome>` |

## Testar sem nuvem

`python3 src/build_web.py` gera a pasta `site/`. Rode `cd site && python3 -m http.server 8000` e abra http://localhost:8000. Sem as variáveis, o site funciona só com salvamento no navegador, como a versão offline.
