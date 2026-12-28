// Liga a máquina ao aparelho: voz e reconhecimento do navegador e as rotas do servidor.
import type { ConversationStatus, CourseId } from '@fluengo/contracts';
import { speak } from '../audio/voice.ts';
import { canListen, listen } from '../lesson/recognition.ts';
import { conversation } from './api.ts';
import { greetings, nudges } from './greetings.ts';
import { createCall, type Voice } from './machine.ts';

/** Trocar por voz gerada no servidor é escrever outra `Voice`. */
const deviceVoice: Voice = (text, course, { rate, onStart, done }) =>
  speak(text, course, done, { rate, onStart });

export function createDeviceCall(course: CourseId, status: ConversationStatus) {
  const callId = crypto.randomUUID();
  const call = createCall({
    course,
    callId,
    maxSeconds: status.maxSeconds,
    greeting: greetings[course],
    nudges: nudges[course],
    voice: deviceVoice,
    canListen,
    listen: (id, events) => listen(id, events.heard, events.failed, events.speechEnd),
    send: conversation.turn,
  });
  return { call, callId };
}
