// A única instância do envio (tarefa 030) no aplicativo.
import { createSync } from '../sync/index.ts';

export const deviceSync = createSync();
