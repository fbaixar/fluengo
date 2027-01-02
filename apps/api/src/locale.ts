import type { LearnerLocale } from '@fluengo/contracts';
import type { FastifyRequest, FastifyReply } from 'fastify';

export function requestLocale(request: FastifyRequest): LearnerLocale {
  let best = 0;
  let locale: LearnerLocale = 'pt-BR';
  for (const range of request.headers['accept-language']?.split(',') ?? []) {
    const match =
      /^(es|pt|en|it)(?:-[a-z0-9]{1,8})*(?:\s*;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(
        range.trim(),
      );
    if (
      !match ||
      (match[1]?.toLowerCase() === 'it' && process.env.FLUENGO_ITALIAN_UI !== '1') ||
      (match[1]?.toLowerCase() === 'en' && process.env.FLUENGO_ENGLISH !== '1')
    )
      continue;
    const weight = Number(match[2] ?? 1);
    if (weight > best) {
      best = weight;
      locale =
        match[1]?.toLowerCase() === 'es'
          ? 'es-CO'
          : match[1]?.toLowerCase() === 'en'
            ? 'en-US'
            : match[1]?.toLowerCase() === 'it'
              ? 'it-IT'
              : 'pt-BR';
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
