# Escolha e filtro de idioma

Componentes visuais por props e integração nas rotas: `LanguageProvider` guarda `fluengo.language` e informa o idioma ao site; `LanguageGate` mostra `LanguageChooser` na primeira visita; as telas usam os dados do curso para decidir público, idioma de HTML, voz e reconhecimento.

## `language.ts`

- `decideInitialLanguage({ saved, languages })`: devolve `{ source: 'saved', locale }`, `{ source: 'browser', locale }` ou `{ source: 'ask', locale: null }`. Passe o valor salvo lido (não o objeto `localStorage`) e `navigator.languages`; a leitura e a gravação precisam de `try/catch`, pois armazenamento bloqueado lança erro antes de chegar à função pura. `pt*` vira `pt-BR` e `es*` vira `es-CO`. `browser` é só sugestão: ainda mostre `LanguageChooser` com `suggested` pré-destacado.
- `isCourseForAudience(course, audience)`: compara o `from` do curso com o idioma de quem fala. Use para filtrar/avisar em link direto.
- `localeForLanguageTag(tag)`: converte uma tag BCP 47 atendida, ou `null`.

## Componentes

- `LanguageChooser`: primeira pergunta do site. Props: `onChoose(locale)`, `suggested?: 'pt-BR' | 'es-CO' | null`, `paused?: boolean`, `onPauseChange?(paused)`. Cada opção tem seu próprio balão (`Oi!` / `¡Hola!`) e a sugestão aparece no idioma da opção (`Sugerido para você` / `Sugerido para ti`). Sem `paused`, o botão de pausa (símbolo com nome acessível nos dois idiomas) controla a própria tela. Um mesmo toque gera uma saudação só; ao escolher, o Flui diz `Vamos!` / `¡Vamos!` por até 360 ms antes de chamar `onChoose`. Com `prefers-reduced-motion` (ou pausado), a escolha chama `onChoose` na hora.
- `LanguageSwitch`: controle pequeno para o perfil. Props: `current`, `onChange(next)`. Só chama `onChange` depois da confirmação de que o progresso de cada curso fica guardado, e já passa o outro idioma.
- `WrongAudience`: aviso de link direto de curso do outro público, em português ou espanhol conforme `current`. Props: `current`, `courseFrom`, `onSwitchLanguage(locale)` (recebe `courseFrom`), `onSeeMyCourses()`. Não renderiza nada quando `current === courseFrom`.

## Integração

1. `LanguageProvider` lê `fluengo.language` em `try/catch` (sem armazenamento, a escolha vale na memória), acompanha `storage` de outra aba e grava a escolha. Visitante com progresso ou sessão sem idioma salvo vira `pt-BR` sem pergunta.
2. Na primeira visita, `LanguageGate` mostra `LanguageChooser` com a sugestão do navegador e mantém o destino do link direto. Conta e senha usam a sugestão temporária (ou `pt-BR`) sem gravar.
3. A lista de cursos chama `GET /courses?from=<idioma>` com cache por idioma.
4. Telas com curso na URL ou em estado buscam o curso na API, esperam a decisão e mostram `WrongAudience` antes de qualquer conteúdo do outro público. Sem conexão o curso não abre: a trava de público exige a rede.
5. `course.ts` traduz `from` e `locale` do curso em tags de `lang`, nome do idioma e ordem de voz; as telas usam esses dados em vez de comparar ids.
6. No perfil, `LanguageSwitch` troca o idioma salvo, leva para `/idiomas` e, se o curso atual era do outro público, escolhe o primeiro curso já começado do novo público.

## Textos da interface

Cada área em `language/messages/` exporta `copy()`. Adicione a chave a `pt` e a `es: typeof pt` no mesmo arquivo. Para frases com valores, use uma função que devolva a frase inteira, como `copy().voceRevisou(total)` em revisão. Em `locale.ts`, use `plural`, `formatValue` e `formatDate` para quantidades, números e datas de exibição.

Leia `copy()` ao renderizar ou ao executar a ação. Evite guardar o resultado no carregamento do módulo. O LanguageProvider aplica a escolha e redesenha as telas no idioma novo sem remontá-las, para preservar o estado de um fluxo em andamento (cadastro, lição, chamada etc.); telas que guardam dados da API dependem do idioma e recarregam pela chave do recurso. Na primeira visita a uma tela de conta, a sugestão mostrada é gravada ao entrar, em vez de voltar para pt-BR. Conteúdo de curso mantém os próprios idiomas. Os textos das telas de conexão (abertura, pausa e servidor) também vivem em `language/messages/connection.ts`, inclusive antes da escolha de idioma, pela sugestão do navegador.
