# Prompts: dúvida e prova

Cinco prompts para fazer um changelog em vídeo com o Launch Studio. Foram escritos para esta peça e servem para outras: troque o
que está entre colchetes.

A ideia do conjunto é tratar o vídeo como uma discussão com alguém cético. Cada prompt entrega uma peça do caso, e o último tenta
derrubá-lo.

---

## 1. Achar a afirmação

```text
Leia o código e o changelog de [recurso] em [pasta do projeto].

Escreva cinco afirmações sobre ele. Cada uma precisa:
- caber em sete palavras;
- poder ser contestada por uma pessoa sensata;
- ser verificável com algo que o produto já faz hoje.

Ao lado de cada uma, escreva a objeção mais forte que ela recebe e o arquivo ou a tela que responde à objeção.
Descarte as que continuariam verdadeiras se o nome do produto fosse trocado pelo de um concorrente.
Recomende uma e explique a escolha em duas frases.
```

**Nesta peça:** "Assistir não é revisar." A objeção é "eu sempre assisto antes de publicar".

## 2. Produzir a evidência

```text
A afirmação é: "[afirmação]".

Monte a menor situação real em que ela possa falhar ou se confirmar. Execute o produto de verdade nessa situação e
guarde a saída sem editar, em um arquivo que a composição possa importar.

Se a saída contrariar a afirmação, pare e me mostre. Não ajuste a situação até ela concordar.
Diga o que foi preparado de propósito, para isso ficar claro no roteiro.
```

**Nesta peça:** um rascunho com três defeitos plantados, medido antes e depois do conserto. As duas saídas estão em `laudo.json`.

## 3. Escrever as cenas como respostas

```text
Com a afirmação "[afirmação]" e a evidência em [arquivo], escreva as dúvidas que surgem na cabeça de quem assiste, na ordem em
que surgem. Pare quando a próxima dúvida for "o que eu faço agora?".

Para cada dúvida, defina uma cena:
- a resposta que aparece na tela, sem depender de som;
- a origem da prova (arquivo, comando ou tela);
- uma legenda de até catorze palavras, na língua do produto.

Corte a cena que não responde a nenhuma dúvida. Junte as que respondem à mesma.
O produto precisa aparecer até o quadro 90.
```

**Nesta peça:** seis dúvidas, listadas em `ROTEIRO.md`.

## 4. Dar tempo a cada resposta

```text
Transforme as cenas de [roteiro] em uma composição com o kit do Launch Studio.

1. Rode pnpm audio:beats na trilha e use fitMusic para o último ataque cair no fecho.
2. Comece cada cena em um item de music.bars. Dê mais compassos à cena que pede leitura, não à mais bonita.
3. Leia cada legenda em voz alta. Se não couber no tempo da cena, corte palavras antes de aumentar a cena.
4. Escolha a transição pela relação entre as cenas: aproximar para entrar no assunto, deslizar para mudar de lugar,
   dissolver para encerrar.
5. Use useFormat para redesenhar o layout em 9:16, em vez de encolher o de 16:9.

Cores e fontes vêm só da marca. Texto de interface vem só do arquivo de evidência.
```

## 5. Contestar o próprio vídeo

```text
Você não participou deste vídeo e desconfia dele. Rode pnpm audit:video em [composições] e abra todas as imagens.

Responda, com o número do quadro:
- Que frase na tela eu não consigo confirmar no código?
- Onde eu precisei voltar para entender?
- O que está cortado, quebrado em duas linhas ou pequeno demais para um celular?
- Sem som, que cena perde o sentido?
- Se eu tirar a cena mais fraca, faz falta?

Separe o que impede a publicação do que é melhoria. Não elogie. Conserte o que impede e meça de novo.
```

**Nesta peça:** a medição deu zero problemas na primeira vez, mas a leitura das imagens achou rótulos cortados na borda da folha,
um intervalo de tempo quebrado em duas linhas e o rascunho alto demais no vertical. É a tese do filme valendo nos dois
sentidos: medir também não substitui olhar.
