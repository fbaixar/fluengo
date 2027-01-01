// Casos de paridade com o aplicativo Android (apps/android). O que ele repete em Kotlin é provado
// contra este arquivo, gerado daqui: se a regra ou o formato mudar em TypeScript, este teste falha;
// se o arquivo for regerado sem o Kotlin acompanhar, o teste do Kotlin falha.
// Para regerar: UPDATE_PARITY=1 npx vitest run packages/learning/src/parity.test.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  apiErrorSchema,
  apiRoutes,
  lessonSchema,
  type Answer,
  type CourseId,
  type Step,
} from '@fluengo/contracts';
import { sampleSteps } from '@fluengo/contracts/fixtures';
import { expect, it } from 'vitest';
import { learningConfig } from './config.ts';
import { gradeStep } from './grade.ts';
import { recordStudy, type StudyEvent } from './progress.ts';
import { resumeSession, startSession, submit, type Submission } from './session.ts';
import { stageFor } from './stage.ts';
import { normalize, stripAccents } from './text.ts';

const file = join(import.meta.dirname, '../../../apps/android/parity/cases.json');
const version = 'a'.repeat(64);
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const at = '2026-03-10T12:00:00.000Z';

const texts = [
  '',
  '   ',
  'Hello!',
  "I'm Ana.",
  'I’m ‘Ana’ `ok´',
  '  Good   morning, Ana?! ',
  'Ça vai? São João',
  'Cafe\u0301 com leite',
  '¿Cómo estás?',
  'ÀÉÎÕÜ Ñ ç',
  'e-mail / twenty-one',
  '7:30 p.m. — R$ 2,50',
  'İstanbul ΣΟΦΟΣ',
  'emoji 😀 fim',
  '½ ² Ⅻ ３',
  'tab\there\nnew line',
];

const s = sampleSteps;
const step = (value: unknown) => value as Step;
const typed = { ...s.type, accepted: ['São Paulo', 'good morning'] };
const ordered = {
  ...s.order,
  tokens: ['Está', 'bien', 'muy', 'muy', 'Sí,'],
  answers: [['Sí,', 'está', 'muy', 'bien']],
};

const contractions: [CourseId, string, string, 'correct' | 'accent' | 'incorrect'][] = [
  ['en', 'I am feeling dizzy', "I'm feeling dizzy", 'correct'],
  ['en-es', 'I’m feeling dizzy!', 'I am feeling dizzy', 'correct'],
  ['en', "We’re sure they'll come", 'We are sure they will come', 'correct'],
  ['en', "I've tried", 'I have tried', 'correct'],
  ['en', "Let's go", 'let us go', 'correct'],
  ['en', "can't", 'cannot', 'correct'],
  ['en', 'can not', 'can’t', 'correct'],
  ['en', "I shouldn't've gone", 'I should not have gone', 'correct'],
  ['en', 'cannot', 'can not', 'correct'],
  ['en', "won’t do, don't try", 'will not do do not try', 'correct'],
  ['en', "isn't", 'is not', 'correct'],
  ['en', 'It’s here', 'it is here', 'correct'],
  ['en', "She's left", 'she has left', 'incorrect'],
  ['en', 'She has 20 years old', "She's 20 years old", 'incorrect'],
  ['en', "She's 20", 'She has 20', 'incorrect'],
  ['en-es', 'I had like a coffee', "I'd like a coffee", 'incorrect'],
  ['en', 'It has cold', "It's cold", 'incorrect'],
  ['en', 'She has been here', "She's been here", 'correct'],
  ['en', 'She is been here', "She's been here", 'incorrect'],
  ['en', 'He has already got it', "He's already got it", 'correct'],
  ['en', 'What has he got', "What's he got", 'correct'],
  ['en', "You'd better go", 'You had better go', 'correct'],
  ['en', 'You would better go', "You'd better go", 'incorrect'],
  ['en', "I'd like", 'I would like', 'correct'],
  ['en', "I cann't drive", 'I can not drive', 'incorrect'],
  ['en', "I willn't go", 'I will not go', 'incorrect'],
  ['en', "Can I've a sandwich, please?", 'Can I have a sandwich, please?', 'incorrect'],
  ['en', "I've breakfast at seven", 'I have breakfast at seven', 'incorrect'],
  ['en', "I've already visited Cali", 'I have already visited Cali', 'correct'],
  ['en', "We've both run a mile", 'We have both run a mile', 'correct'],
  ['en', 'They would gone', "They'd gone", 'incorrect'],
  ['en', "They'd need help", 'They would need help', 'correct'],
  ['en', "Yes, Ana'll.", 'Yes, Ana will.', 'incorrect'],
  ['en', "I don't've a car", 'I do not have a car', 'incorrect'],
  ['en', "I don't'll go", 'I do not will go', 'incorrect'],
  ['en', "Yes, I'm.", 'Yes, I am.', 'incorrect'],
  ['en', "Yes, it's", 'Yes, it is.', 'incorrect'],
  ['en', "Yes, they're, thanks.", 'Yes, they are, thanks.', 'incorrect'],
  ['en', "No, I'm not.", 'No, I am not.', 'correct'],
  ['en', "No, it isn't.", 'No, it is not.', 'correct'],
  ['en', "Yes, I should've.", 'Yes, I should have.', 'correct'],
  ['en', 'I´m tired', 'I am tired', 'correct'],
  ['en', 'I`m tired', 'I am tired', 'correct'],
  ['en', "He'm here", 'He am here', 'incorrect'],
  ['en', "She've left", 'She have left', 'incorrect'],
  ['en', "I amn't sure", 'I am not sure', 'incorrect'],
  ['en', "They haven't called", 'They have not called', 'correct'],
  ['en', "Ana'll come", 'Ana will come', 'correct'],
  ['en', "Where's he?", 'where is he', 'correct'],
  ['en', "I'd go", 'I would go', 'correct'],
  ['en', 'They’d gone', 'they had gone', 'correct'],
  ['en', "He's sure I would go", "He is sure I'd go", 'correct'],
  ['en', 'it is', 'it has', 'incorrect'],
  ['en', 'I would', 'I had', 'incorrect'],
  ['en', "I'm sure it is", 'I am sure it has', 'incorrect'],
  ['en', "I'm sure we’re ready", 'I am sure were ready', 'incorrect'],
  ['en', "Ana's", 'Ana is', 'incorrect'],
  ['en', "the city's", 'the city has', 'incorrect'],
  ['en', "Ana'd", 'Ana had', 'incorrect'],
  ['en', 'were', 'we are', 'incorrect'],
  ['en', 'well', 'we will', 'incorrect'],
  ['en', 'ill', 'I will', 'incorrect'],
  ['en', "we're", 'were', 'correct'],
  ['es-CO', "I'm here", 'I am here', 'incorrect'],
  ['pt-BR', "I'm here", 'I am here', 'incorrect'],
  ['en', "Do you've it?", 'Do you have it?', 'incorrect'],
  ['en', "The show's sold out.", 'The show is sold out.', 'correct'],
  ['en-es', "My brother's been sick", 'My brother has been sick', 'correct'],
  ['en', 'My brother is car', "My brother's car", 'incorrect'],
  ['en', "Yes, my brother's.", 'Yes, my brother is.', 'incorrect'],
  [
    'pt-BR',
    'Surgiu um imprevisto e eu não vou poder ir',
    'Surgiu um imprevisto e não vou poder ir',
    'correct',
  ],
  ['pt-BR', 'Preciso de ajuda', 'Eu preciso de ajuda', 'correct'],
  ['pt-BR', 'eu nao posso ir', 'Não posso ir', 'accent'],
  ['pt-BR', 'Minha irmã e não vamos', 'Minha irmã e eu não vamos', 'incorrect'],
  ['pt-BR', 'Ele é mais alto que', 'Ele é mais alto que eu', 'incorrect'],
  ['pt-BR', 'Ele preciso de ajuda', 'Eu preciso de ajuda', 'incorrect'],
  ['es-CO', 'Yo quiero un tinto, por favor.', 'Quiero un tinto, por favor.', 'correct'],
  ['es-CO', 'Trabajo en Cali y yo vivo en Palmira', 'Trabajo en Cali y vivo en Palmira', 'correct'],
  ['es-CO', 'Ana y vamos al cine', 'Ana y yo vamos al cine', 'incorrect'],
  ['es-CO', 'Yo quiere un tinto', 'Quiero un tinto', 'incorrect'],
  ['en', 'yo want it', 'want it', 'incorrect'],
  ['pt-BR', 'Eu pode olhar o carro?', 'Pode olhar o carro?', 'incorrect'],
  ['pt-BR', 'Eu vai sair', 'Vai sair', 'incorrect'],
  ['pt-BR', 'Eu falei com ela', 'Falei com ela', 'correct'],
  ['pt-BR', 'Eu não o vi', 'Não o vi', 'correct'],
  ['pt-BR', 'Estão aqui', 'Eu estão aqui', 'incorrect'],
  ['es-CO', '¿Yo me da una libra de papa?', '¿Me da una libra de papa?', 'incorrect'],
  ['es-CO', 'Yo son las dos en punto.', 'Son las dos en punto.', 'incorrect'],
  ['es-CO', 'Yo yo trabajo aquí', 'Trabajo aquí', 'incorrect'],
  ['pt-BR', 'Eu eu trabalho aqui', 'Eu trabalho aqui', 'incorrect'],
  ['es-CO', 'Yo a mí me duele la cabeza', 'A mí me duele la cabeza', 'incorrect'],
  ['es-CO', 'No yo puedo ir hoy', 'No puedo ir hoy', 'incorrect'],
  ['es-CO', 'Me yo levanto a las siete', 'Me levanto a las siete', 'incorrect'],
  ['pt-BR', 'Me eu chamo Ana', 'Me chamo Ana', 'incorrect'],
  ['es-CO', 'Hola, yo quiero un tinto', 'Hola, quiero un tinto', 'correct'],
  ['es-CO', '¡Hola! ¿Yo puedo pagar?', '¡Hola! ¿Puedo pagar?', 'correct'],
  ['pt-BR', 'Hoje eu vou ao banco', 'Hoje vou ao banco', 'correct'],
  ['es-CO', 'No, yo puedo ir.', 'No puedo ir.', 'incorrect'],
  ['es-CO', 'No puedo ir.', 'No, yo puedo ir.', 'incorrect'],
  ['pt-BR', 'Não, eu posso ir', 'Não posso ir', 'incorrect'],
  ['pt-BR', 'Sim, eu posso ir', 'Sim, posso ir', 'correct'],
  ['es-CO', 'Yo hizo la tarea', 'Hizo la tarea', 'incorrect'],
  ['es-CO', 'Yo me llamo Ana', 'Me llamo Ana', 'correct'],
  ['es-CO', 'Yo ya se lo dije', 'Ya se lo dije', 'correct'],
  ['es-CO', 'Yo no había comido', 'No había comido', 'correct'],
  ['es-CO', 'Yó trabajo en una oficina.', 'Yo trabajo en una oficina.', 'accent'],
  ['it', 'Parlo italiano', 'Io parlo italiano', 'correct'],
  ['it', 'Io non parlo', 'Non parlo', 'correct'],
  ['it', 'Ieri io sono andato', 'Ieri sono andato', 'correct'],
  ['it', 'Io ha parlato', 'Ha parlato', 'incorrect'],
  ['it', 'No io posso', 'No posso', 'incorrect'],
];

const grades: [course: CourseId, step: Step, answer: Answer][] = [
  ['en', step(s.choose), { type: 'choose', optionId: 'a' }],
  ['en', step(s.choose), { type: 'choose', optionId: 'b' }],
  ['en', step(s.listen), { type: 'listen', optionId: 'b' }],
  ['en', step(s.listen), { type: 'listen', optionId: 'a' }],
  ['en', step(s.order), { type: 'order', tokens: ['I', 'am', 'Ana'] }],
  ['en', step(s.order), { type: 'order', tokens: ["I'm", 'Ana'] }],
  ['en', step(s.order), { type: 'order', tokens: ['Ana', 'am', 'I'] }],
  ['en', step(s.order), { type: 'order', tokens: ['I', 'am', 'Ana', 'Ana'] }],
  ['en', step(s.order), { type: 'order', tokens: ['I', 'am', 'Bia'] }],
  ['es-CO', step(ordered), { type: 'order', tokens: ['Sí,', 'Está', 'muy', 'bien'] }],
  ['es-CO', step(ordered), { type: 'order', tokens: ['Sí,', 'Está', 'bien'] }],
  ['es-CO', step(ordered), { type: 'order', tokens: ['Sí,', 'Está', 'muy', 'muy', 'bien'] }],
  ['en', step(s.type), { type: 'type', text: 'Hello.' }],
  ['en', step(s.type), { type: 'type', text: ' HI ' }],
  ['en', step(s.type), { type: 'type', text: 'héllo' }],
  ['en', step(s.type), { type: 'type', text: 'hell o' }],
  ['en', step(s.type), { type: 'type', text: '?!' }],
  ['pt-BR', step(typed), { type: 'type', text: 'sao paulo' }],
  ['pt-BR', step(typed), { type: 'type', text: 'São  Paulo!' }],
  ['en', step(s.match), { type: 'match', pairs: s.match.pairs }],
  ['en', step(s.match), { type: 'match', pairs: [...s.match.pairs].reverse() }],
  ['en', step(s.match), { type: 'match', pairs: s.match.pairs.slice(0, 2) }],
  [
    'en',
    step(s.match),
    { type: 'match', pairs: [...s.match.pairs.slice(0, 2), { target: 'thanks', pt: 'olá' }] },
  ],
  ['en', step(s.speak), { type: 'speak', skipped: true }],
];

const contractionGrades: typeof grades = [];
for (const [courseId, text, accepted, result] of contractions) {
  const typing = step({ ...s.type, accepted: [accepted] });
  const answer: Answer = { type: 'type', text };
  contractionGrades.push([courseId, typing, answer]);
  it(`${courseId} compara ${text} com ${accepted}`, () => {
    expect(gradeStep(typing, answer, courseId)).toBe(result);
  });
}

const lesson = lessonSchema.parse({
  id: 'en-pre-a1-u01-l01',
  unitId: 'en-pre-a1-u01',
  order: 1,
  title: 'Cumprimentos',
  goal: 'Dizer olá.',
  minutes: 4,
  review: 'ai-reviewed',
  vocabulary: [{ id: 'hello', target: 'hello', pt: 'olá', example: 'Hello!', examplePt: 'Olá!' }],
  steps: Object.values(sampleSteps),
});

/** Cada roteiro diz o que o aluno fez; o resto é o que as regras respondem. */
const scripts: Record<string, Submission[]> = {
  'tudo certo de primeira': [
    'seen',
    'seen',
    'seen',
    'correct',
    'correct',
    'accent',
    'correct',
    'correct',
    'correct',
  ],
  'pista, acerto e volta no fim': [
    'seen',
    'seen',
    'seen',
    'incorrect',
    'correct',
    'correct',
    'correct',
    'correct',
    'correct',
    'correct',
    'correct',
  ],
  'duas erradas mostram a explicação e o item volta uma vez': [
    'seen',
    'seen',
    'seen',
    'incorrect',
    'incorrect',
    'correct',
    'correct',
    'correct',
    'correct',
    'skipped',
    'incorrect',
    'incorrect',
  ],
  'pular a fala depois de errar não pesa': [
    'seen',
    'seen',
    'seen',
    'correct',
    'correct',
    'correct',
    'correct',
    'correct',
    'incorrect',
    'skipped',
  ],
};

function session(submissions: Submission[]) {
  let current = startSession(lesson, version);
  return submissions.map((grade) => {
    const stepId = current.queue[0]!;
    const next = submit(lesson, current, stepId, grade);
    current = next.session;
    return { stepId, grade, feedback: next.feedback, session: current };
  });
}

const resumes = [
  { name: 'salva e válida', saved: { ...startSession(lesson, version), queue: ['s04', 's05'] } },
  { name: 'outra versão', saved: { ...startSession(lesson, 'b'.repeat(64)), queue: ['s04'] } },
  { name: 'outra lição', saved: { ...startSession(lesson, version), lessonId: 'x', queue: [] } },
  { name: 'passo que não existe', saved: { ...startSession(lesson, version), queue: ['s99'] } },
].map((item) => ({ ...item, queue: resumeSession(lesson, version, item.saved).queue }));

/** XP de quem estuda sem conta: primeira vez, repetição e o limite de repetições por dia. */
function guestXp() {
  const plan = [
    ['l1', '2026-03-10'],
    ['l1', '2026-03-10'],
    ['l1', '2026-03-10'],
    ['l2', '2026-03-10'],
    ['l1', '2026-03-10'],
    ['l1', '2026-03-10'],
    ['l2', '2026-03-10'],
    ['l1', '2026-03-11'],
  ] as const;
  let ledger: Parameters<typeof recordStudy>[0] = [];
  return plan.map(([lessonId, day], index) => {
    const event: StudyEvent = {
      kind: 'lesson',
      eventId: uuid(index),
      occurredAt: `${day}T12:00:00.000Z`,
      course: 'en',
      lessonId,
    };
    const result = recordStudy(ledger, event, { timeZone: 'UTC', units: [], items: [] });
    if (!result.ok) throw new Error('conflito');
    ledger = result.ledger;
    return { lessonId, day, xp: 'xp' in result.entry ? result.entry.xp : 0 };
  });
}

const stages = [0, 19, 20, 299, 300, 899, 900, 1999, 2000, 9999].flatMap((xp) =>
  [false, true].map((hatched) => ({ xp, hatched, stage: stageFor(xp, hatched) })),
);

const user = { id: 'u1', email: 'ana@example.com', role: 'user' };
const course = { id: 'en', title: 'Inglês', from: 'pt-BR', locale: 'en-US', levels: ['pre-a1'] };
const summary = {
  id: lesson.id,
  order: 1,
  title: lesson.title,
  goal: lesson.goal,
  minutes: 4,
  review: 'ai-reviewed',
};
const answers = grades.filter(([name]) => name === 'en').map(([, , answer]) => answer);
const syncRequest = {
  guest: true,
  timeZone: 'America/Sao_Paulo',
  events: [
    ...[...answers, { type: 'speak', transcript: 'Nice to meet you' }].map((answer, n) => ({
      kind: 'answer',
      eventId: uuid(n),
      lessonId: lesson.id,
      lessonVersion: version,
      stepId: 's04',
      answer,
      occurredAt: at,
    })),
    {
      kind: 'lessonCompleted',
      eventId: uuid(99),
      lessonId: lesson.id,
      lessonVersion: version,
      occurredAt: at,
    },
  ],
};

/** O que passa pelo fio: cada amostra é conferida pelo contrato antes de ir para o arquivo. */
function wire() {
  const r = apiRoutes;
  return {
    courses: r.courses.response.parse({ courses: [course] }),
    course: r.course.response.parse({
      course,
      units: [
        {
          id: lesson.unitId,
          course: 'en',
          level: 'pre-a1',
          order: 1,
          title: 'Boas-vindas',
          goal: 'Cumprimentar.',
          lessons: [summary],
        },
      ],
    }),
    lesson: r.lesson.response.parse({ lesson, version }),
    session: r.login.response.parse({ user, token: 't'.repeat(43), deviceToken: 'd'.repeat(43) }),
    currentSession: r.currentSession.response.parse({ user: null }),
    codeRequested: r.requestRegistration.response.parse({
      expiresInSeconds: 900,
      requestId: 'r'.repeat(43),
    }),
    progress: r.progress.response.parse({
      course: 'en',
      level: 'pre-a1',
      xp: 20,
      studyDays: 1,
      weeklyGoal: 3,
      daysThisWeek: 1,
      completedLessonIds: [lesson.id],
      nextAchievements: [{ id: 'cinco-licoes', title: '5 lições', current: 1, target: 5 }],
    }),
    flui: r.flui.response.parse({
      xp: 20,
      seeds: 10,
      stage: 'filhote',
      name: null,
      displayName: 'Meu-Flui',
      affection: 0,
      reactions: [],
      owned: [],
      food: {},
      wearing: {},
    }),
    syncResponse: r.sync.response.parse({
      results: [
        { eventId: uuid(1), status: 'applied' },
        { eventId: uuid(2), status: 'duplicate' },
        { eventId: '', status: 'rejected', code: 'LESSON_CHANGED' },
      ],
    }),
    error: apiErrorSchema.parse({
      error: { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha não conferem.' },
    }),
    loginRequest: r.login.request.parse({
      email: 'ana@example.com',
      password: 'senha-segura-1',
      client: 'android',
    }),
    codeRequest: r.requestRegistration.request.parse({ email: 'ana@example.com' }),
    confirmRequest: r.confirmRegistration.request.parse({
      requestId: 'r'.repeat(43),
      email: 'ana@example.com',
      code: '012345',
      password: 'senha-segura-1',
      client: 'android',
    }),
    speechRequest: r.gradeSpeech.request.parse({
      lessonId: lesson.id,
      lessonVersion: version,
      stepId: 's09',
      transcript: 'Nice to meet you',
    }),
    speechResponse: r.gradeSpeech.response.parse({ result: 'correct' }),
    syncRequest: r.sync.request.parse(syncRequest),
  };
}

const cases = () => ({
  attempts: learningConfig.lesson.attempts,
  text: texts.map((input) => ({
    input,
    normalize: normalize(input),
    stripAccents: stripAccents(input),
  })),
  grades: [...grades, ...contractionGrades].map(([name, item, answer]) => ({
    course: name,
    step: item,
    answer,
    result: gradeStep(item, answer, name),
  })),
  sessions: Object.entries(scripts).map(([name, submissions]) => ({
    name,
    steps: session(submissions),
  })),
  resumes,
  guestXp: guestXp(),
  stages,
  wire: wire(),
});

it('os casos do aplicativo Android batem com as regras e os contratos de hoje', () => {
  const current = `${JSON.stringify(cases(), null, 2)}\n`;
  if (process.env.UPDATE_PARITY) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, current);
  }
  expect(readFileSync(file, 'utf8').replaceAll('\r\n', '\n')).toBe(current);
});
