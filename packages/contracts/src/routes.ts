import { z } from 'zod';
import * as account from './account.ts';
import * as catalog from './catalog.ts';
import * as progress from './progress.ts';
import * as placement from './placement.ts';
import * as story from './story.ts';

export const healthResponseSchema = z.strictObject({ status: z.literal('ok') });

/** `request` é o corpo (ou a query, em GET); `null` quando não há. Sem resposta: 204. */
const routes = {
  health: { method: 'GET', path: '/health', request: null, response: healthResponseSchema },
  requestRegistration: {
    method: 'POST',
    path: '/account/registration',
    request: account.registrationRequestSchema,
    response: account.codeRequestedResponseSchema,
  },
  confirmRegistration: {
    method: 'POST',
    path: '/account/registration/confirm',
    request: account.registrationConfirmSchema,
    response: account.sessionResponseSchema,
    issuesSession: true,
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
    response: account.codeRequestedResponseSchema,
  },
  confirmPasswordReset: {
    method: 'POST',
    path: '/account/password-reset/confirm',
    request: account.passwordResetConfirmSchema,
    response: account.sessionResponseSchema,
    issuesSession: true,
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
    issuesSession: true,
  },
  currentSession: {
    method: 'GET',
    path: '/session',
    request: null,
    response: account.currentSessionResponseSchema,
  },
  logout: { method: 'DELETE', path: '/session', request: null, response: null },
  logoutAll: { method: 'DELETE', path: '/sessions', request: null, response: null },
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
    response: catalog.lessonResponseSchema,
  },
  stories: {
    method: 'GET',
    path: '/courses/:courseId/stories',
    request: null,
    response: story.storiesResponseSchema,
  },
  story: {
    method: 'GET',
    path: '/stories/:storyId',
    request: null,
    response: story.storyResponseSchema,
  },
  startPlacement: {
    method: 'POST',
    path: '/placement',
    request: placement.placementStartRequestSchema,
    response: placement.placementStartResponseSchema,
  },
  answerPlacement: {
    method: 'POST',
    path: '/placement/answers',
    request: placement.placementAnswerRequestSchema,
    response: placement.placementAnswerResponseSchema,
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

type Routes = typeof routes;
/** `issuesSession` marca as únicas rotas que criam cookie ou token. */
export const apiRoutes = Object.fromEntries(
  Object.entries(routes).map(([name, route]) => [name, { issuesSession: false, ...route }]),
) as { [Name in keyof Routes]: Routes[Name] & { issuesSession: boolean } };
