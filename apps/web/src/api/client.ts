// Cliente da API: caminhos e formatos vêm dos contratos; nada entra sem validação.
import { apiRoutes } from '@fluengo/contracts';
import type { z } from 'zod';

export type FailureKind = 'offline' | 'not-found' | 'server' | 'invalid';

export class ApiFailure extends Error {
  readonly kind: FailureKind;
  constructor(kind: FailureKind) {
    super(`Falha na API: ${kind}`);
    this.kind = kind;
  }
}

const base = import.meta.env?.VITE_API_URL ?? '/api';
const timeout = 15_000;

export function createApi(send: typeof fetch = (...args) => fetch(...args)) {
  async function get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    let response: Response;
    try {
      response = await send(`${base}${path}`, {
        credentials: 'same-origin',
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new ApiFailure('offline');
    }
    if (!response.ok) throw new ApiFailure(response.status === 404 ? 'not-found' : 'server');
    const parsed = schema.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success) throw new ApiFailure('invalid');
    return parsed.data;
  }
  const path = (template: string, id: string) =>
    template.replace(/:\w+/, () => encodeURIComponent(id));

  return {
    courses: () => get(apiRoutes.courses.path, apiRoutes.courses.response),
    course: (id: string) => get(path(apiRoutes.course.path, id), apiRoutes.course.response),
    lesson: (id: string) => get(path(apiRoutes.lesson.path, id), apiRoutes.lesson.response),
  };
}

export type Api = ReturnType<typeof createApi>;
export const api = createApi();
