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
  transferencia_email: { pt: string; es: string };
}

export const identity: LegalIdentity = {
  responsavel: '',
  documento: '',
  endereco: '',
  email: '',
  telefone: '',
  encarregado: '',
  vigencia: '',
  provedor_email: '',
  transferencia_email: { pt: '', es: '' },
};

export type LegalLanguage = 'pt' | 'es';

/** Os valores de um idioma, ou `undefined` se faltar algum. */
export function legalValues(from: LegalIdentity, language: LegalLanguage) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from.vigencia)) return undefined;
  const date = new Date(`${from.vigencia}T12:00:00Z`);
  // 30 de fevereiro viraria março.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== from.vigencia)
    return undefined;
  const values: Record<string, string> = {
    ...from,
    transferencia_email: from.transferencia_email[language],
    vigencia: date.toLocaleDateString(language === 'es' ? 'es-CO' : 'pt-BR', {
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
