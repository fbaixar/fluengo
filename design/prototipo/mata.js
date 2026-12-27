const places = [
  [
    'Bosque das boas-vindas',
    'Cabana do lago',
    'Farol dos números',
    'Vila dos amigos',
    'Pinheiros ao amanhecer',
    'Casas da colina',
    'Café entre bordos',
    'Feira do porto',
    'Praia das velas',
    'Observatório do vale',
  ],
  [
    'Vale do Cocora',
    'Café de Salento',
    'Ruas de Cartagena',
    'Relógio de Popayán',
    'Jardim de Medellín',
    'Pousada do Caribe',
    'Cafezal de Manizales',
    'Mercado de Cali',
    'Páramo de Sumapaz',
    'Baía de Santa Marta',
  ],
];
const completed = [new Set(), new Set()];
let xp = 0,
  seeds = 0,
  earned = 0,
  repeats = 0,
  bonus = 0;
const units = () => atlas[+es];
const done = () => completed[+es];
const current = () => Array.from({ length: 40 }, (_, i) => i).find((i) => !done().has(i)) ?? 39;
const level = (i) => (i < 4 ? 'Pré-A1 · ' + (i + 1) : 'A1 · ' + (i - 3));
// Cada abertura pela trilha cria uma tentativa. Voltar restaura a mesma tentativa.
function practiceEntry() {
  const entry = history.state;
  return Number.isInteger(entry?.lesson) &&
    entry.lesson > 0 &&
    entry.lesson < 40 &&
    typeof entry.es === 'boolean'
    ? entry
    : null;
}
function finishStudy(n) {
  if (history.state?.credited) {
    location.hash = 'trilha';
    return;
  }
  const before = stage();
  previous = current();
  const fresh = !done().has(n);
  earned = fresh
    ? rules.xp.lessonFirst
    : repeats++ < rules.xp.repeatsPerDay
      ? rules.xp.lessonRepeat
      : 0;
  done().add(n);
  bonus = fresh && full(Math.floor(n / 4)) ? rules.seeds.unitBonus : 0;
  seeds +=
    Math.floor((xp + earned) / rules.seeds.xpPerSeed) -
    Math.floor(xp / rules.seeds.xpPerSeed) +
    bonus;
  xp += earned;
  history.replaceState({ ...history.state, credited: true }, '');
  location.hash = before < stage() ? 'nasceu' : 'fim';
}
const full = (i) => [0, 1, 2, 3].every((j) => done().has(i * 4 + j));
function sample() {
  const selected = practiceEntry().lesson;
  const [name, example, pt] = units()[Math.floor(selected / 4)].lessons[selected % 4];
  return (
    '<small>Prática curta · ' +
    places[+es][Math.floor(selected / 4)] +
    '</small>' +
    title(name) +
    speech('lendo', `<span lang="${es ? 'es-CO' : 'en'}">${example}</span>`) +
    button('reveal', 'Ver tradução', 'btn primary') +
    `<section hidden id="translate"><p>${pt}</p>${button('learn', 'Continuar', 'btn primary')}</section>` +
    link('trilha', 'Voltar à trilha')
  );
}
const tree = (x, y, s, palm = false) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="43" ry="12" fill="#073b55" opacity=".22"/><path d="M-9 0 Q3 -50 -6 -115 L5 -115 Q15 -36 8 0" fill="#885137"/><g transform="translate(0 -${palm ? 113 : 65})">${palm ? [-75, -34, 0, 46, 86].map((a) => `<path transform="rotate(${a})" fill="${a < 0 ? '#087563' : '#2bbb79'}" d="M0 4Q-20 -48 13 -66Q6 -55 13 -37L6 -38L13 -30Q14 -9 0 4"/>`).join('') : `<path fill="#08695e" d="M0 -84Q20 -72 32 -34L23 -36Q44 -16 46 6L34 4Q47 14 52 31Q0 61 -52 31Q-50 16 -31 5L-45 7Q-45 -13 -24 -35L-33 -33Q-26 -66 0 -84"/><path fill="#29af73" d="M0 -84Q20 -72 32 -34Q4 -20 -33 -33Q-26 -66 0 -84M-28 -28Q-10 -19 16 -24Q-9 6 -45 7Q-42 -10 -28 -28"/><path fill="#93dc73" d="M0 -84Q-7 -75 -9 -60L-23 -55Q-16 -77 0 -84"/>`}</g></g>`;
function landmark(i) {
  const kind = (es ? [0, 1, 2, 3, 4, 2, 1, 1, 4, 5] : [4, 2, 3, 2, 0, 2, 1, 1, 5, 3])[i];
  return [
    tree(0, 0, 0.84, es) + tree(33, 12, 0.48, es),
    `<path fill="#965031" d="M-32 0v-62h6V0M26 0v-62h6V0"/><path fill="#ffd28a" d="M-39 -30H39V0H-39Z"/><path fill="#fff5cb" d="M-44 -52L-31 -77H31L44 -52Z"/>` +
      [-32, 0, 32]
        .map(
          (x) =>
            `<path fill="#ef5942" d="M${x} -52l${-x * 0.24} -25h12l${x * 0.24} 25q-6 13 -12 0"/> <circle cx="${x * 0.7}" cy="-32" r="9" fill="#ff8034"/>`,
        )
        .join(''),
    `<path fill="#ffce72" d="M-35 0v-58h70V0"/><path fill="#ba4946" d="M-47 -54L0 -93L47 -54Z"/><path fill="#145377" d="M-9 0v-32a9 9 0 0 1 18 0V0M-29 -37h12v16h-12M17 -37h12v16H17"/><circle cy="-64" r="8" fill="#ffedaa"/>`,
    `<path fill="#fff1cc" d="M-24 0L-14 -92H14L24 0"/><path fill="#e65839" d="M-23 -92L0 -120L23 -92M-18 -56H18L20 -38H-20"/><circle cy="-76" r="12" fill="#073658"/><path stroke="white" stroke-width="3" d="M0 -86v10h8"/>`,
    Array.from(
      { length: 11 },
      (_, k) =>
        `<path transform="rotate(${k * 26 - 130} 0 -32)" d="M0 -30Q-23 -57 0 -94Q20 -54 0 -30" fill="${k % 2 ? '#79bd83' : '#237969'}"/>`,
    ).join('') + '<circle cy="-36" r="16" fill="#ffcf45"/>',
    '<path fill="#ff784a" d="M-46 -16H46L30 0H-27Z"/><path fill="#fff4cc" d="M0 -106L-40 -22H0M6 -86L40 -22H6"/>',
  ][kind];
}
function landscape(i) {
  const coast = (es ? [5, 9] : [7, 8]).includes(i);
  const hue = [153, 132, 181, 112, 84, 166, 57, 32, 197, 212][i];
  const palm = es && [0, 2, 5, 9].includes(i);
  return `<svg class="land" viewBox="0 0 600 600" aria-hidden="true">
<g id="terrain${i}"><g class="far"><circle cx="${115 + i * 41}" cy="110" r="62" fill="#fff7b0" opacity=".8"/>
<path fill="#107488" opacity=".45" d="M0 197L100 ${44 + i * 8}L171 123L275 52L429 172L502 77L600 145V302H0Z"/>
<path fill="#267c74" d="M0 95Q155 218 340 152T600 110V320H0Z"/></g>
<path fill="hsl(${hue} 51% 65%)" d="M0 128Q118 134 225 205T600 142V600H0Z"/>
<path fill="${coast ? '#20bad0' : '#0a8176'}" opacity="${coast ? 1 : 0.32}" d="M0 315Q90 220 313 314T600 253V600H0Z"/>
<path fill="#0f6754" opacity=".32" d="M0 430Q157 370 320 491T600 390V600H0Z"/>
</g><g class="borderTrees"><use href="#terrain${i}" transform="scale(-1 1)"/><use href="#terrain${i}" transform="translate(1200 0) scale(-1 1)"/>
${[-145, 755, -54, 661].map((x, k) => tree(x, 340 + k * 75, 2.35, palm)).join('')}
</g>${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => tree(k % 2 ? 558 : 33, 203 + Math.floor(k / 2) * 128, 0.9 + ((k + i) % 3) * 0.28, palm)).join('')}
<g transform="translate(424 235)">${es && [1, 6].includes(i) ? tree(0, 0, 0.82, true) + [-24, 0, 24].map((x) => dot(x, -76, 9, '#cd302d')).join('') : landmark(i)}</g>
${tree(161, 356, 0.85, palm)}${tree(444, 526, 1.09, palm)}
<g class="sprout">${tree(130, 548, 0.68, palm)}${tree(487, 368, 0.59, palm)}</g>
${Array.from({ length: 42 }, (_, k) => `<g transform="translate(${(k * 139) % 600} ${210 + ((k * 59) % 387)})"><path fill="#005a49" opacity=".6" d="M0 0L-9 -9L0 -5L5 -15L6 0Z"/>${k % 3 ? '' : '<circle r="4" fill="#ffed83"/>'}</g>`).join('')}
<g transform="translate(${i % 2 ? 438 : 163} 405)"><path fill="${es ? '#0246d2' : '#f98037'}" d="M0 0Q-40 -36 -28 -2Q-29 30 0 6Q31 27 28 -4Q40 -34 0 0"/><path stroke="#00204a" stroke-width="4" d="M0 -7v22"/></g>
<g class="bird"  transform="translate(189 268)"><path fill="#064260" d="M-35 19L-14 0Q-39 -43 -5 -20L4 -11Q16 -27 21 -12L45 -9L21 -7Q18 16 -7 8Z"/><path fill="#07f9cd" d="M-9 3L21 -7Q12 17 -9 3"/><circle cx="12" cy="-12" r="3" fill="white"/></g>
<g fill="none" stroke-linecap="round"><defs><path id="road${i}" d="M300 -10C300 76 197 108 238 187S408 274 354 340S164 423 238 479S300 548 300 610"/></defs><use href="#road${i}" stroke="#935a39" stroke-width="45"/><use href="#road${i}" stroke="#ffdb94" stroke-width="38"/><use href="#road${i}" stroke="#c38959" stroke-width="4" stroke-dasharray="5 13"/></g></svg>`;
}
function forest() {
  const n = current(),
    u = Math.floor(n / 4);
  return `<div class="compass">${title('Trilha')}<select aria-label="Ir à unidade">${units()
    .map(
      ({ title }, i) =>
        `<option value="${i}" ${i === u ? 'selected' : ''}>${i < 4 ? 'Pré-A1' : 'A1'} · Unidade ${i < 4 ? i + 1 : i - 3}</option>`,
    )
    .join(
      '',
    )}</select>${link('ninho', pet(stage()) + 'Ninho', 'nestLink')}</div><div class="woods" tabindex="0" role="region" aria-label="Suba para explorar a floresta">${units()
    .map(
      ({ title, lessons }, i) =>
        `<section class="grove ${full(i) ? 'bloom' : ''}" style="order:${-i};--sky:hsl(${175 + i * 21} 72% 79%)">${landscape(i)}<div class="sign"><small>${level(i)} · ${places[+es][i]}</small><h2>${title}</h2></div>${lessons
          .map(([label], j) => {
            const k = i * 4 + j,
              active = n === k && !done().has(k);
            return `<button class="stone ${done().has(k) ? 'past' : ''}" aria-label="${label.replaceAll('"', '&quot;')} · ${done().has(k) ? 'Concluída' : active ? 'Atual · Continuar' : 'Disponível'}" data-action="stop-${k}"  style="--x:${[42, -47, 58, -66][j]}px;bottom:${[49, 166, 281, 410][j]}px" ${active ? 'aria-current="step"' : ''}>${active ? pet(stage()) : ''}<b>${done().has(k) ? '✓' : j + 1}</b><span>${label}${active ? '<small>Continuar →</small>' : ''}</span></button>`;
          })
          .join('')}<i class="spark"></i></section>`,
    )
    .join('')}</div>`;
}
let watch;
function mountForest() {
  watch?.disconnect();
  const woods = document.querySelector('.woods');
  if (!woods) return;
  const rows = [...woods.children],
    select = document.querySelector('.compass select');
  const jump = () => {
    const row = rows[select.value],
      target = row.querySelector('[aria-current]');
    woods.scrollTop =
      row.offsetTop +
      Math.min(
        600 - woods.clientHeight,
        target ? Math.max(0, target.offsetTop - woods.clientHeight / 2) : 600 - woods.clientHeight,
      );
  };
  jump();
  select.onchange = jump;
  woods.onkeydown = (e) => {
    if (e.target === woods && e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const row = rows[select.value];
      (row.querySelector('[aria-current]') || row.querySelector('button')).focus();
    }
  };
  watch = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ target, isIntersecting }) =>
        target.classList.toggle('near', isIntersecting),
      ),
    { root: woods },
  );
  rows.forEach((row) => watch.observe(row));
  woods.onscroll = () => {
    const y = woods.scrollTop + Math.min(woods.clientHeight / 2, 450);
    select.value = Math.min(9, Math.max(0, 9 - Math.floor(y / 600)));
    if (!reduced.matches)
      woods
        .querySelectorAll('.near .far')
        .forEach(
          (layer) =>
            (layer.style.transform =
              'translateY(' + (woods.scrollTop - layer.closest('.grove').offsetTop) * 0.12 + 'px)'),
        );
  };
}
let lastAdvance = -Infinity;
function forestClick(a, e) {
  if (['next', 'learn', 'reveal'].includes(a) || a.startsWith('stop-')) {
    if (e.timeStamp - lastAdvance < 380) return true;
    lastAdvance = e.timeStamp;
  }
  if (a.startsWith('stop-')) {
    const lesson = Number(a.slice(5));
    if (lesson === 0) location.hash = course.next;
    else {
      history.pushState({ lesson, es }, '', '#pratica');
      openPage();
    }
  } else if (a === 'reveal') {
    document.querySelector('#translate').hidden = false;
    document.querySelector('[data-action=learn]').focus();
  } else if (a === 'learn') {
    const entry = practiceEntry();
    if (route === 'pratica' && entry && entry.es === es) finishStudy(entry.lesson);
  } else return false;
  return true;
}
