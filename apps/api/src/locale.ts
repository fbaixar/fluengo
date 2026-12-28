import type { LearnerLocale } from '@fluengo/contracts';
import type { FastifyRequest, FastifyReply } from 'fastify';

export function requestLocale(request: FastifyRequest): LearnerLocale {
  let best = 0;
  let locale: LearnerLocale = 'pt-BR';
  for (const range of request.headers['accept-language']?.split(',') ?? []) {
    const match =
      /^(es|pt)(?:-[a-z0-9]{1,8})*(?:\s*;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(
        range.trim(),
      );
    if (!match) continue;
    const weight = Number(match[2] ?? 1);
    if (weight > best) {
      best = weight;
      locale = match[1]?.toLowerCase() === 'es' ? 'es-CO' : 'pt-BR';
    }
  }
  return locale;
}

export function responseLocale(reply: FastifyReply) {
  const locale = requestLocale(reply.request);
  reply.header('content-language', locale);
  const vary = reply.getHeader('vary');
  if (!vary) reply.header('vary', 'Accept-Language');
  else if (!/(?:^|,)\s*(?:accept-language|\*)\s*(?:,|$)/i.test(String(vary)))
    reply.header('vary', String(vary) + ', Accept-Language');
  return locale;
}
