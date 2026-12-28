import { afterEach, describe, expect, it, vi } from 'vitest';
import { createConnection } from './connection.ts';

afterEach(() => {
  vi.useRealTimers();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((ok) => (resolve = ok));
  return { promise, resolve };
}

describe('estado de conexão', () => {
  it('confirma no servidor ao abrir, fica offline na falha e volta sozinho quando a rede retorna', async () => {
    vi.useFakeTimers();
    let answer = false;
    const probe = vi.fn(async () => answer);
    const connection = createConnection({
      probe,
      probeOnStart: true,
      retryDelaysMs: [1000, 2000],
      heartbeatMs: 60_000,
    });
    connection.start();
    expect(connection.getState().status).toBe('checking');
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.getState().status).toBe('offline');
    expect(probe).toHaveBeenCalledTimes(1);

    answer = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(connection.getState().status).toBe('online');
    expect(probe).toHaveBeenCalledTimes(2);
    connection.dispose();
  });

  it('não repete pedidos: junta os toques e os eventos enquanto um pedido está em andamento', async () => {
    vi.useFakeTimers();
    const pending = deferred<boolean>();
    const probe = vi.fn(() => pending.promise);
    const target = new EventTarget();
    const connection = createConnection({
      probe,
      events: target,
      minProbeGapMs: 500,
      heartbeatMs: 60_000,
    });
    connection.start();
    const first = connection.check();
    const second = connection.check();
    target.dispatchEvent(new Event('online'));
    target.dispatchEvent(new Event('offline'));
    expect(probe).toHaveBeenCalledTimes(1);
    pending.resolve(true);
    await first;
    await second;
    expect(connection.getState().status).toBe('online');

    // Toque logo depois do pedido respeita o intervalo mínimo.
    await connection.check(true);
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    await connection.check(true);
    expect(probe).toHaveBeenCalledTimes(2);
    connection.dispose();
  });

  it('a resposta de uma chamada da API confirma online ou offline sem esperar o próximo pedido', async () => {
    vi.useFakeTimers();
    const probe = vi.fn(async () => false);
    const connection = createConnection({
      probe,
      retryDelaysMs: [5000],
      heartbeatMs: 60_000,
    });
    connection.start();
    connection.report(false);
    expect(connection.getState().status).toBe('offline');
    connection.report(true);
    expect(connection.getState().status).toBe('online');
    expect(probe).not.toHaveBeenCalled();
    connection.dispose();
  });

  it('só novos eventos depois do intervalo consultam o servidor', async () => {
    vi.useFakeTimers();
    let answer = false;
    const probe = vi.fn(async () => answer);
    const target = new EventTarget();
    const connection = createConnection({
      probe,
      events: target,
      minProbeGapMs: 1000,
      retryDelaysMs: [5000],
    });
    connection.start();
    target.dispatchEvent(new Event('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.getState().status).toBe('offline');

    answer = true;
    target.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    // Ainda dentro da folga de 1 s: não martela o servidor.
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    target.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(connection.getState().status).toBe('online');
    connection.dispose();
  });
});
