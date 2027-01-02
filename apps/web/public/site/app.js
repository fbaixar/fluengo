// Páginas de apresentação (fora do app): entrada de quem já usa, idioma e miniaula.
const spanish = document.documentElement.lang === 'es-CO';
// As páginas em inglês só são servidas com o inglês ligado.
const english = document.documentElement.lang.startsWith('en');
const italian = document.documentElement.lang.startsWith('it');
const pageLocale = italian ? 'it-IT' : english ? 'en-US' : spanish ? 'es-CO' : 'pt-BR';
const languageKey = 'fluengo.language';
const portuguese = [
  '/',
  '/aprender-ingles',
  '/aprender-espanhol-colombiano',
  '/como-funciona',
  '/perguntas-frequentes',
];
const home = location.pathname === '/' || /^\/(es|en|it)\/?$/.test(location.pathname);

function stored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function choose(locale) {
  try {
    localStorage.setItem(languageKey, locale);
  } catch {
    // Sem armazenamento, o app pergunta o idioma.
  }
}

function chooseEnglish() {
  try {
    localStorage.setItem('fluengo.english', '1');
  } catch {
    // Sem armazenamento, o app pergunta o idioma.
  }
  choose('en-US');
}

const settings = fetch('/api/locale')
  .then((response) => response.json())
  .catch(() => null);
void settings.then((answer) => {
  if (!answer?.italianUiEnabled) return;
  for (const last of document.querySelectorAll('a.flag[href="/en"]')) {
    if (last.parentElement.querySelector('a[href="/it"]')) continue;
    const link = document.createElement('a');
    link.className = 'flag';
    link.href = '/it';
    link.title = 'Italiano';
    link.lang = 'it';
    const flag = document.createElement('img');
    flag.src = '/flags/IT.svg';
    flag.width = 24;
    flag.height = 16;
    flag.alt = '';
    link.append(flag, ' IT');
    last.after(link);
  }
});
function chooseItalian() {
  try {
    localStorage.setItem('fluengo.italianUi', '1');
  } catch {
    /* Senza memoria locale */
  }
  choose('it-IT');
}
async function enter() {
  if (!home) return;
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  // Quem tem conta ou abriu o app instalado vai direto estudar.
  if (stored('fluengo.user') || installed) return location.replace('/idiomas');
  // Quem veio de outra página do site já escolheu onde quer estar, mesmo sem armazenamento.
  if (document.referrer.startsWith(`${location.origin}/`)) return;
  let language = stored(languageKey);
  if (!language || language === 'en-US' || language === 'it-IT') {
    try {
      const answer = await settings;
      if (!answer) return;
      // Escolha antiga em inglês só vale enquanto o inglês estiver ligado.
      if (!language) language = answer.locale;
      else if (language === 'it-IT' ? !answer.italianUiEnabled : !answer.englishEnabled) return;
    } catch {
      return;
    }
  }
  const wanted = { 'pt-BR': '/', 'es-CO': '/es', 'en-US': '/en', 'it-IT': '/it' }[language];
  if (wanted && language !== pageLocale) location.replace(wanted);
}
void enter();

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href');
  // O link de idioma é uma escolha; criar conta e começar levam o idioma da página.
  if (href === '/es' || href.startsWith('/es/')) choose('es-CO');
  else if (href === '/it' || href.startsWith('/it/')) chooseItalian();
  else if (href === '/en' || href.startsWith('/en/')) chooseEnglish();
  // Qualquer link de uma página em outro idioma para uma em português também é escolha.
  else if ((italian || spanish || english) && portuguese.includes(href)) choose('pt-BR');
  else if (href === '/criar-conta' || href === '/idiomas') {
    if (italian) chooseItalian();
    else if (english) chooseEnglish();
    else choose(pageLocale);
  }
});

const quiz = document.querySelector('.quiz');
const flui = document.querySelector('.art img');
const greeting = document.querySelector('.say');
if (quiz && flui && greeting) {
  const original = greeting.textContent;
  const answers = { en: 'Yes!', 'es-CO': '¡Sí!', 'pt-BR': 'Isso!' };
  quiz.addEventListener('click', (event) => {
    const choice = event.target.closest('button');
    if (!choice) return;
    const ok = choice.hasAttribute('data-ok');
    quiz.querySelectorAll('button').forEach((button) => button.classList.remove('good', 'retry'));
    choice.classList.add(ok ? 'good' : 'retry');
    flui.src = flui.src.replace(
      /flui-\w+\.webp$/,
      ok ? 'flui-comemorando.webp' : 'flui-pensando.webp',
    );
    greeting.textContent = ok ? answers[greeting.lang] : original;
    quiz.querySelector('[role=status]').textContent = ok
      ? italian
        ? 'Esatto! Ora sai come salutare.'
        : english
          ? 'Correct! Now you know how to say hello.'
          : spanish
            ? '¡Muy bien! Ya sabes cómo saludar.'
            : 'Acertou! Já sabe como cumprimentar.'
      : italian
        ? 'È un saluto di commiato. Riprova.'
        : english
          ? "That's a farewell. Try again."
          : spanish
            ? 'Esa es una despedida. Inténtalo de nuevo.'
            : 'Essa é uma despedida. Tente de novo.';
  });
}

// Animações das páginas iniciais.
const pause = document.querySelector('.showcase .motion');
if (pause) {
  const jumpLabel = italian
    ? 'Fai saltare Flui'
    : english
      ? 'Make Flui jump'
      : spanish
        ? 'Haz que Flui salte'
        : 'Fazer o Flui pular';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const visible = new Set();
  let paused = stored('fluengo.site.paused') === '1';
  const moving = () => !paused && !reduced.matches;

  function updateMotion() {
    pause.hidden = reduced.matches;
    pause.setAttribute('aria-pressed', String(paused));
    document.body.classList.toggle('still', !moving());
    if (!moving()) {
      document.getAnimations().forEach((animation) => animation.cancel());
      visible.forEach(reset);
    }
  }
  pause.onclick = () => {
    paused = !paused;
    updateMotion();
    try {
      localStorage.setItem('fluengo.site.paused', paused ? '1' : '0');
    } catch {
      // A pausa continua válida nesta página.
    }
  };
  reduced.addEventListener('change', updateMotion);
  updateMotion();

  function play(element, frames, delay = 0) {
    if (!moving()) return;
    element
      .getAnimations()
      .filter((a) => a.id === 'demo')
      .forEach((a) => a.cancel());
    element.animate(frames, { id: 'demo', duration: 560, delay, easing: 'ease-out' });
  }

  document.querySelectorAll('.art img, .panel img').forEach((img) => {
    const button = document.createElement('button');
    button.className = 'mascot';
    button.setAttribute('aria-label', jumpLabel);
    img.before(button);
    button.append(img);
    button.onclick = () =>
      play(button, [
        { transform: 'none' },
        { transform: 'translateY(-18px) rotateY(34deg) rotate(-10deg)' },
        { transform: 'translateY(2px) rotate(4deg)' },
        { transform: 'none' },
      ]);
  });

  document.querySelectorAll('.panel button.row').forEach((button) => {
    button.onclick = () => {
      if (button.hasAttribute('aria-pressed')) {
        button.setAttribute('aria-pressed', 'true');
        play(button.firstElementChild, { transform: ['scale(0)', 'scale(1.6)', 'scale(1)'] });
      } else if (button.closest('.nest')) {
        play(button.querySelector('.coin'), { transform: ['rotateY(0)', 'rotateY(720deg)'] });
      } else {
        button.parentElement.querySelectorAll('.row').forEach((row, i) => {
          play(row, { transform: ['none', 'translateY(-7px)', 'none'] }, i * 75);
          play(
            row.firstElementChild,
            { transform: ['none', 'translateY(-10px) scale(1.15)', 'none'] },
            i * 75 + 70,
          );
        });
      }
    };
  });

  function reset(card) {
    card.classList.remove('lit');
    card.style.removeProperty('--tilt');
    card.style.removeProperty('--shine');
  }

  function tilt(card, x, y) {
    if (!moving()) return;
    card.classList.add('lit');
    card.style.setProperty('--tilt', 'rotateX(' + -5 * y + 'deg) rotateY(' + 6 * x + 'deg)');
    card.style.setProperty('--shine', 32 * x + '%');
  }

  let frame;
  function scrollTilt() {
    if (!touch.matches || !moving() || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      visible.forEach((card) => {
        const box = card.getBoundingClientRect();
        const y = (2 * box.top + box.height - innerHeight) / (innerHeight + box.height);
        tilt(card, y * 0.6, y);
      });
    });
  }
  window.addEventListener('scroll', scrollTilt, { passive: true });
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle('onscreen', isIntersecting);
      if (isIntersecting && !target.classList.contains('seen')) {
        target.classList.add('seen');
        play(target, [
          { opacity: 0.35, transform: 'perspective(1100px) translateY(24px) rotateX(-12deg)' },
          { opacity: 1, transform: 'perspective(1100px) rotateX(0deg)' },
        ]);
      }
      if (!target.matches('.card, .stage')) continue;
      if (isIntersecting) visible.add(target);
      else {
        visible.delete(target);
        reset(target);
      }
    }
    scrollTilt();
  });
  document.querySelectorAll('main section, .courses, .card, .stage').forEach((card) => {
    observer.observe(card);
    if (!card.matches('.card, .stage')) return;
    function follow(event) {
      if (!moving()) return;
      const box = card.getBoundingClientRect();
      tilt(
        card,
        (2 * (event.clientX - box.left)) / box.width - 1,
        (2 * (event.clientY - box.top)) / box.height - 1,
      );
    }
    card.onpointermove = card.onpointerdown = follow;
    card.onpointercancel = card.onpointerleave = card.onfocusout = () => reset(card);
    card.onfocusin = (event) => {
      if (event.target.matches(':focus-visible')) tilt(card, 0.45, -0.45);
    };
  });
}
