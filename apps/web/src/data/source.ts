// O único lugar que decide de onde vêm ninho, loja, nome, revisão e progresso: sem conta, do
// aparelho (com as regras de `@fluengo/learning`); com conta, da API.
import type {
  AnswerResponse,
  CourseDetail,
  CourseId,
  FluiResponse,
  ProgressSummary,
  ReviewItem,
  ShopCategory,
  ShopResponse,
} from '@fluengo/contracts';
import { fluiState } from '@fluengo/learning';
import type { Api } from '../api/client.ts';
import { shopFromLedger } from '../flui/shopModel.ts';
import type { GameWord } from '../game/rounds.ts';
import { uuid, type GuestStore, type ReviewRequest } from '../storage/guest.ts';

export type StoryDone = { eventId: string; course: CourseId; storyId: string; occurredAt: string };

export interface Source {
  /** `guest` ou o id da conta: separa o que cada um já viu neste aparelho. */
  owner: string;
  signedIn: boolean;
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
  holdReview(request: ReviewRequest): void;
  settleReview(eventId: string): void;
  pendingReviews(): ReviewRequest[];
  completeStory(event: StoryDone): Promise<void>;
}

export function guestSource(store: GuestStore): Source {
  return {
    owner: 'guest',
    signedIn: false,
    flui: async () => fluiState(store.ledger()),
    shop: async () => shopFromLedger(store.ledger(), new Date().toISOString()),
    buy: async (itemId) => store.buy(itemId),
    feed: async (itemId) => store.feed(itemId),
    wear: async (category, itemId) => store.wear(category, itemId),
    rename: async (name) => store.rename(name),
    completedLessonIds: async () => store.completedLessonIds(),
    summary: async (detail) => store.summary(detail),
    saveWeeklyGoal: async (course, days) => store.setWeeklyGoal(course, days),
    words: async (course) =>
      store.words(course).map(({ itemId, target, pt }) => ({ id: itemId, target, pt })),
    reviewQueue: async (course) => store.reviewQueue(course),
    submitReview: async (request) => store.answerReview(request),
    // A própria resposta já fica guardada no aparelho.
    holdReview: () => {},
    settleReview: () => {},
    pendingReviews: () => [],
    completeStory: async (event) => store.completeStory(event),
  };
}

export function accountSource(api: Api, store: GuestStore, userId: string): Source {
  const command = () => ({ eventId: uuid(), occurredAt: new Date().toISOString() });
  return {
    owner: userId,
    signedIn: true,
    flui: () => api.flui(),
    shop: () => api.shop(),
    buy: async (itemId) => void (await api.buy({ ...command(), itemId })),
    feed: async (itemId) => void (await api.feed({ ...command(), itemId })),
    wear: async (category, itemId) => void (await api.wear({ ...command(), category, itemId })),
    rename: async (name) => void (await api.fluiName({ ...command(), name })),
    completedLessonIds: async (course) => (await api.progress(course)).completedLessonIds,
    summary: () => api.progressSummary(),
    saveWeeklyGoal: (course, days) => api.weeklyGoal({ course, days }),
    async words(course) {
      const { completedLessonIds } = await api.progress(course);
      const lessons = await Promise.all(completedLessonIds.map((id) => api.lesson(id)));
      const words = lessons.flatMap(({ lesson }) => lesson.vocabulary);
      return [...new Map(words.map(({ id, target, pt }) => [id, { id, target, pt }])).values()];
    },
    reviewQueue: async (course) => (await api.reviewQueue(course)).items,
    submitReview: (request) => api.reviewAnswer(request),
    holdReview: (request) => store.holdReview(userId, request),
    settleReview: (eventId) => store.settleReview(eventId),
    pendingReviews: () => store.heldReviews(userId),
    completeStory: async (event) => void (await api.completeStory(event)),
  };
}
