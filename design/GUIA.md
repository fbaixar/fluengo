# Fluengo · guia de interface

Abra [o protótipo](prototipo/index.html) no navegador, diretamente do disco. Nenhum servidor ou pacote é necessário. Responda ao Flui na miniaula da apresentação ou comece sem conta, escolha um idioma e abra **Primeiras conversas**. O botão da lua troca o tema. O protótipo inicia no tema do sistema.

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

| Componente sugerido | Responsabilidade                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AppShell            | Logo e ações em 56 px no celular. Abaixo de 760 px, fixar a navegação embaixo e reservar 68 px mais `safe-area-inset-bottom` no conteúdo e na rolagem por foco. Acima disso, usar a navegação no topo. Sublinhar `aria-current`. Na aula, exibir só saída, progresso, efeitos e tema no cabeçalho e as ações da lição no rodapé.                                                              |
| CourseHero          | Apresentação turquesa com miniaula. Início com Flui lendo e contagem por posição na sequência de 11 passos. Na trilha, ligar os marcos e usar contorno, companheiro e `aria-current="step"` na etapa atual.                                                                                                                                                                     |
| ActivityList        | Linhas inteiras clicáveis, ícone, nome, descrição e seta. Divisórias leves podem separar conteúdo, sem indicar seleção.                                                                                                                                                                                                                                                                       |
| LessonShell         | Uma etapa por vez. Cabeçalho, conteúdo flexível e rodapé irmão em fluxo normal com espaço para a área segura. Em tela grande, alinhar a ação à direita da coluna de 640 px. Se a altura faltar, a página rola inteira.                                                                                                                                                                        |
| StepView            | Despachar pelo campo `type` dos contratos. Em `tip`, mostrar a categoria `kind`, o título `title`, o corpo `body` de até 280 caracteres e o Flui. O exemplo tem 280 caracteres. Continuar avança sem correção. Usar botões nativos com `aria-pressed` e marca de seleção. Para digitar, associar o rótulo e aceitar Enter. Para tradução, usar details e summary.                             |
| Feedback            | Primeira falha mostra só uma pista. Após Conferir, ignore por 350 ms um segundo toque a menos de 28 px do ponto anterior se ele atingir Tentar de novo ou Continuar. O teclado permanece disponível imediatamente. A segunda revela resposta e explicação. Acerto mostra texto e ✓. Somente etapas com erro voltam ao fim, uma vez cada, mesmo se houver acerto na nova tentativa.            |
| VoiceControl        | Cada botão recebe a frase da própria linha para áudio e texto alternativo. Na revisão, usar a expressão estrangeira que se revela na tradução. Tentar gravação disponível, depois síntese em en-US ou es-CO, es-MX, es-US, es-419 nessa ordem. Se faltar voz, mostrar o texto. Explicar o serviço antes de pedir microfone e manter a opção de pular. Comparar palavras, sem avaliar sotaque. |

Use o identificador do curso e da lição para separar posição, tentativas e fila de reforço. Mantenha dias de estudo por pessoa. Na aplicação, use a correção do servidor, preserve o progresso do visitante na criação da conta e sincronize eventos offline por ID. O JavaScript da demonstração só usa exemplos locais. Renderize conteúdo dinâmico como texto em React.

## História e leitura em voz alta

Alterne os balões de Ana e Leo, com inicial e nome visíveis. Use `details` com a frase em `summary` para abrir a tradução por toque, Enter ou Espaço. Deixe **Ouvir** dentro do balão e fora do controle de tradução.

- Consulte `getVoices()` a cada toque. Normalize caixa e troque sublinhados por hífens para comparar localidades. Depois da ordem preferencial, aceite outra voz do mesmo idioma.
- Se a lista vier vazia, chame `speak()` durante o toque com `lang` em en-US ou es-CO. Não espere `voiceschanged`. Uma lista tardia estará disponível no toque seguinte.
- Guarde a elocução ativa em uma referência até encerrar, falhar ou sair da tela. Cancele a anterior apenas se houver síntese em andamento ou pendente. Ignore eventos antigos e limpe o temporizador no início da fala ou na desmontagem.
- Se faltar suporte ou voz compatível, houver erro ou o início demorar mais de 2,5 s, exiba um alerta junto ao botão, acima da barra de navegação. Repita a frase e oriente a conferir o volume de mídia e instalar a voz do idioma.

## Medidas e interação

- Nunito Regular 400 em 16/24 px. Título principal Bold 700 de 28 a 36 px. Botões Bold 700 de 16 px. Use 13 px para metadados curtos.
- Margens de 20 px a 390 px. Limite de 1024 px no início e 640 px na leitura. Intervalos de 8, 16, 24 e 32 px, com 12 px entre alternativas. Raios de 16 px em ações e 32 px na cena. Reserve o relevo azul de 4 px para a ação principal.
- Alvo mínimo de 44 × 44 px. Tab percorre a ordem de leitura. Ao mudar de etapa, mova o foco para o título com `tabIndex={-1}`. Ao selecionar, mantenha o foco no controle ou no próximo disponível. Use `role="status"` para avisos breves.
- Foco por teclado recebe contorno externo tracejado com 3 px de afastamento. Seleção tem borda sólida, fundo suave, ponto e `aria-pressed`. A correção substitui as opções por um resultado com ✓ ou ×, texto e a pose correspondente. Não force foco nos botões após toque.

## Movimento e resposta ao toque

Use [motion.css](prototipo/motion.css) para os ciclos e [motion.js](prototipo/motion.js) para gestos e efeitos. Renderize o estado imediatamente. Não espere o fim da animação para habilitar o próximo controle. Todas as ações funcionam com o movimento reduzido.

| Gatilho                           | Movimento, tempo e curva                                                                                                                                                                                                                    | Com movimento reduzido                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Abrir a apresentação              | Texto sobe 12 px e aparece em 220 ms, ease-out. A arte começa 70 ms depois com a mesma curva.                                                                                                                                               | Composição final imediata.                 |
| Rolar ou mover o ponteiro na cena | Folhas em sentidos opostos, até 28 px de deslocamento vertical ao rolar. Atualizar uma vez por quadro e suavizar por 180 ms, ease-out.                                                                                                      | Folhas fixas.                              |
| Balões de saudação                | Ênfase de escala a cada 4 s, ease-in-out, alternada por 2 s. Cada idioma troca a frase por opacidade num ciclo de 8 s, ease-in-out.                                                                                                         | Hello e ¡Hola! fixos.                      |
| Flui visível                      | Respiração de 3,4 s e aceno de 4,8 s, ease-in-out. Piscar com opacidade linear em ciclo de 4,1 s. Incline só a parte superior da asa em torno do eixo a 51% da altura. Conserve o bico na base fixa e sobreponha as camadas na articulação. | Pose original parada.                      |
| Tocar no Flui                     | Salto com inclinação em 420 ms, ease-out. Saudação por 1,1 s.                                                                                                                                                                               | Só a saudação.                             |
| Responder à miniaula ou conferir  | Troca de pose imediata. Acerto salta em 480 ms, pista inclina em 520 ms, ease-in-out. Na miniaula a resposta é anunciada por região viva.                                                                                                   | Texto, pose e sinal estáticos.             |
| Avançar ou repetir a etapa        | Conteúdo e balão sobem e aparecem em 220 ms, ease-out.                                                                                                                                                                                      | Troca direta.                              |
| Pressionar controles              | Opção ou resposta rápida comprime em 90 ms, ease-out. Número selecionado salta em 200 ms, ease-out. Botão principal desloca 2 px em 180 ms, ease-out.                                                                                       | Estado imediato, sem deslocamento.         |
| Ordenar                           | Arraste com captura do ponteiro após 7 px. Toque, Enter ou Espaço também movem a peça. Anime do retângulo anterior ao novo em 230 ms, ease-out.                                                                                             | Peça segue o dedo e encaixa sem transição. |
| Completar um par                  | Linha SVG cresce em 260 ms, ease-out. Recalcular extremos ao redimensionar.                                                                                                                                                                 | Linha e marcas de acerto imediatas.        |
| Ouvir ou falar                    | Barras alternam altura a cada 280 ms, ease-in-out, até o fim ou erro. Indicam atividade, sem medir volume.                                                                                                                                  | Barras estáticas durante a atividade.      |
| Abrir trilha                      | O caminho já aparece inteiro. O companheiro acompanha a etapa atual em 740 ms.                                                                                                                                          | Caminho já desenhado.                      |
| Terminar a lição                  | Confetes caem em 1050 ms, ease-out, com atrasos de 0 a 390 ms. XP cresce linearmente em 720 ms. Flui avança em 740 ms, ease-in-out. Pode sair imediatamente.                                                                                | Sem confete, XP e pose finais.             |

Na implementação React, registre os observadores e eventos em efeitos com limpeza na desmontagem. Use `IntersectionObserver` e `visibilitychange` para pausar ciclos e gestos fora de vista. Observe cada balão da apresentação separadamente para pausar também seus textos quando só parte da cena estiver visível. Consulte `prefers-reduced-motion` também antes de disparar Web Animations. O contador usa `requestAnimationFrame` e apresenta o total ao ficar oculto.

O botão **Efeitos** controla apenas os efeitos sonoros e a vibração, inicialmente desligados. Crie o contexto Web Audio apenas por ação explícita. Um oscilador faz um efeito curto de 150 ms com rampa exponencial, acompanhado de vibração opcional de 10 ou 24 ms onde houver suporte. A leitura solicitada por **Ouvir** independe dos efeitos.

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

As [12 capturas originais](capturas/) cobrem apresentação, início, trilha, história, exercício, pista, acerto e conclusão em uma seleção de larguras e temas. Os nomes combinam fragmento, largura e tema.

## Floresta, companheiro e loja

Abra [a trilha](prototipo/index.html#trilha) pelo disco. Role para cima ou escolha a unidade. O anel com **Continuar** marca a primeira lição por fazer. O traço indica uma lição disponível e o visto indica uma conclusão. Os três estados têm nome acessível. A primeira aula conserva os 11 passos da demonstração anterior. As outras 39 de cada curso usam uma prática curta com uma frase da lição e a tradução. O professor nas aulas continua sendo a arte oficial.

### Percursos de revisão

- [Ovo](prototipo/index.html#ninho) reage ao toque. Termine uma prática e escolha o nome no nascimento. Digite Carlos, confira Carlos-Flui e salve. Para trocar o nome, abra o ninho outra vez.
- [Filhote sem saldo](prototipo/index.html?demo=filhote#loja), [Jovem no espanhol](prototipo/index.html?curso=es&demo=jovem#trilha), [Adulto](prototipo/index.html?demo=adulto#ninho), [Guardião](prototipo/index.html?demo=guardiao#ninho) e [coleção completa](prototipo/index.html?demo=colecao#loja). São exemplos independentes em memória. Recarregar reinicia a sessão. A conta simulada mantém o nome enquanto a página estiver aberta.
- Em Loja, selecione o item. A prévia usa a primeira fase compatível se o companheiro ainda for pequeno. Comprar desconta sementes. Oferecer consome a porção e aumenta o carinho. Vestir ou decorar substitui apenas a mesma categoria. Retirar devolve a aparência anterior daquela parte. Os itens de estudo mostram o motivo. Compare a coroa com os óculos de leitura.
- Emule a rede desconectada antes de abrir a loja. O aviso indica prévia local. Não há servidor, fila de sincronização, virada de dia ou armazenamento permanente. Os marcos de dias são simulados. Os efeitos começam desligados e o botão de som é independente do áudio de estudo.

### Histórico e foco na trilha

A primeira pedra e o início usam o título da primeira lição do curso, **No elevador** em espanhol e **Oi e tchau** em inglês. A aula longa compartilha uma tentativa entre os 11 passos e o reforço. Voltar a um passo de uma tentativa encerrada não altera a retomada. Continuar nesse caso leva à trilha.

Cada prática curta guarda o curso, a pedra e a conclusão na entrada do histórico. Abrir `#pratica` sem identificação volta à trilha. Para conferir, termine a segunda pedra antes da primeira, volte no navegador, avance, volte outra vez e conclua a mesma prática. O saldo continua em 20 XP e 10 sementes. Para repetir por 5 XP, escolha a pedra novamente pela trilha.

A ordem no DOM segue o curso. Só a apresentação visual das unidades é invertida por CSS. Na demonstração Jovem, Tab entra no índice 15, passa ao 16 e Shift+Tab retorna ao 15. A margem de rolagem deixa o contorno visível.

| Prova em espanhol | 390 px | 1280 px |
| --- | --- | --- |
| Entrada pelo início | [Início](capturas/019-inicio-es-390.jpg) | [Início](capturas/019-inicio-es-1280.jpg) |
| Primeira pedra | [No elevador](capturas/019-aula-es-390.jpg) | [No elevador](capturas/019-aula-es-1280.jpg) |
| Voltar após nascer | [A primeira aula](capturas/019-voltar-es-390.jpg) | [A primeira aula](capturas/019-voltar-es-1280.jpg) |
| Tab entre unidades | [Foco](capturas/019-foco-390.jpg) | [Foco](capturas/019-foco-1280.jpg) |

### Implementação React

| Componente | Contrato e camadas |
| --- | --- |
| ForestMap | Renderizar 4 unidades de Pré-A1 e 6 de A1 em ordem visual ascendente. Cada UnitScene ocupa 600 px. O seletor acompanha a rolagem. Tab a partir da região entra na etapa atual ou na primeira da unidade escolhida. Preservar o foco visível. |
| UnitScene | Céu por unidade, sol e montanhas com deslocamento de 12% da rolagem, terreno, árvores, lugar temático, fauna, caminho SVG, placa e botões HTML. Espelhar as encostas só nas telas largas. O mesmo eixo central une as curvas. Concluir as quatro práticas faz crescer árvores e realça a placa. |
| Companion | SVG de 230 × 206, com origem horizontal no meio. Desenhar plumagem, pés, corpo, asas, penas, cabeça, olhos, bico, chapéu, óculos e pescoço. Aplicar o deslocamento de fase ao grupo do corpo e aos encaixes em conjunto. Chapéu em y=52, óculos em 88, asas em 119 e pescoço em 132. Comida e decoração ficam no chão em x=−78 e 79. |
| Nest | Compor o cenário e o botão de carinho com o mesmo Companion da trilha. Usar parseFluiName e fluiDisplayName para prévia e gravação. Guardar só o nome confirmado. Manter o status em região viva e focar o título ao mudar de tela. |
| Shop | Separar a seleção temporária da roupa salva. Usar botões com aria-pressed e prévia fixa. O catálogo determina fase, preço, conquista e origem. Na aplicação, usar fluiState, buy, feed, wear e rename do pacote learning. A API deve validar saldo e posse. |

No protótipo, rode `node design/dados.mjs` na raiz para atualizar o recorte de conteúdo, regras, catálogo e funções de nome. A versão para disco remove os tipos e a validação de fronteira do contrato. No React importe as funções do pacote diretamente. Troque os índices das artes por IDs se reordenar o catálogo. XP acumulado determina a fase. O gasto só afeta o saldo em sementes.

### Movimento e verificação

O segundo avanço é ignorado por 380 ms inclusive na troca de rota. O tratamento anterior de Conferir continua em vigor. Use transform e opacity para o salto de carinho (480 ms), a caminhada (740 ms), o crescimento (850 ms) e a entrada da nova fase (1.050 ms, saída imediata disponível). O voo alterna em 2,6 s e o brilho em 4 s. IntersectionObserver restringe os ciclos aos trechos visíveis. Com movimento reduzido, mostrar o estado final e manter as mensagens.

Para repetir a prova, use `python design/prova.py` com Playwright para Python e Chromium instalados. A execução usa um navegador, grava os JPG e mede requestAnimationFrame durante 3 s de rolagem programada em 390 × 844 com CPU 4× mais lenta no CDP. A medição de 59,7 fps é local e não prevê a taxa de um celular físico. O protótipo, tokens e arquivos de primeiro nível de assets somam cerca de 692 KiB sem compressão de transporte. As capturas são separadas.

| Tela | 390 claro e escuro | 1280 claro e escuro |
| --- | --- | --- |
| Trilha | [Claro](capturas/019-trilha-390-light.jpg) · [Escuro](capturas/019-trilha-390-dark.jpg) | [Claro](capturas/019-trilha-1280-light.jpg) · [Escuro](capturas/019-trilha-1280-dark.jpg) |
| Ninho | [Claro](capturas/019-ninho-390-light.jpg) · [Escuro](capturas/019-ninho-390-dark.jpg) | [Claro](capturas/019-ninho-1280-light.jpg) · [Escuro](capturas/019-ninho-1280-dark.jpg) |
| Loja | [Claro](capturas/019-loja-390-light.jpg) · [Escuro](capturas/019-loja-390-dark.jpg) | [Claro](capturas/019-loja-1280-light.jpg) · [Escuro](capturas/019-loja-1280-dark.jpg) |

Confira [ovo](capturas/019-ovo.jpg), [nascimento](capturas/019-nasceu.jpg), [visitante](capturas/019-ninho.jpg), [saldo insuficiente](capturas/019-loja.jpg), [roupa e decoração](capturas/019-vestir.jpg), [coleção](capturas/019-colecao.jpg), [sem rede](capturas/019-offline.jpg) e [87 combinações dos 24 itens](capturas/019-itens.jpg). A prancha segue a ordem do catálogo, da fase mínima até o Guardião.
