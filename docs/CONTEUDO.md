# Formato e padrão do conteúdo

## Arquivos
- `content/<curso>/course.json`
- `content/<curso>/<nivel>/unit-01/unit.json`
- `content/<curso>/<nivel>/unit-01/lesson-01.json`
- `content/<curso>/stories/<slug>.json` (ver [Histórias](#histórias))
- `content/<curso>/placement.json` (ver [Teste de nível](#teste-de-nível))

## Cursos
Cada par de idiomas é um curso próprio:

| pasta e `id` | `from` (idioma do aluno) | `locale` (idioma-alvo e voz) |
|---|---|---|
| `en` | `pt-BR` | `en-US` |
| `es-CO` | `pt-BR` | `es-CO` |
| `en-es` | `es-CO` | `en-US` |
| `pt-BR` | `es-CO` | `pt-BR` |

`<curso>` é um desses ids. `<nivel>` é `pre-a1`, `a1`, `a2`, `b1`, `b2` ou `c1`. UTF-8, 2 espaços, sem campos extras.

Um curso novo pode ficar em construção só com `course.json`, ou com unidades ainda sem `stories/` e sem `placement.json`: histórias e banco de nível são validados quando existem, e os cursos publicados seguem com todas as regras abaixo.

```json
// course.json
{ "id": "en", "title": "Inglês", "from": "pt-BR", "locale": "en-US", "levels": ["pre-a1", "a1"] }

// unit.json
{ "id": "en-pre-a1-u01", "course": "en", "level": "pre-a1", "order": 1,
  "title": "Primeiras conversas", "goal": "Cumprimentar e se apresentar.",
  "lessons": ["en-pre-a1-u01-l01"] }

// lesson-01.json
{ "id": "en-pre-a1-u01-l01", "unitId": "en-pre-a1-u01", "order": 1,
  "title": "Oi e tchau", "goal": "Cumprimentar e se despedir.",
  "minutes": 4, "review": "draft",
  "vocabulary": [{ "id": "en-hello", "target": "hello", "pt": "olá", "example": "Hello, Ana!", "examplePt": "Olá, Ana!" }],
  "steps": [] }
```

`review`: `draft`, `ai-reviewed` ou `native-reviewed`. Só uma pessoa nativa autoriza o último.

Os campos `pt` (vocabulário, passos e glossário) e `examplePt` continuam com esse nome por compatibilidade, mas significam **texto no idioma do aluno** (`from` do curso): português em `en` e `es-CO`, espanhol em `en-es` e `pt-BR`. Não renomeie esses campos. Enunciados, pistas e explicações também usam o idioma do aluno.

## Tipos de passo
Todo passo tem `id` (`s01`, `s02`...) e `type`. Exercícios têm `hint` (uma pista, sem entregar a resposta) e `explain` (por que a resposta é essa), em português.

| `type` | Campos próprios |
|---|---|
| `teach` | `target`, `pt`, `note?` |
| `tip` | `kind` (`gramatica`, `pronuncia`, `cultura`, `falso-cognato`), `title`, `body` (até 280 caracteres) |
| `dialogue` | `lines`: lista de `{ speaker, target, pt }` |
| `choose` | `prompt`, `options`: lista de `{ id, text }`, `answerId` |
| `listen` | `target`, `prompt`, `options`, `answerId` |
| `order` | `pt`, `tokens` (embaralhados), `answers`: lista de sequências aceitas |
| `type` | `pt`, `accepted`: lista de respostas aceitas |
| `match` | `pairs`: lista de 3 a 5 `{ target, pt }`, sem repetição |
| `speak` | `target`, `pt` |

`teach`, `tip` e `dialogue` não têm `hint` nem `explain`.

## Regras
- De 10 a 14 passos por lição: no máximo 2 `tip`, ao menos 1 `listen`, 1 `speak`, 1 `order` ou `type`, e 1 `dialogue`.
- De 5 a 8 palavras ou expressões novas. Nada é cobrado antes de ser ensinado na lição ou em anterior.
- Uma única resposta correta em `choose` e `listen`; posição da correta variada; alternativas plausíveis. Em `order` e `type`, liste todas as respostas naturais. Em `type`, a correção já aceita sozinha a contração inglesa (`I'm` por `I am`) e o `yo` ou `eu` a mais ou a menos no começo da oração, antes das formas de primeira pessoa mais comuns.
- A correção ignora maiúsculas, pontuação e espaços extras. Acentos e `ñ` importam para o ensino, mas a falta deles gera aviso, não erro.
- A última lição de cada unidade é revisão e não traz conteúdo novo.
- O título da unidade não se repete no curso: ele nomeia a parada na trilha e no leitor de tela.
- Texto de apoio no idioma do aluno, natural, situações adultas do dia a dia, sem estereótipos. Tudo original.

## Histórias
Um arquivo por história: `content/<curso>/stories/<slug>.json`, com slug em minúsculas, sem acento, com hífens. A tela mostra uma conversa em balões com o Flui ao lado, então o JSON leva só texto: sem HTML, cor, imagem ou posição.

```json
{ "id": "en-story-the-key", "course": "en", "level": "pre-a1", "fromUnitId": "en-pre-a1-u04",
  "title": { "target": "The key", "pt": "A chave" },
  "summary": "Nina procura a chave.", "minutes": 3, "review": "draft",
  "characters": [{ "id": "nina", "name": "Nina", "role": "Dona da chave" }],
  "glossary": [{ "target": "door", "pt": "porta" }],
  "scenes": [{ "id": "c01",
    "lines": [
      { "speaker": "narration", "target": "Nina is at the door.", "pt": "Nina está na porta." },
      { "speaker": "nina", "target": "Where's my key?", "pt": "Cadê a minha chave?" }],
    "question": { "id": "s01", "type": "choose", "prompt": "O que Nina procura?",
      "options": [{ "id": "a", "text": "A bolsa" }, { "id": "b", "text": "A chave" }],
      "answerId": "b", "hint": "Releia a pergunta dela.", "explain": "Key é chave." } }] }
```

| Campo | Regra |
|---|---|
| `id` | `<curso>-story-<slug>`. Não muda depois de publicada |
| `fromUnitId` | Unidade, do mesmo nível, depois da qual o aluno consegue ler |
| `speaker` | `id` de um personagem ou `narration`. Todo personagem tem ao menos uma fala |
| `say` | Opcional: o que o áudio pronuncia, só quando difere de `target` |
| `question` | Opcional em cada cena, ao menos uma na história. Passo `choose` ou `listen`, igual ao das lições, com `id` em sequência (`s01`, `s02`) |
| `glossary` | Até 10 palavras novas, que aparecem nas falas e não foram ensinadas até `fromUnitId` |

O `content:check` também recusa HTML em qualquer texto e `listen` com frase que não está nas falas da cena. No glossário, o artigo do idioma-alvo não conta: se "a key" já foi ensinada, "key" não é palavra nova (artigos em inglês: `a`, `an`, `the`; em espanhol: `el`, `la`, `los`, `las`, `un`, `una`, `unos`, `unas`; em português: `o`, `a`, `os`, `as`, `um`, `uma`, `uns`, `umas`).

A API responde `{ story, version }`, com o SHA-256 da história servida, como nas lições; o autor não escreve `version` no arquivo.

Limites por nível (conta as palavras de `target`):

| Nível | Falas | Palavras | Palavras por fala | `minutes` |
|---|---|---|---|---|
| `pre-a1` | 24 | 150 | 12 | 5 |
| `a1` | 40 | 350 | 20 | 8 |
| `a2` | 56 | 500 | 24 | 10 |
| `b1` | 64 | 750 | 32 | 12 |
| `b2` | 72 | 1000 | 40 | 15 |
| `c1` | 80 | 1300 | 48 | 18 |

Para autores: use o que as lições até `fromUnitId` ensinam e deixe o resto no glossário (cognatos evidentes podem ficar de fora). Situação cotidiana de adulto, humor leve, um problema e um final. A pergunta cobra o que acabou de ser lido, não conhecimento de fora. `ai-reviewed` só depois de reler como aluno e como professor.

## Teste de nível
`content/<curso>/placement.json` é o banco de perguntas. **Tem as respostas e fica só no servidor:** não sirva o arquivo nem o importe no site ou no app. O tipo dele está em `@fluengo/contracts/placement-bank`, fora do índice do pacote; para o cliente vai apenas o resultado de `toPlacementQuestion`.

```json
{ "course": "en", "review": "draft",
  "bands": [{ "level": "pre-a1", "startLessonId": "en-pre-a1-u01-l01",
    "questions": [{ "questionId": "en-p001", "unitId": "en-pre-a1-u01",
      "prompt": "Você chega ao trabalho de manhã. O que diz?",
      "options": [{ "id": "a", "text": "Good morning!" }, { "id": "b", "text": "Good night!" },
        { "id": "c", "text": "Goodbye!" }],
      "answerId": "a" }] }] }
```

- Faixas em ordem de estudo, da mais fácil à mais difícil. `startLessonId` é onde o aluno começa se aquela for a primeira faixa que ele não domina; a primeira faixa começa na primeira lição do curso.
- Ao menos uma faixa por nível e no máximo 15 (o teste tem até 12 perguntas). Com mais unidades que faixas, cada faixa cobre unidades vizinhas do mesmo nível.
- Ao menos 6 perguntas por faixa: o teste gasta até 3 e um reteste pode ser todo novo.
- Cada unidade tem ao menos uma pergunta, na faixa que a cobre (`unitId`).
- `questionId` começa com o curso e nunca é reaproveitado. Enunciados não se repetem.
- 3 ou 4 opções, com ids `a`, `b`, `c`, `d` nesta ordem, uma única correta, em posição variada.

- Não escreva a opção de "não sei" nas alternativas (`Não sei` para quem fala português; `No se` ou `No sé` para quem fala espanhol). A tela mostra essa escolha sempre, separada das alternativas e sem texto que desanime; o cliente envia `{ "dontKnow": true }` no lugar de `optionId`, e conta como erro.
- **Reteste:** a API evita as perguntas da tentativa anterior da pessoa no curso, enquanto houver outras na faixa. Retira-as das faixas antes de chamar `nextPlacement`; se a faixa ficar com menos de 3, devolve algumas.

Para autores: o enunciado não pode trazer a resposta nem a tradução dela, e saudação tem de combinar com a hora da cena. O enunciado se entende sozinho, no idioma do aluno (`from`), e cobra só o que a unidade ensina. Alternativas plausíveis, mas nenhuma que um falante também aceitaria. Ao criar uma unidade, inclua no mesmo PR ao menos uma pergunta dela, na faixa que a cobre.

## Espanhol colombiano
- `usted` e `tú` desde o início, explicando que variam por região e relação; `vos` só como reconhecimento (Medellín, Cali).
- Trate cedo o que confunde brasileiros: falsos cognatos, som de `j`, `rr` e `ll`, diferença entre `muy` e `mucho`, artigos e gêneros.
- Expressões locais (`¿Qué más?`, `tinto`, `con gusto`, `parce`) sempre com registro e contexto.
- Não use `vosotros` nem vocabulário marcado da Espanha.

## Inglês
- Americano como referência. Ensine cedo sons sem par no português (`th`, `h` aspirado, vogais curtas e longas), sujeito obrigatório e ordem fixa.
