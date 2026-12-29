import { copy } from '../language/messages/ui.ts';
import { useLanguage } from '../language/LanguageProvider.tsx';
// Título da aba e foco ao trocar de tela. Telas com `Title` trocam o título pelo do próprio
// cabeçalho; as outras ficam com o daqui.
import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router';

const titles = (): [RegExp, string][] => [
  [/^\/idiomas$/, copy().idiomas],
  [/^\/curso\/[^/]+$/, copy().trilha],
  [/^\/curso\/[^/]+\/licao\//, copy().licao],
  [/^\/nivel\//, copy().testeDeNivel],
  [/^\/praticar$/, copy().praticar],
  [/^\/praticar\/revisao$/, copy().revisaoDoDia],
  [/^\/praticar\/jogo$/, copy().ligarPares],
  [/^\/historias$/, copy().historias],
  [/^\/historias\//, copy().historia],
  [/^\/ninho$/, copy().ninho],
  [/^\/ninho\/loja$/, copy().loja],
  [/^\/ranking$/, copy().ranking],
  [/^\/perfil$/, copy().perfil],
  [/^\/perfil\/senha$/, copy().trocarSenha],
  [/^\/perfil\/dados$/, copy().baixarMeusDados],
  [/^\/perfil\/sessao$/, copy().sair],
  [/^\/perfil\/excluir$/, copy().excluirConta],
  [/^\/entrar$/, copy().entrar],
  [/^\/criar-conta$/, copy().criarConta],
  [/^\/recuperar-senha$/, copy().recuperarSenha],
];

export function useScreen(pathname: string) {
  const { locale } = useLanguage();
  const first = useLocation().key === 'default';
  // Antes dos efeitos da tela, para o título dela valer mais.
  useLayoutEffect(() => {
    const title = titles().find(([path]) => path.test(pathname))?.[1];
    document.title = title ? `${title} · ${copy().fluengo}` : copy().fluengo;
  }, [pathname, locale]);
  // Se o foco se perder (o "carregando" saiu, a tela chegou depois), vai para a tela nova.
  useEffect(() => {
    if (first) return;
    const focus = () => {
      if (document.activeElement !== document.body) return;
      const main = document.querySelector('main');
      if (!main) return;
      const target = main.querySelector('h1') ?? main;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    const observer = new MutationObserver(focus);
    observer.observe(document.body, { childList: true, subtree: true });
    // Depois que a pessoa age, o foco é dela.
    const stop = () => observer.disconnect();
    window.addEventListener('pointerdown', stop);
    window.addEventListener('keydown', stop);
    const soon = setTimeout(focus);
    return () => {
      stop();
      clearTimeout(soon);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('keydown', stop);
    };
  }, [pathname, first]);
}
