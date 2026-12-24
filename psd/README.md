# Arte do Photoshop (PSD) no Encarte

Abre o PSD, a pessoa arrasta a área onde os itens entram e o programa repete o padrão dos produtos que estão ali
(quadro, foto, nome e preço) com os itens da lista. A área fica guardada em Meus modelos.

| Arquivo | O que é |
| --- | --- |
| `encarte-psd/` | Programa em Rust que usa o PhotoCraft para ler as camadas e desenhar a arte sem os produtos |
| `photocraft-workspace.patch` | Ajuste no `Cargo.toml` do PhotoCraft (commit `794d96ce`) |
| `leitor.js` | Roda o programa acima no navegador, fora da tela principal |
| `montar.sh` | Compila e gera `leitor-psd.js` (13 MB, fora do repositório) |
| `editor.js` | Marcação da área, reconhecimento dos produtos e montagem do modelo |
| `aplicar.py` | Coloca tudo no `encarte-studio-pro.html` do computador |
| `gerar-testes.js` | Cria quatro PSDs de teste |

O editor do computador (`encarte-studio-pro.html`) não está neste repositório: `aplicar.py` parte da cópia mais nova dele
e para se algum trecho esperado tiver mudado. `leitor-psd.js` vai em `assets\` e precisa constar na lista `Assets`
de `app\EncarteStudio.cs`.

PhotoCraft: https://github.com/storytold/photocraft, licenças MIT e Apache-2.0.
