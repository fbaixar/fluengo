const wardrobe = {},
  stock = {};
let item = 0,
  days = 1,
  storyRead = false;
const path = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const both = (shape) => shape + `<g transform="scale(-1 1)">${shape}</g>`;
const fruit = path('#097751', 'M0 -12Q-9 -44 26 -35Q27 -10 0 -12');
const wood = '#824330',
  sun = '#ffbf36',
  red = '#d53445',
  ink = '#001443';
const art = [
  fruit + dot(0, -8, 17, '#5362ed') + both(dot(15, 10, 15, '#323fb7') + dot(18, 5, 4, '#afceff')),
  fruit + dot(0, 4, 26, '#f57a18') + dot(-9, -6, 6, '#ffda70'),
  [-1, 0, 1]
    .map(
      (i) =>
        `<ellipse cy="${-12 * i}" rx="38" ry="14" stroke="#994622" stroke-width="4" fill="#ffa844"/>`,
    )
    .join('') + path('#fff99c', 'M-12 -14L2 -21L17 -15L3 -8Z'),
  path('#c37026', 'M-36 0A36 29 0 1 1 36 0Q0 40 -36 0') +
    path('#fff4ad', 'M-36 0Q0 -12 36 0L28 15L15 10L0 20L-30 11') +
    path(sun, 'M-36 0Q0 8 36 0Q0 -46 -36 0'),
  path(red, 'M-52 5Q-39 -57 12 -34Q45 -27 49 5Z') +
    path(sun, 'M-48 1Q26 -3 73 9Q56 22 -48 9Z') +
    dot(-3, -16, 9, 'white'),
  path('#96349c', 'M-49 0Q-38 -45 0 -41Q44 -39 49 0') +
    dot(0, -39, 12, '#ffe8ff') +
    path('#ee7fba', 'M-54 -6H54V10H-54Z'),
  path(wood, 'M-42 0L-30 -38H29L43 0') +
    path(sun, 'M-42 0H42L39 -13H-39Z') +
    `<ellipse rx="69" ry="9" fill="#e6a045"/>`,
  [-40, -20, 0, 20, 40]
    .map(
      (x) =>
        dot(x, Math.abs(x) * 0.23, 14, '#b836a8') +
        dot(x, Math.abs(x) * 0.23 - 7, 9, '#ffabe0') +
        dot(x, Math.abs(x) * 0.23, 5, sun),
    )
    .join(''),
  ...['#873239', '#b22664', '#15244d', '#945820'].map((c, i) =>
    both(
      `<rect x="2" y="-21" width="46" height="43" rx="${[9, 21, 14, 19][i]}" stroke="${c}" stroke-width="4" fill="#269df1" fill-opacity="${i === 2 ? 0.27 : 0.03}"/>` +
        path(c, 'M0 -4H5V1H0ZM48 -6H59V0H48Z'),
    ),
  ),
  path(red, 'M16 0H34L48 31L26 35Z') +
    path('#e74134', 'M-44 -6Q0 4 44 -6V9Q0 19 -44 9Z') +
    both(path(sun, 'M14 -2H24L19 13H10Z')),
  both(path(red, 'M0 0L27 -12Q36 3 29 15Z')) + dot(0, 1, 9, sun),
  path('#09dfc0', 'M-42 -6Q0 4 42 -6L0 30Z') + dot(0, 10, 5, ink),
  Array.from({ length: 11 }, (_, j) =>
    dot(j * 8 - 40, 13 - (j - 5) ** 2 * 0.65, 5, j % 2 ? red : sun),
  ).join(''),
  ...['#11ebd0', '#ffe351', '#ae63ff', '#f06723'].map((c) =>
    both(
      path(c, 'M43 -20Q72 -22 58 23L53 6L46 21Q34 3 43 -20') +
        path('#fff5a8', 'M43 -13L54 4L46 -2Z'),
    ),
  ),
  path(wood, 'M-24 -20L0 -40L24 -20L17 23H-17Z') +
    path(sun, 'M-14 -16H14L10 16H-10Z') +
    dot(0, 6, 7, 'white'),
  path(wood, 'M-30 -24H30V28H-30Z') +
    ['#ffc32d', '#49cfc0', '#fa7474', '#9ed9ff']
      .map((c, i) => path(c, `M${-24 + 12 * i} 18v-34h9v34Z`))
      .join(''),
  both(path(wood, 'M30 -32H36V24H30Z')) + path('#ea464d', 'M-36 -27Q0 12 36 -27Q0 59 -36 -27'),
  path(wood, 'M-5 -20H5V26H-5Z') +
    path('#cb7430', 'M-30 -27H18L35 -10L18 7H-30Z') +
    path('white', 'M-16 -13H5V-21L18 -10L5 1V-7H-16Z'),
];
const anchors = {
  chapeu: [0, 52],
  oculos: [0, 88],
  pescoco: [0, 132],
  asas: [0, 119],
  comida: [-78, 164],
  ninho: [79, 163],
};
function layer(i) {
  if (i == null) return '';
  const cat = catalog[i].category,
    [x, y] = anchors[cat];
  return `<g transform="translate(${x} ${y}) scale(${x ? 0.82 : 1})">${art[i]}</g>`;
}
const minAge = (o) => Object.keys(rules.stages).indexOf(o.minStage);
const langName = (c) => (c === 'en' ? 'inglês' : 'espanhol');
function reward(o) {
  const u = o.unlock;
  if (!u) return null;
  if (u.type === 'milestone') {
    const n = rules.milestones.find((m) => m.id === u.milestoneId).studyDays;
    return [days >= n, n + ' dias de estudo'];
  }
  if (u.type === 'culture')
    return [
      completed[+(u.course !== 'en')].size >= rules.cultureLessons,
      rules.cultureLessons + ' lições de ' + langName(u.course),
    ];
  const en = u.unitId.startsWith('en');
  return [
    [0, 1, 2, 3].every((k) => completed[+!en].has(k)),
    'Primeira unidade de ' + langName(en ? 'en' : 'es'),
  ];
}
const owned = (i) => stock[i] || reward(catalog[i])?.[0];
function condition(o) {
  if (minAge(o) > stage()) return 'A partir da fase ' + stages[minAge(o)];
  const a = rules.achievements.find((a) => a.id === o.achievementId);
  if (a) {
    const metrics = {
      lessons: completed[0].size + completed[1].size,
      studyDays: days,
      stories: +storyRead,
      units: completed.reduce(
        (t, set) =>
          t +
          Array.from({ length: 10 }, (_, i) =>
            [0, 1, 2, 3].every((j) => set.has(i * 4 + j)),
          ).filter(Boolean).length,
        0,
      ),
    };
    if (metrics[a.metric] < a.target) return 'Conquista necessária · ' + a.title;
  }
  const cost = rules.prices[o.price];
  return cost > seeds ? 'Faltam ' + (cost - seeds) + ' sementes' : '';
}
function shop() {
  const o = catalog[item],
    cat = o.category,
    food = cat === 'comida',
    price = rules.prices[o.price],
    reason = condition(o),
    age = Math.max(stage(), minAge(o));
  const all = catalog.every((o, i) => owned(i) || o.category === 'comida');
  const action =
    owned(item) && age === stage()
      ? button(
          'use',
          food
            ? 'Oferecer · +' + rules.affection[o.price] + ' de carinho'
            : wardrobe[cat] === item
              ? 'Retirar'
              : cat === 'ninho'
                ? 'Decorar'
                : 'Vestir',
          'btn primary',
        )
      : !o.price
        ? ''
        : reason
          ? `<strong>${reason}</strong>`
          : button('buy', 'Comprar · ' + price + ' sementes', 'btn primary');
  return `<section class="store"><div class="row">${link('ninho', '← Ninho')}${title('Loja')}<strong>${seeds} sementes</strong></div>
 <div class="preview"><div class="habitat">${pet(age, { ...wardrobe, [cat]: item })}</div>
 <div aria-live="polite"><small>Prévia · ${stages[age]}</small><h2>${o.name}</h2><p>${o.description}</p>
 ${o.unlock ? `<p>${owned(item) ? 'Você ganhou' : 'Como ganhar'} · ${reward(o)[1]}</p>` : ''}${action}</div></div>
 <p role="status">${all ? 'Coleção completa!' : !navigator.onLine ? 'Sem conexão · prévia local' : 'Escolha um item para experimentar.'}</p>
 <div class="shelf">${catalog.map((g, i) => `<button data-action="item-${i}" class="goods" aria-pressed="${item === i}"><svg viewBox="-74 -54 148 102" aria-hidden="true">${art[i]}</svg>${g.name}<small>${owned(i) ? (g.category === 'comida' ? stock[i] + ' na cesta' : '✓ Seu') : g.price ? rules.prices[g.price] + ' sementes' : 'Por estudo'}</small></button>`).join('')}</div></section>`;
}
function shopClick(a) {
  if (route !== 'loja') return false;
  const o = catalog[item],
    cat = o.category;
  let message = '';
  if (a.startsWith('item-')) item = Number(a.slice(5));
  else if (a === 'buy' && o.price && !owned(item) && !condition(o)) {
    seeds -= rules.prices[o.price];
    stock[item] = 1;
    message = 'Compra feita. Saldo de ' + seeds + ' sementes.';
  } else if (a === 'use' && owned(item) && stage() >= minAge(o)) {
    if (cat === 'comida') {
      stock[item]--;
      affection += rules.affection[o.price];
      message = '♥ ' + affection + ' de carinho';
    } else {
      wardrobe[cat] = wardrobe[cat] === item ? null : item;
      message = wardrobe[cat] == null ? 'Item retirado.' : 'Item em uso.';
    }
  } else return false;
  const scroll = scrollY;
  render(false);
  scrollTo(0, scroll);
  document.querySelector('.goods[aria-pressed=true]').focus({ preventScroll: true });
  if (a.startsWith('item-'))
    document.querySelector('.preview button')?.focus({ preventScroll: true });
  if (message) {
    statusMessage(message);
    playEffect('win');
  }
  return true;
}
