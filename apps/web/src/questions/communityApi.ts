// Rotas da comunidade usadas pelo site: dúvidas, aviso de erro e painel. Os formatos vêm
// dos contratos, como no cliente principal; toda escrita leva o cabeçalho de quem espera.
import { reportNetwork } from '../connection/network.ts';
import { languageHeaders } from '../language/locale.ts';
import { ApiFailure } from '../api/client.ts';
import {
  apiErrorSchema,
  apiRoutes,
  expectedUserHeader,
  type AdminQueueResponse,
  type AnswerPost,
  type ErrorReportRequest,
  type PostReportReason,
  type ProfileRequest,
  type ProfileResponse,
  type QuestionPost,
  type QuestionsResponse,
} from '@fluengo/contracts';
import type { z } from 'zod';

const base = import.meta.env?.VITE_API_URL ?? '/api';
const timeout = 15_000;

interface Route<T> {
  method: string;
  path: string;
  response: z.ZodType<T> | null;
}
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

function request(route: Empty, options?: Options): Promise<void>;
function request<T>(route: Route<T>, options?: Options): Promise<T>;
async function request<T>(route: Route<T> | Empty, options: Options = {}): Promise<T | void> {
  const { id, query, owner, body } = options;
  const headers: Record<string, string> = {};
  if (route.method !== 'GET') headers[expectedUserHeader] = owner ?? 'guest';
  if (body !== undefined) headers['content-type'] = 'application/json';
  const path = id ? route.path.replace(/:\w+/, () => encodeURIComponent(id)) : route.path;
  const search = query ? `?${new URLSearchParams(query)}` : '';
  let response: Response;
  try {
    response = await fetch(`${base}${path}${search}`, {
      method: route.method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeout),
      ...(body !== undefined && { body: JSON.stringify(body) }),
      headers: { ...languageHeaders(), ...headers },
    });
    reportNetwork(true);
  } catch {
    reportNetwork(false);
    throw new ApiFailure('offline');
  }
  if (!response.ok) throw await failureOf(response);
  if (!route.response) return undefined;
  const parsed = route.response.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) throw new ApiFailure('invalid');
  return parsed.data as T;
}

export const communityApi = {
  profile: () => request<ProfileResponse>(apiRoutes.profile),
  setProfile: (body: ProfileRequest, owner: string) =>
    request<ProfileResponse>(apiRoutes.setProfile, { body, owner }),
  questions: (lessonId: string, before?: string) =>
    request<QuestionsResponse>(apiRoutes.questions, {
      id: lessonId,
      ...(before ? { query: { before } } : {}),
    }),
  askQuestion: (lessonId: string, body: { id: string; text: string }, owner: string) =>
    request<QuestionPost>(apiRoutes.ask, { id: lessonId, body, owner }),
  reply: (questionId: string, body: { id: string; text: string }, owner: string) =>
    request<AnswerPost>(apiRoutes.reply, { id: questionId, body, owner }),
  markHelped: (answerId: string, owner: string) =>
    request(apiRoutes.markHelped, { id: answerId, owner }),
  deletePost: (postId: string, owner: string) =>
    request(apiRoutes.deletePost, { id: postId, owner }),
  reportPost: (postId: string, reason: PostReportReason, owner: string) =>
    request(apiRoutes.reportPost, { id: postId, body: { reason }, owner }),
  reportError: (body: ErrorReportRequest, owner: string) =>
    request(apiRoutes.reportError, { body, owner }),
  adminQueue: () => request<AdminQueueResponse>(apiRoutes.adminQueue),
  adminCloseError: (errorId: string, owner: string) =>
    request(apiRoutes.adminCloseError, { id: errorId, owner }),
  adminPost: (post: { id: string; createdAt: string }, action: 'keep' | 'remove', owner: string) =>
    request(apiRoutes.adminPost, {
      id: post.id,
      body: { action, createdAt: post.createdAt },
      owner,
    }),
};
