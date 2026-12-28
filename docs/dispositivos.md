# Aparelhos registrados

Decisão do dono (2026-12-27): o Fluengo funciona com internet e cada aparelho se registra no servidor, para salvar progresso, fazer estatística e permitir publicidade no futuro. Este documento cobre o servidor; site e aplicativo ligam depois.

Aqui "registro" é o do **aparelho** (uma instalação do app ou um navegador). Não é o "aparelho conhecido" de `x-fluengo-device`, que só serve aos limites de tentativas e não muda.

## Decisões
- **Identidade:** id e token aleatórios (`dev_` + 256 bits), criados pelo servidor. No banco, só o SHA-256 do token. Nada de identificador físico, impressão digital ou ID de publicidade.
- **Token e cookie:** um token que chegou em cookie nunca sai no corpo. Pedido com `client: android` que traga qualquer cookie do Fluengo é recusado (400), no registro, na entrada e na confirmação.
- **Transporte:** na web, cookie `HttpOnly` próprio (`__Host-fluengo_install` em produção), separado do da conta. No Android, `Authorization: Bearer <token>` sem conta; com conta, o Bearer é o da sessão e o do aparelho vai em `x-fluengo-installation`.
- **Visitante:** um usuário sem e-mail e sem senha em `users`, um por aparelho. Assim o visitante usa as mesmas tabelas, rotas e regras das contas, sem segundo motor. Ele nunca tem sessão nem senha, então não entra por nenhum caminho de conta.
- **Acesso do visitante:** as rotas de progresso de hoje, com o token do aparelho **e** `x-fluengo-expected-user: guest`, na leitura e na escrita. Sem o cabeçalho, uma sessão vencida continua respondendo 401, em vez de gravar calada no visitante.
- **Passagem para a conta:** automática em toda entrada (login, cadastro, recuperação de senha) que traz o token do aparelho, na mesma transação da sessão, e também quando uma sessão e o token aparecem juntos depois (registro e `GET /session`). Cada evento é refeito na conta com as funções de `@fluengo/learning`, com o mesmo `eventId`; o que a conta já tem não conta de novo, e o nome do filhote da conta fica. No visitante sobra só o `eventId` (sem conteúdo), para um reenvio não devolver progresso nem levá-lo a outra conta.
- **Conta e aparelho:** a ligação é a sessão (`sessions.device_id`). Sair, vencer ou trocar a senha desliga, sem cadastro paralelo. Desconectar um aparelho na lista encerra as sessões dele e revoga o token.
- **Rotação e revogação:** a rotação troca o token na hora. Se a resposta se perder, o aparelho se registra de novo (o progresso de conta não se perde; o de visitante daquele aparelho, sim).
- **Limite:** 200 registros por hora por IP (rede /64 em IPv6). O IP não é guardado com o aparelho.
- **Dados:** plataforma, versão do app, idioma, primeira e última atividade, conta ligada. A atividade é gravada no máximo uma vez por dia (dia de `America/Sao_Paulo`).
- **Limpeza:** aparelho sem atividade por `DEVICE_IDLE_DAYS` dias (padrão 180) e sem sessão válida é apagado com o visitante dele. Contas não são tocadas.

## Consentimento (LGPD)
Dois campos independentes, **desligados** até a pessoa aceitar, com data e versão do texto, e que podem ser retirados: `statistics` (estatística opcional) e `ads` (publicidade personalizada). Registro e progresso não dependem deles. Valem por aparelho.

- Sem `statistics`, o aparelho não entra em nenhuma estatística. Ao retirar, as linhas de atividade dele são apagadas.
- Não há rede de anúncios nem envio de dado a terceiros para publicidade. Quem integrar uma precisa checar `ads` no servidor antes de enviar qualquer coisa. (A chamada de voz e o e-mail são funções do serviço, com os provedores já descritos.)

## Estatística
`npm run stats -w @fluengo/api -- 2026-12-01 2026-12-31`, só no servidor; não há rota. Por dia: aparelhos ativos, novos, por plataforma, idioma e curso, lições concluídas por curso e retorno em 1 e 7 dias.

Limites: só conta quem aceitou `statistics`; aparelho apagado sai do histórico (menos das lições concluídas, que são só um contador); o dia é o da chegada ao servidor.

## Exportar e excluir
- Visitante: `GET /device/export` e `DELETE /device`.
- Conta: a exportação traz os aparelhos ligados, com consentimento e atividade guardada; excluir a conta apaga esses aparelhos e os visitantes deles.

## Rotas novas
| Rota | Para quê |
|---|---|
| `POST /device/registration` | Registrar; com token válido, devolve o mesmo aparelho. Chamar a cada abertura |
| `POST /device/token` | Trocar o token |
| `DELETE /device` | Apagar o aparelho e o visitante |
| `GET /device/export` | Exportar o visitante |
| `GET`, `PUT /device/consent` | Ver e mudar o consentimento |
| `GET /account/devices` | Aparelhos da conta |
| `DELETE /account/devices/:deviceId` | Desconectar um |

## Como ligar (tarefas do site e do aplicativo)
1. Na abertura: `POST /device/registration` com `{ client, appVersion, locale }`. No Android, guardar o `token` no Keystore.
2. Sem conta: usar as rotas de progresso com `x-fluengo-expected-user: guest` (no `/progress/sync`, sem `guest: true`; esse campo é do envio do progresso local antigo).
3. Entrar e cadastrar: mandar o token do aparelho (o cookie vai sozinho; no Android, `x-fluengo-installation`). O servidor passa o progresso sozinho.
4. Ao trocar do armazenamento local atual: enviar o que estiver local **uma vez** para o visitante (`/progress/sync`) ou, ao entrar, para a conta, como hoje. Os `eventId` impedem contar duas vezes.
5. Ao receber 401 num pedido com token de aparelho: registrar de novo.
6. Mostrar os dois consentimentos desmarcados, cada um com seu texto e versão, com a opção de retirar nas configurações.
