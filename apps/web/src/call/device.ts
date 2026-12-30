// Liga a máquina ao aparelho: voz e reconhecimento do navegador e as rotas do servidor.
import type { ConversationStatus, Course } from '@fluengo/contracts';
import { speak } from '../audio/voice.ts';
import { canListen, listen } from '../lesson/recognition.ts';
import { conversation } from './api.ts';
import { greeting, nudges } from './greetings.ts';
import { createCall } from './machine.ts';

export function createDeviceCall(course: Course, status: ConversationStatus) {
  const callId = crypto.randomUUID();
  const call = createCall({
    course: course.id,
    callId,
    maxSeconds: status.maxSeconds,
    greeting: greeting(course),
    nudges: nudges(course),
    // Voz e reconhecimento saem dos dados do curso. Trocar por voz gerada é mudar esta função.
    voice: (text, _id, { rate, onStart, done }) =>
      speak(text, course, done, { rate, onStart, recorded: false }),
    canListen,
    listen: (_id, events) => listen(course, events.heard, events.failed, events.speechEnd),
    send: conversation.turn,
  });
  return { call, callId };
}
