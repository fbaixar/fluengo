import type { ReactNode } from 'react';
import { Shell, type ShellProps } from './Shell.tsx';

interface Props extends ShellProps {
  children: ReactNode;
  narrow?: boolean;
}

export function Page({ children, narrow, ...shell }: Props) {
  return (
    <Shell {...shell}>
      <main id="conteudo" tabIndex={-1} className={narrow ? 'narrow' : undefined}>
        {children}
      </main>
    </Shell>
  );
}
