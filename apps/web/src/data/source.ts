import { copy } from '../language/messages/data.ts';
// Ninho, loja, nome, revisão e progresso vêm da API, para conta e visitante: o que é estudado entra
// na fila de envio. No aparelho fica só a fila e a lição que dá para retomar.
import type {
  Answer,
  AnswerResponse,
  CourseDetail,
  CourseId,
  FluiResponse,
  ProgressSummary,
  ReviewItem,
  ShopCategory,
  ShopResponse,
} from '@fluengo/contracts';
import { gradeText } from '@fluengo/learning';
import { ApiFailure, type Api, type Visitor } from '../api/client.ts';
import type { GameWord } from '../game/rounds.ts';
import { guestStore, uuid, type GuestStore } from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { pendingCommands } from './pendingCommands.ts';
import { browserStorage, pendingReviews } from './pendingReviews.ts';

export type StoryDone = { eventId: string; course: CourseId; storyId: string; occurredAt: string };
export type ReviewRequest = { eventId: string; itemId: string; text: string; occurredAt: string };
export interface LessonEvent {
  lessonId: string;
  lessonVersion: string;
}
/** O XP que o servidor deu; `undefined` quando ele não confirmou o envio. */
export type Awarded = { xp: Promise<number | undefined> };
export interface Source {
  /** `guest` ou o id da conta: separa o que cada um já viu neste aparelho. */
  owner: string;
  signedIn: boolean;
  /** Lição em andamento de quem estuda. */
  lessons: ReturnType<GuestStore['lessons']>;
  flui(): Promise<FluiResponse>;
  shop(): Promise<ShopResponse>;
  buy(itemId: string): Promise<void>;
  feed(itemId: string): Promise<void>;
  wear(category: ShopCategory, itemId: string | null): Promise<void>;
  rename(name: string): Promise<void>;
  completedLessonIds(course: CourseId): Promise<string[]>;
  shareStreak(day: string): Promise<number>;
  summary(detail: CourseDetail): Promise<ProgressSummary>;
  saveWeeklyGoal(course: CourseId, days: number): Promise<void>;
  words(course: CourseId): Promise<GameWord[]>;
  reviewQueue(course: CourseId): Promise<ReviewItem[]>;
  submitReview(request: ReviewRequest): Promise<AnswerResponse>;
  /** Guarda a resposta antes do envio; lança quando o aparelho não deixa. */
  holdReview(request: ReviewRequest): void;
  recordAnswer(event: LessonEvent & { stepId: string; answer: Answer }): void;
  /** Sem `xpAwarded`, o XP é o que a conta calcular quando o envio chegar. */
  /** Quem calcula o XP é o servidor, quando o envio chegar. */
  completeLesson(lesson: LessonEvent): { saved: boolean } & Partial<Awarded>;
  completeStory(event: StoryDone): Promise<Awarded>;
}

function remoteSource(
  api: Api,
  sync: Sync,
  userId: string,
  storage: Storage | undefined,
  /** `false` depois que este navegador passou a outra pessoa: nada mais sai em nome desta. */
  mine: () => boolean,
  visitor?: Visitor,
): Source {
  const signedIn = visitor === undefined;
  /** A visita do visitante fica no pedido: repetido, ele vai com a mesma. */
  async function made() {
    if (!visitor) return {};
    await visitor.ready();
    const visit = visitor.visit();
    if (!visit) throw new ApiFailure('offline');
    return { visit };
  }
  const command = () => ({ eventId: uuid(), occurredAt: new Date().toISOString() });
  /** Alvo de cada item da fila, para corrigir a resposta mesmo sem rede. */
  const targets = new Map<string, string>();
  const occurred = new Map<string, string>();
  const courses = new Map<string, CourseId>();
  const held = pendingReviews(sync, userId, storage);
  const commands = pendingCommands(userId, storage);
  function check() {
    if (!mine()) throw new Error(copy().aContaDesteNavegadorMudou);
  }
  const owner = signedIn ? userId : undefined;

  /** Envia a fila e diz se este evento foi aceito, e em que visita ele foi feito. */
  async function deliver(eventId: string) {
    let visit: string | undefined;
    if (visitor) {
      await visitor.ready();
      // Lida antes do envio: depois de confirmado, o evento sai do aparelho.
      visit = sync.visitOf(eventId);
    }
    // Pedido para esperar (429) é respeitado; a fila sai sozinha depois.
    const before = sync.getState();
    const state = (before.retryAt ?? 0) > Date.now() ? before : await sync.flush();
    if (state.pending > 0 || sync.rejectedEvents().some((event) => event.eventId === eventId))
      return undefined;
    return { ...(visit && { visit }) };
  }

  /** Repete o evento já aceito na rota própria: o recibo guardado traz o XP. */
  async function awarded(
    eventId: string,
    ask: (made: { visit?: string }) => Promise<{ xpAwarded: number }>,
  ) {
    try {
      const sent = await deliver(eventId);
      // Sem a visita em que foi feito, o visitante não pergunta: poderia contar para outro.
      if (!sent || !mine() || (visitor && !sent.visit)) return undefined;
      return (await ask(sent)).xpAwarded;
    } catch {
      return undefined;
    }
  }
  return {
    owner: userId,
    signedIn,
    lessons: guestStore.lessons(signedIn ? userId : null),
    flui: () => api.flui(),
    shop: () => api.shop(),
    async buy(itemId) {
      check();
      await commands.once(`buy:${itemId}`, { itemId, ...(await made()) }, api.buy);
      // Quem compra mais comida já viu o que sobrou: a oferta sem resposta não se repete.
      commands.forget(`feed:${itemId}`);
    },
    async feed(itemId) {
      check();
      await commands.once(`feed:${itemId}`, { itemId, ...(await made()) }, api.feed);
    },
    async wear(category, itemId) {
      check();
      await commands.once(`wear:${category}`, { category, itemId, ...(await made()) }, api.wear);
    },
    async rename(name) {
      check();
      await commands.once('name', { name, ...(await made()) }, api.fluiName);
    },
    completedLessonIds: async (course) => (await api.progress(course)).completedLessonIds,
    shareStreak: async (day) => (await api.shareStreak(day, userId)).streak,
    summary: () => api.progressSummary(),
    async saveWeeklyGoal(course, days) {
      check();
      await api.weeklyGoal({ course, days }, userId);
      // Escolha mais nova: a antiga, se ainda esperava o envio, não volta por cima.
      guestStore.dropGoal(course, owner ?? null);
    },
    async words(course) {
      const { completedLessonIds } = await api.progress(course);
      const lessons = await Promise.all(completedLessonIds.map((id) => api.lesson(id)));
      const words = lessons.flatMap(({ lesson }) => lesson.vocabulary);
      return [...new Map(words.map(({ id, target, pt }) => [id, { id, target, pt }])).values()];
    },
    async reviewQueue(course) {
      check();
      // Antes e depois do pedido: o envio pode sair enquanto a fila vem, com o item ainda nela.
      const before = held.items(course);
      const { items } = await api.reviewQueue(course);
      // Quem entrou ou saiu enquanto a fila vinha é outra pessoa: não mexe no envio dela.
      check();
      const waiting = new Set([...before, ...held.items(course)]);
      for (const item of items) {
        targets.set(item.itemId, item.target);
        courses.set(item.itemId, course);
      }
      // Quem já tem resposta guardada não volta: só o envio a manda de novo, com o mesmo id.
      return items.filter((item) => !waiting.has(item.itemId));
    },
    holdReview(request) {
      check();
      const saved = sync.enqueue({ kind: 'review', ...request });
      occurred.set(request.eventId, request.occurredAt);
      const course = courses.get(request.itemId);
      if (course) held.add(request.eventId, { course, itemId: request.itemId });
      if (saved === 'memory') throw new Error(copy().oAparelhoNaoDeixouGuardar);
    },
    async submitReview({ eventId, itemId, text }) {
      check();
      const sent = await deliver(eventId);
      if (!sent) throw new Error(copy().aRespostaAindaNaoFoiAceita);
      const local = () => ({
        eventId,
        result: gradeText(text, [targets.get(itemId) ?? '']).result,
        xpAwarded: 0,
      });
      if (visitor && !sent.visit) return local();
      const occurredAt = occurred.get(eventId) ?? new Date().toISOString();
      // Já aceita: sem este recibo, vale a correção daqui, sem número de XP.
      try {
        return await api.reviewAnswer({ eventId, itemId, text, occurredAt, ...sent }, owner);
      } catch {
        return local();
      }
    },
    recordAnswer(event) {
      if (mine()) sync.enqueue({ kind: 'answer', ...command(), ...event });
    },
    completeLesson({ lessonId, lessonVersion }) {
      if (!mine()) return { saved: false, xp: Promise.resolve(undefined) };
      const event = { ...command(), lessonId, lessonVersion };
      const result = sync.enqueue({ kind: 'lessonCompleted', ...event });
      const xp = awarded(event.eventId, (made) => api.completeLesson({ ...event, ...made }, owner));
      return { saved: result === 'saved', xp };
    },
    async completeStory(event) {
      check();
      if (sync.enqueue({ kind: 'story', ...event }) === 'memory')
        throw new Error(copy().oAparelhoNaoDeixouGuardar);
      return {
        xp: awarded(event.eventId, (made) => api.completeStory({ ...event, ...made }, owner)),
      };
    },
  };
}

export function accountSource(
  api: Api,
  sync: Sync,
  userId: string,
  storage: Storage | undefined = browserStorage(),
  mine: () => boolean = () => true,
): Source {
  return remoteSource(api, sync, userId, storage, mine);
}

/** `api` é a do visitante: `createApi(send, visitor)`. */
export function guestSource(
  api: Api,
  sync: Sync,
  visitor: Visitor,
  storage: Storage | undefined = browserStorage(),
  mine: () => boolean = () => true,
): Source {
  return remoteSource(api, sync, 'guest', storage, mine, visitor);
}
