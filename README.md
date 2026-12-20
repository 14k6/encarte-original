# Encarte Studio Pro · v2

Abra `dist/encarte-studio-pro.html` no Chrome ou Edge. Funciona offline, sem instalar nada.

## Como ele lê a arte
1. Reduz a arte para 360 px de largura e descobre a **cor real do papel** da arte (o tom claro e neutro mais frequente: branco, gelo, creme).
   Um pixel é "livre" se tem essa cor **e** a região em volta é lisa (sem textura). Roda também o leitor clássico de branco e fica o que achar mais área útil.
2. Limpa o ruído (abertura morfológica) e descarta manchas pequenas (letras brancas, reflexos).
3. Procura o **maior retângulo livre**, guarda, e repete. Assim acha **várias áreas** (ex.: painel recortado por um logo, banner com obstáculos).
4. Aplica a margem de segurança (padrão 2% do menor lado da arte).

Mostra uma **nota de certeza**. Se estiver baixa, pede para você conferir ou marcar.

Selecionar à mão: **arraste sobre a arte**. A seleção encaixa sozinha na borda da área livre de dentro dela, e os produtos já entram. Ctrl+Z desfaz.

Subir arte: botão, arrastar o arquivo para o centro, ou colar com Ctrl+V.

Três modos:
- **Automático (branco)**: o padrão.
- **Varinha**: você clica dentro da área e ele cresce a região a partir do clique. Serve para artes com textura, neve ou moldura.
- **Cor escolhida**: para painéis que não são brancos (creme, colorido). Tem conta-gotas.

As áreas podem ser arrastadas, redimensionadas, apagadas ou desenhadas à mão.

## Como diagrama
- Calcula quantos itens cabem **legíveis** em cada área (tamanho Grandes / Médios / Compactos) ou usa um número fixo por página.
- Para cada página testa todas as grades (colunas × linhas) e escolhe a que deixa os cartões maiores e com menos sobra.
- Cartão vertical (foto em cima) ou horizontal (foto ao lado), conforme o espaço.
- **Destaque ★** ocupa o espaço de 4 itens (2×2) e vai para o topo.
- O que não cabe vira página nova sozinho. A última linha incompleta fica centralizada.
- Nome em até 2 linhas, com a fonte diminuindo para caber. Preço nunca quebra.

## Produtos
- Formulário, colar lista do Excel (Nome ; Unidade ; De ; Por), ou arrastar várias fotos (1 produto por foto).
- Foto: tira o fundo branco automaticamente e corta as sobras para o produto aparecer maior.

## Banco de produtos (fotos automáticas)
- `catalogo/produtos.json`: 28 mil produtos vendidos no Brasil (código de barras, nome, marca, peso, categoria e foto), vindos do **Open Food Facts** (dados ODbL, fotos CC BY-SA, uso comercial permitido com crédito).
- Ao **colar a lista**, cada linha é procurada no banco pelo nome + marca + peso (ou pelo código de barras). Se achar com segurança, a foto entra sozinha, já sem fundo. Na dúvida ele **não** vincula (melhor sem foto do que foto errada).
- No formulário, a busca 🔎 mostra as opções com foto para escolher na mão. "Buscar fotos no banco para quem está sem foto" tenta de novo para a lista inteira.
- As fotos são baixadas da internet na hora (images.openfoodfacts.org). Para atualizar o banco: baixe o dump `en.openfoodfacts.org.products.csv.gz`, filtre o Brasil e rode `python3 catalogo/montar_catalogo.py br.csv`, depois `python3 src/build.py`.

## Exportar e salvar
- "Baixar página" / "Baixar todas": PNG no tamanho real da arte.
- O trabalho fica salvo no navegador. "Salvar projeto" baixa um .json para abrir depois.

## Código
- `src/app.html`: código da ferramenta (HTML + JS puro, sem dependências).
- `src/build.py`: junta as artes de `assets/temas/` e as fontes de `src/fonts/` em `dist/encarte-studio-pro.html`. Rode `python3 src/build.py` (precisa de Python 3 + Pillow).
- `assets/algoritmo-grade-prototipo.js`: algoritmo do protótipo anterior, só para referência.
