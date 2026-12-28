import { afterEach, describe, expect, it, vi } from 'vitest';
import { createConnection, pingServer } from './connection.ts';

afterEach(() => {
  vi.useRealTimers();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((ok) => (resolve = ok));
  return { promise, resolve };
}

describe('consulta ao servidor', () => {
  it('distingue resposta 200, erro HTTP e falha de rede', async () => {
    const ok = vi.fn(async () => Response.json({ status: 'ok' }));
    const bad = vi.fn(async () => Response.json({}, { status: 502 }));
    const down = vi.fn(async () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await pingServer(ok)).toBe('ok');
    expect(await pingServer(bad)).toBe('server');
    expect(await pingServer(down)).toBe('offline');
  });

  it('aceita health lento de 4,5 s sem tratar como queda', async () => {
    vi.useFakeTimers();
    const send = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const timer = setTimeout(() => resolve(Response.json({ status: 'ok' })), 4500);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    const pending = pingServer(send as typeof fetch);
    await vi.advanceTimersByTimeAsync(4500);
    expect(await pending).toBe('ok');
  });
});

/** Cada pedido responde depois do tempo pedido; `null` nunca responde. */
function slow(...delays: (number | null)[]) {
  let calls = 0;
  return vi.fn<typeof fetch>((_input, init) => {
    const delay = delays[Math.min(calls++, delays.length - 1)] ?? null;
    return new Promise<Response>((resolve, reject) => {
      const timer =
        delay === null
          ? undefined
          : setTimeout(() => resolve(Response.json({ status: 'ok' })), delay);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });
  });
}

/** `AbortSignal.timeout` usa um relógio que os temporizadores falsos não controlam. */
function fakeTimeouts() {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  });
}

describe('queda silenciosa', () => {
  afterEach(() => vi.restoreAllMocks());

  it('com a primeira consulta sem resposta, tenta outra em paralelo e aceita a que voltar', async () => {
    fakeTimeouts();
    const send = slow(null, 200);
    const pending = pingServer(send);
    await vi.advanceTimersByTimeAsync(1200);
    expect(await pending).toBe('ok');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('só chama de silêncio quando as duas esgotam o prazo inteiro', async () => {
    fakeTimeouts();
    const pending = pingServer(slow(null));
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await pending).toBe('silent');
  });

  it('falha imediata não abre segunda consulta', async () => {
    const send = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError('Failed to fetch')));
    expect(await pingServer(send)).toBe('offline');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('avisa em cerca de 20 s quando o servidor para de responder no meio do uso', async () => {
    fakeTimeouts();
    const send = slow(null);
    const connection = createConnection({ probe: () => pingServer(send) });
    connection.start();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(connection.getState().status).toBe('online');
    await vi.advanceTimersByTimeAsync(1000);
    expect(connection.getState().status).toBe('offline');
    connection.dispose();
  });

  it('rede lenta, com 14 s por resposta, não vira queda', async () => {
    fakeTimeouts();
    const connection = createConnection({ probe: () => pingServer(slow(14_000)) });
    connection.start();
    for (let second = 0; second < 90; second++) {
      await vi.advanceTimersByTimeAsync(1000);
      expect(connection.getState().status).toBe('online');
    }
    connection.dispose();
  });
});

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

  it('não pausa com um único 502 passageiro: confirma de novo antes', async () => {
    vi.useFakeTimers();
    const answers: ('ok' | 'server')[] = ['server', 'ok'];
    const probe = vi.fn(async () => answers.shift() ?? 'ok');
    const connection = createConnection({
      probe,
      confirmDelayMs: 1000,
      retryDelaysMs: [3000],
      heartbeatMs: 60_000,
    });
    connection.start();
    await connection.check(true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(connection.getState().status).toBe('online');
    await vi.advanceTimersByTimeAsync(1000);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(connection.getState().status).toBe('online');
    connection.dispose();
  });

  it('servidor respondendo 502 por mais tempo fica com aviso de servidor, não de internet', async () => {
    vi.useFakeTimers();
    const probe = vi.fn(async () => 'server' as const);
    const connection = createConnection({
      probe,
      confirmDelayMs: 1000,
      retryDelaysMs: [3000],
      heartbeatMs: 60_000,
    });
    connection.start();
    await connection.check(true);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(connection.getState().status).toBe('online');
    await vi.advanceTimersByTimeAsync(1000);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(connection.getState().status).toBe('server');
    connection.dispose();
  });

  it('estando online, só pausa por falta de rede depois da segunda consulta falhar', async () => {
    vi.useFakeTimers();
    const answers: ('ok' | 'offline')[] = ['offline', 'offline'];
    const probe = vi.fn(async () => answers.shift() ?? 'ok');
    const connection = createConnection({
      probe,
      confirmDelayMs: 1000,
      retryDelaysMs: [3000],
      heartbeatMs: 60_000,
    });
    connection.start();
    await connection.check(true);
    expect(connection.getState().status).toBe('online');
    await vi.advanceTimersByTimeAsync(1000);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(connection.getState().status).toBe('offline');
    connection.dispose();
  });

  it('não bloqueia quem já recebeu resposta de outro pedido enquanto a consulta lenta termina', async () => {
    vi.useFakeTimers();
    const pending = deferred<boolean | 'server'>();
    const probe = vi.fn(() => pending.promise);
    const connection = createConnection({
      probe,
      probeOnStart: true,
      confirmDelayMs: 500,
      retryDelaysMs: [3000],
      heartbeatMs: 60_000,
    });
    connection.start();
    expect(connection.getState().status).toBe('checking');
    connection.report(true);
    expect(connection.getState().status).toBe('online');
    pending.resolve(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.getState().status).toBe('online');
    expect(probe).toHaveBeenCalledTimes(1);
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

  it('várias falhas de pedidos não pulam a espera da consulta', async () => {
    vi.useFakeTimers();
    const probe = vi.fn(async () => false);
    const connection = createConnection({
      probe,
      retryDelaysMs: [1000, 5000],
      heartbeatMs: 60_000,
    });
    connection.start();
    connection.report(false);
    connection.report(false);
    connection.report(false);
    await vi.advanceTimersByTimeAsync(999);
    expect(probe).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(1);
    connection.dispose();
  });

  it('evento offline só confirma a queda depois da segunda consulta e online volta na hora', async () => {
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
    expect(probe).toHaveBeenCalledTimes(1);
    expect(connection.getState().status).toBe('online');
    await vi.advanceTimersByTimeAsync(1000);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(connection.getState().status).toBe('offline');

    answer = true;
    await vi.advanceTimersByTimeAsync(250);
    target.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(probe).toHaveBeenCalledTimes(3);
    expect(connection.getState().status).toBe('online');
    connection.dispose();
  });

  it('para as consultas com a aba escondida e consulta na hora ao voltar', async () => {
    vi.useFakeTimers();
    let visible = true;
    let answer: 'offline' | 'ok' = 'offline';
    const probe = vi.fn(async () => answer);
    const visibilityTarget = new EventTarget();
    const connection = createConnection({
      probe,
      probeOnStart: true,
      visibility: () => (visible ? 'visible' : 'hidden'),
      visibilityTarget,
      minProbeGapMs: 1000,
      confirmDelayMs: 500,
      retryDelaysMs: [1000, 2000],
      heartbeatMs: 1000,
    });
    connection.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(connection.getState().status).toBe('offline');

    visible = false;
    visibilityTarget.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(probe).toHaveBeenCalledTimes(1);

    visible = true;
    visibilityTarget.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(connection.getState().status).toBe('offline');

    answer = 'ok';
    visible = false;
    visibilityTarget.dispatchEvent(new Event('visibilitychange'));
    visible = true;
    visibilityTarget.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(probe).toHaveBeenCalledTimes(3);
    expect(connection.getState().status).toBe('online');

    connection.dispose();
    visible = false;
    visibilityTarget.dispatchEvent(new Event('visibilitychange'));
    visible = true;
    visibilityTarget.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(probe).toHaveBeenCalledTimes(3);
  });
});

describe('consulta periódica', () => {
  const count = async (active: () => boolean, ms: number, answered = false) => {
    vi.useFakeTimers();
    const probe = vi.fn(async () => 'ok' as const);
    const connection = createConnection({ probe, activity: active });
    connection.start();
    for (let passed = 0; passed < ms; passed += 1000) {
      await vi.advanceTimersByTimeAsync(1000);
      if (answered) connection.report(true);
    }
    connection.dispose();
    return probe.mock.calls.length;
  };

  it('é de 5 em 5 segundos só com atividade aberta', async () => {
    expect(await count(() => true, 20_000)).toBe(4);
    expect(await count(() => false, 20_000)).toBe(1);
  });

  it('não acontece enquanto outros pedidos estão respondendo', async () => {
    expect(await count(() => true, 20_000, true)).toBe(0);
  });
});
