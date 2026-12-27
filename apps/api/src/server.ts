import { start } from './start.ts';

const starting = start(process.env);

// Antes de a partida terminar: um sinal que chegue no meio também precisa encerrar limpo.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    // Se o encerramento travar, sai assim mesmo.
    setTimeout(() => process.exit(1), 10_000).unref();
    void starting.then(
      (server) => server.close(),
      () => {},
    );
  });
}

try {
  await starting;
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
