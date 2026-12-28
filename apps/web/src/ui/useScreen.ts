// Título da aba e foco ao trocar de tela. Telas com `Title` trocam o título pelo do próprio
// cabeçalho; as outras ficam com o daqui.
import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router';

const titles: [RegExp, string][] = [
  [/^\/idiomas$/, 'Idiomas'],
  [/^\/curso\/[^/]+$/, 'Trilha'],
  [/^\/curso\/[^/]+\/licao\//, 'Lição'],
  [/^\/nivel\//, 'Teste de nível'],
  [/^\/praticar$/, 'Praticar'],
  [/^\/praticar\/revisao$/, 'Revisão do dia'],
  [/^\/praticar\/jogo$/, 'Ligar pares'],
  [/^\/historias$/, 'Histórias'],
  [/^\/historias\//, 'História'],
  [/^\/ninho$/, 'Ninho'],
  [/^\/ninho\/loja$/, 'Loja'],
  [/^\/perfil$/, 'Perfil'],
  [/^\/perfil\/senha$/, 'Trocar senha'],
  [/^\/perfil\/dados$/, 'Baixar meus dados'],
  [/^\/perfil\/sessao$/, 'Sair'],
  [/^\/perfil\/excluir$/, 'Excluir conta'],
  [/^\/entrar$/, 'Entrar'],
  [/^\/criar-conta$/, 'Criar conta'],
  [/^\/recuperar-senha$/, 'Recuperar senha'],
];

export function useScreen(pathname: string) {
  const first = useLocation().key === 'default';
  // Antes dos efeitos da tela, para o título dela valer mais.
  useLayoutEffect(() => {
    const title = titles.find(([path]) => path.test(pathname))?.[1];
    document.title = title ? `${title} · Fluengo` : 'Fluengo';
  }, [pathname]);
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
