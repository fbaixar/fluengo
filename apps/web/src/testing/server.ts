// Servidor falso das rotas que o visitante usa nas telas.
import { apiRoutes } from '@fluengo/contracts';

export const testVisit = '11111111-1111-4111-8111-111111111111';

export function fakeApi(
  answer: (path: string, body: Record<string, unknown> | undefined) => unknown,
) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
      .replace(/^\/api/, '')
      .split('?')[0]!;
    const body = init?.body
      ? (JSON.parse(String(init.body)) as Record<string, unknown>)
      : undefined;
    if (path === apiRoutes.registerDevice.path)
      return Response.json({ deviceId: testVisit, visit: testVisit });
    if (path === apiRoutes.sync.path) {
      const events = body!.events as { eventId: string }[];
      const results = events.map(({ eventId }) => ({ eventId, status: 'applied' }));
      return Response.json({ results });
    }
    return Response.json(answer(path, body));
  };
}
