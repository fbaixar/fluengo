import { z } from 'zod';
import * as account from './account.ts';
import * as catalog from './catalog.ts';
import * as community from './community.ts';
import * as conversation from './conversation.ts';
import * as device from './device.ts';
import * as progress from './progress.ts';
import * as placement from './placement.ts';
import * as story from './story.ts';

export const healthResponseSchema = z.strictObject({ status: z.literal('ok') });

/** Obrigatório em /progress/sync. Nas demais escritas do site, use o id da sessão
 * ou "guest" no teste de nível sem conta. Nunca substitui a autenticação. */
export const expectedUserHeader = 'x-fluengo-expected-user';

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
  marketing: {
    method: 'GET',
    path: '/account/marketing',
    request: null,
    response: account.marketingResponseSchema,
  },
  setMarketing: {
    method: 'PUT',
    path: '/account/marketing',
    request: account.marketingRequestSchema,
    response: account.marketingResponseSchema,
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
  registerDevice: {
    method: 'POST',
    path: '/device/registration',
    request: device.deviceRegistrationRequestSchema,
    response: device.deviceRegistrationResponseSchema,
  },
  rotateDeviceToken: {
    method: 'POST',
    path: '/device/token',
    request: null,
    response: device.deviceTokenResponseSchema,
  },
  forgetDevice: { method: 'DELETE', path: '/device', request: null, response: null },
  exportDevice: {
    method: 'GET',
    path: '/device/export',
    request: null,
    response: device.deviceExportResponseSchema,
  },
  deviceConsent: {
    method: 'GET',
    path: '/device/consent',
    request: null,
    response: device.deviceConsentResponseSchema,
  },
  setDeviceConsent: {
    method: 'PUT',
    path: '/device/consent',
    request: device.deviceConsentRequestSchema,
    response: device.deviceConsentResponseSchema,
  },
  accountDevices: {
    method: 'GET',
    path: '/account/devices',
    request: null,
    response: device.accountDevicesResponseSchema,
  },
  disconnectDevice: {
    method: 'DELETE',
    path: '/account/devices/:deviceId',
    request: null,
    response: null,
  },
  courses: {
    method: 'GET',
    path: '/courses',
    request: catalog.coursesQuerySchema,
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
  conversationStatus: {
    method: 'GET',
    path: '/conversation/status',
    request: null,
    response: conversation.conversationStatusSchema,
  },
  conversationTurn: {
    method: 'POST',
    path: '/conversation/turns',
    request: conversation.conversationRequestSchema,
    response: conversation.conversationTurnResponseSchema,
  },
  conversationSummary: {
    method: 'POST',
    path: '/conversation/summary',
    request: conversation.conversationSummaryRequestSchema,
    response: conversation.conversationSummaryResponseSchema,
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
  gradeSpeech: {
    method: 'POST',
    path: '/grade/speech',
    request: progress.speechGradeRequestSchema,
    response: progress.speechGradeResponseSchema,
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
  completeStory: {
    method: 'POST',
    path: '/progress/stories',
    request: progress.storyCompletedRequestSchema,
    response: progress.storyCompletedResponseSchema,
  },
  progressSummary: {
    method: 'GET',
    path: '/progress/summary',
    request: null,
    response: progress.progressSummaryResponseSchema,
  },
  timeZone: {
    method: 'PUT',
    path: '/progress/time-zone',
    request: progress.timeZoneRequestSchema,
    response: null,
  },
  shop: {
    method: 'GET',
    path: '/shop',
    request: null,
    response: progress.shopResponseSchema,
  },
  buy: {
    method: 'POST',
    path: '/shop/purchases',
    request: progress.buyRequestSchema,
    response: progress.fluiResponseSchema,
  },
  flui: {
    method: 'GET',
    path: '/flui',
    request: null,
    response: progress.fluiResponseSchema,
  },
  feed: {
    method: 'POST',
    path: '/flui/feed',
    request: progress.feedRequestSchema,
    response: progress.fluiResponseSchema,
  },
  wear: {
    method: 'PUT',
    path: '/flui/wear',
    request: progress.wearRequestSchema,
    response: progress.fluiResponseSchema,
  },
  fluiName: {
    method: 'PUT',
    path: '/flui/name',
    request: progress.fluiNameRequestSchema,
    response: progress.fluiResponseSchema,
  },
  profile: {
    method: 'GET',
    path: '/profile',
    request: null,
    response: community.profileResponseSchema,
  },
  setProfile: {
    method: 'PUT',
    path: '/profile',
    request: community.profileRequestSchema,
    response: community.profileResponseSchema,
  },
  ranking: {
    method: 'GET',
    path: '/ranking',
    request: community.rankingQuerySchema,
    response: community.rankingResponseSchema,
  },
  questions: {
    method: 'GET',
    path: '/lessons/:lessonId/questions',
    request: community.questionsQuerySchema,
    response: community.questionsResponseSchema,
  },
  ask: {
    method: 'POST',
    path: '/lessons/:lessonId/questions',
    request: community.postRequestSchema,
    response: community.questionPostSchema,
  },
  reply: {
    method: 'POST',
    path: '/questions/:questionId/answers',
    request: community.postRequestSchema,
    response: community.answerPostSchema,
  },
  /** Só quem perguntou marca, e não desmarca. */
  markHelped: {
    method: 'POST',
    path: '/answers/:answerId/helped',
    request: null,
    response: community.helpedResponseSchema,
  },
  deletePost: {
    method: 'DELETE',
    path: '/posts/:postId',
    request: null,
    response: null,
  },
  reportPost: {
    method: 'POST',
    path: '/posts/:postId/reports',
    request: community.postReportRequestSchema,
    response: null,
  },
  reportError: {
    method: 'POST',
    path: '/error-reports',
    request: community.errorReportRequestSchema,
    response: null,
  },
  adminQueue: {
    method: 'GET',
    path: '/admin/queue',
    request: null,
    response: community.adminQueueResponseSchema,
  },
  adminCloseError: {
    method: 'DELETE',
    path: '/admin/errors/:errorId',
    request: null,
    response: null,
  },
  adminPost: {
    method: 'POST',
    path: '/admin/posts/:postId',
    request: community.adminPostRequestSchema,
    response: null,
  },
} as const;

type Routes = typeof routes;
/** `issuesSession` marca as únicas rotas que criam cookie ou token. */
export const apiRoutes = Object.fromEntries(
  Object.entries(routes).map(([name, route]) => [name, { issuesSession: false, ...route }]),
) as { [Name in keyof Routes]: Routes[Name] & { issuesSession: boolean } };
