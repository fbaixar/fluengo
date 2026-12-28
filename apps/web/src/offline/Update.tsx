import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
export function Update() {
  const { pathname } = useLocation();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const workers = navigator.serviceWorker;
    let disposed = false;
    void workers
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        if (disposed) return;
        const check = () => {
          if (reg.waiting && workers.controller) setWaiting(reg.waiting);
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
  if (!waiting || pathname.includes('/licao/')) return null;
  return (
    <div className="banner" role="status">
      Nova versão disponível.{' '}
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
        Atualizar agora
      </button>
    </div>
  );
}
