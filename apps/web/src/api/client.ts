import { languageHeaders } from '../language/locale.ts';
import { copy } from '../language/messages/api.ts';
// Cliente da API: caminhos, métodos e formatos vêm dos contratos; nada entra sem validação.
import { reportNetwork } from '../connection/network.ts';
import {
  expectedUserHeader,
  visitHeader,
  apiErrorSchema,
  apiRoutes,
  type CourseId,
  type CommunityLanguage,
  type DeviceConsentRequest,
  type ErrorCode,
  type LearnerLocale,
  type LoginRequest,
  type PlacementAnswerRequest,
  type ProfileRequest,
  type MarketingRequest,
  type PasswordResetConfirm,
  type RegistrationConfirm,
  type ShopCategory,
} from '@fluengo/contracts';
import { z } from 'zod';

export type FailureKind = 'offline' | 'not-found' | 'server' | 'invalid';

export class ApiFailure extends Error {
  readonly kind: FailureKind;
  /** Código do contrato e mensagem da API, quando o servidor respondeu com eles. */
  readonly code?: ErrorCode;
  readonly fields?: string[];
  readonly retryAfterSeconds?: number;
  constructor(
    kind: FailureKind,
    details: {
      code?: ErrorCode;
      message?: string;
      fields?: string[] | undefined;
      retryAfterSeconds?: number;
    } = {},
  ) {
    super(details.message ?? copy().falhaNaAPI(kind));
    this.kind = kind;
    if (details.code) this.code = details.code;
    if (details.fields) this.fields = details.fields;
    if (details.retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = details.retryAfterSeconds;
    }
  }
}

const base = import.meta.env?.VITE_API_URL ?? '/api';
const timeout = 15_000;

interface Route<T> {
  method: string;
  path: string;
  response: z.ZodType<T> | null;
}
/** Sem corpo de resposta (204). */
interface Empty {
  method: string;
  path: string;
  response: null;
}
interface Options {
  owner?: string;
  /** Rota de progresso: o visitante a usa com o aparelho dele. */
  progress?: boolean;
  id?: string;
  query?: Record<string, string>;
  body?: unknown;
}

async function failureOf(response: Response) {
  const kind = response.status === 404 ? 'not-found' : 'server';
  const error = apiErrorSchema.safeParse(await response.json().catch(() => undefined)).data?.error;
  const seconds = Number(response.headers.get('retry-after') ?? NaN);
  return new ApiFailure(kind, {
    ...(error && { code: error.code, message: error.message, fields: error.fields }),
    ...(Number.isFinite(seconds) && { retryAfterSeconds: seconds }),
  });
}

/** O aparelho de quem usa sem conta (`device/registration.ts`). */
export interface Visitor {
  visit(): string | null;
  ready(): Promise<boolean>;
  renew(): Promise<boolean>;
  recover(): Promise<boolean>;
}

/**
 * Com `visitor`, as rotas de progresso vão como visitante. `refused` avisa que o servidor não
 * aceitou a visita: alguém entrou neste aparelho.
 */
export function createApi(
  send: typeof fetch = (...args) => fetch(...args),
  visitor?: Visitor,
  refused: () => void = () => {},
) {
  function call(route: Empty, options?: Options): Promise<void>;
  function call<T>(route: Route<T>, options?: Options): Promise<T>;
  async function call<T>(route: Route<T>, options: Options = {}): Promise<T> {
    const { id, query, owner, progress } = options;
    let { body } = options;
    const guest = progress ? visitor : undefined;
    const headers: Record<string, string> = {};
    if (guest) {
      await guest.ready();
      headers[expectedUserHeader] = 'guest';
      if (route.method !== 'GET') {
        // Um pedido repetido traz a visita em que foi feito; ela não é trocada.
        const { visit: made, ...rest } = (body ?? {}) as { visit?: string };
        const visit = made ?? guest.visit();
        if (!visit) throw new ApiFailure('offline');
        headers[visitHeader] = visit;
        body = rest;
      }
    } else if (owner !== undefined) headers[expectedUserHeader] = owner;
    const path = id ? route.path.replace(/:\w+/, () => encodeURIComponent(id)) : route.path;
    const search = query ? `?${new URLSearchParams(query)}` : '';
    const request = async () => {
      const url = `${base}${path}${search}`;
      return send(url, {
        method: route.method,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: AbortSignal.timeout(timeout),
        ...(body !== undefined && { body: JSON.stringify(body) }),
        headers: {
          ...languageHeaders(),
          ...(body !== undefined && { 'content-type': 'application/json' }),
          ...headers,
        },
      });
    };
    const attempt = async () => {
      try {
        const answer = await request();
        reportNetwork(true);
        return answer;
      } catch {
        reportNetwork(false);
        throw new ApiFailure('offline');
      }
    };
    let response = await attempt();
    // Aparelho não reconhecido: registra de novo e tenta uma vez só.
    if (guest && response.status === 401) {
      await guest.recover();
      response = await attempt();
    }
    if (!response.ok) {
      const failure = await failureOf(response);
      if (guest && failure.code === 'ACCOUNT_CHANGED') {
        void guest.renew();
        refused();
      }
      throw failure;
    }
    if (!route.response) return undefined as T;
    const parsed = route.response.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success) throw new ApiFailure('invalid');
    return parsed.data;
  }

  const r = apiRoutes;
  type Command = { eventId: string; occurredAt: string };
  return {
    courses: (from?: LearnerLocale) => call(r.courses, from ? { query: { from } } : {}),
    course: (id: string) => call(r.course, { id }),
    lesson: (id: string) => call(r.lesson, { id }),
    stories: (course: CourseId) => call(r.stories, { id: course }),
    story: (id: string) => call(r.story, { id }),
    startPlacement: (body: { course: CourseId }, owner: string) =>
      call(r.startPlacement, { body, owner }),
    answerPlacement: (body: PlacementAnswerRequest, owner: string) =>
      call(r.answerPlacement, { body, owner }),

    session: () => call(r.currentSession),
    login: (body: LoginRequest) => call(r.login, { body }),
    logout: () => call(r.logout),
    logoutAll: () => call(r.logoutAll),
    requestRegistration: (body: { email: string }) => call(r.requestRegistration, { body }),
    confirmRegistration: (body: RegistrationConfirm) => call(r.confirmRegistration, { body }),
    requestPasswordReset: (body: { email: string }) => call(r.requestPasswordReset, { body }),
    confirmPasswordReset: (body: PasswordResetConfirm) => call(r.confirmPasswordReset, { body }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      call(r.changePassword, { body }),
    exportAccount: () => call(r.exportAccount),
    marketing: (owner: string) => call(r.marketing, { owner }),
    setMarketing: (body: MarketingRequest, owner: string) => call(r.setMarketing, { body, owner }),
    deleteAccount: (body: { password: string }, owner: string) =>
      call(r.deleteAccount, { body, owner }),

    progress: (course: CourseId) => call(r.progress, { query: { course }, progress: true }),
    shareStreak: (day: string, owner: string) =>
      call(
        { method: 'GET', path: '/streak', response: z.object({ streak: z.int().positive() }) },
        { query: { day, completed: '1' }, progress: true, owner },
      ),
    progressSummary: () => call(r.progressSummary, { progress: true }),
    weeklyGoal: (body: { course: CourseId; days: number }, owner: string) =>
      call(r.weeklyGoal, { body, owner, progress: true }),
    reviewQueue: (course: CourseId) => call(r.reviewQueue, { query: { course }, progress: true }),
    // Repetidas com o mesmo `eventId` da fila, devolvem o recibo: é dali que vem o XP do fim.
    completeLesson: (body: Command & { lessonId: string; lessonVersion: string }, owner?: string) =>
      call(r.completeLesson, { body, progress: true, ...(owner && { owner }) }),
    reviewAnswer: (body: Command & { itemId: string; text: string }, owner?: string) =>
      call(r.reviewAnswer, { body, progress: true, ...(owner && { owner }) }),
    completeStory: (body: Command & { course: CourseId; storyId: string }, owner?: string) =>
      call(r.completeStory, { body, progress: true, ...(owner && { owner }) }),

    flui: () => call(r.flui, { progress: true }),
    shop: () => call(r.shop, { progress: true }),
    buy: (body: Command & { itemId: string }, owner: string) =>
      call(r.buy, { body, owner, progress: true }),
    feed: (body: Command & { itemId: string }, owner: string) =>
      call(r.feed, { body, owner, progress: true }),
    wear: (body: Command & { category: ShopCategory; itemId: string | null }, owner: string) =>
      call(r.wear, { body, owner, progress: true }),
    fluiName: (body: Command & { name: string }, owner: string) =>
      call(r.fluiName, { body, owner, progress: true }),

    deviceConsent: () => call(r.deviceConsent),
    setDeviceConsent: (body: DeviceConsentRequest) => call(r.setDeviceConsent, { body }),
    accountDevices: () => call(r.accountDevices),
    disconnectDevice: (id: string) => call(r.disconnectDevice, { id }),

    profile: () => call(r.profile),
    setProfile: (body: ProfileRequest, owner: string) => call(r.setProfile, { body, owner }),
    ranking: (query: { language: CommunityLanguage; week?: 'current' | 'last' }) =>
      call(r.ranking, {
        query: { language: query.language, week: query.week ?? 'current' },
      }),
  };
}

export type Api = ReturnType<typeof createApi>;
export const api = createApi();
