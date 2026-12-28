import { uiLocale } from '../language/locale.ts';
import { copy } from '../language/messages/data.ts';
// O único lugar que decide de onde vêm ninho, loja, nome, revisão e progresso: sem conta, do
// aparelho (com as regras de `@fluengo/learning`); com conta, da API, e o que é estudado entra na
// fila de envio.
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
import { fluiState, gradeText } from '@fluengo/learning';
import type { Api } from '../api/client.ts';
import { shopFromLedger } from '../flui/shopModel.ts';
import type { GameWord } from '../game/rounds.ts';
import {
  guestStore,
  uuid,
  type GuestStore,
  type LessonEvent,
  type ReviewRequest,
} from '../storage/guest.ts';
import type { Sync } from '../sync/index.ts';
import { pendingCommands } from './pendingCommands.ts';
import { browserStorage, pendingReviews } from './pendingReviews.ts';

export type StoryDone = { eventId: string; course: CourseId; storyId: string; occurredAt: string };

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
  summary(detail: CourseDetail): Promise<ProgressSummary>;
  saveWeeklyGoal(course: CourseId, days: number): Promise<void>;
  words(course: CourseId): Promise<GameWord[]>;
  reviewQueue(course: CourseId): Promise<ReviewItem[]>;
  submitReview(request: ReviewRequest): Promise<AnswerResponse>;
  /** Guarda a resposta antes do envio; lança quando o aparelho não deixa. */
  holdReview(request: ReviewRequest): void;
  recordAnswer(event: LessonEvent & { stepId: string; answer: Answer }): void;
  /** Sem `xpAwarded`, o XP é o que a conta calcular quando o envio chegar. */
  completeLesson(lesson: Parameters<GuestStore['completeLesson']>[0]): {
    xpAwarded?: number;
    saved: boolean;
  };
  completeStory(event: StoryDone): Promise<void>;
}

export function guestSource(store: GuestStore): Source {
  return {
    owner: 'guest',
    signedIn: false,
    lessons: store.lessons(null),
    flui: async () => fluiState(store.ledger(), undefined, uiLocale()),
    shop: async () => shopFromLedger(store.ledger(), new Date().toISOString()),
    buy: async (itemId) => store.buy(itemId),
    feed: async (itemId) => store.feed(itemId),
    wear: async (category, itemId) => store.wear(category, itemId),
    rename: async (name) => store.rename(name),
    completedLessonIds: async (course) => store.completedLessonIds(course),
    summary: async (detail) => store.summary(detail),
    async saveWeeklyGoal(course, days) {
      store.setWeeklyGoal(course, days);
      if (!store.saved()) throw new Error(copy().oAparelhoNaoDeixouGuardar);
    },
    words: async (course) =>
      store.words(course).map(({ itemId, target, pt }) => ({ id: itemId, target, pt })),
    reviewQueue: async (course) => store.reviewQueue(course),
    submitReview: async (request) => store.answerReview(request),
    // A própria resposta já fica guardada no aparelho.
    holdReview: () => {},
    recordAnswer: (event) => store.recordAnswer(event),
    completeLesson(lesson) {
      const { xpAwarded } = store.completeLesson(lesson);
      return { xpAwarded, saved: store.saved() };
    },
    // A tela só anuncia a conclusão quando ela fica guardada.
    async completeStory(event) {
      store.completeStory(event);
      if (!store.saved()) throw new Error(copy().oAparelhoNaoDeixouGuardar);
    },
  };
}

export function accountSource(
  api: Api,
  sync: Sync,
  userId: string,
  storage: Storage | undefined = browserStorage(),
  /** `false` depois que este navegador passou a outra conta: nada mais sai em nome desta. */
  mine: () => boolean = () => true,
): Source {
  const command = () => ({ eventId: uuid(), occurredAt: new Date().toISOString() });
  /** Alvo de cada item da fila, para corrigir a resposta mesmo sem rede. */
  const targets = new Map<string, string>();
  const courses = new Map<string, CourseId>();
  const held = pendingReviews(sync, userId, storage);
  const commands = pendingCommands(userId, storage);
  function check() {
    if (!mine()) throw new Error(copy().aContaDesteNavegadorMudou);
  }
  return {
    owner: userId,
    signedIn: true,
    lessons: guestStore.lessons(userId),
    flui: () => api.flui(),
    shop: () => api.shop(),
    async buy(itemId) {
      check();
      await commands.once(`buy:${itemId}`, { itemId }, api.buy);
      // Quem compra mais comida já viu o que sobrou: a oferta sem resposta não se repete.
      commands.forget(`feed:${itemId}`);
    },
    async feed(itemId) {
      check();
      await commands.once(`feed:${itemId}`, { itemId }, api.feed);
    },
    async wear(category, itemId) {
      check();
      await commands.once(`wear:${category}`, { category, itemId }, api.wear);
    },
    async rename(name) {
      check();
      await commands.once('name', { name }, api.fluiName);
    },
    completedLessonIds: async (course) => (await api.progress(course)).completedLessonIds,
    summary: () => api.progressSummary(),
    async saveWeeklyGoal(course, days) {
      check();
      await api.weeklyGoal({ course, days }, userId);
    },
    async words(course) {
      const { completedLessonIds } = await api.progress(course);
      const lessons = await Promise.all(completedLessonIds.map((id) => api.lesson(id)));
      const words = lessons.flatMap(({ lesson }) => lesson.vocabulary);
      return [...new Map(words.map(({ id, target, pt }) => [id, { id, target, pt }])).values()];
    },
    async reviewQueue(course) {
      // Antes e depois do pedido: o envio pode sair enquanto a fila vem, com o item ainda nela.
      const before = held.items(course);
      const { items } = await api.reviewQueue(course);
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
      const course = courses.get(request.itemId);
      if (course) held.add(request.eventId, { course, itemId: request.itemId });
      if (saved === 'memory') throw new Error(copy().oAparelhoNaoDeixouGuardar);
    },
    async submitReview({ eventId, itemId, text }) {
      check();
      // Pedido para esperar (429) é respeitado; a fila sai sozinha depois.
      const before = sync.getState();
      const state = (before.retryAt ?? 0) > Date.now() ? before : await sync.flush();
      if (state.pending > 0 || sync.rejectedEvents().some((event) => event.eventId === eventId))
        throw new Error(copy().aRespostaAindaNaoFoiAceita);
      return { eventId, result: gradeText(text, [targets.get(itemId) ?? '']).result, xpAwarded: 0 };
    },
    recordAnswer(event) {
      if (mine()) sync.enqueue({ kind: 'answer', ...command(), ...event });
    },
    completeLesson({ lessonId, lessonVersion }) {
      if (!mine()) return { saved: false };
      const result = sync.enqueue({
        kind: 'lessonCompleted',
        ...command(),
        lessonId,
        lessonVersion,
      });
      return { saved: result === 'saved' };
    },
    async completeStory(event) {
      check();
      if (sync.enqueue({ kind: 'story', ...event }) === 'memory')
        throw new Error(copy().oAparelhoNaoDeixouGuardar);
    },
  };
}
