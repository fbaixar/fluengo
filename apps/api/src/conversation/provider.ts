// Interface do provedor de IA: trocar de IA é escrever outro destes.
import type { ConversationMessage, LearnerLocale, Level } from '@fluengo/contracts';

/** Tudo o que a IA recebe. Nada que identifique a pessoa. */
export interface ConversationInput {
  target: 'en-US' | 'es-CO' | 'pt-BR' | (string & {});
  learner: LearnerLocale | (string & {});
  levels: readonly (Level | (string & {}))[];
  messages: ConversationMessage[];
}

/** A saída é `unknown`: quem chama valida. */
export interface ConversationProvider {
  turn(input: ConversationInput, signal: AbortSignal): Promise<unknown>;
  summary(input: ConversationInput, signal: AbortSignal): Promise<unknown>;
}

/** Sem a mensagem nem a resposta originais: elas podem carregar a chave ou a fala do aluno. */
export class ProviderFailure extends Error {
  readonly kind: 'limit' | 'unavailable';
  readonly status: number | undefined;

  constructor(kind: 'limit' | 'unavailable', status?: number) {
    super(`falha do provedor: ${kind}`);
    this.name = 'ProviderFailure';
    this.kind = kind;
    this.status = status;
  }
}
