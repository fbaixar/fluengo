// Corrige a fala de um passo publicado. Sem conta e sem gravar nada; a transcrição não vai para log.
import { apiRoutes, type CourseId } from '@fluengo/contracts';
import { gradeStep } from '@fluengo/learning';
import type { FastifyInstance } from 'fastify';
import { parseBody } from '../account/routes.ts';
import type { Catalog } from '../catalog.ts';
import { HttpError } from '../errors.ts';
import { ipKey } from '../security.ts';

/** Folga para uma turma na mesma rede; o trabalho por pedido é curto. */
const perMinute = 60;
const minuteMs = 60 * 1000;

export function speechRoutes(
  app: FastifyInstance,
  options: { catalog: Catalog; now: () => Date },
) {
  const { catalog, now } = options;
  const courseOf = new Map<string, CourseId>();
  for (const { id } of catalog.allCourses().body.courses) {
    for (const unit of catalog.course(id)!.body.units) {
      for (const lesson of unit.lessons) courseOf.set(lesson.id, id);
    }
  }
  const windows = new Map<string, { since: number; count: number }>();

  function limit(ip: string) {
    const time = now().getTime();
    for (const [key, window] of windows) {
      if (time - window.since >= minuteMs) windows.delete(key);
    }
    const window = windows.get(ip) ?? { since: time, count: 0 };
    if (window.count >= perMinute) throw new HttpError('RATE_LIMITED', { retryAfter: 60 });
    window.count++;
    windows.set(ip, window);
  }

  app.post(apiRoutes.gradeSpeech.path, async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const body = parseBody(apiRoutes.gradeSpeech.request, request.body);
    limit(ipKey(request.ip));
    const found = catalog.lesson(body.lessonId);
    const course = courseOf.get(body.lessonId);
    if (!found || !course) throw new HttpError('NOT_FOUND');
    if (found.body.version !== body.lessonVersion) throw new HttpError('LESSON_CHANGED');
    const step = found.body.lesson.steps.find((item) => item.id === body.stepId);
    if (!step) throw new HttpError('NOT_FOUND');
    if (step.type !== 'speak') throw new HttpError('VALIDATION_FAILED', { fields: ['stepId'] });
    return { result: gradeStep(step, { type: 'speak', transcript: body.transcript }, course) };
  });
}
