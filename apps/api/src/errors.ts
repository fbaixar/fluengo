import { nameMessage, type NameProblem } from '@fluengo/learning';
import type { ApiError, ErrorCode, LearnerLocale } from '@fluengo/contracts';

const errors = {
  ACCOUNT_CHANGED: [409, 'A conta deste navegador mudou.', 'La cuenta de este navegador cambió.'],
  VALIDATION_FAILED: [
    400,
    'Confira os dados e tente de novo.',
    'Revisa los datos e inténtalo de nuevo.',
  ],
  UNAUTHENTICATED: [401, 'Entre na sua conta para continuar.', 'Inicia sesión para continuar.'],
  INVALID_CREDENTIALS: [
    401,
    'E-mail ou senha não conferem.',
    'El correo o la contraseña no coinciden.',
  ],
  INVALID_CODE: [
    400,
    'Código inválido ou vencido. Peça um novo código.',
    'El código no es válido o ya venció. Pide uno nuevo.',
  ],
  ORIGIN_NOT_ALLOWED: [
    403,
    'Pedido recusado por vir de outro endereço.',
    'Rechazamos la solicitud porque viene de otra dirección.',
  ],
  NOT_FOUND: [404, 'Não encontramos isso.', 'No encontramos eso.'],
  EVENT_CONFLICT: [
    409,
    'Este identificador já foi usado em outra coisa.',
    'Este identificador ya se usó para otra cosa.',
  ],
  LESSON_CHANGED: [
    409,
    'Esta lição mudou. Abra de novo para continuar.',
    'Esta lección cambió. Vuelve a abrirla para continuar.',
  ],
  NOT_FOR_SALE: [
    409,
    'Este item não se compra: ele se ganha estudando.',
    'Este artículo no se compra. ¡Te lo ganas estudiando!',
  ],
  ALREADY_OWNED: [409, 'Você já tem este item.', 'Ya tienes este artículo.'],
  STAGE_REQUIRED: [
    409,
    'Seu filhote ainda precisa crescer um pouco para isso.',
    'Tu polluelo necesita crecer un poco más para eso.',
  ],
  ACHIEVEMENT_REQUIRED: [
    409,
    'Este item pede uma conquista que ainda falta.',
    'Para conseguir este artículo, te falta un logro.',
  ],
  INSUFFICIENT_SEEDS: [
    409,
    'Faltam sementes. Uma lição rende mais algumas.',
    'Te faltan semillas. ¡Con una lección ganas unas más!',
  ],
  NOT_OWNED: [409, 'Você ainda não tem este item.', 'Todavía no tienes este artículo.'],
  WRONG_CATEGORY: [409, 'Este item não serve para isso.', 'Este artículo no sirve para eso.'],
  NAME_REFUSED: [
    400,
    'Que tal outro nome para o seu filhote?',
    '¿Qué tal otro nombre para tu polluelo?',
  ],
  RATE_LIMITED: [
    429,
    'Muitas tentativas. Espere um pouco e tente de novo.',
    'Demasiados intentos. Espera un poco e inténtalo de nuevo.',
  ],
  FORBIDDEN: [403, 'Você não tem acesso a isso.', 'No tienes acceso a eso.'],
  ACCOUNT_REQUIRED: [
    403,
    'Crie sua conta grátis para continuar.',
    'Crea tu cuenta gratis para continuar.',
  ],
  COMMUNITY_REQUIRED: [
    409,
    'Aceite participar da comunidade para continuar.',
    'Acepta participar en la comunidad para continuar.',
  ],
  POST_REFUSED: [
    400,
    'Não dá para publicar esse texto. Tente dizer de outro jeito.',
    'No se puede publicar ese texto. Intenta decirlo de otra forma.',
  ],
  UNAVAILABLE: [
    503,
    'O Flui não consegue conversar agora. Tente de novo daqui a pouco.',
    'Flui no puede conversar ahora. Inténtalo de nuevo en un momento.',
  ],
  INTERNAL_ERROR: [
    500,
    'Algo deu errado do nosso lado. Tente de novo.',
    'Algo salió mal de nuestro lado. Inténtalo de nuevo.',
  ],
} as const satisfies Partial<Record<ErrorCode, readonly [number, string, string]>>;

/** Mensagens de erro em inglês (en-US), por código. */
export const errorsEn = {
  ACCOUNT_CHANGED: 'The account in this browser has changed.',
  VALIDATION_FAILED: 'Check the details and try again.',
  UNAUTHENTICATED: 'Sign in to your account to continue.',
  INVALID_CREDENTIALS: "Your email or password doesn't match.",
  INVALID_CODE: 'This code is invalid or has expired. Request a new one.',
  ORIGIN_NOT_ALLOWED: 'We rejected the request because it came from another address.',
  NOT_FOUND: "We couldn't find that.",
  EVENT_CONFLICT: 'This ID has already been used for something else.',
  LESSON_CHANGED: 'This lesson has changed. Open it again to continue.',
  NOT_FOR_SALE: "This item isn't for sale. You earn it by studying.",
  ALREADY_OWNED: 'You already own this item.',
  STAGE_REQUIRED: 'Your pet still needs to grow a little more for that.',
  ACHIEVEMENT_REQUIRED: "This item requires an achievement you haven't unlocked yet.",
  INSUFFICIENT_SEEDS: 'Not enough seeds. A lesson earns you a few more.',
  NOT_OWNED: "You don't own this item yet.",
  WRONG_CATEGORY: "This item won't work for that.",
  NAME_REFUSED: 'How about another name for your pet?',
  RATE_LIMITED: 'Too many attempts. Wait a moment and try again.',
  FORBIDDEN: "You don't have access to that.",
  ACCOUNT_REQUIRED: 'Create your free account to continue.',
  COMMUNITY_REQUIRED: 'Accept to join the community to continue.',
  POST_REFUSED: "We can't post that text. Try saying it another way.",
  UNAVAILABLE: "Flui can't chat right now. Try again in a little while.",
  INTERNAL_ERROR: 'Something went wrong on our end. Try again.',
} as const satisfies Record<keyof typeof errors, string>;
export const errorsIt = {
  ACCOUNT_CHANGED: 'L’account in questo browser è cambiato.',
  VALIDATION_FAILED: 'Controlla i dati e riprova.',
  UNAUTHENTICATED: 'Accedi al tuo account per continuare.',
  INVALID_CREDENTIALS: 'Email o password errata.',
  INVALID_CODE: 'Codice non valido o scaduto. Richiedine un altro.',
  ORIGIN_NOT_ALLOWED: 'Richiesta rifiutata perché proviene da un altro indirizzo.',
  NOT_FOUND: 'Elemento non trovato.',
  EVENT_CONFLICT: 'Questo ID è già stato usato per un’altra operazione.',
  LESSON_CHANGED: 'La lezione è cambiata. Riaprila per continuare.',
  NOT_FOR_SALE: 'Questo oggetto non è in vendita. Si ottiene studiando.',
  ALREADY_OWNED: 'Possiedi già questo oggetto.',
  STAGE_REQUIRED: 'Il tuo Flui deve crescere ancora un po’.',
  ACHIEVEMENT_REQUIRED: 'Per ottenere questo oggetto devi prima raggiungere un traguardo.',
  INSUFFICIENT_SEEDS: 'Semi insufficienti. Fai una lezione per guadagnarne altri.',
  NOT_OWNED: 'Non possiedi ancora questo oggetto.',
  WRONG_CATEGORY: 'Questo oggetto non è adatto.',
  NAME_REFUSED: 'Che ne dici di un altro nome per il tuo Flui?',
  RATE_LIMITED: 'Troppi tentativi. Attendi un momento e riprova.',
  FORBIDDEN: 'Non hai accesso a questo contenuto.',
  ACCOUNT_REQUIRED: 'Crea un account gratuito per continuare.',
  COMMUNITY_REQUIRED: 'Accetta di partecipare alla community per continuare.',
  POST_REFUSED: 'Non possiamo pubblicare questo testo. Prova a riformularlo.',
  UNAVAILABLE: 'Flui non può parlare ora. Riprova tra poco.',
  INTERNAL_ERROR: 'Si è verificato un errore sul nostro server. Riprova.',
} as const satisfies Record<keyof typeof errors, string>;

/** Mensagem própria de uma recusa: português e espanhol. */
export type Message = readonly [pt: string, es: string];

export class HttpError extends Error {
  readonly status: number;
  readonly retryAfter: number | undefined;
  readonly code: keyof typeof errors;
  private readonly fields: string[] | undefined;
  private readonly reason: NameProblem | undefined;
  private readonly custom: Message | undefined;
  constructor(
    code: keyof typeof errors,
    options: {
      status?: number;
      fields?: string[];
      retryAfter?: number;
      reason?: NameProblem;
      message?: Message;
    } = {},
  ) {
    super(code);
    this.code = code;
    this.status = options.status ?? errors[code][0];
    this.retryAfter = options.retryAfter;
    this.fields = options.fields;
    this.reason = options.reason;
    this.custom = options.message;
  }
  body(locale: LearnerLocale): ApiError {
    const spanish = locale === 'es-CO';
    const message = this.reason
      ? nameMessage(this.reason, locale)
      : locale === 'it-IT'
        ? errorsIt[this.code]
        : locale === 'en-US'
          ? errorsEn[this.code]
          : (this.custom?.[spanish ? 1 : 0] ?? errors[this.code][spanish ? 2 : 1]);
    return { error: { code: this.code, message, ...(this.fields ? { fields: this.fields } : {}) } };
  }
}
