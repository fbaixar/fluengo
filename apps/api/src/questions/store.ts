// Dúvidas por lição: perguntas, respostas, "me ajudou", denúncias e moderação.
import type {
  AnswerPost,
  CourseId,
  LearnerLocale,
  Person,
  PostReportReason,
  QuestionPost,
  QuestionsResponse,
} from '@fluengo/contracts';
import { communityWeek, learningConfig, postMessage, postProblem } from '@fluengo/learning';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import type { Catalog } from '../catalog.ts';
import type { Profiles } from '../community/profile.ts';
import { enterWeek } from '../community/week.ts';
import type { Orm } from '../db/client.ts';
import { helpMarks, postReports, posts, profiles as profileRows, users } from '../db/schema.ts';
import { HttpError } from '../errors.ts';
import type { Progress } from '../progress/store.ts';
import { enterPosts, lockPosts } from './locks.ts';

type PostRow = typeof posts.$inferSelect;

const isHidden = (row: Pick<PostRow, 'hiddenAt' | 'reviewedAt'>) =>
  row.hiddenAt !== null && row.reviewedAt === null;
const visibleToRow = (row: Pick<PostRow, 'hiddenAt' | 'reviewedAt' | 'userId'>, viewerId: string) =>
  !isHidden(row) || row.userId === viewerId;
const visibleTo = (viewerId: string) =>
  or(isNull(posts.hiddenAt), isNotNull(posts.reviewedAt), eq(posts.userId, viewerId));

export function createQuestions(
  db: Orm,
  catalog: Catalog,
  progress: Progress,
  profiles: Profiles,
  now: () => Date,
) {
  const courseOf = new Map<string, CourseId>();
  for (const { id } of catalog.allCourses().body.courses) {
    for (const unit of catalog.course(id)!.body.units) {
      for (const lesson of unit.lessons) courseOf.set(lesson.id, id);
    }
  }

  /** Trava a conta nas escritas: a exclusão dela espera o que está gravando. */
  async function lockUser(tx: Orm, userId: string) {
    const [user] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    if (!user) throw new HttpError('UNAUTHENTICATED');
  }

  async function requireCommunity(tx: Orm, userId: string) {
    await profiles.ensure(tx, userId);
    const [profile] = await tx
      .select({ community: profileRows.community })
      .from(profileRows)
      .where(eq(profileRows.userId, userId));
    if (!profile?.community) throw new HttpError('COMMUNITY_REQUIRED');
  }

  function checkText(text: string) {
    const problem = postProblem(text);
    if (problem) throw new HttpError('POST_REFUSED', { message: postMessage(problem) });
  }

  function toAnswer(row: PostRow, viewerId: string, people: Map<string, Person>): AnswerPost {
    return {
      id: row.id,
      text: row.body,
      createdAt: row.createdAt.toISOString(),
      author: people.get(row.userId) ?? null,
      mine: row.userId === viewerId,
      helped: row.helpedAt !== null,
    };
  }

  async function buildQuestions(
    tx: Orm,
    questions: PostRow[],
    viewerId: string,
    locale: LearnerLocale,
  ): Promise<QuestionPost[]> {
    if (questions.length === 0) return [];
    const ids = questions.map((question) => question.id);
    const answers = await tx
      .select()
      .from(posts)
      .where(and(inArray(posts.questionId, ids), visibleTo(viewerId)))
      .orderBy(asc(posts.createdAt), asc(posts.id));
    const byQuestion = new Map<string, PostRow[]>();
    for (const answer of answers) {
      const questionId = answer.questionId!;
      const list = byQuestion.get(questionId) ?? [];
      list.push(answer);
      byQuestion.set(questionId, list);
    }
    const userIds = [
      ...new Set([...questions.map((q) => q.userId), ...answers.map((a) => a.userId)]),
    ];
    const people = await profiles.people(tx, userIds, locale);
    return questions.map((question) => ({
      id: question.id,
      text: question.body,
      createdAt: question.createdAt.toISOString(),
      author: people.get(question.userId) ?? null,
      mine: question.userId === viewerId,
      answers: (byQuestion.get(question.id) ?? []).map((answer) =>
        toAnswer(answer, viewerId, people),
      ),
    }));
  }

  async function loadQuestion(
    tx: Orm,
    id: string,
    viewerId: string,
    locale: LearnerLocale,
  ): Promise<QuestionPost> {
    const [row] = await tx
      .select()
      .from(posts)
      .where(and(eq(posts.id, id), isNull(posts.questionId)));
    if (!row) throw new HttpError('NOT_FOUND');
    const [question] = await buildQuestions(tx, [row], viewerId, locale);
    return question!;
  }

  async function loadAnswer(
    tx: Orm,
    id: string,
    viewerId: string,
    locale: LearnerLocale,
  ): Promise<AnswerPost> {
    const [row] = await tx
      .select()
      .from(posts)
      .where(and(eq(posts.id, id), isNotNull(posts.questionId)));
    if (!row) throw new HttpError('NOT_FOUND');
    const people = await profiles.people(tx, [row.userId], locale);
    return toAnswer(row, viewerId, people);
  }

  async function findPost(tx: Orm, id: string) {
    const [row] = await tx.select().from(posts).where(eq(posts.id, id));
    return row;
  }

  return {
    async list(
      viewerId: string,
      lessonId: string,
      before: string | undefined,
      locale: LearnerLocale,
    ): Promise<QuestionsResponse> {
      if (!courseOf.has(lessonId)) throw new HttpError('NOT_FOUND');
      // Um instante só para mensagens e perfis: quem apaga e volta a participar no meio da leitura
      // não aparece como autor do que era anônimo.
      return db.transaction(
        async (tx) => {
          let cursor: { createdAt: Date; id: string } | undefined;
          if (before !== undefined) {
            const [row] = await tx
              .select({ createdAt: posts.createdAt, id: posts.id, questionId: posts.questionId })
              .from(posts)
              .where(eq(posts.id, before.toLowerCase()));
            if (!row || row.questionId !== null) throw new HttpError('NOT_FOUND');
            cursor = { createdAt: row.createdAt, id: row.id };
          }
          const page = await tx
            .select()
            .from(posts)
            .where(
              and(
                isNull(posts.questionId),
                eq(posts.lessonId, lessonId),
                visibleTo(viewerId),
                cursor &&
                  or(
                    lt(posts.createdAt, cursor.createdAt),
                    and(eq(posts.createdAt, cursor.createdAt), lt(posts.id, cursor.id)),
                  ),
              ),
            )
            .orderBy(desc(posts.createdAt), desc(posts.id))
            .limit(21);
          const more = page.length > 20;
          const questions = await buildQuestions(tx, page.slice(0, 20), viewerId, locale);
          return { questions, more };
        },
        { isolationLevel: 'repeatable read' },
      );
    },

    async ask(
      userId: string,
      lessonId: string,
      input: { id: string; text: string },
      locale: LearnerLocale,
    ): Promise<QuestionPost> {
      const course = courseOf.get(lessonId);
      if (!course) throw new HttpError('NOT_FOUND');
      const id = input.id.toLowerCase();
      return db.transaction(async (tx) => {
        await enterWeek(tx);
        await enterPosts(tx);
        await lockUser(tx, userId);
        await requireCommunity(tx, userId);
        const existing = await findPost(tx, id);
        const same =
          existing?.userId === userId &&
          existing.questionId === null &&
          existing.lessonId === lessonId &&
          existing.body === input.text;
        if (existing && !same) throw new HttpError('EVENT_CONFLICT');
        if (!existing) {
          checkText(input.text);
          const inserted = await tx
            .insert(posts)
            .values({
              id,
              userId,
              questionId: null,
              course,
              lessonId,
              body: input.text,
              createdAt: now(),
            })
            .onConflictDoNothing()
            .returning({ id: posts.id });
          if (inserted.length === 0) {
            const again = await findPost(tx, id);
            const matches =
              again?.userId === userId &&
              again.questionId === null &&
              again.lessonId === lessonId &&
              again.body === input.text;
            if (!matches) throw new HttpError('EVENT_CONFLICT');
          }
        }
        return loadQuestion(tx, id, userId, locale);
      });
    },

    async reply(
      userId: string,
      questionId: string,
      input: { id: string; text: string },
      locale: LearnerLocale,
    ): Promise<AnswerPost> {
      const id = input.id.toLowerCase();
      const parentId = questionId.toLowerCase();
      return db.transaction(async (tx) => {
        await enterWeek(tx);
        await enterPosts(tx);
        await lockUser(tx, userId);
        await requireCommunity(tx, userId);
        const existing = await findPost(tx, id);
        const same =
          existing?.userId === userId &&
          existing.questionId === parentId &&
          existing.body === input.text;
        if (existing && !same) throw new HttpError('EVENT_CONFLICT');
        if (!existing) {
          const [question] = await tx.select().from(posts).where(eq(posts.id, parentId));
          if (!question || question.questionId !== null || !visibleToRow(question, userId)) {
            throw new HttpError('NOT_FOUND');
          }
          checkText(input.text);
          const inserted = await tx
            .insert(posts)
            .values({
              id,
              userId,
              questionId: parentId,
              course: question.course,
              lessonId: question.lessonId,
              body: input.text,
              createdAt: now(),
            })
            .onConflictDoNothing()
            .returning({ id: posts.id });
          if (inserted.length === 0) {
            const again = await findPost(tx, id);
            const matches =
              again?.userId === userId &&
              again.questionId === parentId &&
              again.body === input.text;
            if (!matches) throw new HttpError('EVENT_CONFLICT');
          }
        }
        return loadAnswer(tx, id, userId, locale);
      });
    },

    async markHelped(userId: string, answerId: string, locale: LearnerLocale): Promise<AnswerPost> {
      return db.transaction(async (tx) => {
        await enterWeek(tx);
        await enterPosts(tx);
        await requireCommunity(tx, userId);
        const [found] = await tx.select().from(posts).where(eq(posts.id, answerId));
        if (!found || found.questionId === null) throw new HttpError('NOT_FOUND');
        const [question] = await tx.select().from(posts).where(eq(posts.id, found.questionId));
        if (
          !question ||
          question.questionId !== null ||
          !visibleToRow(found, userId) ||
          !visibleToRow(question, userId)
        ) {
          throw new HttpError('NOT_FOUND');
        }
        if (question.userId !== userId) throw new HttpError('FORBIDDEN');
        if (found.userId === userId) throw new HttpError('FORBIDDEN');

        // Ordem fixa: as duas pessoas, pelo id, e depois a resposta. A marca aponta para as duas, e
        // gravá-la espera por quem perguntou: sem a ordem, dois pedidos cruzados se travariam.
        const people = await tx
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.id, [userId, found.userId]))
          .orderBy(asc(users.id))
          .for('update');
        if (people.length < 2) throw new HttpError('NOT_FOUND');
        const [answer] = await tx.select().from(posts).where(eq(posts.id, answerId)).for('update');
        if (!answer || !visibleToRow(answer, userId)) throw new HttpError('NOT_FOUND');
        if (answer.helpedAt !== null) return loadAnswer(tx, answerId, userId, locale);

        const at = now();
        const week = communityWeek(at);
        const marked = await tx
          .select({ id: helpMarks.answerId })
          .from(helpMarks)
          .where(
            and(
              eq(helpMarks.askerId, userId),
              eq(helpMarks.helperId, answer.userId),
              gte(helpMarks.markedAt, week.startsAt),
              lt(helpMarks.markedAt, week.endsAt),
            ),
          );
        await tx.update(posts).set({ helpedAt: at }).where(eq(posts.id, answerId));
        await tx
          .insert(helpMarks)
          .values({ answerId, askerId: userId, helperId: answer.userId, markedAt: at });
        await progress.help(tx, answer.userId, {
          answerId,
          course: answer.course,
          samePersonThisWeek: marked.length,
          at,
        });
        return loadAnswer(tx, answerId, userId, locale);
      });
    },

    /** Só a própria: a moderação passa pelo painel, que diz qual mensagem foi lida. */
    async deletePost(userId: string, postId: string): Promise<void> {
      await db.transaction(async (tx) => {
        await lockPosts(tx);
        const [post] = await tx.select().from(posts).where(eq(posts.id, postId));
        if (!post || !visibleToRow(post, userId)) throw new HttpError('NOT_FOUND');
        if (post.userId !== userId) throw new HttpError('FORBIDDEN');
        await tx.delete(posts).where(eq(posts.id, postId));
      });
    },

    async reportPost(userId: string, postId: string, reason: PostReportReason): Promise<void> {
      await db.transaction(async (tx) => {
        await enterPosts(tx);
        await lockUser(tx, userId);
        await requireCommunity(tx, userId);
        const [post] = await tx.select().from(posts).where(eq(posts.id, postId)).for('update');
        if (!post || !visibleToRow(post, userId)) throw new HttpError('NOT_FOUND');
        if (post.userId === userId) throw new HttpError('FORBIDDEN');
        await tx
          .insert(postReports)
          .values({ postId, userId, reason, createdAt: now() })
          .onConflictDoNothing();
        const reports = await tx
          .select({ userId: postReports.userId })
          .from(postReports)
          .where(eq(postReports.postId, postId));
        if (
          reports.length >= learningConfig.community.reportsToHide &&
          post.reviewedAt === null &&
          post.hiddenAt === null
        ) {
          await tx.update(posts).set({ hiddenAt: now() }).where(eq(posts.id, postId));
        }
      });
    },
  };
}

export type Questions = ReturnType<typeof createQuestions>;
