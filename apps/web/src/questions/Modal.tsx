import { useEffect, useRef, type ReactNode } from 'react';

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Diálogo modal: prende o foco, fecha no Esc e devolve o foco a quem abriu. */
export function Modal({
  labelledBy,
  className,
  onClose,
  children,
}: {
  labelledBy: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    let opened = false;
    if (typeof element.showModal === 'function') {
      try {
        element.showModal();
        opened = true;
      } catch {
        // Navegador ou teste sem showModal: o atributo aberto mantém o diálogo visível.
      }
    }
    if (!opened) element.setAttribute('open', '');
    const items = () =>
      Array.from(element.querySelectorAll<HTMLElement>(focusable)).filter(
        (item) => !item.hasAttribute('hidden'),
      );
    const target = element.querySelector<HTMLElement>('[data-autofocus]') ?? items()[0] ?? element;
    target.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const list = items();
      if (!list.length) {
        event.preventDefault();
        element.focus();
        return;
      }
      const first = list[0]!;
      const last = list[list.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !element.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !element.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    const cancel = (event: Event) => {
      event.preventDefault();
      close.current();
    };
    element.addEventListener('keydown', key);
    element.addEventListener('cancel', cancel);
    return () => {
      element.removeEventListener('keydown', key);
      element.removeEventListener('cancel', cancel);
      if (element.open) {
        try {
          if (typeof element.close === 'function') element.close();
          else element.removeAttribute('open');
        } catch {
          element.removeAttribute('open');
        }
      }
      previous?.focus();
    };
    // Só na montagem: o diálogo é montado quando abre e desmontado quando fecha.
  }, []);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-modal="true"
      aria-labelledby={labelledBy}
      tabIndex={-1}
    >
      {children}
    </dialog>
  );
}
