import { copy } from '../language/messages/offline.ts';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

function coversSpecialScreen() {
  return typeof document !== 'undefined' && !!document.querySelector('.lang-chooser, .lang-wrong');
}

export function Update() {
  const { pathname } = useLocation();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [hidden, setHidden] = useState(coversSpecialScreen);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const workers = navigator.serviceWorker;
    let disposed = false;
    void workers
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        if (disposed) return;
        const check = () => {
          if (reg.waiting && workers.controller) {
            setHidden(coversSpecialScreen());
            setWaiting(reg.waiting);
          }
        };
        const watch = () => reg.installing?.addEventListener('statechange', check);
        check();
        watch();
        reg.addEventListener('updatefound', watch);
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
    };
  }, []);
  useEffect(() => {
    if (!waiting) return;
    const check = () => setHidden(coversSpecialScreen());
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [waiting]);
  if (!waiting || hidden || pathname.includes('/licao/')) return null;
  return (
    <div className="banner update-banner" role="status">
      {copy().novaVersaoDisponivel}{' '}
      <button
        className="link"
        onClick={() => {
          const reload = () => {
            if (!location.pathname.includes('/licao/')) location.reload();
          };
          if (waiting.state === 'activated') return reload();
          navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
          waiting.postMessage('activate');
        }}
      >
        {copy().atualizarAgora}
      </button>
    </div>
  );
}
