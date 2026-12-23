# Encarte Studio Pro

Abra `dist/encarte-studio-pro.html` no Chrome ou Edge. Funciona offline, sem instalar nada.

## Como começa

Na primeira vez, a ferramenta abre pedindo a arte do encarte: escolha a imagem, arraste o arquivo ou cole com Ctrl+V. Ela encontra as áreas livres e já diagrama. Também dá para começar com uma das artes prontas ou com o modelo da loja, sem arte.

O trabalho fica salvo sozinho no navegador (IndexedDB), com arte e fotos, sem o limite de 5 MB do armazenamento antigo. Para levar para outro computador, use **Salvar projeto**.

Quando os produtos passam de uma página, eles são divididos por igual: 13 itens com 12 por página viram 7 + 6, e não 12 + 1.

## Diagramação inteligente

- **Encaixe na forma real da área:** a área não precisa ser um retângulo. A ferramenta mede, casa por casa, se o espaço está livre e pula só as casas onde a arte tem um enfeite (xícara, corneta, logo). Dá para desligar em Arte e layout → Diagramação.
- **Fotos equilibradas:** a ferramenta mede quanto da foto é produto de verdade. Uma caixa não fica gigante do lado de uma garrafa.
- **Destaque automático:** as ofertas com maior desconto (pelo menos 15%) viram destaque e ganham um selo de "-X%". Uma a cada 8 produtos. Se você marcar ★ à mão, vale só a sua escolha.
- **Faixa da loja na sua arte:** se você preencher a aba Minha loja (logo, nome, validade, contato), uma faixa com esses dados entra na base da área branca, sem cobrir avisos que a arte já tem. Se houver bebida alcoólica na página, a faixa leva o aviso "Beba com moderação".

- **Planilha do Excel:** em Ofertas > Abrir ou colar planilha, escolha o .xlsx (ou .csv). A ferramenta lê o arquivo no próprio computador, deixa escolher a aba (abre na última semana) e acha sozinha as colunas de nome, código de barras e preço. Com dois preços, o maior vira "De". Ela ignora linhas de título e de marca, tira peso, "leve X pague Y", sabores e "exceto..." do nome, puxa a foto pelo código de barras e aplica a validade do título (ex.: "24/12 A 27/12"). Tudo passa pela tabela de revisão antes de entrar.
- **Seções por categoria:** cada produto ganha uma seção (Hortifruti, Açougue, Frios e laticínios, Bebidas, Padaria, Mercearia, Limpeza, Higiene), adivinhada pelo nome ou escolhida no formulário. Com "Separar por seção" ligado, os itens da mesma seção ficam juntos e o primeiro de cada uma leva uma pílula colorida.
- **Preço e nome como nos encartes de verdade:** KG ou UN aparece embaixo dos centavos quando o peso é "kg" ou "un". O nome fica curto em negrito e a linha cinza mostra marca e embalagem (a marca vem sozinha do banco de fotos).
- **Recortar com IA:** no formulário do produto, o botão ✨ Recortar com IA tira o fundo de fotos com cenário, mão ou sombra. Roda no seu computador, sem internet (cerca de 3 s por foto), e tem Desfazer. Para fundo branco liso, o recorte automático de sempre costuma ser melhor. Modelo U2-Netp (Apache-2.0) com ONNX Runtime Web (MIT); licenças em `src/vendor/licencas/`.

## Modelos editáveis a partir de SVG (Canva)

Suba um `.svg` (ou um `.zip` com vários) no mesmo lugar da arte. A ferramenta reconhece, em cada caixa, a **foto**, o **nome** e o **preço** (com etiqueta), tira tudo isso do fundo e cria um modelo editável. O que já estava no arquivo entra na lista de ofertas.

- **Trocar a semana:** abra a planilha ou edite a lista. Os produtos entram nos campos, na ordem da lista. O que passa do total de campos abre outra página do modelo.
- **Editar os campos:** em Arte e layout → Modelo, marque "Editar os campos na arte". Arraste, redimensione, mude cor, tamanho e etiqueta. O número move o campo inteiro. Delete exclui e Ctrl+Z desfaz.
- **Validade:** textos da arte como "Ofertas válidas até..." usam as datas de Minha loja (ou da planilha).
- **Meus modelos:** ficam salvos neste navegador. O `+` junta outro modelo como página do que está aberto. "Salvar projeto" leva o modelo junto.
- **Limites:** `.psd` não abre direto; exporte em SVG. Letra desenhada é lida nas fontes Arimo/Arial, Archivo e Anton; outras fontes podem ficar no fundo, sem virar campo. Texto vivo (`<text>`) é lido em qualquer fonte. SVG sem preço vira arte de fundo comum.
- Código em `src/modelos.js`. Fonte Arimo com licença OFL em `src/fonts/arimo-OFL.txt`.

## Campanha da semana

1. Em **Minha loja**, personalize o modelo com nome, logotipo, cor, título, validade e contato. A prévia alterna entre Feed e Story. Para projetos com outra arte, use **Usar modelo da loja** para aplicar a identidade.
2. Em **Ofertas → Colar planilha**, cole do Excel ou separe com ponto e vírgula. São aceitas as colunas `Nome;Por`, `Nome;Unidade;Por` e `Nome;Unidade;De;Por`. Deixe o campo De vazio quando não houver preço anterior.
3. Clique em **Conferir linhas**. Corrija erros na tabela e aplique a lista. **Atualizar e incluir** mantém os itens ausentes. **Substituir lista** remove os ausentes. Ambos reaproveitam foto e destaque quando existe uma única correspondência por nome e unidade na lista atual.
4. Use **Revisar preços** para editar o lote. Preços precisam ser positivos. Quando informado, o preço anterior deve superar a oferta. Para milhares, escreva `1.234,56` ou `1234,56`.
5. Baixe as páginas em PNG ou abra **Texto para WhatsApp** e copie a mensagem com todas as ofertas. Guarde o JSON em **Salvar projeto** para retomar a campanha.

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
- **Segunda pasta de fotos:** em Ofertas, o botão **📁 Segunda pasta de fotos** abre outra pasta com fotos nomeadas pelo código de barras (jpg, png ou webp). As duas são usadas juntas; se a mesma foto existe nas duas, vale a da primeira. Nada é copiado nem alterado na pasta.
- `catalogo/produtos-extra.json`: nome, marca e peso dos 24.331 produtos que só têm foto na segunda pasta. Só são sugeridos quando ela está aberta. Para refazer: `python3 catalogo/montar_extra.py <data.db da pasta>`, depois `python3 src/build.py`. Fotos cujo código não está em nenhum catálogo podem ser usadas colando o código de barras; o nome precisa ser escrito.
- `catalogo/produtos.json`: 28 mil produtos vendidos no Brasil (código de barras, nome, marca, peso, categoria e foto), vindos do **Open Food Facts** (dados ODbL, fotos CC BY-SA, uso comercial permitido com crédito).
- Ao **colar a lista**, cada linha é procurada no banco pelo nome + marca + peso (ou pelo código de barras). Se achar com segurança, a foto entra sozinha, já sem fundo. Na dúvida ele **não** vincula (melhor sem foto do que foto errada).
- No formulário, ao digitar o nome aparecem os produtos do banco com foto (corrige erro de digitação: "cocq cola 2l" acha a Coca-Cola 2 L comum). Enter ou clique aplica nome, peso e foto. Versões como zero, light, kit e retornável só aparecem primeiro se você digitar.
- No "Colar planilha", a coluna Revisão já mostra qual produto do banco foi achado antes de aplicar, e os nomes digitados com erro são corrigidos. "Buscar fotos no banco para quem está sem foto" tenta de novo para a lista inteira.
- As fotos ficam em `catalogo/imagens/<código de barras>.jpg` (28 mil, 400 px). O site puxa daqui pelo GitHub e, se faltar, do images.openfoodfacts.org. Para atualizar o banco: baixe o dump `en.openfoodfacts.org.products.csv.gz`, filtre o Brasil e rode `python3 catalogo/montar_catalogo.py br.csv`, depois `python3 src/build.py`.

## Exportar e salvar
- "Baixar página" / "Baixar todas": PNG no tamanho real da arte.
- O trabalho fica salvo no navegador. "Salvar projeto" baixa um .json para abrir depois.

## Código
- `src/app.html`: código da ferramenta (HTML + JS puro, sem dependências).
- `src/modelos.js`: leitura de SVG e modelos editáveis; o `build.py` junta no HTML.
- `src/build.py`: junta as artes de `assets/temas/` e as fontes de `src/fonts/` em `dist/encarte-studio-pro.html`. Rode `python3 src/build.py` (precisa de Python 3 + Pillow).
- `assets/algoritmo-grade-prototipo.js`: algoritmo do protótipo anterior, só para referência.
