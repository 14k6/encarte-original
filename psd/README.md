# Arte do Photoshop (PSD) no Encarte

Abre o PSD, reconhece sozinho os produtos com preço e monta a arte editável: clicar em um produto troca foto, nome e
preço, e a lista entra repetindo o mesmo padrão. Os textos da arte (endereço, telefone) mudam no painel. Marcar a área
à mão serve para corrigir o reconhecimento ou para artes sem produtos. Tudo fica guardado em Meus modelos.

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
