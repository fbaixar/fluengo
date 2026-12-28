import { languageHeaders } from '../language/locale.ts';
import { copy } from '../language/messages/api.ts';
// Cliente da API: caminhos, métodos e formatos vêm dos contratos; nada entra sem validação.
import { publicGet, readPublic } from '../offline/cache.ts';
import {
  expectedUserHeader,
  apiErrorSchema,
  apiRoutes,
  type CourseId,
  type ErrorCode,
  type LearnerLocale,
  type LoginRequest,
  type PlacementAnswerRequest,
  type RegistrationConfirm,
  type ShopCategory,
} from '@fluengo/contracts';
import type { z } from 'zod';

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

export function createApi(send: typeof fetch = (...args) => fetch(...args)) {
  function call(route: Empty, options?: Options): Promise<void>;
  function call<T>(route: Route<T>, options?: Options): Promise<T>;
  async function call<T>(route: Route<T>, { id, query, body, owner }: Options = {}): Promise<T> {
    const path = id ? route.path.replace(/:\w+/, () => encodeURIComponent(id)) : route.path;
    const search = query ? `?${new URLSearchParams(query)}` : '';
    let response: Response;
    try {
      const url = `${base}${path}${search}`;
      const request =
        publicGet(url, route.method) && typeof caches !== 'undefined'
          ? (url: string, options: RequestInit) => readPublic(url, options, send)
          : send;
      response = await request(url, {
        method: route.method,
        credentials: 'same-origin',
        signal: AbortSignal.timeout(timeout),
        ...(body !== undefined && { body: JSON.stringify(body) }),
        headers: {
          ...languageHeaders(),
          ...(body !== undefined && {
            ...(owner !== undefined && { [expectedUserHeader]: owner }),
            'content-type': 'application/json',
          }),
        },
      });
    } catch {
      throw new ApiFailure('offline');
    }
    if (!response.ok) throw await failureOf(response);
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
    confirmPasswordReset: (body: RegistrationConfirm) => call(r.confirmPasswordReset, { body }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      call(r.changePassword, { body }),
    exportAccount: () => call(r.exportAccount),
    deleteAccount: (body: { password: string }) => call(r.deleteAccount, { body }),

    progress: (course: CourseId) => call(r.progress, { query: { course } }),
    progressSummary: () => call(r.progressSummary),
    weeklyGoal: (body: { course: CourseId; days: number }, owner: string) =>
      call(r.weeklyGoal, { body, owner }),
    reviewQueue: (course: CourseId) => call(r.reviewQueue, { query: { course } }),
    reviewAnswer: (body: Command & { itemId: string; text: string }) =>
      call(r.reviewAnswer, { body }),
    completeStory: (body: Command & { course: CourseId; storyId: string }) =>
      call(r.completeStory, { body }),

    flui: () => call(r.flui),
    shop: () => call(r.shop),
    buy: (body: Command & { itemId: string }, owner: string) => call(r.buy, { body, owner }),
    feed: (body: Command & { itemId: string }, owner: string) => call(r.feed, { body, owner }),
    wear: (body: Command & { category: ShopCategory; itemId: string | null }, owner: string) =>
      call(r.wear, { body, owner }),
    fluiName: (body: Command & { name: string }, owner: string) =>
      call(r.fluiName, { body, owner }),
  };
}

export type Api = ReturnType<typeof createApi>;
export const api = createApi();
