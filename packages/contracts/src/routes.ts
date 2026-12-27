import { z } from 'zod';
import * as account from './account.ts';
import * as catalog from './catalog.ts';
import * as progress from './progress.ts';
import { publicLessonSchema } from './public-lesson.ts';

export const healthResponseSchema = z.strictObject({ status: z.literal('ok') });

/** `request` é o corpo (ou a query, em GET); `null` quando não há. Sem resposta: 204. */
export const apiRoutes = {
  health: { method: 'GET', path: '/health', request: null, response: healthResponseSchema },
  register: {
    method: 'POST',
    path: '/account',
    request: account.registerRequestSchema,
    response: account.sessionResponseSchema,
  },
  changePassword: {
    method: 'PUT',
    path: '/account/password',
    request: account.changePasswordRequestSchema,
    response: null,
  },
  requestPasswordReset: {
    method: 'POST',
    path: '/account/password-reset',
    request: account.passwordResetRequestSchema,
    response: null,
  },
  confirmPasswordReset: {
    method: 'POST',
    path: '/account/password-reset/confirm',
    request: account.passwordResetConfirmSchema,
    response: null,
  },
  exportAccount: {
    method: 'GET',
    path: '/account/export',
    request: null,
    response: account.accountExportResponseSchema,
  },
  deleteAccount: {
    method: 'DELETE',
    path: '/account',
    request: account.deleteAccountRequestSchema,
    response: null,
  },
  login: {
    method: 'POST',
    path: '/session',
    request: account.loginRequestSchema,
    response: account.sessionResponseSchema,
  },
  currentSession: {
    method: 'GET',
    path: '/session',
    request: null,
    response: account.currentSessionResponseSchema,
  },
  logout: { method: 'DELETE', path: '/session', request: null, response: null },
  courses: {
    method: 'GET',
    path: '/courses',
    request: null,
    response: catalog.coursesResponseSchema,
  },
  course: {
    method: 'GET',
    path: '/courses/:courseId',
    request: null,
    response: catalog.courseDetailResponseSchema,
  },
  lesson: {
    method: 'GET',
    path: '/lessons/:lessonId',
    request: null,
    response: publicLessonSchema,
  },
  answer: {
    method: 'POST',
    path: '/progress/answers',
    request: progress.answerRequestSchema,
    response: progress.answerResponseSchema,
  },
  completeLesson: {
    method: 'POST',
    path: '/progress/lessons',
    request: progress.lessonCompletedRequestSchema,
    response: progress.lessonCompletedResponseSchema,
  },
  sync: {
    method: 'POST',
    path: '/progress/sync',
    request: progress.syncRequestSchema,
    response: progress.syncResponseSchema,
  },
  progress: {
    method: 'GET',
    path: '/progress',
    request: progress.courseQuerySchema,
    response: progress.progressResponseSchema,
  },
  weeklyGoal: {
    method: 'PUT',
    path: '/progress/weekly-goal',
    request: progress.weeklyGoalRequestSchema,
    response: null,
  },
  reviewQueue: {
    method: 'GET',
    path: '/review',
    request: progress.courseQuerySchema,
    response: progress.reviewQueueResponseSchema,
  },
  reviewAnswer: {
    method: 'POST',
    path: '/review/answers',
    request: progress.reviewAnswerRequestSchema,
    response: progress.answerResponseSchema,
  },
} as const;
