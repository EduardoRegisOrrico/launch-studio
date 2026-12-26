# Laudo: roteiro e storyboard

- **Composições:** `Example-Laudo` (16:9) e `Example-LaudoVertical` (9:16), 24,3 s a 30 fps
- **Produto:** o comando `pnpm audit:video` do próprio Launch Studio
- **Público:** quem edita um vídeo de lançamento e está prestes a publicar
- **Prompts:** [`PROMPTS.md`](./PROMPTS.md)

## Tese

> Assistir não é revisar.

Quem fez o vídeo já sabe o que vai aparecer e completa os buracos de cabeça. A peça não explica isso: ela faz o público
passar pela mesma situação e depois mostra o que ele deixou escapar.

## Filmes estudados

Só a estrutura foi aproveitada. Nenhuma imagem desses filmes entra na peça.

| Filme | O que a peça aproveita |
|---|---|
| [Linear Diffs](https://lowkey.so/linear/diffs) | Contar uma ferramenta de revisão só com interface, legenda e música |
| [Interfere](https://lowkey.so/interfere/launch) | Ir do sintoma à causa e ao estado resolvido |
| [Ask Attio](https://lowkey.so/attio/ask-attio) | Um comando digitado como gesto principal |
| [Lowkey](https://lowkey.so/lowkey/launch) | Um player dentro do filme |

## Storyboard

Cada cena existe para responder a uma dúvida. Os quadros vêm de `fitMusic().bars`.

| Cena | Quadros | Dúvida de quem assiste | Resposta na tela | De onde vem a prova | Legenda |
|---|---|---|---|---|---|
| Tese | 0–50 | "Por que eu pararia aqui?" | A frase inteira, legível desde o quadro 0 | Nenhuma: é a afirmação a provar | Assistir não é revisar. |
| Rascunho | 50–230 | "Mas eu assisto antes de publicar." | O rascunho toca uma vez, em tempo real, com barra de reprodução | `Rascunho.tsx`, com três defeitos plantados | Você assiste ao rascunho. Parece pronto. / Viu os três defeitos? |
| Medição | 230–350 | "Que defeitos?" | O comando é digitado e a resposta aparece | `laudo.json`, saída literal | O comando compara quadro por quadro. |
| Folha, apontada | 350–530 | "Onde?" | A luz para em cada trecho da folha de quadros | As mesmas miniaturas e os mesmos tempos do relatório | Abre no vazio: a miniatura sai em branco. / No meio, a tela fica sem nada. / Depois, quase dois segundos parados. |
| Folha, refeita | 530–620 | "E depois do conserto?" | As miniaturas trocam na ordem do vídeo e o relatório sai limpo | Segunda execução do comando | Conserte os três e meça de novo. |
| Fecho | 620–730 | "O que eu faço agora?" | O comando para digitar | — | Meça antes de publicar. |

## Os três defeitos

| Defeito plantado | O que o comando respondeu | Conserto |
|---|---|---|
| O título entra tarde | `Frame 0 is empty until f16.` | Atraso negativo no título |
| O título sai antes de o cartão chegar | `Empty screen f57–f74 (1.9–2.47s).` | O cartão entra enquanto o título sai |
| O cartão fica imóvel | `Nothing moves for 1.93s at f91–f148 (3.03–4.93s).` | Aproximação lenta e giro mais cedo |

## Som

- A trilha é a música livre do vídeo de exemplo (`starter-song.mp3`), cortada por `fitMusic` para terminar no fecho.
- Os efeitos são só os da paleta do estúdio (`SfxTrack`): teclas durante a digitação, um clique ao enviar, um toque por
  problema apontado e um sino quando o relatório sai limpo.

## Refazer a prova

O texto do terminal não é escrito à mão. Se `Rascunho.tsx` mudar:

```bash
pnpm audit:video Example-LaudoRascunho
pnpm audit:video Example-LaudoCorrigido
```

Depois, copie `target`, `fps`, `frames`, `durationSec` e `problems` de cada `out/audit/<id>/report.json` para `laudo.json`. Se os
trechos com defeito mudarem de lugar, ajuste também as regiões em `FolhaScene`, as legendas e a tabela acima.
