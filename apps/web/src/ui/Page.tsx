import type { ReactNode } from 'react';
import { Shell, type ShellProps } from './Shell.tsx';

interface Props extends ShellProps {
  children: ReactNode;
  narrow?: boolean;
  className?: string;
}

export function Page({ children, narrow, className, ...shell }: Props) {
  return (
    <Shell {...shell}>
      <main id="conteudo" tabIndex={-1} className={narrow ? 'narrow' : className}>
        {children}
      </main>
    </Shell>
  );
}
