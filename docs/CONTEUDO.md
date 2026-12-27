# Formato e padrão do conteúdo

## Arquivos
- `content/<curso>/course.json`
- `content/<curso>/<nivel>/unit-01/unit.json`
- `content/<curso>/<nivel>/unit-01/lesson-01.json`
- `content/<curso>/stories/<slug>.json` e `content/<curso>/placement.json` (formatos definidos em onda posterior)

`<curso>` é `en` ou `es-CO`. `<nivel>` é `pre-a1` ou `a1`. UTF-8, 2 espaços, sem campos extras.

```json
// course.json
{ "id": "en", "title": "Inglês", "locale": "en-US", "levels": ["pre-a1", "a1"] }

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
- Uma única resposta correta em `choose` e `listen`; posição da correta variada; alternativas plausíveis. Em `order` e `type`, liste todas as respostas naturais, com e sem contração.
- A correção ignora maiúsculas, pontuação e espaços extras. Acentos e `ñ` importam para o ensino, mas a falta deles gera aviso, não erro.
- A última lição de cada unidade é revisão e não traz conteúdo novo.
- Português brasileiro natural, situações adultas do dia a dia, sem estereótipos. Tudo original.

## Espanhol colombiano
- `usted` e `tú` desde o início, explicando que variam por região e relação; `vos` só como reconhecimento (Medellín, Cali).
- Trate cedo o que confunde brasileiros: falsos cognatos, som de `j`, `rr` e `ll`, diferença entre `muy` e `mucho`, artigos e gêneros.
- Expressões locais (`¿Qué más?`, `tinto`, `con gusto`, `parce`) sempre com registro e contexto.
- Não use `vosotros` nem vocabulário marcado da Espanha.

## Inglês
- Americano como referência. Ensine cedo sons sem par no português (`th`, `h` aspirado, vogais curtas e longas), sujeito obrigatório e ordem fixa.
