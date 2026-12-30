/* global document, window, getComputedStyle */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { run } from './server.mjs';

const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const click = (p, name) => button(p, name).click();
const visible = (p, text) =>
  p
    .getByText(text, { exact: typeof text === 'string' })
    .first()
    .waitFor();
const submit = (p) => p.locator('form button[type=submit]').click();
async function pause(p, alreadyOffline = false) {
  const c = p.context();
  const notice = p.getByRole('dialog', { name: /Sem internet|Sin internet/ });
  if (!alreadyOffline) {
    await p.clock.fastForward(1000);
    await c.setOffline(true);
  }
  try {
    await notice.waitFor({ timeout: 12000 });
  } finally {
    await c.setOffline(false);
  }
  await notice.waitFor({ state: 'hidden', timeout: 10000 });
}
const cases = [];
const test = (name, fn) => cases.push({ name, fn });
async function start(p, es) {
  await p.goto('/');
  await click(p, es ? /Hablo español/ : /Falo português/);
  await p.locator('a[href="/idiomas"]').first().click();
  await p.locator('a[href="/curso/' + (es ? 'en-es' : 'en') + '"]').click();
  await p.locator('a[href^="/nivel/"]').waitFor();
}
/** A primeira lição do curso, que se faz sem conta. */
const first = (course) =>
  JSON.parse(readFileSync('content/' + course + '/pre-a1/unit-01/lesson-01.json'));
const invited = (p) => visible(p, /^Criar conta grátis$|^Crear cuenta gratis$/);
async function lesson(p, course, cookies = true) {
  const { id, steps } = first(course);
  await p.goto('/curso/' + course + '/licao/' + id);
  for (const step of steps) {
    if (step.type === 'speak') {
      await p.evaluate((transcript) => {
        window.SpeechRecognition = class {
          start() {
            queueMicrotask(() => this.onresult({ results: [[{ transcript }]] }));
          }
          abort() {}
        };
      }, step.target);
      await button(p, /Falar agora|Hablar ahora/).press('Enter');
      await visible(p, /Acertou|Acertaste/);
      await button(p, 'Continuar').press('Enter');
      continue;
    }
    if (step.options)
      await p
        .locator('button')
        .filter({ hasText: step.options.find((o) => o.id === step.answerId).text })
        .click();
    if (step.tokens)
      for (const token of step.answers[0]) await p.getByText(token, { exact: true }).last().click();
    if (step.accepted) await p.getByRole('textbox').fill(step.accepted[0]);
    if (step.pairs)
      for (const { target, pt } of step.pairs) {
        await p.getByText(target, { exact: true }).click();
        await p.getByText(pt, { exact: true }).click();
      }
    if (!['teach', 'tip', 'dialogue'].includes(step.type))
      await button(p, /^(Conferir|Comprobar)$/).press('Enter');
    await button(p, 'Continuar').press('Enter');
  }
  await visible(p, /Lição concluída|Lección completada/);
  await visible(p, cookies ? /\d+ XP/i : /cookie de|cookie do/);
}
async function register(p, mail, email, password, reset = false) {
  await p.goto(reset ? '/recuperar-senha' : '/criar-conta');
  await p.locator('[type=email]').fill(email);
  const n = mail.length;
  await submit(p);
  await expect.poll(() => mail.length).toBe(n + 1);
  await p.locator('[autocomplete=one-time-code]').fill(mail.at(-1).text.match(/\b\d{6}\b/)[0]);
  await p.locator('[type=password]').fill(password);
  if (!reset) await p.getByRole('checkbox', { name: /18/ }).check();
  await submit(p);
  await visible(p, reset ? /Senha alterada|Contraseña actualizada/ : /Conta criada|Cuenta creada/);
}
test('aula', async ({ p, es, course, time, mail }) => {
  await start(p, es);
  await lesson(p, course);
  await click(p, /^(Pular|Saltar)$/);
  await p.goto('/ninho/loja');
  const [purchase] = await Promise.all([
    p.waitForResponse('**/shop/purchases'),
    click(p, /Comprar.*10/),
  ]);
  assert.ok(purchase.ok());
  await p.goto('/ninho');
  await visible(p, /Mirtilos|Arándanos/);
  await p.goto('/praticar/jogo');
  await visible(p, /Ligue as palavras|Une las palabras/);
  await pause(p);
  const { vocabulary } = first(course);
  for (const { target, pt } of vocabulary) {
    if (await p.getByText(target, { exact: true }).isVisible()) {
      await p.getByText(target, { exact: true }).click();
      await p.getByText(pt, { exact: true }).click();
    }
  }
  await visible(p, /completou o jogo|Terminaste el juego/);
  time.offset = 7 * 86400000;
  await p.goto('/praticar/revisao');
  await invited(p);
  // A conta criada depois recebe a lição do visitante, e com ela a revisão.
  await register(p, mail, 'aula@example.invalid', randomUUID());
  await p.goto('/praticar/revisao');
  await p.getByRole('textbox').fill('test');
  await pause(p);
  await expect(p.getByRole('textbox')).toHaveValue('test');
  await click(p, /Conferir|Comprobar/);
  await visible(p, /Tentar de novo|Intentar de nuevo|Continuar/);
});
test('historia', async ({ p, es, course, mail }) => {
  await start(p, es);
  await p.goto('/historias');
  await p.getByText('Good night, Samira!', { exact: true }).click();
  await invited(p);
  await register(p, mail, 'leitora@example.invalid', randomUUID());
  await p.goto('/historias');
  await p.getByText('Good night, Samira!', { exact: true }).click();
  const { scenes } = JSON.parse(
    readFileSync('content/' + course + '/stories/good-night-samira.json'),
  );
  for (const { question: q } of scenes) {
    if (q === scenes[1].question) await pause(p);
    await p
      .locator('button')
      .filter({ hasText: q.options.find((o) => o.id === q.answerId).text })
      .click();
    await button(p, /Conferir|Comprobar/).press('Enter');
    await button(p, /^(Continuar|Concluir|Finalizar)$/).press('Enter');
  }
  await visible(p, /História concluída|Historia completada/);
  await p.goto('/historias');
  await visible(p, /^Lida$|^Leída$/);
  await p.goto('/perfil/sessao');
  await click(p, /^(Sair|Cerrar sesión)$/);
  await p.locator('a[href="/entrar"]').waitFor();
  await p.goto('/curso/' + course);
  await p.locator('a[href^="/nivel/"]').waitFor();
  await p.goto('/historias');
  await visible(p, 'Good night, Samira!');
  await expect(p.getByText(/^Lida$|^Leída$/)).toHaveCount(0);
});
test('conta', async ({ p, es, mail, logs, context }) => {
  const messages = [];
  p.on('console', (m) => messages.push(m.text()));
  await start(p, es);
  await p.goto('/perfil/privacidade');
  const boxes = p.getByRole('checkbox');
  await expect(boxes).toHaveCount(2);
  for (const box of await boxes.all()) await expect(box).not.toBeChecked();
  await boxes.first().check();
  await click(p, /Salvar escolhas|Guardar decisiones/);
  await visible(p, /Escolhas salvas|Decisiones guardadas/);
  await p.reload();
  await expect(boxes.first()).toBeChecked();
  const password = randomUUID();
  await register(p, mail, 'aluno@example.invalid', password);
  const page = await p.goto('/perfil/aparelhos');
  const headers = page.headers();
  assert.equal(headers['x-frame-options'], 'DENY');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/);
  const cookies = await context.cookies();
  assert.ok(cookies.some((c) => c.name === '__Host-fluengo_session'));
  assert.ok(cookies.some((c) => c.name === '__Host-fluengo_install'));
  const text = await p.evaluate(() =>
    JSON.stringify([document.documentElement.outerHTML, localStorage, sessionStorage]),
  );
  for (const c of cookies) {
    assert.ok(c.httpOnly && c.secure && c.sameSite === 'Lax');
    assert.ok(![text, ...messages, ...logs].some((line) => line.includes(c.value)));
  }
  assert.ok(![text, ...messages, ...logs].some((line) => line.includes(password)));
  await visible(p, /Este aparelho|Este dispositivo/);
  await p.goto('/perfil/sessao');
  await click(p, /^(Sair|Cerrar sesión)$/);
  await p.locator('a[href="/entrar"]').waitFor();
  const next = randomUUID();
  await register(p, mail, 'aluno@example.invalid', next, true);
  await p.goto('/entrar');
  await p.locator('[type=email]').fill('aluno@example.invalid');
  await p.locator('[type=password]').fill(next);
  await submit(p);
  await p.waitForURL((u) => u.pathname !== '/entrar');
  await p.goto('/perfil/dados');
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    click(p, /Baixar meus dados|Descargar mis datos/),
  ]);
  assert.ok(readFileSync(await download.path(), 'utf8').includes('aluno@example.invalid'));
  await p.goto('/perfil/excluir');
  await p.locator('[type=password]').fill(next);
  await p.getByRole('checkbox').check();
  await submit(p);
  await p.locator('a[href="/entrar"]').waitFor();
});
test('cookies', async ({ p, es, course }) => {
  await p.route('**/api/device/registration', async (route) => {
    const response = await route.fetch();
    await p.context().clearCookies();
    const headers = response.headers();
    delete headers['set-cookie'];
    await route.fulfill({ response, headers });
  });
  await start(p, es);
  await visible(p, /cookie de|cookie do/);
  await lesson(p, course, false);
});
test('rede', async ({ p, es, course, db, mail }) => {
  await start(p, es);
  await register(p, mail, 'rede@example.invalid', randomUUID());
  await p.goto('/curso/' + course + '/licao/' + course + '-a1-u01-l01');
  await button(p, 'Continuar').press('Enter');
  await visible(p, 'I get up.');
  await p.reload();
  await visible(p, 'I get up.');
  for (let i = 1; i < 8; i++) await button(p, 'Continuar').press('Enter');
  await p.locator('button').filter({ hasText: 'I wake up.' }).click();
  // Avança o relógio virtual além do intervalo mínimo entre verificações de rede.
  await p.clock.fastForward(1000);
  const sent = [];

  await p.route('**/progress/sync', async (route) => {
    if (!sent.length) {
      sent.push('queda');
      await p.context().setOffline(true);
      await route.abort('internetdisconnected');
    } else {
      sent.push('envio');
      await route.continue();
    }
  });
  await button(p, /^(Conferir|Comprobar)$/).press('Enter');
  await expect.poll(() => sent.length).toBeGreaterThan(0);

  await pause(p, true);
  await expect
    .poll(async () => (await db.dump()).events.filter((e) => e.kind === 'answer').length, {
      timeout: 15000,
    })
    .toBe(1);
  await visible(p, /Acertou|Acertaste/);
  await p.reload();
  await p.getByRole('progressbar').first().waitFor();
  assert.deepEqual(sent, ['queda', 'envio']);
});
test('nivel', async ({ p, course, es }) => {
  await start(p, es);
  await p.goto('/nivel/' + course);
  await click(p, /Fazer o teste|Hacer la prueba/);
  const unknown = button(p, /Não sei|No sé/);
  const result = p.getByText(/Sugestão de começo|Punto de partida sugerido/);
  let answered = false;
  for (let i = 0; i < 12; i++) {
    const question = p.getByRole('heading', {
      name: new RegExp('^(Pregunta|Pergunta) ' + (i + 1) + ' '),
    });
    await question.or(result).first().waitFor();
    if (await result.isVisible()) break;
    const [response] = await Promise.all([
      p.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url().endsWith('/placement/answers'),
      ),
      unknown.press('Enter'),
    ]);
    assert.ok(response.ok());
    answered = true;
  }
  assert.ok(answered, 'O nivelamento terminou sem aceitar nenhuma resposta');
  await result.waitFor();
});
test('voz', async ({ p, es, mail }) => {
  await p.addInitScript(() => {
    window.speechSynthesis.getVoices = () => [];
    window.speechSynthesis.speak = (u) =>
      queueMicrotask(() => {
        u.onstart?.();
        u.onend?.();
      });
    window.SpeechRecognition = class {
      start() {
        queueMicrotask(() => this.onresult({ results: [[{ transcript: 'Hello <b>world</b>' }]] }));
      }
      abort() {}
    };
  });
  await start(p, es);
  await p.goto('/conversa');
  await invited(p);
  await register(p, mail, 'voz@example.invalid', randomUUID());
  await p.goto('/conversa');
  const signal = Promise.withResolvers();
  let count = 0;
  await p.route('**/conversation/turns', async (r) => {
    if (++count === 2) await signal.promise;
    await r.continue();
  });
  try {
    await click(p, /Autorizar e ligar|Autorizar y llamar/);
    await expect.poll(() => count, { timeout: 14000 }).toBe(2);
    await visible(p, /Flui está pensando/);
    await visible(p, /Hello <b>world<\/b>/);
    assert.equal(await p.locator('b:text("world")').count(), 0);
    await visible(p, /4:5\d/);
    await click(p, /Encerrar|Colgar/);
    await visible(p, /Ligar de novo|Llamar de nuevo/);
  } finally {
    signal.resolve();
  }
});
test('flui', async ({ p }) => {
  let initial;
  let status;
  let finished = false;
  let failed;
  p.on('request', (r) => {
    if (r.url().endsWith('/api/flui')) initial ??= r;
  });
  p.on('response', (r) => {
    if (r.request() === initial) status = r.status();
  });
  p.on('requestfinished', (r) => {
    if (r === initial) finished = true;
  });
  p.on('requestfailed', (r) => {
    if (r === initial) failed = r.failure()?.errorText ?? 'falhou';
  });
  await p.goto('/');
  await visible(p, 'Falo português');
  await expect.poll(() => status).toBe(200);
  // Janela inteira: o estado da resposta inicial só é lido no fim, depois do controle.
  await p.waitForTimeout(2000);
  // O controle consome JSON na mesma tela, sem mudar de idioma.
  const complete = p.waitForEvent('requestfinished', (r) => r.url().endsWith('/api/flui?controle'));
  const control = await p.evaluate(async () => {
    const response = await fetch('/api/flui?controle', {
      headers: { 'x-fluengo-expected-user': 'guest' },
    });
    await response.json();
    return response.status;
  });
  assert.equal(control, 200);
  await complete;
  assert.equal(failed, undefined, 'A resposta inicial de /api/flui falhou');
  assert.equal(finished, false, 'Rever falha conhecida F1: resposta inicial terminou');
  console.log('XFAIL F1: GET /api/flui sem requestfinished');
});

test('abas', async ({ p, context, course, es, mail }) => {
  await start(p, es);
  const later = '/curso/' + course + '/licao/' + course + '-a1-u01-l01';
  await p.goto(later);
  await invited(p);
  await register(p, mail, 'abas@example.invalid', randomUUID());
  await p.goto(later);
  await button(p, 'Continuar').press('Enter');
  await visible(p, 'I get up.');
  const other = await context.newPage();
  await other.goto('/perfil');
  await other.locator('.lang-switch__toggle').click();
  await other.locator('.lang-switch__confirm-button').click();
  await other.waitForURL('**/idiomas');
  await expect(p.locator('html')).toHaveAttribute('lang', es ? 'pt-BR' : 'es-CO');
  await p.goBack();
  await p.locator('main').waitFor();
  assert.ok(!new URL(p.url()).pathname.includes('/licao/'));
});
test('axe', async ({ p, es, course, mail }) => {
  const failures = [];
  async function scan() {
    await p.evaluate(readFileSync('node_modules/axe-core/axe.min.js', 'utf8'));
    const issues = await p.evaluate(async () =>
      (await window.axe.run()).violations.map((v) => v.id),
    );
    if (issues.length) failures.push([new URL(p.url()).pathname, ...issues]);
  }
  await p.goto('/');
  await visible(p, 'Falo português');
  await scan();
  await start(p, es);
  await scan();
  for (const path of [
    '/',
    '/idiomas',
    '/praticar',
    '/praticar/jogo',
    '/praticar/revisao',
    '/perfil',
    '/perfil/privacidade',
    '/privacidade',
    '/termos',
    '/historias',
    '/historias/' + course + '-story-good-night-samira',
    '/ninho',
    '/ninho/loja',
    '/ranking',
    '/conversa',
    '/nivel/' + course,
    '/criar-conta',
    '/entrar',
    '/recuperar-senha',
    '/curso/' + course + '/licao/' + course + '-a1-u01-l01',
  ]) {
    await p.goto(path);
    await p.locator('main h1,main h2,main [role=progressbar]').first().waitFor();
    await scan();
  }
  await register(p, mail, 'axe@example.invalid', randomUUID());
  for (const path of ['aparelhos', 'senha', 'dados', 'sessao', 'excluir']) {
    await p.goto('/perfil/' + path);
    await p.locator('main h1').first().waitFor();
    await scan();
  }
  // Com conta, o conteúdo no lugar do convite.
  const story = '/historias/' + course + '-story-good-night-samira';
  for (const path of [
    '/praticar/revisao',
    story,
    '/conversa',
    '/curso/' + course + '/licao/' + course + '-a1-u01-l01',
  ]) {
    await p.goto(path);
    await p.locator('main h1,main h2,main [role=progressbar]').first().waitFor();
    await scan();
  }
  assert.deepEqual(failures, [
    ['/curso/' + course, 'label-content-name-mismatch'],
    ...['/historias', '/nivel/' + course, story].map((path) => [path, 'region', 'skip-link']),
  ]);
  console.log('XFAIL F2/F3', JSON.stringify(failures));
});

test('503', async ({ p, es }) => {
  await start(p, es);
  await p.route('**/api/health', (r) => r.fulfill({ status: 503 }));
  await p.reload();
  await visible(p, /Servidor indisponível|Servidor no disponible/);
  await p.unroute('**/api/health');
  await click(p, /Tentar de novo|Intentar de nuevo/);
  await p.locator('a[href^="/nivel/"]').waitFor();
});
test('abertura', async ({ p, es, context }) => {
  await start(p, es);
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await p.reload();
  await visible(p, /Sem internet|Sin internet/);
  await context.setOffline(false);
  await p.locator('a[href^="/nivel/"]').waitFor({ timeout: 10000 });
});
test('teclado', async ({ p, es }) => {
  await p.goto('/');
  await visible(p, 'Falo português');
  await p.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  const target = button(p, es ? /Hablo español/ : /Falo português/);
  for (let i = 0; i < 8 && !(await target.evaluate((e) => e === document.activeElement)); i++)
    await p.keyboard.press('Tab');
  assert.ok(
    await target.evaluate(
      (e) => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle !== 'none',
    ),
  );
  await p.keyboard.press('Enter');
  const link = p.locator('a[href="/idiomas"]').first();
  await link.waitFor();
  for (let i = 0; i < 15 && !(await link.evaluate((e) => e === document.activeElement)); i++)
    await p.keyboard.press('Tab');
  assert.ok(await link.evaluate((e) => e.matches(':focus-visible')));
  await p.keyboard.press('Enter');
  await p.waitForURL('**/idiomas');
  await p.locator('a[href^="/curso/"]').first().waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
});
test('pessoas', async ({ p, es, course, context, mail, db }) => {
  await start(p, es);
  await p.goto('/perfil');
  await click(p, /^7 .*por semana/);
  const [goal] = await Promise.all([
    p.waitForResponse('**/progress/weekly-goal'),
    click(p, /Salvar meta|Guardar meta/),
  ]);
  assert.ok(goal.ok());
  await register(p, mail, 'a@example.invalid', randomUUID());
  await p.goto('/perfil');
  await visible(p, /0 de 7/);
  await p.goto('/curso/' + course + '/licao/' + course + '-a1-u01-l01');
  await button(p, 'Continuar').press('Enter');
  await visible(p, 'I get up.');
  const aId = (await db.dump()).sessions[0].user_id;
  assert.ok(aId);
  await db.orm.execute("update sessions set expires_at = now() - interval '1 day'");
  const session = await p.evaluate(async () => (await fetch('/api/session')).json());
  assert.equal(session.user, null, 'GET /api/session deveria recusar a sessão expirada de A');
  const b = await context.newPage();
  b.setDefaultTimeout(5000);
  await register(b, mail, 'b@example.invalid', randomUUID());
  await b.goto('/curso/' + course);
  await b.locator('a[href^="/nivel/"]').waitFor();
  await b.goto('/perfil');
  await visible(b, /0 de 3/);
  const delayed = Promise.withResolvers();
  let status;
  await b.route('**/progress/weekly-goal', async (route) => {
    const response = await route.fetch({
      headers: { ...route.request().headers(), 'x-fluengo-expected-user': aId },
    });
    status = response.status();
    await delayed.promise;
    await route.fulfill({ response });
  });
  try {
    await click(b, /^5 .*por semana/);
    await click(b, /Salvar meta|Guardar meta/);
    await expect.poll(() => status).toBe(409);
    const returned = b.waitForResponse('**/progress/weekly-goal');
    delayed.resolve();
    await returned;
  } finally {
    delayed.resolve();
  }
  await visible(b, /Não deu para salvar a meta|No pudimos guardar la meta/);
  await b.reload();
  await visible(b, /0 de 3/);
  await b.goto('/curso/' + course + '/licao/' + course + '-a1-u01-l01');
  await visible(b, 'I wake up.');
});
test('aparelho', async ({ p, es, db }) => {
  await start(p, es);
  const before = (await db.dump()).devices[0].id;
  await db.orm.execute('delete from devices');
  await p.reload();
  await p.locator('a[href^="/nivel/"]').waitFor();
  const after = (await db.dump()).devices;
  assert.equal(after.length, 1);
  assert.notEqual(after[0].id, before);
});
test('limite', async ({ p, es, mail }) => {
  await p.clock.install();
  await start(p, es);
  await register(p, mail, 'limite@example.invalid', randomUUID());
  await p.goto('/conversa');
  await click(p, /Autorizar e ligar|Autorizar y llamar/);
  await visible(p, /5:00|4:59/);
  await p.clock.fastForward(301000);
  await visible(p, es ? 'Se acabaron los cinco minutos.' : 'Os cinco minutos acabaram.');
  await visible(p, /Ligar de novo|Llamar de nuevo/);
});
test('comunidade', async ({ p, es, course, mail, db }) => {
  await start(p, es);
  await p.goto('/ranking');
  await p.locator('main h1').waitFor();
  await p.goto('/criar-conta');
  await p.locator('[type=email]').fill('ajuda@example.invalid');
  const n = mail.length;
  await submit(p);
  await expect.poll(() => mail.length).toBe(n + 1);
  await p.locator('[autocomplete=one-time-code]').fill(mail.at(-1).text.match(/\b\d{6}\b/)[0]);
  await p.locator('[type=password]').fill(randomUUID());
  await p.locator('select').selectOption('CO');
  const boxes = p.getByRole('checkbox');
  await expect(boxes).toHaveCount(3);
  for (const box of await boxes.all()) await expect(box).not.toBeChecked();
  await p.getByRole('checkbox', { name: /ranking/ }).check();
  await p.getByRole('checkbox', { name: /18/ }).check();
  await submit(p);
  await visible(p, /Conta criada|Cuenta creada/);
  await p.goto('/perfil');
  await visible(p, /^FL-[0-9A-Z]{6}$/);
  await p.goto('/curso/' + course);
  await button(p, /Dúvidas|Dudas/)
    .first()
    .click();
  const dialog = p.getByRole('dialog');
  const send = dialog.getByRole('button', { name: /^(Perguntar|Preguntar)$/ });
  await dialog.getByRole('textbox').fill('me chama no (11) 98765-4321');
  await send.click();
  await dialog.getByText(/não escreva links|no escribas\s+enlaces/).waitFor();
  await dialog.getByRole('textbox').fill('Hello <b>world</b>?');
  await send.click();
  await dialog.locator('.q-text').getByText('Hello <b>world</b>?', { exact: true }).waitFor();
  const { posts, profiles } = await db.dump();
  assert.equal(posts.length, 1);
  assert.equal(profiles[0].country, 'CO');
  await p.goto('/curso/' + course + '/licao/' + course + '-a1-u01-l01');
  await click(p, /Avisar um erro|Avisar un error|Avisar de un error/);
  await dialog.getByRole('radio').first().check();
  await dialog.getByRole('button', { name: /Enviar/ }).click();
  await expect.poll(async () => (await db.dump()).error_reports.length).toBe(1);
});
console.time('suíte');
await run(async (env) => {
  for (const [width, es] of [
    [360, false],
    [1280, true],
  ]) {
    for (const { name, fn } of cases) {
      env.time.offset = 0;
      await env.db.clear();
      const context = await env.browser.newContext({
        baseURL: env.url,
        viewport: { width, height: 850 },
        colorScheme: es ? 'dark' : 'light',
        reducedMotion: 'reduce',
      });
      const p = await context.newPage();
      p.setDefaultTimeout(8000);
      try {
        if (['aula', 'rede', 'historia'].includes(name)) await p.clock.install();
        await fn({ ...env, p, es, course: es ? 'en-es' : 'en', context });
        console.log('OK', width, name);
      } catch (e) {
        console.error(width, name, e.stack.slice(0, 900));
        await p.screenshot({
          path: 'e2e-failures/' + width + '-' + name + '.png',
          mask: [p.locator('input')],
        });
        process.exitCode = 1;
      } finally {
        await p.unrouteAll({ behavior: 'wait' });
        await context.close();
      }
    }
  }
});

console.timeEnd('suíte');
