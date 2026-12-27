import { start } from './start.ts';

try {
  const server = await start(process.env);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      // Se o encerramento travar, sai assim mesmo.
      setTimeout(() => process.exit(1), 10_000).unref();
      void server.close();
    });
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
