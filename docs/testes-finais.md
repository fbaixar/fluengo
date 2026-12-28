# Testes finais do site

## Como executar

Com Node 26 na raiz, rode em sequência:

```sh
npm ci
npx playwright install --only-shell chromium
npm run build
npm run e2e
```

Em Linux sem as bibliotecas do Chromium, acrescente `--with-deps` ao comando de instalação do navegador. No PowerShell use `npm.cmd` e `npx.cmd`.

O processo abre a build em `apps/web/dist` pelo Vite Preview e monta a API Fastify do projeto. Ambos escutam em loopback com porta zero, escolhida pelo sistema. O PGlite migra em memória e limpa os dados pessoais entre casos. O teste injeta correio em memória, o provedor falso do repositório e um relógio para vencer as revisões. A API usa cookies de produção. O servidor local aplica os cabeçalhos literais do Caddyfile. Isso não valida a terminação TLS nem a configuração de um proxy implantado.

Há um processo de teste e um Chromium. Cada caso ganha um contexto novo. A matriz combina português com 360 px e tema claro, espanhol colombiano com 1280 px e tema escuro, ambos com movimento reduzido. Os dois públicos estudam inglês. O trabalho `navegador` guarda capturas de falhas inesperadas por três dias. Campos de formulário ficam mascarados.

## Falhas conhecidas em ordem de impacto

O relatório imprime `XFAIL` para os sintomas abaixo. Uma mudança nos resultados esperados, inclusive a correção de um deles, exige revisar o teste. Outros erros encerram a execução com código diferente de zero.

### F2 · Média · Atalho para o conteúdo sem destino

1. Abra Histórias, entre em “Good night, Samira!” ou abra o teste de nível.
2. Use Tab até “Pular para o conteúdo” e pressione Enter.
3. Confira o destino de `href="#conteudo"`. Nessas três telas o elemento principal não tem esse id. O atalho não leva o foco até ele. O axe acusa `skip-link` e `region` nas três rotas, nos dois idiomas.

### F3 · Média · Nome acessível na trilha

1. Entre na trilha de inglês com um visitante novo.
2. Compare o texto visível dos botões de lição com o nome na árvore de acessibilidade. Rode o axe na tela.
3. O axe acusa `label-content-name-mismatch`. Em `UnitScene`, o botão apresenta número, título e, para a lição atual, a ação de continuar. O nome definido por `aria-label` combina título e estado. A divergência pode atrapalhar comandos por voz.

### F1 · Baixa · Primeiro GET de /api/flui fica pendente no Chromium

1. Abra a raiz em contexto limpo e mantenha a escolha de idioma aberta.
2. Observe os eventos de rede do Chromium. Depois do registro, o GET responde 200. O evento `requestfinished` não aparece dentro da janela de observação de dois segundos.
3. Ainda na mesma tela, faça outro GET com a mesma indicação de visitante e consuma o JSON. O controle recebe o evento de término.

Em `apps/web/src/device/registration.ts`, `check()` consulta o status para descobrir se o navegador devolveu o cookie. A função retorna sem consumir nem cancelar o corpo. Esse caminho explica a diferença observada em relação ao controle. O teste não demonstra travamento do servidor nem bloqueio da escolha de idioma.

## Limites

- O exercício oral recebe a frase esperada por reconhecimento simulado. Na chamada, reconhecimento e síntese são simulados. Sem microfone físico, Gemini ou SMTP externo.
- A revisão exercita uma resposta depois da pausa. O jogo e a história chegam ao resultado. O teste de nível usa “Não sei”.
- O teste de pessoas expira a sessão no banco. Para reproduzir o conflito, envia o identificador anterior na operação de meta de B e retém a resposta 409 real. A marca de história é verificada na adoção e depois da saída.
- O axe percorre as telas de entrada, curso, lição, prática, revisão, jogo, histórias, teste de nível, conversa, perfil, conta, privacidade, aparelhos, ninho e loja. Não cobre cada estado transitório ou modal. O percurso por teclado a 200% vai da escolha inicial até a seleção de curso.
- A verificação de vazamento procura os valores emitidos de cookie e senha no HTML, Web Storage, console e registros da API. Não há chave real no ambiente de teste. A suíte não avalia outros navegadores, aparelhos físicos ou todas as combinações de tema, idioma e largura.

## Repetições locais

As três execuções finais com Chromium concluíram os 32 casos em 1min42,063s, 1min40,666s e 1min43,131s. Os mesmos três problemas conhecidos apareceram nas três. Nenhuma falha intermitente permaneceu nessas repetições.

Nos ensaios, a interceptação sem cookies tentou limpar um contexto já fechado (`browserContext.clearCookies: Protocol error (Storage.clearCookies): Failed to find browser context for id`). Agora interceptamos apenas o registro e aguardamos as rotas antes de fechar. O nivelamento também esgotou o prazo (`locator.waitFor: Timeout 8000ms exceeded.`) porque o teste repetia a ação durante o envio. Agora aguarda a resposta e a próxima pergunta numerada. Para a queda na lição, o teste desconecta na primeira tentativa de envio e verifica uma única retransmissão e uma única resposta gravada.
