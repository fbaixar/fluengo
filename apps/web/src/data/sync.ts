// A única instância do envio (tarefa 030) no aplicativo.
import { thisDevice } from '../device/registration.ts';
import { createSync } from '../sync/index.ts';

export const deviceSync = createSync({
  visit: thisDevice.visit,
  onVisitClosed: () => void thisDevice.renew(),
  onUnauthorized: thisDevice.recover,
});
thisDevice.subscribe((visit) => deviceSync.stamp(visit));
