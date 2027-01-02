// Quem responde pelo Fluengo, nos textos legais. Enquanto faltar um campo, as telas dizem que o
// texto está em preparação e o cadastro não o cita: texto legal com lacuna não vai ao ar.
// Este repositório é público: o que for escrito aqui aparece também na página.
export interface LegalIdentity {
  responsavel: string;
  documento: string;
  endereco: string;
  email: string;
  telefone: string;
  /** Quem atende sobre dados pessoais (LGPD, art. 41). Pode ser a mesma pessoa. */
  encarregado: string;
  /** Dia em que esta versão passa a valer: `AAAA-MM-DD`. */
  vigencia: string;
  /** Empresa que entrega os e-mails com código. */
  provedor_email: string;
  /** Onde ela trata os dados e em que regra da LGPD (art. 33) isso se apoia, por idioma. */
  transferencia_email: { pt: string; es: string; en: string; it?: string };
}

export const identity: LegalIdentity = {
  responsavel: 'CGR Serviços',
  documento: '57.369.069/0001-04',
  endereco: 'Avenida Paulista, 1015, sala 221, São Paulo (SP), Brasil',
  email: 'contato@fluengo.org',
  telefone: '+55 16 99793-1332',
  encarregado: 'CGR Serviços',
  vigencia: '2026-12-30',
  provedor_email: 'Resend',
  transferencia_email: {
    pt: 'A Resend pode tratar e guardar os dados das mensagens nos Estados Unidos. O envio dos códigos e avisos da conta é necessário para cumprir o contrato que você pediu (LGPD, art. 33, IX, com o art. 7º, V). As novidades dependem da sua autorização específica, pedida em caixa própria que avisa que os dados vão para os Estados Unidos (art. 33, VIII); ela pode ser retirada a qualquer momento.',
    es: 'Resend puede tratar y conservar los datos de los mensajes en Estados Unidos. El envío de los códigos y avisos de la cuenta es necesario para cumplir el contrato que pediste (LGPD, art. 33, IX, con el art. 7, V). Las novedades dependen de tu autorización específica, pedida en una casilla propia que avisa que los datos van a Estados Unidos (art. 33, VIII); puedes retirarla en cualquier momento.',
    it: 'Resend può trattare e conservare i dati dei messaggi negli Stati Uniti. L’invio dei codici e degli avvisi dell’account è necessario per eseguire il contratto che hai richiesto (LGPD, art. 33, IX, con art. 7, V). Le novità richiedono un’autorizzazione specifica tramite una casella separata che segnala il trasferimento dei dati negli Stati Uniti (art. 33, VIII). Puoi revocarla in qualsiasi momento.',
    en: 'Resend may process and store message data in the United States. Sending account codes and notices is necessary to perform the contract you requested (LGPD, art. 33, IX, with art. 7, V). News depends on your specific consent, requested in a separate checkbox that states the data goes to the United States (art. 33, VIII); you can withdraw it at any time.',
  },
};

export type LegalLanguage = 'pt' | 'es' | 'en' | 'it';
const dateLocales: Record<LegalLanguage, string> = {
  pt: 'pt-BR',
  es: 'es-CO',
  en: 'en-US',
  it: 'it-IT',
};

/** Os valores de um idioma, ou `undefined` se faltar algum. */
export function legalValues(from: LegalIdentity, language: LegalLanguage) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from.vigencia)) return undefined;
  const date = new Date(`${from.vigencia}T12:00:00Z`);
  // 30 de fevereiro viraria março.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== from.vigencia)
    return undefined;
  const values: Record<string, string> = {
    ...from,
    transferencia_email: from.transferencia_email[language] ?? '',
    vigencia: date.toLocaleDateString(dateLocales[language], {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  };
  return Object.values(values).every((value) => value.trim()) ? values : undefined;
}

export const legalReady = (from: LegalIdentity = identity) =>
  legalValues(from, 'pt') !== undefined && legalValues(from, 'es') !== undefined;
