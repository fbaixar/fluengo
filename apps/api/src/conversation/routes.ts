// Chamada de voz. Sem provedor, desligada. A conversa não é gravada em banco nem em log.
import {
  apiRoutes,
  conversationAnswerSchema,
  conversationPolicy,
  conversationSummaryResponseSchema,
  courseLocales,
  type ConversationRequest,
} from '@fluengo/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { parseBody } from '../account/routes.ts';
import type { Catalog } from '../catalog.ts';
import type { Config } from '../config.ts';
import { HttpError } from '../errors.ts';
import { ipKey } from '../security.ts';
import { createLimits, type Kind } from './limits.ts';
import { ProviderFailure, type ConversationInput, type ConversationProvider } from './provider.ts';

/** O formato pedido à IA é frouxo nos tamanhos de lista: o excesso é cortado aqui. */
const rawSummarySchema = z.object({
  corrections: z.array(z.unknown()),
  words: z.array(z.unknown()),
});

/** Sem acento, caixa, apóstrofo e pontuação: o que a transcrição de voz não decide. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/[\p{M}'’]+/gu, '')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Só fica a correção de uma frase que o aluno disse e que muda mais que a grafia da transcrição, e a
 * palavra que apareceu na conversa e que a tradução não repete.
 */
function summaryFrom(raw: unknown, { messages }: ConversationInput) {
  const { corrections, words } = rawSummarySchema.parse(raw);
  const said = messages.filter((m) => m.from === 'student').map((m) => ` ${plain(m.text)} `);
  const spoken = messages.map((m) => ` ${plain(m.text)} `);
  const { shape } = conversationSummaryResponseSchema;
  const item = shape.corrections.element;
  return conversationSummaryResponseSchema.parse({
    corrections: corrections
      .map((value) => item.parse(value))
      .filter(
        (c) =>
          plain(c.said) !== plain(c.better) && said.some((s) => s.includes(` ${plain(c.said)} `)),
      )
      .slice(0, 3),
    words: words
      .map((value) => shape.words.element.parse(value))
      .filter(
        (w) =>
          plain(w.word) !== plain(w.translation) &&
          spoken.some((s) => s.includes(` ${plain(w.word)} `)),
      )
      .slice(0, 5),
  });
}

export function conversationRoutes(
  app: FastifyInstance,
  options: {
    config: Config;
    catalog: Catalog;
    provider: ConversationProvider | undefined;
    now: () => Date;
  },
) {
  const { config, catalog, provider, now } = options;
  const settings = config.conversation;
  const reserve = createLimits(settings, now);
  const route = { bodyLimit: 64 * 1024 };

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.get(apiRoutes.conversationStatus.path, async () => ({
    enabled: provider !== undefined,
    maxTurns: settings.maxTurns,
    maxSeconds: conversationPolicy.maxSeconds,
  }));

  async function ask<T>(
    kind: Kind,
    request: FastifyRequest,
    reply: FastifyReply,
    schema: z.ZodType<ConversationRequest>,
    read: (raw: unknown, input: ConversationInput) => T,
  ) {
    if (!provider) throw new HttpError('UNAVAILABLE');
    const body: ConversationRequest = parseBody(schema, request.body);
    const { from, locale } = courseLocales[body.course];
    const input: ConversationInput = {
      target: locale,
      learner: from,
      levels: catalog.course(body.course)?.body.course.levels ?? ['pre-a1', 'a1'],
      messages: body.messages,
    };
    const slot = reserve(kind, body.callId, ipKey(request.ip));

    // Desiste por tempo, ou quando quem pediu fecha a conexão.
    const gone = new AbortController();
    const closed = () => {
      if (!reply.raw.writableEnded) gone.abort();
    };
    reply.raw.on('close', closed);
    const signal = AbortSignal.any([gone.signal, AbortSignal.timeout(settings.timeoutMs)]);
    let ok = false;
    try {
      const raw = kind === 'turn' ? provider.turn(input, signal) : provider.summary(input, signal);
      const result = read(await raw, input);
      ok = true;
      return { result, turnsLeft: slot.turnsLeft };
    } catch (error) {
      const failure = error instanceof ProviderFailure ? error : undefined;
      // Só o tipo da falha: a mensagem original pode trazer a chave ou a fala.
      request.log.warn(
        { kind: failure?.kind ?? 'unavailable', status: failure?.status },
        'IA não respondeu',
      );
      if (failure?.kind === 'limit') {
        throw new HttpError('RATE_LIMITED', {
          message: [
            'O Flui precisa descansar um pouco. Tente de novo mais tarde.',
            'Flui necesita descansar un poco. Inténtalo más tarde.',
          ],
        });
      }
      throw new HttpError('UNAVAILABLE');
    } finally {
      reply.raw.off('close', closed);
      slot.done(ok);
    }
  }

  app.post(apiRoutes.conversationTurn.path, route, async (request, reply) => {
    const schema = apiRoutes.conversationTurn.request;
    const { result, turnsLeft } = await ask('turn', request, reply, schema, (raw) =>
      conversationAnswerSchema.parse(raw),
    );
    return { ...result, turnsLeft };
  });

  app.post(apiRoutes.conversationSummary.path, route, async (request, reply) => {
    const schema = apiRoutes.conversationSummary.request;
    return (await ask('summary', request, reply, schema, summaryFrom)).result;
  });
}
