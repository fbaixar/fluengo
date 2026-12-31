// Páginas de apresentação (fora do app): entrada de quem já usa, idioma e miniaula.
const spanish = document.documentElement.lang === 'es-CO';
const languageKey = 'fluengo.language';
const portuguese = [
  '/',
  '/aprender-ingles',
  '/aprender-espanhol-colombiano',
  '/como-funciona',
  '/perguntas-frequentes',
];
const home = location.pathname === '/' || /^\/es\/?$/.test(location.pathname);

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

async function enter() {
  if (!home) return;
  const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  // Quem tem conta ou abriu o app instalado vai direto estudar.
  if (stored('fluengo.user') || installed) return location.replace('/idiomas');
  // Quem veio de outra página do site já escolheu onde quer estar, mesmo sem armazenamento.
  if (document.referrer.startsWith(`${location.origin}/`)) return;
  let language = stored(languageKey);
  if (!language) {
    try {
      language = (await (await fetch('/api/locale')).json()).locale;
    } catch {
      return;
    }
  }
  const wanted = language === 'es-CO' ? '/es' : language === 'pt-BR' ? '/' : null;
  if (wanted && spanish !== (language === 'es-CO')) location.replace(wanted);
}
void enter();

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href');
  // O link de idioma é uma escolha; criar conta e começar levam o idioma da página.
  if (href === '/es' || href.startsWith('/es/')) choose('es-CO');
  // Qualquer link de uma página em espanhol para uma em português também é escolha.
  else if (spanish && portuguese.includes(href)) choose('pt-BR');
  else if (href === '/criar-conta' || href === '/idiomas') choose(spanish ? 'es-CO' : 'pt-BR');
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
      ? spanish
        ? '¡Muy bien! Ya sabes cómo saludar.'
        : 'Acertou! Já sabe como cumprimentar.'
      : spanish
        ? 'Esa es una despedida. Inténtalo de nuevo.'
        : 'Essa é uma despedida. Tente de novo.';
  });
}
