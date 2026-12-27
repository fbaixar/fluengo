# Fluengo · guia de interface

Abra [o protótipo](prototipo/index.html) no navegador, diretamente do disco. Nenhum servidor ou pacote é necessário. Comece sem conta, escolha um idioma e abra **Primeiras conversas**. O botão da lua troca o tema. O protótipo inicia no tema do sistema.

## Percursos para conferir

Acrescente o fragmento à URL de `index.html`. As rotas numéricas servem para inspecionar uma etapa isolada. Para testar a retomada, entre na lição, avance e saia pelo X. O início passa a oferecer **Retomar lição**.

| Fragmento                                    | O que experimentar                                                                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `#ola`, `#idiomas`, `#inicio`, `#trilha`     | Começar como visitante e trocar o curso no topo.                                                                                         |
| `#1`, `#2`, `#tip`                           | Aprender as expressões, ouvir os exemplos e ler a dica antes de `#3`.                                                                    |
| `#3`, `#4`                                   | Escolher e ouvir. Em inglês, marque Bye no passo 3 e confira a pista. Repita o erro para ver a explicação ou escolha Hello para acertar. |
| `#5`, `#6`, `#7`                             | Ordenar, escrever e ligar pares. Toque na palavra montada para devolvê-la. Nos pares, escolha um item de cada coluna.                    |
| `#8`, `#9`, `#10`, `#fim`                    | Falar ou pular, traduzir falas, praticar a despedida e concluir. Os erros voltam antes do fim.                                           |
| `#historia`, `#revisao`, `#progresso`        | Abrir cada fala, responder à pergunta, recordar expressões e consultar metas.                                                            |
| `#entrar`, `#criar`                          | Usar dados fictícios. O formulário simula a entrada e conserva a posição na sessão.                                                      |
| `#erro`, `#carregando`, `#offline`, `#vazio` | Tentar de novo, cancelar a espera, continuar a aula aberta ou voltar ao início.                                                          |

O exemplo tem uma lição por idioma. XP, dias, conquistas, disponibilidade das próximas aulas e estados de rede são ilustrativos. Recarregar descarta a sessão. Nenhuma senha é gravada ou enviada. O conteúdo em espanhol colombiano aguarda revisão nativa.

## Estrutura em React

Importe [tokens.css](tokens.css) uma vez na raiz, preservando o caminho relativo de Nunito. Aplique `data-theme="dark"` em `html` para o modo escuro. Use o tema do sistema enquanto a pessoa não escolher outro.

| Componente sugerido | Responsabilidade                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AppShell            | Logo e ações em 56 px no celular, navegação separada com `aria-current` e sublinhado. Na aula, substituir a navegação por saída, progresso nativo com contagem e tema.                                                                                                                                                                                            |
| CourseHero          | Faixa turquesa, folhas decorativas, Flui e uma ação. No celular, arte antes do texto. A partir de 760 px, texto à esquerda e arte à direita.                                                                                                                                                                                                                      |
| ActivityList        | Linhas inteiras clicáveis, ícone, nome, descrição e seta. Divisórias leves podem separar conteúdo, sem indicar seleção.                                                                                                                                                                                                                                           |
| LessonShell         | Uma etapa por vez. Cabeçalho, conteúdo flexível e rodapé irmão em fluxo normal com espaço para a área segura. Se a altura faltar, a página rola inteira.                                                                                                                                                                                                          |
| StepView            | Despachar pelo campo `type` dos contratos. Em `tip`, mostrar a categoria `kind`, o título `title`, o corpo `body` de até 280 caracteres e o Flui. O exemplo tem 280 caracteres. Continuar avança sem correção. Usar botões nativos com `aria-pressed` e marca de seleção. Para digitar, associar o rótulo e aceitar Enter. Para tradução, usar details e summary. |
| Feedback            | Primeira falha mostra só uma pista. A segunda revela resposta e explicação. Acerto mostra texto e ✓. Somente etapas com erro voltam ao fim, uma vez cada, mesmo se houver acerto na nova tentativa.                                                                                                                                                               |
| VoiceControl        | Tentar gravação disponível, depois síntese em en-US ou es-CO, es-MX, es-US, es-419 nessa ordem. Se faltar voz, mostrar o texto. Explicar o serviço antes de pedir microfone e manter a opção de pular. Comparar palavras, sem avaliar sotaque.                                                                                                                    |

Use o identificador do curso e da lição para separar posição, tentativas e fila de reforço. Mantenha dias de estudo por pessoa. Na aplicação, use a correção do servidor, preserve o progresso do visitante na criação da conta e sincronize eventos offline por ID. O JavaScript da demonstração só usa exemplos locais. Renderize conteúdo dinâmico como texto em React.

## Medidas e interação

- Nunito Regular 400 em 16/24 px. Título principal Bold 700 de 28 a 36 px. Botões Bold 700 de 16 px. Use 13 px para metadados curtos.
- Margens de 20 px a 390 px. Limite de 1024 px no início e 640 px na leitura. Intervalos de 8, 16, 24 e 32 px, com 12 px entre alternativas. Raios de 16 px em ações e 32 px na cena. Reserve o relevo azul de 4 px para a ação principal.
- Alvo mínimo de 44 × 44 px. Tab percorre a ordem de leitura. Ao mudar de etapa, mova o foco para o título com `tabIndex={-1}`. Ao selecionar, mantenha o foco no controle ou no próximo disponível. Use `role="status"` para avisos breves.
- A arte entra 6 px em 180 ms com desaceleração. Botões deslocam 2 px ao interagir. Com movimento reduzido, use duração zero. Não repita animações continuamente.

## Marca e arquivos

Por decisão do dono, use o logo transparente sem faixa branca, inclusive no escuro. Use `logo.svg` sobre branco e turquesa e `logo-escuro.svg` com letras brancas sobre fundo escuro. Os dois preservam o traço amarelo e as mesmas curvas extraídas do original. Mantenha a proporção, pelo menos 120 px de marca visível e folga de meia altura do “o”. Use marinho para leitura, azul para ação com texto branco, turquesa para a cena e amarelo para conquistas e destaques curtos.

Use as quatro poses WebP com alfa. Flui acena nas boas-vindas, pensa ao oferecer uma pista, lê na história e comemora a conquista. Preserve bico, penas e proporções. Coloque a frase no HTML junto da pose. Se o texto já der todo o contexto, a imagem pode ter alt vazio. Não use a pose sozinha para indicar resultado.

O avatar origina [o ícone de 512 px](assets/icone.png) e as [camadas Android](assets/android/). Incorpore os recursos nas pastas equivalentes de res, combinando a cor com as existentes. A camada frontal de 432 px em xxxhdpi tem 108 dp com o avatar centralizado em 66 dp. O sistema aplica a máscara do aparelho. Use o PNG comum nos lançadores antigos. Nenhum recorte circular fixo é necessário.

Nunito variável latina em WOFF2 veio do [Fontsource](https://cdn.jsdelivr.net/fontsource/fonts/nunito:vf@latest/latin-wght-normal.woff2), sob [SIL Open Font License 1.1](assets/OFL.txt). O navegador carrega o arquivo local.

## Contraste

Razões calculadas pela luminância relativa sRGB da WCAG. Para texto comum use pelo menos 4,5:1. Contornos necessários à identificação dos controles exigem 3:1.

| Primeiro plano e fundo                      |   Razão |
| ------------------------------------------- | ------: |
| Marinho em branco                           | 17,78:1 |
| Branco em azul Flui                         |  6,15:1 |
| Marinho em turquesa                         | 12,48:1 |
| Marinho em amarelo                          | 12,42:1 |
| Texto secundário em superfície clara suave  |  6,60:1 |
| Azul em superfície clara suave              |  5,71:1 |
| Branco em superfície escura suave           | 13,90:1 |
| Texto secundário em superfície escura suave |  8,95:1 |
| Turquesa em superfície escura suave         |  9,75:1 |
| Contorno de opção em branco                 |  4,16:1 |
| Contorno de opção em fundo escuro           |  7,29:1 |

As [12 capturas](capturas/) cobrem apresentação, início e escolha na lição. Os nomes combinam fragmento, largura e tema.
