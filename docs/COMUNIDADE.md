# Comunidade, avisos de erro e lembrete

Aprovado pelo dono em 2026-12-29. Os formatos estão em `packages/contracts/src/community.ts`; as regras, em `packages/learning/src/community.ts`; os números, em `learningConfig.community`.

## Quem aparece

| O que os outros veem | De onde vem |
|---|---|
| ID público `FL-XXXXXX` | Aleatório, único e fixo. Nasce no primeiro `GET /profile` ou `PUT /profile`, que o cadastro chama logo depois de criar a conta. Sorteio com `node:crypto`; em colisão, sorteia de novo |
| Nome | O nome do Flui com sufixo (`Luna-Flui`). Sem nome, só o ID |
| Inicial | Primeira letra do nome do Flui; `F` sem nome |
| Bandeira | País que a pessoa escolheu (ISO 3166-1). Nunca deduzido de IP nem de idioma |
| Selos | Os três mais recentes; todos no próprio perfil |

E-mail, nome real e id interno nunca saem em rota da comunidade.

**Participar é escolha.** `community` começa desligado. O cadastro oferece a opção junto com o país, e o ranking e a caixa de dúvidas a oferecem de novo, dizendo o que fica visível. Sem aceitar, dá para ler; publicar, responder e marcar devolvem `COMMUNITY_REQUIRED`. Quem desliga sai do ranking na hora, e o que já publicou aparece sem autor. Tudo exige conta: visitante recebe `UNAUTHENTICATED`.

## Ranking da semana

- Um por idioma: inglês (`en` + `en-es`), espanhol (`es-CO`) e português (`pt-BR`).
- Semana de segunda a domingo, horário de Brasília (UTC−3), numerada pela ISO.
- Vale `events.recorded_at`, a hora em que o servidor recebeu, nunca a do aparelho. Evento sem `recorded_at` é anterior ao ranking e não conta.
- Soma `lesson`, `review`, `story` e `help`. Por dia e idioma contam no máximo 400 XP (`rankedXp`): o servidor aceita conclusão de lição sem as respostas, então o teto é a proteção contra pontuação inventada. O XP da pessoa não tem teto.
- Empate: quem chegou antes ao total.

## Selos

Uma semana fecha uma vez só (`closed_weeks`), na primeira passagem do relógio de hora em hora, ou na subida da API, depois que ela termina. Só entra quem participa no fechamento.

| Selo | Quem ganha, por idioma |
|---|---|
| `gold`, `silver`, `bronze` | Os três primeiros do ranking |
| `teacher` | Quem teve respostas marcadas "me ajudou" por mais pessoas diferentes |
| `helper` | Quem respondeu a mais dúvidas diferentes de outras pessoas |
| `full-week` (sem idioma) | Todos que estudaram nos sete dias |

## Dúvidas da lição

Uma dúvida tem respostas, sem resposta de resposta. Quem perguntou marca as que ajudaram, sem desmarcar, e nunca a própria. Cada marca paga XP a quem respondeu: 5, 8, 12 ou 15, conforme quantas ajudas já deu. Rendem até 5 por dia e 2 por semana vindas da mesma pessoa; depois disso a ajuda conta para os selos, mas sem XP.

Segurança. O Fluengo é só para maiores de 18 anos (ver os Termos), mas um menor pode entrar mesmo assim:
- `postProblem` recusa os formatos comuns de link, e-mail, telefone e `@perfil`, e palavrão (`POST_REFUSED`, com `postMessage`). Contato disfarçado de propósito passa pelo filtro; para ele há a denúncia e a revisão.
- O texto sai sempre como texto, nunca como HTML.
- Três denúncias de pessoas diferentes escondem a mensagem até a revisão. Quem escreveu continua vendo a sua.
- Quem escreveu apaga a sua; o papel `admin` remove qualquer uma denunciada, pelo painel.
- Limite `community`: 60 envios por hora.

## Aviso de erro

Vale sem conta e não guarda quem avisou. Leva curso, lição, versão, passo e tipo. Limite por rede (`error-report`). Fica até ser fechado no painel ou por 180 dias.

## Painel

`/admin`, só para o papel `admin`. Avisos de erro (fechar) e mensagens denunciadas (manter ou remover). O papel se dá pelo comando `npm run admin -w @fluengo/api -- <e-mail>`, no servidor.

## Lembrete diário

- Android: notificação local no horário escolhido, desligada até a pessoa ligar. Sem servidor e sem serviço de push.
- Site: arquivo de agenda (`.ics`) com evento diário, para o calendário da pessoa avisar. Sem notificação do navegador, que exigiria serviço de push.
