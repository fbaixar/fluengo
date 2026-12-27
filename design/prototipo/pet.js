const stages = ['Ovo', 'Filhote', 'Jovem', 'Adulto', 'Guardião da Floresta'];
const limits = Object.values(rules.stages);
const stage = () => (!completed.some((set) => set.size) ? 0 : limits.findLastIndex((v) => xp >= v));
let petName = null,
  previous = null,
  affection = 0;
const display = () => fluiDisplayName(petName);
function pet(age, gear = wardrobe) {
  const h = [0, 25, 35, 43, 44][age];
  const crown =
    age > 1
      ? `<path fill="#06dccc" d="M-25 68Q-18 ${51 - age * 9} ${age * 13} ${52 - age * 10}Q35 40 10 53L40 37Q29 63 0 65"/>`
      : '<path fill="#0acabb" d="M-9 55Q-24 26 11 39L4 46L23 42L12 56"/>';
  const plumage =
    age === 4
      ? [-1, 1]
          .map(
            (d) =>
              `<g transform="scale(${d} 1)"><path fill="#064ef5" d="M15 140Q99 111 102 50Q111 132 82 138L98 127Q95 172 20 166Z"/><path fill="#0cf3cf" d="M48 141Q80 124 98 87Q96 131 48 141"/><path fill="#ffd400" d="M70 33L75 46L85 51L75 54L70 66L66 54L55 51L66 46Z"/></g>`,
          )
          .join('')
      : '';
  return `<svg class="pet" viewBox="-115 0 230 206" aria-hidden="true"><ellipse cy="185" rx="90" ry="15" fill="#001443" opacity=".18"/>
${
  !age
    ? `<path fill="#ffe5a0" stroke="#8c4c32" stroke-width="4" d="M0 30C-47 30 -105 186 0 186S47 30 0 30"/><path fill="#fff5d9" d="M-35 154Q-74 115 -15 45Q28 11 45 112Q33 189 -35 154"/><g fill="#0cbcaf"><circle cx="-18" cy="89" r="16"/><circle cx="26" cy="116" r="11"/><circle cx="-23" cy="151" r="9"/></g>`
    : `${plumage}${age === 3 ? '<path d="M-19 132L-58 183L-28 171L-30 192L15 145Z" fill="#053bb7"/><path d="M-19 158L-25 182L5 150Z" fill="#0cf3cf"/>' : ''}<g fill="#ffa12d"><ellipse cx="-19" cy="166" rx="16" ry="9"/><ellipse cx="19" cy="166" rx="16" ry="9"/></g>
<g transform="translate(0 ${43 - h})">
<ellipse cy="${129 - h / 2}" rx="${42 + age}" ry="${1.5 * h - 5}" fill="#053bb7"/><ellipse cy="${143 - h / 2}" rx="28" ry="${1.5 * h - 22}" fill="#2785ff"/>
${[-1, 1].map((d) => `<g transform="scale(${d} 1)"><path fill="#075bf9" d="M30 93Q${66 + age * 6} 88 ${50 + age * 5} ${108 + h}Q30 148 30 93"/></g>`).join('')}
${layer(gear.asas)}${crown}<path fill="#064ef5" d="M0 45C-79 42 -74 126 -40 128Q0 143 40 128C74 126 79 42 0 45"/>
${[-1, 1].map((d) => `<g transform="scale(${d} 1)"><ellipse cx="25" cy="90" rx="26" ry="31" fill="#effcff"/><ellipse cx="22" cy="88" rx="13" ry="18" fill="#001443"/><circle cx="18" cy="81" r="5" fill="white"/><ellipse cx="43" cy="109" rx="9" ry="4" fill="#ffaf94"/></g>`).join('')}
<path fill="#ef7a19" d="M-17 110Q0 145 17 110Z"/><path fill="#ffd400" d="M-18 112Q-14 84 10 99Q24 107 9 124Q6 110 -18 112"/>
${layer(gear.chapeu)}${layer(gear.oculos)}${layer(gear.pescoco)}</g>${layer(gear.ninho)}${layer(gear.comida)}`
}</svg>`;
}
function nest() {
  const age = stage(),
    born = route === 'nasceu';
  return `<div class="roost"><div class="row">${link('trilha', '← Trilha')}<strong>${signedIn ? 'Minha conta' : 'Visitante'}</strong></div>
${title(born ? (age === 1 ? 'Seu Flui nasceu!' : 'Nova fase!') : age ? display() : 'Ovo do Flui')}
<div class="habitat home">${button('pat', pet(age), 'touch').replace('<button', '<button aria-label="Fazer carinho"')}<div role="status"></div></div>
<strong>${stages[age]} · ${xp} XP</strong>
<p>${age ? (age < 4 ? stages[age + 1] + ' aos ' + limits[age + 1] + ' XP' : 'Você chegou à última fase!') : 'Termine uma lição para o ovo abrir.'}</p>
${born ? link('trilha', 'Pular animação e voltar à trilha') : ''}
${go('loja', 'Loja · ' + seeds + ' sementes')}
<p>${affection} de carinho · ${rules.seeds.xpPerSeed} XP rendem uma semente</p>
${rules.reactions
  .filter((r) => affection >= r.affection)
  .map((r) =>
    button(
      'react-' + r.id,
      r.id === 'danca' ? 'Dança' : r.id === 'abraco' ? 'Abraço' : r.id,
      'btn',
    ),
  )
  .join('')}
${age ? `<label for="nome">Escolha o nome do Flui</label><input id="nome" autocomplete="off" placeholder="Ex. Carlos" value="${petName ?? ''}"><output for="nome" aria-live="polite">${display()}</output>${button('saveName', 'Salvar nome', 'btn primary')}` : go('trilha', 'Começar a estudar')}
</div>`;
}
function mountPet() {
  const field = document.querySelector('#nome');
  if (field)
    field.oninput = () => {
      const result = parseFluiName(field.value);
      document.querySelector('output').textContent = result.ok
        ? fluiDisplayName(result.name)
        : result.message;
    };
  const child = document.querySelector('.stone .pet');
  if (child && previous !== null && previous !== current()) {
    const old = document
      .querySelector('[data-action="stop-' + previous + '"]')
      .getBoundingClientRect();
    const now = child.getBoundingClientRect();
    const dx = old.left + old.width / 2 - now.left - now.width / 2;
    const dy = Math.min(200, old.top - now.top);
    animateOnce(
      child,
      [
        { transform: `translate(${dx}px,${dy}px)` },
        { transform: 'translateY(54px) rotate(-14deg)' },
        { transform: 'none' },
      ],
      740,
    );
    previous = null;
  }
  if (route === 'nasceu')
    animateOnce(
      document.querySelector('.touch'),
      [
        { transform: 'scale(.2) rotate(-18deg)', opacity: 0 },
        { transform: 'scale(1.12) rotate(8deg)' },
        { transform: 'none', opacity: 1 },
      ],
      1050,
    );
}
function petClick(a) {
  if (a.startsWith('react-')) {
    const pose = {
      'react-danca': 'rotate(22deg)',
      'react-abraco': 'scale(1.2)',
      'react-cambalhota': 'rotate(360deg)',
      'react-piscadela': 'scaleY(.2)',
    };
    animateOnce(
      document.querySelector('.touch'),
      [{ transform: 'none' }, { transform: pose[a] }, { transform: 'none' }],
      740,
    );
    statusMessage('♥ ' + display());
  } else if (a === 'pat') {
    animateOnce(
      document.querySelector('.touch'),
      [
        { transform: 'none' },
        { transform: 'translateY(-10px) rotate(12deg)' },
        { transform: 'rotate(-9deg)' },
        { transform: 'none' },
      ],
      480,
    );
    statusMessage(
      stage() ? '♥ ' + display() + ' gostou do carinho!' : 'Toc, toc! Tem alguém aqui.',
    );
    playEffect('soft');
  } else if (a === 'saveName') {
    const field = document.querySelector('#nome'),
      result = parseFluiName(field.value);
    if (!result.ok) {
      field.oninput();
      field.focus();
      return true;
    }
    petName = result.name;
    location.hash = 'ninho';
    document.querySelector('h1').textContent = display();
    statusMessage('Nome salvo.');
  } else return false;
  return true;
}
