// Avisos de erro e fila do painel. O aviso não guarda quem avisou; a fila mostra só o necessário.
import type {
  AdminQueueResponse,
  CourseId,
  ErrorReportRequest,
  PostReportReason,
} from '@fluengo/contracts';
import { and, asc, eq, exists, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { Catalog } from '../catalog.ts';
import type { Orm } from '../db/client.ts';
import { errorReports, postReports, posts } from '../db/schema.ts';
import { HttpError } from '../errors.ts';
import { lockPosts } from '../questions/locks.ts';

export const errorReportRetentionDays = 180;
const queueLimit = 200;

/** Lições publicadas por id: curso, versão e passos, para conferir o aviso. */
function indexLessons(catalog: Catalog) {
  const lessons = new Map<string, { course: CourseId; version: string; steps: Set<string> }>();
  for (const { id: course } of catalog.allCourses().body.courses) {
    for (const unit of catalog.course(course)?.body.units ?? []) {
      for (const summary of unit.lessons) {
        const published = catalog.lesson(summary.id)?.body;
        if (!published) continue;
        lessons.set(summary.id, {
          course,
          version: published.version,
          steps: new Set(published.lesson.steps.map((step) => step.id)),
        });
      }
    }
  }
  return lessons;
}

export function createReports(db: Orm, catalog: Catalog, now: () => Date) {
  const lessons = indexLessons(catalog);
  /** Só o que foi denunciado, ou escondido e ainda sem revisão (quem denunciou pode ter saído). */
  const toReview = or(
    exists(
      db
        .select({ one: sql`1` })
        .from(postReports)
        .where(eq(postReports.postId, posts.id)),
    ),
    and(isNotNull(posts.hiddenAt), isNull(posts.reviewedAt)),
  );

  return {
    async report(input: ErrorReportRequest) {
      const lesson = lessons.get(input.lessonId);
      if (!lesson) throw new HttpError('NOT_FOUND');
      if (lesson.course !== input.course) {
        throw new HttpError('VALIDATION_FAILED', { fields: ['course'] });
      }
      if (
        input.lessonVersion === lesson.version &&
        input.stepId !== undefined &&
        !lesson.steps.has(input.stepId)
      ) {
        throw new HttpError('VALIDATION_FAILED', { fields: ['stepId'] });
      }
      await db
        .insert(errorReports)
        .values({
          id: input.id.toLowerCase(),
          course: input.course,
          lessonId: input.lessonId,
          lessonVersion: input.lessonVersion,
          stepId: input.stepId ?? null,
          kind: input.kind,
          note: input.note?.length ? input.note : null,
          createdAt: now(),
        })
        .onConflictDoNothing();
    },

    async queue(): Promise<AdminQueueResponse> {
      const errors = await db
        .select()
        .from(errorReports)
        .orderBy(asc(errorReports.createdAt), asc(errorReports.id))
        .limit(queueLimit);
      const foundPosts = await db
        .select({
          id: posts.id,
          lessonId: posts.lessonId,
          body: posts.body,
          createdAt: posts.createdAt,
          hiddenAt: posts.hiddenAt,
        })
        .from(posts)
        .where(toReview)
        .orderBy(asc(posts.createdAt), asc(posts.id))
        .limit(queueLimit);
      const ids = foundPosts.map((post) => post.id);
      const reports = ids.length
        ? await db
            .select({ postId: postReports.postId, reason: postReports.reason })
            .from(postReports)
            .where(inArray(postReports.postId, ids))
            .orderBy(asc(postReports.createdAt), asc(postReports.reason))
        : [];
      const reasons = new Map<string, PostReportReason[]>();
      for (const row of reports) {
        const list = reasons.get(row.postId) ?? [];
        list.push(row.reason);
        reasons.set(row.postId, list);
      }
      return {
        errors: errors.map((row) => ({
          id: row.id,
          course: row.course,
          lessonId: row.lessonId,
          stepId: row.stepId,
          kind: row.kind,
          note: row.note,
          createdAt: row.createdAt.toISOString(),
          outdated: lessons.get(row.lessonId)?.version !== row.lessonVersion,
        })),
        posts: foundPosts.map((row) => ({
          id: row.id,
          lessonId: row.lessonId,
          text: row.body,
          createdAt: row.createdAt.toISOString(),
          hidden: row.hiddenAt !== null,
          reasons: reasons.get(row.id) ?? [],
        })),
      };
    },

    async closeError(id: string) {
      const gone = await db
        .delete(errorReports)
        .where(eq(errorReports.id, id))
        .returning({ id: errorReports.id });
      if (gone.length === 0) throw new HttpError('NOT_FOUND');
    },

    async moderatePost(id: string, createdAt: Date, action: 'keep' | 'remove') {
      const read = and(eq(posts.id, id), eq(posts.createdAt, createdAt), toReview);
      if (action === 'remove') {
        const gone = await db.transaction(async (tx) => {
          await lockPosts(tx);
          return tx.delete(posts).where(read).returning({ id: posts.id });
        });
        if (gone.length === 0) throw new HttpError('NOT_FOUND');
        return;
      }
      await db.transaction(async (tx) => {
        const kept = await tx
          .update(posts)
          .set({ reviewedAt: now(), hiddenAt: null })
          .where(read)
          .returning({ id: posts.id });
        if (kept.length === 0) throw new HttpError('NOT_FOUND');
        await tx.delete(postReports).where(eq(postReports.postId, id));
      });
    },
  };
}

export type Reports = ReturnType<typeof createReports>;
