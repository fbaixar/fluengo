# Escolha e filtro de idioma

Componentes visuais por props, ainda sem rotas ligadas. A integração (tarefa 031) escolhe onde montar, guarda a escolha e navega.

## `language.ts`

- `decideInitialLanguage({ saved, languages })`: devolve `{ source: 'saved', locale }`, `{ source: 'browser', locale }` ou `{ source: 'ask', locale: null }`. Passe o valor salvo lido (não o objeto `localStorage`) e `navigator.languages`; a leitura e a gravação precisam de `try/catch`, pois armazenamento bloqueado lança erro antes de chegar à função pura. `pt*` vira `pt-BR` e `es*` vira `es-CO`. `browser` é só sugestão: ainda mostre `LanguageChooser` com `suggested` pré-destacado.
- `isCourseForAudience(course, audience)`: compara o `from` do curso com o idioma de quem fala. Use para filtrar/avisar em link direto.
- `localeForLanguageTag(tag)`: converte uma tag BCP 47 atendida, ou `null`.

## Componentes

- `LanguageChooser`: primeira pergunta do site. Props: `onChoose(locale)`, `suggested?: 'pt-BR' | 'es-CO' | null`, `paused?: boolean`, `onPauseChange?(paused)`. Cada opção tem seu próprio balão (`Oi!` / `¡Hola!`) e a sugestão aparece no idioma da opção (`Sugerido para você` / `Sugerido para ti`). Sem `paused`, o botão de pausa (símbolo com nome acessível nos dois idiomas) controla a própria tela. Um mesmo toque gera uma saudação só; ao escolher, o Flui diz `Vamos!` / `¡Vamos!` por até 360 ms antes de chamar `onChoose`. Com `prefers-reduced-motion` (ou pausado), a escolha chama `onChoose` na hora.
- `LanguageSwitch`: controle pequeno para o perfil. Props: `current`, `onChange(next)`. Só chama `onChange` depois da confirmação de que o progresso de cada curso fica guardado, e já passa o outro idioma.
- `WrongAudience`: aviso de link direto de curso do outro público, em português ou espanhol conforme `current`. Props: `current`, `courseFrom`, `onSwitchLanguage(locale)` (recebe `courseFrom`), `onSeeMyCourses()`. Não renderiza nada quando `current === courseFrom`.

## O que a integração precisa ligar

1. Ler a escolha salva (por exemplo em `fluengo.language`) e chamar `decideInitialLanguage`.
2. Se `source !== 'saved'`, abrir `LanguageChooser` com `suggested = locale` quando houver; ao escolher, salvar o locale e seguir para a lista de cursos com `GET /courses?from=<locale>`.
3. No perfil, montar `LanguageSwitch` com o locale salvo; ao confirmar, salvar o novo locale e recarregar os cursos/filtrar as rotas.
4. Em link direto de curso, buscar `GET /courses/:id` e usar `course.from` com `isCourseForAudience`; se for de outro público, mostrar `WrongAudience`.
5. Passar o mesmo estado de pausa que a apresentação usa, se houver um controle global; caso contrário, o botão interno já cobre a tela.
